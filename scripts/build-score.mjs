import { build } from "esbuild";
import { mkdirSync } from "node:fs";

mkdirSync("public", { recursive: true });
await build({
  entryPoints: ["src/web/entry.tsx"],
  bundle: true,
  platform: "browser",
  target: "es2022",
  format: "esm",
  jsx: "automatic",
  minify: true,
  outfile: "public/score-app.js",
});
