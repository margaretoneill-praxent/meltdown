// Minimal typing for reading CSS source in tests (avoids adding @types/node).
declare module "node:fs" {
  export function readFileSync(path: string, encoding: "utf8"): string;
}

// Image imports resolved by Vite (bundled and hashed).
declare module "*.png" {
  const src: string;
  export default src;
}
declare module "*.webp" {
  const src: string;
  export default src;
}
