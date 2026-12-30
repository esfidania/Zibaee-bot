import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function loadPosted(dataFile) {
  const file = resolve(process.cwd(), dataFile);
  if (!existsSync(file)) return new Set();
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    return new Set(Array.isArray(data.posted) ? data.posted : []);
  } catch {
    return new Set();
  }
}

export function savePosted(dataFile, posted) {
  const file = resolve(process.cwd(), dataFile);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    JSON.stringify({ posted: [...posted], updatedAt: new Date().toISOString() }, null, 2) + "\n"
  );
}
