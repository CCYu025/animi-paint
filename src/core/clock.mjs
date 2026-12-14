export function createClock(source = () => performance.now()) {
  let offset = 0;
  let frozenTime;

  function now() {
    return frozenTime ?? source() + offset;
  }

  return {
    now,
    advance(ms) {
      if (frozenTime === undefined) {
        offset += ms;
      } else {
        frozenTime += ms;
      }
    },
    freeze() {
      frozenTime ??= now();
    },
  };
}
