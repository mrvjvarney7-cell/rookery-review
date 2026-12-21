import { test, assert, assertEqual } from './harness.js';
import { STARTPOS } from '../js/chess.js';
import { explainPosition, describeLine, verdictOf, joinList } from '../js/explain.js';

const all = (ex) => [...ex.pro, ...ex.con];
const find = (ex, re) => all(ex).find((r) => re.test(r.text));

// Rook + bishop + 3 pawns v two bishops + 5 pawns, Black to move (Stockfish: Black better).
const EXCHANGE = '8/5pkp/8/4bp2/p1p5/B2b3P/PP3K2/2R5 b - - 0 30';

test('explain: exchange v two pawns, weak pawns, tied defenders', () => {
  const ex = explainPosition(EXCHANGE, { score: { cp: -150 }, pv: [] });
  assertEqual(ex.side, 'b');
  assertEqual(ex.verdict.text, 'Black is clearly better');
  const exch = find(ex, /exchange up/);
  assert(exch && exch.side === 'w', 'exchange credited to White');
  assert(/11 v 11/.test(exch.text), 'points shown');
  assert(find(ex, /two pawns for the exchange/).side === 'b', 'pawns credited to Black');
  const weak = find(ex, /Black's pawns are weak/);
  assert(weak && weak.side === 'w' && /a4, c4, f5, f7 and h7/.test(weak.text) && /f-pawns are doubled/.test(weak.text), 'weak pawns');
  const b2 = find(ex, /pawn on b2/);
  assert(b2 && b2.side === 'b' && /bishop on a3 is tied/.test(b2.text), 'a3 bishop tied to b2');
  assert(find(ex, /bishop on d3 is tied/), 'd3 bishop tied to c4');
  assert(find(ex, /passed pawn on f5/).side === 'b', 'passed f-pawn');
  assert(find(ex, /bishop pair/).side === 'b', 'bishop pair');
  assert(find(ex, /rook is usually stronger than a bishop/).side === 'w', 'endgame rule');
  assert(/^White has the exchange \(a rook for a bishop\), but material is level/.test(ex.summary), ex.summary);
  assert(ex.endgame, 'endgame detected');
  const marked = b2.squares.map((s) => 'abcdefgh'[s & 7] + ((s >> 3) + 1)).sort();
  assertEqual(marked.join(' '), 'a3 b2 e5');
});

test('explain: main line that wins material', () => {
  const fen = '4k3/8/8/8/8/8/3r4/3QK3 w - - 0 1';
  const plan = describeLine(fen, { score: { cp: 800 }, pv: ['d1d2'] });
  assertEqual(plan.side, 'w');
  assertEqual(plan.delta, 5);
  assert(/White comes out 5 points ahead/.test(plan.text) && /the rook on d2/.test(plan.text), plan.text);
  const ex = explainPosition(fen, { score: { cp: 800 }, pv: ['d1d2'] });
  assert(/what Stockfish's main line wins/.test(ex.summary), ex.summary);
  assert(!all(ex).some((r) => /main line/.test(r.text)), 'plan not repeated in the lists');
});

test('explain: forced mate and promotion lines', () => {
  const mate = describeLine('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', { score: { mate: 1 }, pv: ['a1a8'] });
  assertEqual(mate.text, 'White has a forced mate in 1.');
  const promo = describeLine('8/1P6/8/8/8/8/k7/4K3 w - - 0 1', { score: { cp: 900 }, pv: ['b7b8q'] });
  assert(/White comes out 8 points ahead within one move, queening the b-pawn\./.test(promo.text), promo.text);
  const under = describeLine('8/1P6/8/8/8/8/k7/4K3 w - - 0 1', { score: { cp: 300 }, pv: ['b7b8n'] });
  assert(/promoting the b-pawn/.test(under.text), under.text);
});

test('explain: loose piece and advanced passed pawn', () => {
  const ex = explainPosition('4k3/8/8/1b6/8/3N4/8/4K3 b - - 0 1', { score: { cp: -300 }, pv: [] });
  const r = find(ex, /can win the knight on d3/);
  assert(r && r.side === 'b' && /nothing defends it/.test(r.text), 'hanging knight');
  const pp = explainPosition('8/1P6/8/8/8/8/k7/4K3 w - - 0 1', null);
  const p = find(pp, /passed pawn on b7/);
  assert(p && p.side === 'w' && /one square from queening/.test(p.text), 'advanced passer');
  assertEqual(pp.side, 'w');
});

test('explain: start position, verdicts, bad input', () => {
  const ex = explainPosition(STARTPOS, { score: { cp: 20 }, pv: ['e2e4'] });
  assertEqual(ex.side, null);
  assertEqual(ex.verdict.text, 'The position is about equal');
  assert(ex.facts.includes('Material is level.'), 'level material');
  assertEqual(verdictOf({ cp: 60 }).text, 'White is slightly better');
  assertEqual(verdictOf({ cp: -250 }).text, 'Black is winning');
  assertEqual(verdictOf({ mate: -3 }).text, 'Black is winning: mate in 3');
  assertEqual(verdictOf(null).side, null);
  assertEqual(explainPosition('not a fen', null), null);
  assertEqual(joinList(['a', 'b', 'c']), 'a, b and c');
});
