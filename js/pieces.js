// pieces.js - piece sets (SVG files in pieces/<set>/<code>.svg), chosen under Themes.
//
//   pieceUrl('wN')        -> 'pieces/cburnett/wN.svg' for the current set
//   pieceUrl('wN', set)   -> that set's file
//   setPieceSet('merida')
//
// The sets are open-licensed artwork from the Lichess project (github.com/lichess-org/lila,
// public/piece). Authors and licences are listed here and on credits.html.

export const PIECE_SETS = {
  // Traditional
  cburnett:   { name: 'Cburnett',   group: 'traditional', author: 'Colin M.L. Burnett', license: 'GPLv2+' },
  merida:     { name: 'Merida',     group: 'traditional', author: 'Armando Hernandez Marroquin', license: 'GPLv2+' },
  maestro:    { name: 'Maestro',    group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  staunty:    { name: 'Staunty',    group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  tatiana:    { name: 'Tatiana',    group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  california: { name: 'California', group: 'traditional', author: 'Jerry S.', license: 'CC BY-NC-SA 4.0' },
  cardinal:   { name: 'Cardinal',   group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  chessnut:   { name: 'Chessnut',   group: 'traditional', author: 'Alexis Luengas', license: 'Apache 2.0' },
  gioco:      { name: 'Gioco',      group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  dubrovny:   { name: 'Dubrovny',   group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  fresca:     { name: 'Fresca',     group: 'traditional', author: 'sadsnake1', license: 'CC BY-NC-SA 4.0' },
  mpchess:    { name: 'MPChess',    group: 'traditional', author: 'Maxime Chupin', license: 'GPLv3+' },
  // Other styles
  fantasy:    { name: 'Fantasy',    group: 'other', author: 'Maurizio Monge', license: 'MIT' },
  spatial:    { name: 'Spatial',    group: 'other', author: 'Maurizio Monge', license: 'MIT' },
  celtic:     { name: 'Celtic',     group: 'other', author: 'Maurizio Monge', license: 'MIT' },
  shapes:     { name: 'Shapes',     group: 'other', author: 'flugsio', license: 'CC BY-SA 4.0' },
  pixel:      { name: 'Pixel',      group: 'other', author: 'therealqtpi', license: 'AGPLv3+' },
  letter:     { name: 'Letter',     group: 'other', author: 'usolando', license: 'AGPLv3+' },
  rhosgfx:    { name: 'RhosGFX',    group: 'other', author: 'RhosGFX', license: 'CC0 1.0' },
  papercut:   { name: 'Papercut',   group: 'other', author: 'Nikolay Anzarov', license: 'CC BY 4.0' },
  firi:       { name: 'Firi',       group: 'other', author: 'James Faure', license: 'CC BY 4.0' },
};

export const DEFAULT_SET = 'cburnett';
let SET = DEFAULT_SET;

export function setPieceSet(key) { SET = PIECE_SETS[key] ? key : DEFAULT_SET; }
export function currentPieceSet() { return SET; }

export function pieceUrl(code, set = SET) {
  return `pieces/${PIECE_SETS[set] ? set : DEFAULT_SET}/${code[0]}${code[1].toUpperCase()}.svg`;
}

export const PIECE_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

// Warm the browser cache for a set so its pieces don't pop in one by one.
export function preloadSet(set = SET) {
  for (const c of PIECE_CODES) { const i = new Image(); i.src = pieceUrl(c, set); }
}
