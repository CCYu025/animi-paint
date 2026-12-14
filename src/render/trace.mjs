export const drawMethods = ["fill", "stroke", "fillRect", "strokeRect", "drawImage"];

export function traceDraws(ctx) {
  const log = [];
  let layer;
  for (const method of drawMethods) {
    const draw = ctx[method];
    ctx[method] = function (...args) {
      if (layer) {
        const { a, b, c, d, e, f } = ctx.getTransform();
        log.push({ id: layer.id, draw: layer.draw, method, a, b, c, d, e, f, alpha: ctx.globalAlpha });
      }
      return draw.apply(this, args);
    };
  }
  return {
    beginFrame() { log.length = 0; layer = null; },
    setLayer(value) { layer = value; },
    read: () => structuredClone(log),
  };
}
