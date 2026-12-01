import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: { DB_PATH: ":memory:" },
    coverage: {
      provider: "v8",
      include: ["*.js"],                                   // files to measure
      exclude: ["server.js", "*.test.js", "vitest.config.js"],
      reporter: ["text", "html"],
    },
  },
});