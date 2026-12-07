import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/scripts/create-account.ts"],
  format: ["cjs"],
  clean: true,
  sourcemap: true,
  outDir: "dist",
  target: "node20",
  splitting: false,
  minify: false,
});
