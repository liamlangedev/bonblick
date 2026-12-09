import { cp, mkdir, mkdtemp, rm, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const out = await mkdtemp(".build-");
try {
  await cp("site", out, { recursive: true });
  await mkdir(`${out}/vendor`);
  await mkdir(`${out}/licenses`);
  const files = {
    "tesseract.js/dist/tesseract.esm.min.js": "vendor/tesseract.esm.min.js",
    "tesseract.js/dist/worker.min.js": "vendor/worker.min.js",
    "tesseract.js-core/tesseract-core-lstm.wasm.js":
      "vendor/tesseract-core-lstm.wasm.js",
    "@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz":
      "vendor/deu.traineddata.gz",
    "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2":
      "vendor/display.woff2",
    "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2":
      "vendor/body.woff2",
    "@fontsource-variable/bricolage-grotesque/LICENSE":
      "licenses/bricolage-grotesque.txt",
    "@fontsource-variable/dm-sans/LICENSE": "licenses/dm-sans.txt",
    "tesseract.js/LICENSE.md": "licenses/tesseract.txt",
    "tesseract.js-core/LICENSE": "licenses/tesseract-core.txt",
    "tesseract.js/dist/tesseract.min.js.LICENSE.txt":
      "vendor/tesseract.min.js.LICENSE.txt",
    "tesseract.js/dist/worker.min.js.LICENSE.txt":
      "vendor/worker.min.js.LICENSE.txt",
  };
  await Promise.all(
    Object.entries(files).map(([source, target]) =>
      cp(`node_modules/${source}`, `${out}/${target}`),
    ),
  );
  await writeFile(`${out}/.nojekyll`, "");
  await rm("dist", { recursive: true, force: true });
  await rename(out, "dist");
} finally {
  await rm(out, { recursive: true, force: true });
}
