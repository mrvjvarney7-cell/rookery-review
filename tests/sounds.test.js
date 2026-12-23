import { test, assert, assertEqual } from './harness.js';
import { pliesToMate } from '../js/engine/score.js';
import { mateNote, playMateStep, playMoveSound } from '../js/look/sounds.js';
import { SETTING_DEFAULTS, getSetting, setSettings } from '../js/look/settings.js';
import { S } from '../js/ui/state.js';
import { initialGameState } from '../js/ui/position.js';
import { soundMateMove, mateScoreArrived, dropMateSound } from '../js/ui/mateSound.js';
import { newGame, withMoves } from '../js/review/liveReview.js';

/** The frequencies of the tones started while `fn` runs. */
function tones(fn) {
  const real = OscillatorNode.prototype.start, heard = [], was = getSetting('sound');
  OscillatorNode.prototype.start = function (t) { heard.push(Math.round(this.frequency.value)); return real.call(this, t); };
  try { setSettings({ sound: 'on' }); fn(); } finally { OscillatorNode.prototype.start = real; setSettings({ sound: was ?? SETTING_DEFAULTS.sound }); }
  return heard.length;
}

test('score: half-moves to mate', () => {
  assertEqual(pliesToMate({ mate: 3 }, 'w'), 5);
  assertEqual(pliesToMate({ mate: 3 }, 'b'), 6);
  assertEqual(pliesToMate({ mate: -1 }, 'b'), 1);
  assertEqual(pliesToMate({ mate: 0, winner: 'w' }, 'b'), 0);
  assertEqual(pliesToMate({ cp: 900 }, 'w'), null);
  assertEqual(pliesToMate(null, 'w'), null);
});

test('sounds: the mate notes climb and get louder as mate gets nearer', () => {
  for (let n = 1; n < 10; n++) {
    for (const plies of [2 * n, 2 * n - 1]) {         // after the attacker's move, after the reply
      const near = mateNote(plies), far = mateNote(plies + 2);
      assert(near.freq > far.freq, `mate in ${n} is higher than in ${n + 1}`);
      assert(near.gain > far.gain, `mate in ${n} is louder than in ${n + 1}`);
    }
    assert(mateNote(2 * n - 1).freq < mateNote(2 * n).freq, 'the reply is lower');
  }
  assertEqual(mateNote(60).freq, mateNote(20).freq, 'long mates share the lowest note');
});

test('sounds: a mate note sounds only with a mate to come', () => {
  assert(tones(() => playMateStep(4)) > 0);
  assertEqual(tones(() => playMateStep(0)), 0);
  assertEqual(tones(() => playMateStep(null)), 0);
  assert(tones(() => playMoveSound('Qh4#', { gameOver: true })) > 0);
});

test('mate sound: from the review, the engine line, or when the score arrives', () => {
  const saved = { ...S };
  try {
    const start = newGame('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
    const game = withMoves(start, 0, ['g1f1']);
    const m = game.moves[0], last = { uci: m.uci, fenBefore: m.fenBefore, cls: null };
    const shown = (scores, live = null) => Object.assign(S, initialGameState(), { game, ply: 1, review: { scores, moves: [] }, live });
    shown([null, { mate: 2 }]);
    assert(tones(() => soundMateMove(m.fenAfter, last)) > 0, 'reviewed mate');
    shown([null, { cp: 500 }]);
    assertEqual(tones(() => soundMateMove(m.fenAfter, last)), 0, 'no mate');
    shown([null, null], { fen: m.fenBefore, done: true, depth: 20, lines: [{ score: { mate: 3 }, pv: ['g1f1'] }] });
    assert(tones(() => soundMateMove(m.fenAfter, last)) > 0, 'the engine line played');
    shown([null, null]);
    assertEqual(tones(() => soundMateMove(m.fenAfter, last)), 0, 'not known yet');
    S.live = { fen: m.fenAfter, done: false, depth: 4, lines: [{ score: { mate: 8 }, pv: [] }] };
    assertEqual(tones(() => mateScoreArrived()), 0, 'too shallow');
    S.live = { fen: m.fenAfter, done: true, depth: 20, lines: [{ score: { mate: 2 }, pv: [] }] };
    assert(tones(() => mateScoreArrived()) > 0, 'score arrived');
    assertEqual(tones(() => mateScoreArrived()), 0, 'only once');
  } finally { dropMateSound(); Object.assign(S, saved); }
});
