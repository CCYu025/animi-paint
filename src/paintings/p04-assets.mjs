import metadata from "../../assets/p04/anchors.json" with { type: "json" };

export function spriteCode(rig, id) {
  return `${rig}-${id}`;
}

export const imageSpecs = Object.freeze(Object.fromEntries([
  ...Object.entries(metadata.scenery).map(([id, entry]) => {
    const draw = id === "ridge-far" ? "far-ridge" : id === "ridge-near" ? "near-ridge" : id;
    const space = id === "paper" ? "tile" : id === "boat" ? "local" : "world";
    return [draw, Object.freeze({ ...entry, space })];
  }),
  ...Object.entries({ pine: { parts: metadata.parts }, ...metadata.rigs }).flatMap(([rig, { parts }]) =>
    Object.entries(parts).map(([id, entry]) => [spriteCode(rig, id), Object.freeze({ ...entry, space: "local" })])),
]));

export function ornament(draw, z) {
  const { position, anchor, crop, inkBox, pxPerUnit, opacity } = imageSpecs[draw];
  return {
    id: draw, draw, z, alpha: opacity,
    x: position[0] + (inkBox[0] - crop[2] * anchor[0]) / pxPerUnit,
    y: position[1] + (inkBox[1] - crop[3] * anchor[1]) / pxPerUnit,
    width: inkBox[2] / pxPerUnit, height: inkBox[3] / pxPerUnit,
  };
}

export async function loadPaintingImages() {
  const images = new Map();
  const missing = [];
  await Promise.all(Object.entries(imageSpecs).map(async ([draw, spec]) => {
    const image = new Image();
    image.src = new URL(`../../${spec.path}`, import.meta.url).href;
    try {
      await image.decode();
      if (!(image.naturalWidth > 0 && image.naturalHeight > 0)) throw new Error("Empty image");
      images.set(draw, image);
    } catch {
      missing.push(draw);
    }
  }));
  return { images, missing };
}
