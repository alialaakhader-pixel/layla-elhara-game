// Quality presets — pixel ratio, shadow size, grain, light/prop budgets.
// Extracted from game.js in v71 (no behavior change).
export const QUAL = {
  low:    { pr: .75, sh: 0,    grain: 0, lamps: 3, mir: 0, lant: 1, cart: 1 },
  medium: { pr: 1,   sh: 512,  grain: 0, lamps: 5, mir: 2, lant: 2, cart: 2 },
  high:   { pr: 1.5, sh: 1024, grain: 1, lamps: 7, mir: 1, lant: 3, cart: 3 },
  ultra:  { pr: 2,   sh: 2048, grain: 1, lamps: 8, mir: 1, lant: 3, cart: 3 }
};
