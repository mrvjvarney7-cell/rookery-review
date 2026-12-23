// mateSound.js - the note that follows each move of a forced mate, nearer to resolving with
// every move (sounds.js has the notes). The distance comes from the review, from the engine
// line the move was taken from, or else from the engine a moment after the move.

import { pliesToMate } from '../engine/score.js';
import { playMateStep } from '../look/sounds.js';
import { reactionsOn } from '../look/reactions.js';
import { REACT_CLASSES } from '../review/classes.js';
import { S } from './state.js';
import { currentFen, isExploring, scoreAt } from './position.js';

const LATEST = 5000;      // ms after the move: a note any later wouldn't seem to belong to it
const SURE_DEPTH = 14;    // shallower live searches often see a longer mate than there is
const AFTER_STING = 0.75; // s: lets the sound of a brilliant move or a blunder finish first

let waiting = null;       // {fen, until}: a move whose score isn't known yet

const liveAt = (fen) => (S.live?.fen === fen && (S.live.done || S.live.depth >= SURE_DEPTH) ? S.live.lines[0] : null);
const turnOf = (fen) => fen.split(' ')[1];

/** Half-moves to mate at the shown position: a number, null (no mate), undefined (not known yet). */
function shownPlies(fen, last) {
  const reviewed = isExploring(S) ? null : scoreAt(S, S.ply);
  if (reviewed) return pliesToMate(reviewed, turnOf(fen));
  const before = last && liveAt(last.fenBefore);
  if (before && before.pv?.[0] === last.uci) {
    const plies = pliesToMate(before.score, turnOf(last.fenBefore));
    return plies === null ? null : plies - 1;
  }
  const now = liveAt(fen);
  return now ? pliesToMate(now.score, turnOf(fen)) : undefined;
}

function sound(plies, cls) {
  if (plies) playMateStep(plies, REACT_CLASSES.has(cls) && reactionsOn() ? AFTER_STING : 0.12);
}

/** The board just moved forward by the move `last` ({uci, fenBefore, cls}). */
export function soundMateMove(fen, last) {
  const plies = shownPlies(fen, last);
  waiting = plies === undefined ? { fen, until: Date.now() + LATEST } : null;
  sound(plies, last.cls);
}

/** The engine has news: sound the last move's note if it was still waiting for its score. */
export function mateScoreArrived(cls = null) {
  if (!waiting) return;
  const { fen, until } = waiting;
  if (fen !== currentFen(S) || Date.now() > until) { waiting = null; return; }
  const plies = shownPlies(fen, null);
  if (plies === undefined) return;
  waiting = null;
  sound(plies, cls);
}

/** Another position is shown: the last move's note, if still to come, is dropped. */
export function dropMateSound() { waiting = null; }
