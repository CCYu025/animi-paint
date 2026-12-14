export function createScene() {
  const layers = [];
  const entities = [];

  return {
    layers,
    entities,
    addLayer(layer) {
      layers.push(layer);
      layers.sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
    },
    addEntity(entity) {
      entities.push(entity);
    },
    update(dt) {
      for (const entity of entities) {
        entity.update?.(dt);
      }
    },
  };
}
