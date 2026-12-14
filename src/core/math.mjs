export const tau = 2 * Math.PI;
export const radians = (degrees) => degrees * Math.PI / 180;
export const degrees = (radians) => radians * 180 / Math.PI;
export const clamp01 = (value) => Math.min(1, Math.max(0, value));
export const lerp = (a, b, u) => a + (b - a) * u;

export function smoothstep(value) {
  const u = clamp01(value);
  return u * u * (3 - 2 * u);
}
