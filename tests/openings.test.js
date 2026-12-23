import { test, assert, assertEqual } from './harness.js';
import { bookCheck, bookName, isBook, bookReady } from '../js/review/openings.js';

await bookReady;

const S = (s) => s.split(' ');

test('the book loads, every line replays legally, 1250+ lines', () => {
  const { size, invalid } = bookCheck();
  assertEqual(invalid.length, 0, `invalid lines: ${invalid.join(' | ')}`);
  assert(size >= 1250, `only ${size} lines`);
});

test('bookName of exact sequences', () => {
  assertEqual(bookName(S('e4 e5 Nf3 Nc6 Bb5')), 'Ruy Lopez');
  assertEqual(bookName(S('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6')), 'Sicilian Defense: Najdorf Variation');
  assertEqual(bookName(S('d4 Nf6 c4 e6 Nc3 Bb4')), 'Nimzo-Indian Defense');
  assertEqual(bookName(S('e4 e5 Nf3 Nc6 Bc4 Bc5')), 'Italian Game: Giuoco Piano');
  assertEqual(bookName(S('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5')), 'Ruy Lopez: Marshall Attack');
  assertEqual(bookName(S('e4 h5')), null);
});

test('isBook: prefixes are in theory, deviations are not', () => {
  assert(isBook([]), 'empty');
  assert(isBook(S('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3')), 'Closed Ruy');
  assert(isBook(S('e4 c6 d4 d5')), 'Caro-Kann');
  assert(!isBook(S('e4 e5 Nf3 Nc6 Bb5 h5')), 'h5 deviation');
  assert(!isBook(S('a4 h5 h4 a5')), 'nonsense');
});

test('transpositions are recognised by position key', () => {
  // 1.Nf3 Nf6 2.c4 e6 3.d4 d5 4.Nc3 = QGD (1.d4 d5 2.c4 e6 3.Nc3 Nf6 4.Nf3)
  const seq = S('Nf3 Nf6 c4 e6 d4 d5 Nc3');
  for (let i = 1; i <= seq.length; i++) assert(isBook(seq.slice(0, i)), `prefix ${i} in book`);
  const name = bookName(seq);
  assert(name && name.startsWith("Queen's Gambit Declined"), `got ${name}`);
  // 1.e4 e6 2.d4 d5 via 1.d4 e6 2.e4 d5
  assertEqual(bookName(S('d4 e6 e4 d5')), 'French Defense');
});
