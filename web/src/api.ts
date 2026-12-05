// Talks to our api. Every address starts with /api, which Vite (and later nginx) passes on

// One zoom level, as the api describes it (only the fields the viewer uses)
export type Level = {
  width: number;
  height: number;
  tileWidth: number;
  tileHeight: number;
  pixelSpacingMm: number | null;
};

// One slide: its zoom levels, most detailed first
export type Slide = {
  id: string;
  levels: Level[];
};

// Ask the api for JSON; anything but a 2xx answer becomes an error
async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return (await response.json()) as T;
}

// The names of all slides in storage
export async function listSlides(): Promise<string[]> {
  const slides = await getJson<{ id: string }[]>("/api/slides");
  return slides.map((slide) => slide.id);
}

// One slide with its zoom levels
export function getSlide(id: string): Promise<Slide> {
  return getJson<Slide>(`/api/slides/${encodeURIComponent(id)}`);
}
