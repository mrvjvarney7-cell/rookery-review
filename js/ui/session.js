// session.js - the game on the start screen, kept for this tab only (sessionStorage), so a
// refresh or a look at another page doesn't lose it. The browser forgets it with the tab.
//
//   keepSession({ pgn, user, site, depth });  getSession() -> what has been kept, or {}

export const SESSION_KEY = 'rookery-review-game';     // named in privacy.html

export function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || '{}') || {}; } catch { return {}; }
}

export function keepSession(patch) {
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...getSession(), ...patch })); } catch { /* storage is blocked or full */ }
}
