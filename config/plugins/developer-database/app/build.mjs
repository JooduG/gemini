import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outDir = path.join(rootDir, "dist");
const outFile = path.join(outDir, "explorer.html");

const result = await esbuild.build({
  entryPoints: [path.join(__dirname, "explorer.mjs")],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2022"],
  minify: true,
  write: false,
});

const jsCode = result.outputFiles[0].text;
const cssCode = fs.readFileSync(path.join(__dirname, "explorer.css"), "utf8");
const template = fs.readFileSync(path.join(__dirname, "explorer.html"), "utf8");

const html = template
  .replace("/* INLINE_CSS */", () => cssCode)
  .replace("/* INLINE_JS */", () => jsCode);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, html, "utf8");

const bytes = Buffer.byteLength(html, "utf8");
if (bytes > 10 * 1024 * 1024) {
  throw new Error(`Explorer bundle exceeds 10 MiB limit (${bytes} bytes)`);
}
console.log(`Built ${outFile} (${(bytes / 1024).toFixed(1)} KB)`);
