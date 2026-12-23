// words.js - small helpers for the English that Rookie and the explanations write.

/** @typedef {'w'|'b'} Color */

export const SIDE = { w: 'White', b: 'Black' };
export const other = (c) => (c === 'w' ? 'b' : 'w');

const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const num = (n) => NUM[n] ?? String(n);
/** A checkmate more moves away than this isn't counted out: nobody pictures "mate in 35". */
export const FAR_MATE = 20;
export const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
export const some = (n, word) => (n === 1 ? `a ${word}` : plural(n, word));
export const points = (n) => `${n} point${n === 1 ? '' : 's'}`;

/** "a, b and c". */
export function joinList(items) {
  const a = items.filter(Boolean);
  if (a.length <= 1) return a[0] || '';
  return `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}

/** "23." before a White move, "23…" before Black's, from the FEN before the move. */
export function moveLabel(fenBefore, color) {
  const n = parseInt(String(fenBefore || '').split(' ')[5], 10) || 1;
  return color === 'w' ? `${n}.` : `${n}…`;
}

/** Move numbers for a line of SAN played from `fen`: [{num: '12.' | '12…' | '', san}].
 *  Black's first move gets "12…"; later Black moves get no number. */
export function numberedLine(fen, sans) {
  const parts = String(fen).split(' ');
  let n = parseInt(parts[5], 10) || 1, c = parts[1] === 'b' ? 'b' : 'w';
  return sans.map((san, k) => {
    const label = c === 'w' ? `${n}.` : k === 0 ? `${n}…` : '';
    if (c === 'b') n++;
    c = other(c);
    return { num: label, san };
  });
}
