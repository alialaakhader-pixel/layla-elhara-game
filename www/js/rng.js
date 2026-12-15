// Seeded RNG — same sequence every load so the alley layout is stable.
// Extracted from game.js in v71 (no behavior change).
let seed = 1337;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const rr = (a, b) => a + rnd() * (b - a);
