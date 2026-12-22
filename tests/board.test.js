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

/** Press, move and let go on squares (null = off the board), White at the bottom. */
function drag(b, from, to, opts = {}) {
  const r = b.el.getBoundingClientRect();
  const at = (sq) => (sq ? { clientX: r.left + ('abcdefgh'.indexOf(sq[0]) + 0.5) * r.width / 8, clientY: r.top + (8.5 - sq[1]) * r.height / 8 }
    : { clientX: r.left - 50, clientY: r.top - 50 });
  const send = (type, sq) => b.el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, ...at(sq), ...opts }));
  send('pointerdown', from); send('pointermove', to); send('pointerup', to);
}
const drawn = (b) => b.view.drawings.map((d) => d.from + d.to).join();

function drawBoard() {
  const b = makeBoard(STARTPOS);
  b.el.style.cssText = 'position:fixed;left:100px;top:100px;width:320px;height:320px';
  return b;
}

test('board: the right button draws arrows and highlights, and a second time removes them', () => {
  const b = drawBoard(), right = { button: 2 };
  drag(b, 'e2', 'e4', right); drag(b, 'd5', 'd5', right); drag(b, 'g1', null, right);
  assertEqual(drawn(b), 'e2e4,d5d5', 'off the board cancels');
  assertEqual(b.el.querySelectorAll('.board-arrows polygon').length, 1);
  assertEqual(b.el.querySelectorAll('.paint').length, 1);
  drag(b, 'e2', 'e4', { button: 2, shiftKey: true });
  assertEqual(drawn(b), 'd5d5,e2e4', 'another colour recolours it');
  drag(b, 'd5', 'd5', right);
  assertEqual(drawn(b), 'e2e4');
  assertEqual(b.moves.length, 0);
  b.done();
});

test('board: drawings go with a left click or a new position, not when the same one is redrawn', () => {
  const b = drawBoard();
  drag(b, 'e2', 'e4', { button: 2 });
  b.view.setPosition(STARTPOS);
  b.view.setOrientation('black');
  assertEqual(drawn(b), 'e2e4');
  b.view.setPosition('8/P6k/8/8/8/8/6K1/8 w - - 0 1');
  assertEqual(drawn(b), '');
  b.view.setPosition(STARTPOS); b.view.setOrientation('white');
  drag(b, 'e2', 'e4', { button: 2 });
  drag(b, 'e5', 'e5', { button: 0 });
  assertEqual(drawn(b), '');
  b.done();
});

test('board: draw mode draws with the left button and the keyboard, then moves work again', () => {
  const b = drawBoard();
  b.view.setDrawing(true);
  drag(b, 'e2', 'e4', { button: 0 });
  assertEqual(drawn(b), 'e2e4');
  assertEqual(b.moves.length, 0);
  b.view.keys = true;
  b.keys('Enter', 'ArrowUp', 'Enter');
  assertEqual(b.said(), 'Arrow from e2 to e3 added');
  b.keys('Enter', 'Enter');
  assertEqual(drawn(b), 'e2e4,e2e3,e3e3');
  b.keys('Escape');
  assertEqual(drawn(b), '');
  b.view.setDrawing(false);
  drag(b, 'e2', 'e4', { button: 0 });
  assertEqual(b.moves.join(), 'e2e4');
  b.done();
});
