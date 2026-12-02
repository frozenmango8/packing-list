import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/packing-list/",
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
