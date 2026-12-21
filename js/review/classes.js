// classes.js - the move classifications and the groups of them that each feature uses.
// Colours and badge labels are presentation and live in icons.js.

/** @typedef {'brilliant'|'great'|'best'|'excellent'|'good'|'book'|'inaccuracy'|'mistake'|'miss'|'blunder'|'forced'} Classification */

/** Every classification, best first. @type {Classification[]} */
export const CLASSES = ['brilliant', 'great', 'best', 'excellent', 'good', 'book',
  'inaccuracy', 'mistake', 'miss', 'blunder', 'forced'];

/** Rows of the summary table (forced moves are not counted there). */
export const SUMMARY_CLASSES = CLASSES.filter((c) => c !== 'forced');

/** Errors Rookie offers to retry. @type {Set<Classification>} */
export const RETRY_CLASSES = new Set(['inaccuracy', 'mistake', 'miss', 'blunder']);

/** Moves Rookie and the board react to with an animation. @type {Set<Classification>} */
export const REACT_CLASSES = new Set(['brilliant', 'great', 'mistake', 'blunder']);

/** Moves highlighted in the move list. @type {Set<Classification>} */
export const NOTABLE_CLASSES = new Set(['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']);

/** Moves marked on the evaluation graph. @type {Set<Classification>} */
export const GRAPH_CLASSES = new Set(['brilliant', 'great', 'miss', 'mistake', 'blunder']);

/** Moves for which the engine's alternative is not worth showing (no arrow, no best line). */
export const NO_BETTER_MOVE = new Set(['best', 'book', 'forced', 'brilliant', 'great']);

/** "Nf3 is brilliant", "Nf3 is a mistake". */
export const CLASS_PHRASE = {
  brilliant: 'is brilliant', great: 'is a great move', best: 'is best', excellent: 'is excellent',
  good: 'is good', book: 'is a book move', inaccuracy: 'is an inaccuracy', mistake: 'is a mistake',
  miss: 'is a miss', blunder: 'is a blunder', forced: 'is forced',
};

/** The error classes as a noun: "13. Nxe5, a blunder". */
export const ERROR_NAME = { inaccuracy: 'an inaccuracy', mistake: 'a mistake', miss: 'a missed win', blunder: 'a blunder' };
