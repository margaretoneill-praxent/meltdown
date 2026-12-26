import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `@meltdown/ui` and `@meltdown/engine` expose their TypeScript source through
// package `main`/`exports`, so npm workspace symlinks resolve without aliases.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
});
