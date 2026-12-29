// Bundles each page's script in src/, three.js and the files it uses from models/ into public/.
import { stat } from "node:fs/promises";
import { build } from "esbuild";

const names = ["scene.js", "voxel-case.js"];
await build({
  entryPoints: names.map((name) => `src/${name}`),
  outdir: "../public",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  legalComments: "inline", // keeps three.js's licence notice
  loader: { ".glb": "binary", ".hdr": "binary" },
});
for (const name of names) console.log(`public/${name}, ${((await stat(`../public/${name}`)).size / 1e6).toFixed(1)} MB`);
