import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
await mkdir(here("dist"), { recursive: true });
for (const file of [
  "index.html",
  "projector.css",
  "projector.js",
  "projector-state.js",
]) {
  await copyFile(here(file), here(`dist/${file}`));
}
await copyFile(
  here("node_modules/qrcode-generator/dist/qrcode.mjs"),
  here("dist/qrcode.mjs"),
);
