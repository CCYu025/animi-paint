import { readdir } from "node:fs/promises";
import { join } from "node:path";

export async function listFiles(root, relative = "") {
  const entries = await readdir(join(root, relative), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const file = join(relative, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(root, file));
    else files.push(file);
  }
  return files.sort();
}
