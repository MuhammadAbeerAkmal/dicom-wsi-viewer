import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Pass /api requests on to the api, so the browser talks to one address only
    proxy: { "/api": "http://localhost:3000" },
  },
});
