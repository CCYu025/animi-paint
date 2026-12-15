import { readFile } from "node:fs/promises";
import { join, posix, sep } from "node:path";
import { listFiles } from "./files.mjs";

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().startsWith(value);
}

export async function verifyAssets(root) {
  const dir = join(root, "assets");
  const errors = [];
  let samples = 0;
  let recorded = 0;
  try {
    const files = (await listFiles(dir)).filter((file) => file !== "manifest.json");
    const paths = new Set(files.map((file) => file.split(sep).join("/")));
    samples = paths.size;
    const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
    if (!Array.isArray(manifest?.assets)) throw new TypeError("assets must be an array");
    const registered = new Set();
    for (const [index, entry] of manifest.assets.entries()) {
      const { path, source, reviewer, date, usage } = entry ?? {};
      const relative = typeof path === "string" ? path.replace(/^assets\//, "") : "";
      if (!relative || relative !== posix.normalize(relative) ||
          typeof source !== "string" || !source.trim() ||
          typeof reviewer !== "string" || !reviewer.trim() || !validDate(date)) {
        errors.push({ element: "assets/manifest.json", index, reason: "invalid asset entry" });
      } else if (!paths.has(relative) || registered.has(relative)) {
        errors.push({ element: path, index, reason: registered.has(relative) ? "duplicate" : "missing file" });
      } else {
        registered.add(relative);
        if (reviewer === "pending") errors.push({ element: path, reason: "review pending" });
        if (usage !== "runtime" && usage !== "reference") errors.push({ element: path, reason: "invalid or missing usage" });
      }
    }
    recorded = registered.size;
    for (const file of paths) {
      if (!registered.has(file)) errors.push({ element: `assets/${file}`, reason: "not in manifest" });
    }
  } catch (error) {
    errors.push({ element: "assets/manifest.json", reason: error.code ?? error.message });
  }
  if (!samples) errors.push({ element: "assets", reason: "no asset samples" });
  const value = samples ? recorded / samples : 0;
  return { id: "V-ASSET", pass: samples > 0 && errors.length === 0 && value === 1, value, threshold: 1,
    detail: { samples, recorded, errors } };
}
