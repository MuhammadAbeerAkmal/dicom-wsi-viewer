import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

// No real storage in tests: one known slide, and annotation files kept in memory
vi.mock("../src/services/slides.js", () => ({
  getSlide: vi.fn(async (id: string) => {
    if (id === "broken") throw new Error("storage is down");
    return id === "slide-1" ? { id, levels: [] } : null;
  }),
}));
vi.mock("../src/storage/s3.js", () => {
  const files = new Map<string, string>();
  return {
    readText: vi.fn(
      async (bucket: string, key: string) =>
        files.get(`${bucket}/${key}`) ?? null,
    ),
    writeText: vi.fn(async (bucket: string, key: string, text: string) => {
      files.set(`${bucket}/${key}`, text);
    }),
  };
});

// Start the api on a free port, and stop it after the tests
let server: Server;
let api: string;
beforeAll(() => {
  server = createApp().listen(0);
  api = `http://localhost:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => {
  server.close();
});

const annotations = () => `${api}/slides/slide-1/annotations`;
const json = { "Content-Type": "application/json" };

it("saves annotations and returns them", async () => {
  const point = {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [5, 7] },
        properties: {},
      },
    ],
  };
  const saved = await fetch(annotations(), {
    method: "PUT",
    headers: json,
    body: JSON.stringify(point),
  });
  expect(saved.status).toBe(204);
  expect(await (await fetch(annotations())).json()).toEqual(point);
});

it("rejects data that is not GeoJSON", async () => {
  const response = await fetch(annotations(), {
    method: "PUT",
    headers: json,
    body: "[1, 2]",
  });
  expect(response.status).toBe(400);
});

it("answers unknown addresses with a JSON 404", async () => {
  const response = await fetch(`${api}/nope`);
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: "not found" });
});

it("hides the details of server errors, but logs them", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await fetch(`${api}/slides/broken/annotations`);
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "internal error" });
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});
