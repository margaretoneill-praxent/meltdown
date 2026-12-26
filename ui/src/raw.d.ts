// Minimal typing for reading CSS source in tests (avoids adding @types/node).
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
}

// Image imports resolved by Vite (used only by the YetiMascot reference story).
declare module "*.png" {
  const src: string;
  export default src;
}
