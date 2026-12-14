import { radians } from "../core/math.mjs";

const manifestURL = new URL("../../assets/manifest.json", import.meta.url);
const point = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

export function assetError(entry) {
  const { path, painting, layer, kind, anchor, tip, at, width, pixels } = entry ?? {};
  if (typeof path !== "string" || !/^(?:[\w.-]+\/)*[\w.-]+\.png$/i.test(path) ||
      path.split("/").some(part => part.startsWith("."))) return "invalid PNG path";
  if (typeof painting !== "string" || !painting.trim() ||
      typeof layer !== "string" || !layer.trim()) return "missing painting or layer";
  if (!point(pixels) || !pixels.every(size => Number.isInteger(size) && size > 0)) return "invalid pixels";
  const inImage = value => point(value) && value.every((coordinate, i) => coordinate >= 0 && coordinate < pixels[i]);
  if (!inImage(anchor)) return "anchor outside image";
  if (kind === "bone") {
    if (!inImage(tip)) return "tip outside image";
    if (tip.every((coordinate, i) => coordinate === anchor[i])) return "anchor and tip coincide";
  } else if (kind === "static") {
    if (!point(at) || !(Number.isFinite(width) && width > 0)) return "invalid at or width";
  } else {
    return "invalid kind";
  }
}

async function fetchLocal(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response;
}

export async function loadAssets(painting) {
  let manifest;
  try {
    const response = await fetchLocal(manifestURL);
    manifest = await response.json();
  } catch (error) {
    throw new Error("manifest.json · " + error.message);
  }
  if (!Array.isArray(manifest?.assets)) throw new Error("manifest.json 缺少 assets 清單");
  const entries = new Map();
  for (const entry of manifest.assets) {
    const error = assetError(entry);
    if (error) throw new Error((entry?.path ?? "manifest.json") + " · " + error);
    if (entry.painting !== painting) continue;
    if (entries.has(entry.layer)) throw new Error("重複的素材綁定 · " + entry.layer);
    entries.set(entry.layer, entry);
  }
  const bitmaps = new Map();
  const loaded = await Promise.allSettled([...entries].map(async ([layer, asset]) => {
    const { path, pixels } = asset;
    try {
      if (!bitmaps.has(path)) {
        bitmaps.set(path, fetchLocal(new URL(path, manifestURL))
          .then(response => response.blob()).then(blob => createImageBitmap(blob)));
      }
      const bitmap = await bitmaps.get(path);
      if (bitmap.width !== pixels[0] || bitmap.height !== pixels[1]) throw new Error("像素寬高與 manifest 不符");
      return [layer, { kind: "image", asset, bitmap }];
    } catch (error) {
      throw new Error(path + " · " + error.message);
    }
  }));
  const failure = loaded.find(result => result.status === "rejected");
  if (failure) {
    for (const result of await Promise.allSettled(bitmaps.values())) {
      if (result.status === "fulfilled") result.value.close();
    }
    throw failure.reason;
  }
  return new Map(loaded.map(result => result.value));
}

export function imageTransform(asset, element) {
  if (asset.kind === "static") {
    return { origin: asset.at, angle: 0, scale: asset.width / asset.pixels[0] };
  }
  const [dx, dy] = asset.tip.map((coordinate, i) => coordinate - asset.anchor[i]);
  if (!(element.length > 0) || !Number.isFinite(element.worldDeg)) {
    throw new Error(asset.path + " · 骨架素材需要關節、角度和長度");
  }
  return {
    origin: [element.x, element.y],
    angle: radians(element.worldDeg) - Math.atan2(dy, dx),
    scale: element.length / Math.hypot(dx, dy),
  };
}
