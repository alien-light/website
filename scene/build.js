// Bundles each page's script in src/, with the code, shaders and models it uses, into public/.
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
  external: ["/voxel-case.js"], // the home page loads it when its Voxel case page opens
  legalComments: "inline", // keeps three.js's licence notice
  loader: { ".bin": "binary", ".glb": "binary", ".glsl": "text", ".webp": "binary" },
});
for (const name of names) console.log(`public/${name}, ${((await stat(`../public/${name}`)).size / 1e6).toFixed(1)} MB`);
