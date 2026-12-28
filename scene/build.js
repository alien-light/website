// Bundles src/scene.js, three.js and the three files in models/ into public/scene.js.
import { stat } from "node:fs/promises";
import { build } from "esbuild";

const outfile = "../public/scene.js";
await build({
  entryPoints: ["src/scene.js"],
  outfile,
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  legalComments: "inline", // keeps three.js's licence notice
  loader: { ".glb": "binary", ".hdr": "binary" },
});
console.log(`public/scene.js, ${((await stat(outfile)).size / 1e6).toFixed(1)} MB`);
