import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    environment: "node",
    include: [
      "tokens.test.ts",
      "brand.test.ts",
      "solidLines.test.ts",
      "repo/*.test.ts",
    ],
    // Repo-level tests spawn guards and temp-repo checks.
    testTimeout: 30000,
    reporters: ["default"],
  },
});
