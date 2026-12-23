// classes.js - the move classifications and the groups of them that each feature uses.
// Colours and badge labels are presentation and live in icons.js.

/** @typedef {'brilliant'|'great'|'best'|'excellent'|'good'|'sly'|'book'|'inaccuracy'|'mistake'|'miss'|'blunder'|'forced'} Classification */

/** Every classification, best first. @type {Classification[]} */
export const CLASSES = ['brilliant', 'great', 'best', 'excellent', 'good', 'sly', 'book',
  'inaccuracy', 'mistake', 'miss', 'blunder', 'forced'];

/** Rows of the summary table (forced moves are not counted there). */
export const SUMMARY_CLASSES = CLASSES.filter((c) => c !== 'forced');

/** Errors Rookie offers to retry. @type {Set<Classification>} */
export const RETRY_CLASSES = new Set(['inaccuracy', 'mistake', 'miss', 'blunder']);

/** Moves Rookie and the board react to with an animation. @type {Set<Classification>} */
export const REACT_CLASSES = new Set(['brilliant', 'great', 'mistake', 'blunder']);

/** Moves highlighted in the move list. @type {Set<Classification>} */
export const NOTABLE_CLASSES = new Set(['brilliant', 'great', 'sly', 'inaccuracy', 'mistake', 'miss', 'blunder']);

/** Moves marked on the evaluation graph. @type {Set<Classification>} */
export const GRAPH_CLASSES = new Set(['brilliant', 'great', 'sly', 'miss', 'mistake', 'blunder']);

/** Moves for which the engine's alternative is not worth showing (no arrow, no best line). */
export const NO_BETTER_MOVE = new Set(['best', 'book', 'forced', 'brilliant', 'great']);

/** "Nf3 is a stunner", "Nf3 is a mistake". */
export const CLASS_PHRASE = {
  brilliant: 'is a stunner', great: 'is a sharp find', best: 'is the top move', excellent: 'is a strong move',
  good: 'is a solid move', sly: 'is a sly try', book: 'is theory', inaccuracy: 'is an inaccuracy', mistake: 'is a mistake',
  miss: 'is a missed chance', blunder: 'is a blunder', forced: 'is the only move',
};

/** The error classes as a noun: "13. Nxe5, a blunder". */
export const ERROR_NAME = { inaccuracy: 'an inaccuracy', mistake: 'a mistake', miss: 'a missed chance', blunder: 'a blunder' };

/** What each label means, for the key under the summary table (the rules are in analysis.js). */
export const CLASS_MEANING = {
  brilliant: 'A strong move that gives up material.', great: 'The one good move, when it mattered.',
  best: "The engine's first choice.", excellent: 'Nearly as good as the top move.',
  good: 'Fine, though a little better was there.', sly: 'Not the best move, but it sets a trap.',
  book: 'A known opening move.', inaccuracy: 'Costs about 5 to 10% of the winning chances.',
  mistake: 'Costs about 10 to 20%.', miss: 'The opponent slipped, and this let them off.',
  blunder: 'Costs 20% or more.',
};
