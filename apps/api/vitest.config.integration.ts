import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["test/**/*.int.spec.ts"],
    fileParallelism: false,
    globalSetup: ["./test/setup/postgres.global.ts"],
    testTimeout: 60000,
    hookTimeout: 120000,
  },
});
