import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    hookTimeout: 60_000,
    include: ["modules/**/*.test.ts", "lib/**/*.test.ts", "supabase/**/*.test.ts"],
  },
});
