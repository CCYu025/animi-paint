export function createRng(seed) {
  let state = seed >>> 0;

  function next() {
    // Mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  }

  return {
    next,
    range(a, b) {
      return a + (b - a) * next();
    },
    pick(items) {
      if (items.length > 0) {
        return items[Math.floor(next() * items.length)];
      }
    },
  };
}

// Separate indexed streams allow direct access to an event or a cycle.
export function createIndexedRng(seed, index, stream) {
  const key = (seed >>> 0) ^ Math.imul(index, 0x9e3779b1) ^ Math.imul(stream, 0x85ebca6b);
  return createRng(key);
}
