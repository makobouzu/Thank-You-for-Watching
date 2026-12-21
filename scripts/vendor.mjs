// Copies the browser build of transformers.js and its ONNX Runtime wasm from node_modules
// into public/vendor/<version>/, so the speech model runs without loading code from a CDN.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const pkgDir = join(root, "node_modules/@huggingface/transformers");
const out = join(root, "src/lib/vendor.generated.json");
if (!existsSync(pkgDir)) {
  console.warn("vendor: @huggingface/transformers is not installed yet — skipped");
  if (!existsSync(out)) writeFileSync(out, JSON.stringify({ version: "missing" }) + "\n");
  process.exit(0);
}
const { version } = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const dest = join(root, "public/vendor", version);
mkdirSync(dest, { recursive: true });
for (const f of ["transformers.min.js", "ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"]) {
  copyFileSync(join(pkgDir, "dist", f), join(dest, f));
}
writeFileSync(out, JSON.stringify({ version }) + "\n");
console.log(`vendor: transformers.js ${version} → public/vendor/${version}/`);
