// A tiny deterministic random source (mulberry32). The same seed always deals the same
// field, so a screenshot staged with ?seed=N is the same frame every time it is taken.

/** Build a generator from an unsigned 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return {
    /** Next float in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** Next float in [min, max). */
    range(min, max) {
      return min + this.next() * (max - min);
    },
    /** Next integer in [min, max] (both ends included). */
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    /** Pick one entry of `list`. */
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}
