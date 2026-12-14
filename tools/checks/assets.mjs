import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { assetError } from "../../src/render/assets.mjs";
import { listFiles } from "./files.mjs";

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().startsWith(value);
}

function pngSize(file) {
  if (file.length < 33 || file.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      file.readUInt32BE(8) !== 13 || file.toString("ascii", 12, 16) !== "IHDR") return [];
  return [file.readUInt32BE(16), file.readUInt32BE(20)];
}

export async function inspectAssets(dir) {
  const errors = [];
  const paths = new Set();
  const registered = new Set();
  const bindings = new Set();
  try {
    for (const file of await listFiles(dir)) {
      if (file !== "manifest.json") paths.add(file.split(sep).join("/"));
    }
    const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
    if (!Array.isArray(manifest?.assets)) throw new TypeError("assets must be an array");
    for (const [index, entry] of manifest.assets.entries()) {
      const { path, source, reviewer, date, role, pixels, sha256 } = entry ?? {};
      const reason = assetError(entry) ??
        (typeof source !== "string" || !source.trim() || typeof reviewer !== "string" || !reviewer.trim() ||
          !validDate(date) || typeof role !== "string" || !role.trim() ? "invalid provenance" : undefined);
      if (reason) {
        errors.push({ element: path ?? "manifest.json", index, reason });
        continue;
      }
      if (!paths.has(path) || registered.has(path)) {
        errors.push({ element: path, index, reason: registered.has(path) ? "duplicate file" : "missing file" });
        continue;
      }
      registered.add(path);
      const binding = JSON.stringify([entry.painting, entry.layer]);
      if (bindings.has(binding)) errors.push({ element: path, index, reason: "duplicate binding" });
      bindings.add(binding);
      const file = await readFile(join(dir, path));
      const size = pngSize(file);
      if (pixels.some((extent, i) => extent !== size[i])) {
        errors.push({ element: path, index, reason: "PNG dimensions", expected: pixels, actual: size });
      }
      if (sha256 !== createHash("sha256").update(file).digest("hex")) {
        errors.push({ element: path, index, reason: "sha256 mismatch" });
      }
    }
    for (const file of paths) {
      if (!registered.has(file)) errors.push({ element: file, reason: "not in manifest" });
    }
  } catch (error) {
    errors.push({ element: "manifest.json", reason: error.code ?? error.message });
  }
  return { samples: paths.size, recorded: registered.size, errors };
}

export async function verifyAssets(root) {
  const production = await inspectAssets(join(root, "assets"));
  const fixtures = await inspectAssets(join(root, "test", "fixtures"));
  const samples = production.samples + fixtures.samples;
  const recorded = production.recorded + fixtures.recorded;
  const errors = production.errors.length + fixtures.errors.length;
  const value = samples ? recorded / samples : (errors ? 0 : 1);
  return { id: "V-ASSET", pass: errors === 0 && value === 1 && fixtures.samples >= 3, value, threshold: 1,
    detail: { samples, recorded, production, fixtures } };
}
