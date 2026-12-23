// state.js - the page's single state object and the board, graph and engines every view uses.
// Views read S and call render() (nav.js) after changing it. Position helpers over S are in
// position.js; the board and graph are created once by app.js's boot().

import { initialGameState } from './position.js';
import { EnginePool } from '../engine/engines.js';

export const S = {
  ...initialGameState(),  // game, review, evals, ply, explore, hoverArrow, barScore
  orientation: 'white',   // the board's bottom side, as BoardView names it
  showBest: true,         // best-move arrow
  showLines: true,        // live engine lines under the move list
  running: false,         // a review is being analysed
  reviewCtrl: null,       // AbortController of the running review
  tab: 'summary',         // 'summary' | 'moves' | 'explain'
  live: null,             // live analysis of the shown position {fen, depth, lines, nps, done}
  liveCtrl: null,
  liveTimer: 0,
  loadedUser: null,       // username whose games were loaded (sets the board's orientation)
  games: [],              // the loaded recent games (games.js)
  preview: null,          // parsePgn() of the pasted text before a review, or null
  retry: null,            // Rookie's retry challenge (retry.js)
  play: null,             // the game being played by hand (playMode.js)
  show: null,             // the RookieTV show being watched (tv.js)
  depth: 18,              // search depth of the review, play mode and side lines
};

export const engines = new EnginePool();

/** The BoardView and EvalGraph, set once by app.js. */
export const stage = { board: null, graph: null };
