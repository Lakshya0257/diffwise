import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs", "esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  dts: true,
  splitting: false,
  bundle: true,
  minify: false,
  external: ["ai", "@ai-sdk/deepseek", "@ai-sdk/openai", "@ai-sdk/anthropic", "@ai-sdk/google", "zod"],
});
