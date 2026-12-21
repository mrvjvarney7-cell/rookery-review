// gamesView.js - the "recent games" list on the start screen (Chess.com or Lichess).

import { fetchRecentGames } from '../chess/games.js';
import { S } from './state.js';
import { $, esc, toast, errMsg } from './dom.js';

const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();

/** 'win' | 'loss' | 'draw' for `user` in game g, or '' if they didn't play it. */
export function resultFor(g, user) {
  if (g.result === '1/2-1/2') return 'draw';
  const isW = same(g.white, user), isB = same(g.black, user);
  if (!isW && !isB) return '';
  if (g.result === '1-0') return isW ? 'win' : 'loss';
  if (g.result === '0-1') return isB ? 'win' : 'loss';
  return '';
}

/** The board side `user` played in game g ({white, black} names), or null. */
export function sideOf(g, user) {
  if (same(g.black, user)) return 'black';
  return same(g.white, user) ? 'white' : null;
}

function gameItem(g, i, user) {
  const name = (n, elo) => `<span class="gname${same(n, user) ? ' me' : ''}">${esc(n || '?')}</span>${elo ? `<span class="gelo">(${esc(elo)})</span>` : ''}`;
  const resText = g.result === '1/2-1/2' ? '½-½' : esc(g.result || '*');
  return `<button type="button" class="game-item" data-i="${i}">`
    + `<span class="gres ${resultFor(g, user)}">${resText}</span>`
    + `<span class="gplayers"><span class="gline"><span class="pdot w"></span>${name(g.white, g.whiteElo)}</span>`
    + `<span class="gline"><span class="pdot b"></span>${name(g.black, g.blackElo)}</span></span>`
    + `<span class="gmeta"><span>${esc(g.date || '')}</span><span>${esc(g.timeControl || '')}</span></span></button>`;
}

function renderGames() {
  $('gamesList').innerHTML = S.games.length
    ? S.games.map((g, i) => gameItem(g, i, S.loadedUser)).join('')
    : '<div class="games-empty">No recent games found.</div>';
}

let latestRequest = 0;   // only the newest load may fill the list

export async function loadGames(ev) {
  ev?.preventDefault();
  const user = $('userInput').value.trim();
  if (!user) { toast('Enter a username first.', 'info'); $('userInput').focus(); return; }
  const btn = $('loadGamesBtn'), list = $('gamesList');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>';
  list.innerHTML = '<div class="games-empty"><span class="spinner"></span>Loading recent games…</div>';
  const request = ++latestRequest;
  try {
    const games = await fetchRecentGames($('siteSelect').value, user);
    if (request !== latestRequest) return;   // an older reply arriving after a newer request
    S.games = games;
    S.loadedUser = user;
    renderGames();
  } catch (e) {
    if (request !== latestRequest) return;
    list.innerHTML = '';
    toast(errMsg(e));
  } finally {
    if (request !== latestRequest) return;
    btn.disabled = false;
    btn.textContent = 'Load';
  }
}

/** Mark game i as chosen in the list (-1: none). */
export function markPicked(i) {
  for (const el of $('gamesList').querySelectorAll('.game-item')) el.classList.toggle('selected', el.dataset.i === String(i));
}
