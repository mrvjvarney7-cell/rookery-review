// boardPanel.js - what surrounds the board: the player bars, the arrows and the eval bar.

import { Board, PIECE_NAME } from '../chess/chess.js';
import { joinList } from '../chess/words.js';
import { clocksOf, clockText } from '../chess/clocks.js';
import { winPct, formatScore, formatBarScore } from '../engine/score.js';
import { NO_BETTER_MOVE } from '../review/classes.js';
import { uiIcon } from '../look/icons.js';
import { pieceUrl } from '../look/pieces.js';
import { getSetting } from '../look/settings.js';
import { S, stage } from './state.js';
import { currentFen, cursorPly, isExploring, scoreAt, terminalAt, playerInfo, takenBy } from './position.js';
import { retryInProgress } from './retry.js';
import { $, esc, toast } from './dom.js';

const BEST_ARROW = { color: '#4fc98a', opacity: 0.8 };
const HOVER_ARROW = { color: '#4f9fdc', opacity: 0.75 };
const uciArrow = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

/** Headers of the game being reviewed, or of the pasted PGN before a review. */
export const shownHeaders = () => (S.game || S.preview)?.headers || {};

/** The pieces a side has taken, in the chosen piece set; pieces of a kind overlap. */
function takenHtml(color) {
  const taken = takenBy(color, currentFen(S), S.game?.startFen);
  if (!taken) return '';
  const theirs = color === 'w' ? 'b' : 'w', kinds = [...new Set(taken)];
  const count = (t) => taken.split(t).length - 1;
  const said = joinList(kinds.map((t) => `${count(t)} ${PIECE_NAME[t]}${count(t) > 1 ? 's' : ''}`));
  return `<span class="ptaken ${theirs}" role="img" aria-label="Taken: ${said}" title="Taken: ${said}">${kinds.map((t) =>
    `<span>${`<img src="${pieceUrl(theirs + t, getSetting('set'))}" alt="">`.repeat(count(t))}</span>`).join('')}</span>`;
}

/** A side's clock at the shown move; in a side line, where the game was left. */
function clockHtml(color) {
  const clocks = clocksOf(S.game), left = clocks?.after[cursorPly(S)]?.[color];
  if (left == null) return '';
  const low = left <= clocks.low;
  return `<span class="pclock ${color}${low ? ' low' : ''}" title="Time left${low ? ': running low' : ''}">${uiIcon('clock', 13)}<span class="sr-only">Time left: </span>${clockText(left)}</span>`;
}

export function renderPlayers() {
  const diff = new Board(currentFen(S)).material('w');
  const bar = (color) => {
    const { name, elo } = playerInfo(shownHeaders(), color);
    const mat = color === 'w' ? diff : -diff;
    const acc = S.review?.players[color].accuracy;
    return `<span class="pavatar ${color}">${color === 'w' ? '♔' : '♚'}</span><span class="pname">${esc(name)}</span>`
      + (elo ? `<span class="pelo">(${esc(elo)})</span>` : '')
      + takenHtml(color)
      + (mat > 0 ? `<span class="pmat">+${mat}</span>` : '')
      + '<span class="spacer"></span>'
      + clockHtml(color)
      + (typeof acc === 'number' ? `<span class="pacc ${color}" title="Accuracy">${acc.toFixed(1)}</span>` : '');
  };
  const top = S.orientation === 'white' ? 'b' : 'w';
  $('playerTop').innerHTML = bar(top);
  $('playerBottom').innerHTML = bar(top === 'w' ? 'b' : 'w')
    + `<button type="button" class="board-flip" data-clear title="Clear the drawings" aria-label="Clear drawings">${uiIcon('close')}<span>Clear</span></button>`
    + `<button type="button" class="board-flip" data-draw title="Draw arrows and highlight squares (D). The right mouse button does this any time." aria-label="Draw on the board">${uiIcon('pencil')}<span>Draw</span></button>`
    + `<button type="button" class="board-flip" data-flip title="Flip board (F)" aria-label="Flip board">${uiIcon('flip')}<span>Flip</span></button>`;
  renderDrawButtons();
}

/** The Draw button pressed in draw mode, and Clear only when there is something to clear. */
export function renderDrawButtons() {
  const bar = $('playerBottom');
  const draw = bar.querySelector('[data-draw]'), clear = bar.querySelector('[data-clear]');
  if (!draw) return;
  draw.setAttribute('aria-pressed', String(stage.board.drawing));
  if (document.activeElement === clear && !stage.board.hasDrawings) draw.focus();
  clear.hidden = !stage.board.hasDrawings;
}

let explained = false;

export function toggleDrawing() {
  const { board } = stage;
  board.setDrawing(!board.drawing);
  renderDrawButtons();
  if (board.drawing && !explained) {
    explained = true;
    toast('Drag across the board to draw an arrow. Tap a square to highlight it. Press Draw again to go back to moving pieces.', 'info');
  }
}

/** The best-move arrow (the engine's move in a side line, the better move after a game move)
 *  and the arrow of the engine line under the mouse. None while a retry is being solved. */
export function renderArrows() {
  if (S.show) { stage.board.setArrows(S.show.arrows); return; }
  const arrows = [];
  if (retryInProgress()) { stage.board.setArrows(arrows); return; }
  if (S.showBest) {
    if (isExploring(S)) {
      const l = S.live?.fen === currentFen(S) ? S.live.lines[0] : null;
      if (l?.pv?.[0]) arrows.push({ ...uciArrow(l.pv[0]), ...BEST_ARROW });
    } else if (S.review && S.ply > 0) {
      const rm = S.review.moves[S.ply - 1];
      if (rm.bestUci && rm.bestUci !== rm.uci && !NO_BETTER_MOVE.has(rm.classification)) arrows.push({ ...uciArrow(rm.bestUci), ...BEST_ARROW });
    }
  }
  if (S.hoverArrow) arrows.push({ ...S.hoverArrow, ...HOVER_ARROW });
  stage.board.setArrows(arrows);
}

/** Arrow for engine line `idx` of the live analysis, or null. */
export function lineArrow(idx) {
  const l = S.live?.fen === currentFen(S) ? S.live.lines[idx] : null;
  return l?.pv?.[0] ? uciArrow(l.pv[0]) : null;
}

/** The score the eval bar shows: the review's, a finished game's result, the live engine's
 *  (in a RookieTV show, the script's), or (while the engine is still starting) the last one shown. */
function barScore() {
  const fen = currentFen(S);
  if (!S.game) return { cp: 0 };
  return (!isExploring(S) && scoreAt(S, S.ply))
    || S.show?.score
    || terminalAt(fen)
    || (S.live?.fen === fen && S.live.lines[0]?.score)
    || S.barScore
    || { cp: 0 };
}

export function renderEvalBar() {
  const score = barScore();
  S.barScore = score;
  const w = winPct(score);
  const bar = $('evalBar');
  bar.classList.toggle('flipped', S.orientation === 'black');
  $('evalFill').style.height = `${w}%`;
  const text = $('evalText');
  text.textContent = formatBarScore(score);
  text.classList.toggle('on-white', w >= 50);
  text.classList.toggle('on-black', w < 50);
  bar.title = `Evaluation ${formatScore(score)}`;
  bar.setAttribute('aria-label', bar.title);
}
