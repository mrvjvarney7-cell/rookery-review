import { test, assert, assertEqual } from './harness.js';
import { Board, STARTPOS } from '../js/chess/chess.js';
import { BoardView } from '../js/look/board.js';

/** A board on the page with `fen` set up; `keys` sends key presses to it. */
function makeBoard(fen) {
  const el = document.body.appendChild(document.createElement('div'));
  const moves = [];
  const view = new BoardView(el, { onMove: (m) => moves.push(m.uci) });
  view.setPosition(fen);
  view.setLegal(new Board(fen).legalMoves());
  view.keys = true;                          // as after tabbing to it
  const keys = (...ks) => ks.forEach((key) => (document.activeElement?.closest?.('.promo-col') ?? el)
    .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
  return { el, view, moves, keys, said: () => view.spoken.textContent, done: () => el.remove() };
}

test('board: a move with the keyboard', () => {
  const b = makeBoard(STARTPOS);
  b.keys('Enter');
  assert(/Picked up e2, white pawn. 2 squares/.test(b.said()), b.said());
  b.keys('ArrowUp');
  assertEqual(b.said(), 'e3, empty, can move here');
  b.keys('ArrowUp', 'Enter');
  assertEqual(b.moves.join(), 'e2e4');
  assertEqual(b.said(), 'white pawn to e4');
  b.done();
});

test('board: keyboard picking, letting go and the flipped board', () => {
  const b = makeBoard(STARTPOS);
  b.keys('Enter', 'Escape');
  assertEqual(b.view.selected, null);
  b.keys('ArrowUp', 'Enter');
  assertEqual(b.said(), "e3, empty, can't move");
  b.view.setOrientation('black');
  b.keys('ArrowUp', 'ArrowRight');
  assertEqual(b.view.keySq, 'd2');
  b.keys(...Array(9).fill('ArrowUp'));
  assertEqual(b.view.keySq, 'd1', 'stops at the edge');
  assertEqual(b.moves.length, 0);
  b.done();
});

test('board: promotion with the keyboard', () => {
  const b = makeBoard('8/P6k/8/8/8/8/6K1/8 w - - 0 1');
  b.view.keySq = 'a7';
  b.keys('Enter', 'ArrowUp', 'Enter');
  const options = [...b.el.querySelectorAll('.promo-opt')];
  assertEqual(options.map((o) => o.getAttribute('aria-label')).join(), 'Promote to queen,Promote to knight,Promote to rook,Promote to bishop');
  options[2].click();
  assertEqual(b.moves.join(), 'a7a8r');
  b.done();
});
