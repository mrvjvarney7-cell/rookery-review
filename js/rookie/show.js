// show.js - writes the script of RookieTV: Rookie talking a reviewed game through from start to
// finish. Pure functions over a finished review (analysis.js) and game (pgn.js); no DOM. The
// player is ui/tv.js, Rookie's lines are in phrases.js, what she says about moves in why.js.
//
//   buildShow(review, game, {w, b}, {book}) -> {title, beats, chapters: [{title, beat}]}
//     book  a Phrasebook; pass the same one again to hear different lines
//
// A beat is one thing Rookie says while something happens on the board:
//   at      game ply on the board when it starts
//   plies   game moves played while Rookie talks (0 = none)
//   text    sentences, spoken and shown one after another. The words of each move played in
//           the beat (or of its `line`) start with MOVE, so the board can keep time with them
//   line    {sans, score}: moves tried from `at` that were not played in the game, or absent
//   arrows, marks   shown on the board during the beat
//   mood    a reaction class for Rookie, or absent (played moves react by themselves)
//   wait    ms of silence after the text, for the viewer to think

import { Board, gamePhase } from '../chess/chess.js';
import { RETRY_CLASSES } from '../review/classes.js';
import { pliesToMate, povWin } from '../engine/score.js';
import { SIDE, other, joinList, FAR_MATE } from '../chess/words.js';
import { clocksOf, longThinks, timeWords, wholeTime } from '../chess/clocks.js';
import { moveLoss, rookieNotes } from './rookie.js';
import { explainPosition } from './explain.js';
import { MOVE, spoken, sayNames, isTopEngine, isRookery } from './spoken.js';
import { moveIdea, whyBad, features, resignReason, brief } from './why.js';
import { Phrasebook } from './phrases.js';
import { openingIdea, sidelines } from './openingTalk.js';
import { storyOf, nextRemark } from './story.js';

export { MOVE, spoken, sayNames, isTopEngine, isRookery };

const GROUP = 6;            // most quiet moves between two looks at the position
const THINK = 4000;
const MAX_WHATIFS = 10;     // errors that get "what should have been played"
const MAX_PUZZLES = 4;      // moments where the viewer is asked to find the move
const MAX_PLANS = 3;        // stops to talk about both sides' plans...
const MAX_SAME_KIND = 2;
const OPENING_FROM = 12, OPENING_UNTIL = 24;   // half-moves between which she comes back to the opening
const MAX_CALLBACKS = 2;    // times she points at a move she showed before
const CALLBACK = [4, 24];   // ...this many half-moves later
const MAX_HASTE = 2;        // errors blamed on the clock, or on the lack of thinking
const PLANS_EVERY = 18;     // ...one per this many plies at most

const cap = (s) => s.replace(/^(◆?)(.)/u, (_, mark, c) => mark + c.toUpperCase());

/** As spoken(), for a move the board makes as it is said. */
const made = (san) => MOVE + spoken(san);

/** "Anna plays knight f3", "Anna takes f7 with the knight, check", "Anna castles kingside". */
function does(who, san) {
  if (/^[O0]-/.test(san)) return `${who} ${made(san)}`;
  const [, piece, to, rest] = /^(\w+) takes (\w\d)(.*)$/.exec(spoken(san)) || [];
  return piece ? `${who} ${MOVE}takes ${to} with the ${piece}${rest}` : `${who} plays ${made(san)}`;
}

/** The same for moves in a list: "castling kingside", "knight f3". */
const inList = (san) => made(san).replace('castles', 'castling');

/** An opening's name in a sentence: "the Ruy Lopez, Exchange Variation". */
function theOpening(name) {
  const said = name.replace(/: /g, ', ');
  return /^\S+['’]s /.test(said) && !/^(King|Queen|Bishop)'s /.test(said) ? said : `the ${said}`;
}

/** How things stand with White's win% `w`: {side, level 0 (equal) | 1 (better) | 2 (winning)}. */
function standing(w) {
  const side = w >= 50 ? 'w' : 'b', p = povWin(w, side);
  return p >= 90 ? { side, level: 2 } : p >= 65 ? { side, level: 1 } : { side: null, level: 0 };
}

const queensOn = (fen) => /q/.test(fen.split(' ')[0]) && /Q/.test(fen.split(' ')[0]);
const QUIET = new Set(['best', 'excellent', 'good', 'forced', 'book']);
/** A trade or a forcing sequence is going on around this move. */
const isBusy = (m) => /[x+#=]/.test(m.san);
const isQuiet = (m) => QUIET.has(m.classification) && !m.san.endsWith('#');

/** SAN moves from `fen` as UCI, as far as they are legal. */
function toUci(fen, sans) {
  const b = new Board(fen), out = [];
  for (const san of sans) {
    const m = b.move(san);
    if (!m) break;
    out.push(m.uci);
  }
  return out;
}

class Script {
  constructor(review, game, names, { book = new Phrasebook() } = {}) {
    Object.assign(this, { review, game, book, names: sayNames(names, game.headers) });
    this.N = game.moves.length;
    this.strong = { w: isTopEngine(names.w, game.headers.WhiteElo), b: isTopEngine(names.b, game.headers.BlackElo) };
    this.won = this.winner();
    const ours = { w: isRookery(names.w), b: isRookery(names.b) }, lost = this.won && other(this.won);
    this.own = lost && ours[lost] && !ours[this.won] ? lost : null;      // the side Rookery lost with
    this.ownErrors = 0;
    this.story = storyOf(review, game, this.won);
    this.clocks = clocksOf(game);
    this.thinks = longThinks(this.clocks);    // plies of the moves that took longest
    this.warned = new Set();                  // the sides whose time trouble has been mentioned
    this.haste = 0;
    this.shown = [];                          // moves shown on the board that weren't played: {uci, ply}
    this.callbacks = 0;
    this.remarks = [];                        // what has been said of the story
    this.runs = 0;                            // quiet stretches so far
    this.beats = [];
    this.chapters = [];
    this.said = { side: null, level: 0 };     // the standing Rookie last told the viewer
    this.asked = false;                       // "does Black see it?" is waiting for its answer
    this.kinds = new Map();                   // how often each kind of remark was made, and the last one
    this.seen = new Set();                    // what has been pointed out about the position
    this.ideas = [];                          // what the last few moves were said to do
    this.after = null;                        // a reason kept back until a puzzle is solved
    this.checks = { w: 0, b: 0 };             // checks given in a row
    const byLoss = review.moves.filter((m) => RETRY_CLASSES.has(m.classification) && m.classification !== 'inaccuracy' && m.bestPvSan.length)
      .sort((a, b) => moveLoss(b) - moveLoss(a));
    this.whatIfs = new Set(byLoss.slice(0, MAX_WHATIFS).map((m) => m.ply));
    const finds = (cls) => review.moves.filter((m) => m.classification === cls).map((m) => m.ply);
    this.puzzles = new Set([...finds('brilliant'), ...finds('great')].slice(0, MAX_PUZZLES));
  }

  /** One of Rookie's lines about player `c` (or nobody in particular). */
  pick(key, c = null, vars = {}) {
    return this.book.pick(key, { ...(c && { X: this.who(c), Y: this.who(other(c)) }), ...vars });
  }

  /** Who won: by the result, or by checkmate on the board; null for a draw or an unfinished game. */
  winner() {
    const { result, moves } = this.game;
    return { '1-0': 'w', '0-1': 'b' }[result] ?? (moves[this.N - 1].san.endsWith('#') ? moves[this.N - 1].color : null);
  }

  /** The same about an error `m`. A top engine's odd move gets a humble line, unless it walks into a mate. */
  react(key, m, vars) {
    return this.pick(this.doubts(m) ? `${key}Strong` : key, m.color, vars);
  }

  /** Her reaction to a big error. When Rookery loses, its errors are a family matter, every other time. */
  gasp(m) {
    const family = m.color === this.own && this.ownErrors++ % 2 === 0;
    return family ? this.pick('ownError', m.color) : this.react(m.classification, m);
  }

  // ---------------------------------------------------------------- the clocks
  /** Before a move with a story of its own: how long it took, if that was long. */
  thinkBefore(m) {
    if (!this.thinks.includes(m.ply)) return;
    this.beat(m.ply - 1, [this.pick('thinkBefore', m.color, { t: wholeTime(this.clocks.spent[m.ply - 1]) })], { mood: 'great' });
  }

  /** After a quiet move: how long it took if that was long, or that a side is short of time. */
  timeRemark(m) {
    if (!this.clocks || this.asked || this.after) return null;
    const left = this.clocks.after[m.ply][m.color], quiet = isQuiet(m) && !['great', 'brilliant'].includes(m.classification);
    if (left != null && left <= this.clocks.low && !this.warned.has(m.color)) {
      this.warned.add(m.color);
      return this.pick('lowTime', m.color, { t: timeWords(left) });
    }
    if (!quiet || this.told === m.ply || !this.thinks.includes(m.ply)) return null;
    return this.pick('longThink', m.color, { t: wholeTime(this.clocks.spent[m.ply - 1]) });
  }

  /** What the clock has to do with the error `m`: a long think, a rush, time trouble, or ''. */
  timeExcuse(m) {
    const took = this.clocks?.spent[m.ply - 1];
    if (took == null || this.doubts(m)) return '';
    if (this.thinks.includes(m.ply)) return this.pick('allThat', m.color);
    if (took > 2 || this.haste >= MAX_HASTE) return '';
    const left = this.clocks.after[m.ply][m.color], tight = left <= this.clocks.low;
    if (!tight && left < 60) return '';                      // everybody plays fast by now
    this.haste++;
    return this.pick(tight ? 'noTime' : 'tooFast', m.color, { t: timeWords(took) });
  }

  /** Whether Rookie should doubt her own judgement of the error `m`. */
  doubts(m) { return this.strong[m.color] && !/mate in/.test(m.facts?.why ?? ''); }

  chance(p) { return this.book.random() < p; }

  beat(at, text, extra = {}) {
    const said = text.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!said.length) return;
    this.beats.push({ at, plies: 0, text: said, arrows: [], marks: [], ...extra });
    if (extra.line?.score) toUci(this.game.moves[at]?.fenBefore ?? this.game.moves[at - 1].fenAfter, extra.line.sans).forEach((uci, k) => this.shown.push({ uci, ply: at + k + 1, from: at }));
  }

  /** A chapter starting at the next beat. */
  chapter(title) {
    const last = this.chapters[this.chapters.length - 1];
    if (last?.beat === this.beats.length) last.title = title;
    else this.chapters.push({ title, beat: this.beats.length });
  }

  who(c) { return this.names[c]; }

  /** Text about White and Black (explain.js, comments.js), with the players' names. */
  named(text) { return text.replace(/\b(White|Black)\b/g, (s) => this.who(s === 'White' ? 'w' : 'b')); }

  // ---------------------------------------------------------------- opening and closing words
  intro() {
    const { headers } = this.game, n = this.names;
    const known = (h) => (h && !/^[?.\s-]*$/.test(h) ? h : '');
    const year = /^\d{4}/.exec(known(headers.Date) || '')?.[0];
    const opening = (this.review.opening || '').split(':')[0], from = year ? `, from ${year}` : '';
    const sides = n.w !== 'White' && n.b !== 'Black' ? `Today it's ${n.w} with the white pieces against ${n.b} with the black pieces${from}.`
      : n.w !== 'White' ? `${n.w} has the white pieces today${from}.` : n.b !== 'Black' ? `${n.b} has the black pieces today${from}.`
        : opening ? `Today's game is ${/^\S+['’]s /.test(opening) && !/^(King|Queen|Bishop)'s /.test(opening) ? '' : 'a '}${opening}${from}.`.replace(/ a ([AEIOU])/, ' an $1') : '';
    const event = known(headers.Event);
    this.chapter('Intro');
    this.beat(0, [
      this.pick('hello'),
      sides,
      event && !/casual|rated|live chess|game/i.test(event) ? `The event: ${event}.` : '',
      this.teaser(),
    ], { mood: 'great' });
    if (this.own) this.beat(0, [this.pick('ownIntro', this.own)], { mood: 'mistake' });
    const { w, b } = this.strong;
    if (w || b) this.beat(0, [this.pick(w && b ? 'strongBoth' : 'strongOne', w ? 'w' : 'b')]);
  }

  teaser() {
    const { hook } = this.story;
    if (hook) return this.pick(hook.key, null, hook.vars);
    const c = (cls) => this.review.moves.filter((m) => m.classification === cls).length;
    const n = c('blunder');
    if (this.review.moves.some((m) => m.classification === 'blunder' && this.doubts(m)) && !c('brilliant')) return '';
    return c('brilliant') ? this.pick('teaseStunner') : n >= 2 ? this.pick('teaseBlunders', null, { n })
      : this.pick(n ? 'teaseBlunder' : 'teaseClean');
  }

  outro() {
    const { review, game, N } = this;
    const end = new Board(game.moves[N - 1].fenAfter).outcome();
    const win = this.won;
    const how = String(game.headers.Termination || '');
    let result;
    if (end?.reason === 'checkmate') result = '';
    else if (end) result = `And that's a draw: ${end.reason}.`;
    else if (game.result === '1/2-1/2') result = 'And here they shake wings. It\'s a draw.';
    else if (win) {
      const L = this.who(other(win)), X = this.who(win), p = povWin(review.graph[N], win);
      const mate = pliesToMate(review.scores[N], other(game.moves[N - 1].color));
      if (/time|forfeit/i.test(how)) result = `And ${L}'s clock runs out! ${X} wins on time${p < 50 ? ', which is cruel, because the position says otherwise' : ''}.`;
      else if (/abandon|disconnect|adjudicat|illegal|rules/i.test(how) || p < 80) result = `And that's where it ends. ${X} wins${p < 50 ? ', which is wild, because the position says otherwise' : ''}.`;
      else result = this.pick('resigns', other(win), { n: this.named(resignReason(game.moves[N - 1].fenAfter, other(win), mate, review.finalPvSan)) });
    } else result = 'And that\'s as far as the moves go.';

    const { w, b } = review.players;
    const acc = (p) => Math.round(p.accuracy);
    const { moments, tips: all } = rookieNotes(review, game, this.names);
    const tips = all.filter((t) => !['w', 'b'].some((c) => this.strong[c] && t.includes(this.who(c))));     // no advice for a top engine
    const shine = moments.find((m) => m.kind === 'shine');
    this.chapter('Rookie\'s verdict');
    this.beat(N, [
      result,
      N > 1 ? `${this.pick('accuracy')} ${this.who('w')}: ${acc(w)} percent. ${this.who('b')}: ${acc(b)} percent.${this.strong.w || this.strong.b ? ' By my count, anyway.' : ''}` : '',
      this.longest(),
    ], { mood: this.own ? 'mistake' : win ? 'brilliant' : 'great' });
    const skill = this.skill();
    if (skill) this.beat(N, [this.pick('masterclass', win, { n: skill })], { mood: 'great' });
    if (this.own) this.beat(N, [this.threwAway() ? this.pick('ownSlip', this.own) : '', this.pick('ownEnd', this.own)], { mood: 'mistake' });
    if (shine) {
      const m = review.moves[shine.ply - 1];
      this.beat(shine.ply, [`${this.pick('favourite')} ${cap(brief(m.san))}, by ${this.who(m.color)}.`, this.pick('wall')],
        { arrows: [this.arrow(m.uci, 'good')], mood: 'great' });
    }
    this.beat(N, [
      ...(this.strong.w && this.strong.b ? [this.pick('noHomework')] : [tips[0] ? this.pick('learn') : '', ...tips.slice(0, 3)]),
      this.pick('bye'), this.pick('signoff'),
    ], { mood: this.own ? 'great' : 'brilliant' });
  }

  /** The longest think of the game, if there was a really long one. */
  longest() {
    const [ply] = this.thinks;
    if (!ply) return '';
    const m = this.review.moves[ply - 1];
    return this.pick('longest', m.color, { n: brief(m.san), t: timeWords(this.clocks.spent[ply - 1]) });
  }

  /** How sure the winner was of the game after each ply, in percent. */
  winnerGraph() { return this.review.graph.map((w) => povWin(w, this.won)); }

  /** Whether the loser was clearly better at some point, by Rookie's count. */
  threwAway() { return Math.min(...this.winnerGraph()) <= 25; }

  /** What the winner gave a masterclass in, or null when it wasn't one: a clean win, and the
   *  first of these that is true of the game. */
  skill() {
    const { review, game, N, won } = this;
    if (!won || N < 16) return null;
    const mine = review.moves.filter((m) => m.color === won), theirs = review.moves.filter((m) => m.color !== won);
    const count = (list, ...cls) => list.filter((m) => cls.includes(m.classification)).length;
    const graph = this.winnerGraph(), mated = game.moves[N - 1].san.endsWith('#');
    if (!mated && graph[N] < 80) return null;                // won on time, or by a disconnection
    if (count(mine, 'blunder') || review.players[won].accuracy < 80) return null;
    const gift = mine.find((m) => m.classification === 'brilliant' && m.facts?.sac?.piece);
    if (gift) return `giving up a ${gift.facts.sac.piece} at exactly the right moment`;
    if (this.threwAway()) return 'never giving up';
    const end = game.moves.findIndex((m, i) => gamePhase(m.fenBefore, i + 1) === 'endgame');
    if (mated && end < 0) return 'attacking the king';
    if (end >= 0 && graph[end] >= 35 && graph[end] <= 65) return 'playing the endgame';
    if (count(theirs, 'blunder', 'mistake', 'miss') >= 2) return 'punishing mistakes';
    // Never let go: at no point did much of what had been won get lost again.
    let best = 0;
    const steady = graph.every((p) => { best = Math.max(best, p); return best - p < 10; });
    if (steady && N >= 60) return 'patience';
    if (!count(mine, 'mistake', 'miss', 'inaccuracy')) return 'keeping it clean';
    return null;
  }

  // ---------------------------------------------------------------- the moves
  arrow(uci, kind) { return { from: uci.slice(0, 2), to: uci.slice(2, 4), kind }; }

  /** What to say about who is better after `ply` moves, if it has changed since last time. */
  news(ply) {
    const now = standing(this.review.graph[ply]), was = this.said;
    if (now.side === was.side && now.level === was.level) return '';
    this.said = now;
    if (!now.side) return this.pick('level');
    if (now.level === 2) return this.pick('winning', now.side);
    return this.pick(was.level === 2 && was.side === now.side ? 'slipping' : 'better', now.side);
  }

  /** Small talk after `ply` moves, if nothing is going on there. */
  aside(ply) {
    const calm = this.review.moves.slice(Math.max(0, ply - 2), ply + 2).every((m) => isQuiet(m) && !isBusy(m));
    return calm && !this.story.remarks.has(ply) && this.chance(0.2) ? this.pick('aside') : '';
  }

  /** Whether move `i` takes back on the square where the last move took something. */
  recaptures(i) {
    const [m, last] = [this.review.moves[i], this.review.moves[i - 1]];
    return !!last && /x/.test(last.san) && /x/.test(m.san) && last.uci.slice(2, 4) === m.uci.slice(2, 4);
  }

  /** "Bob takes back with the pawn", or the usual. */
  tell(i, isReply = false) {
    const m = this.review.moves[i], X = this.who(m.color);
    if (this.recaptures(i)) return does(X, m.san).replace(/takes (..) with/, 'takes back on $1 with');
    return isReply ? this.reply(X, m.san) : does(X, m.san);
  }

  /** What the engine's move does instead of `m`: ", attacking the queen on d8" or "". */
  betterIdea(m) {
    const idea = m.bestUci && moveIdea(this.game.moves[m.ply - 1].fenBefore, m.bestUci, m.bestPvSan.slice(1));
    return idea ? `, ${this.named(idea)}` : '';
  }

  /** Something about the story to say once `ply` moves have been played: {key, side, vars, marks} or null. */
  remark(ply) {
    if (this.asked || this.after) return null;             // the viewer has a question to think about
    const found = nextRemark(this.story.remarks.get(ply), this.remarks);
    if (found && !(found.key === 'trapped' && this.puzzles.has(ply + 1))) {
      this.remarks.push(found);
      return found;
    }
    // A move she has shown, that now comes true. Not one that everybody expects.
    const m = this.review.moves[ply - 1];
    if (this.callbacks >= MAX_CALLBACKS || !['best', 'excellent', 'great'].includes(m.classification) || this.puzzles.has(ply) || this.recaptures(ply - 1) || m.san.endsWith('#')) return null;
    const seen = this.shown.find((s) => s.uci === m.uci && s.ply % 2 === ply % 2 && ply - s.from >= CALLBACK[0] && ply - s.from <= CALLBACK[1]);
    if (!seen) return null;
    this.callbacks++;
    return { key: 'callback', side: m.color, vars: { n: brief(m.san) }, marks: [] };
  }

  /** What a move does, unless that has just been said of another one. */
  idea(i) {
    const mv = this.game.moves[i], idea = this.recaptures(i) ? null : moveIdea(mv.fenBefore, mv.uci, this.review.moves[i + 1]?.bestPvSan ?? []);
    const kind = idea?.split(' ').slice(0, 2).join(' ');
    const again = this.ideas.includes(kind);
    this.ideas = [...this.ideas, kind].slice(-5);
    return idea && !again ? this.named(idea) : '';
  }

  /** Keeps count of checks; says so when a run of them is over. */
  checkNews(i) {
    const { color, fenBefore } = this.game.moves[i], { san } = this.review.moves[i];
    const run = this.checks[color];
    this.checks[color] = san.endsWith('+') ? run + 1 : 0;
    if (run < 2 || /[+#]$/.test(san)) return '';
    return this.pick(new Board(fenBefore).legalMoves().some((m) => /[+#]$/.test(m.san)) ? 'checksStop' : 'checksGone', color);
  }

  /** Point out one thing about the position after `ply` moves that hasn't been mentioned. */
  look(ply, always = false) {
    const m = this.review.moves[ply - 1], next = this.review.moves[ply];
    if (!always && (!m || isBusy(m) || (next && isBusy(next)))) return false;
    // Something new, and not the same kind of remark again: each kind twice in a show at most.
    const times = (f) => this.kinds.get(f.kind) ?? 0;
    const found = features(this.game.moves[ply - 1].fenAfter)
      .filter((f) => !f.minor && !this.seen.has(f.key) && f.kind !== this.lastKind && times(f) < MAX_SAME_KIND
        && !(this.ideas[this.ideas.length - 1] && f.squares[0] === m.uci.slice(2, 4)))
      .sort((a, b) => times(a) - times(b))[0];
    if (!found) return false;
    this.seen.add(found.key);
    this.kinds.set(found.kind, times(found) + 1);
    this.lastKind = found.kind;
    // The second time, without the explanation.
    const say = times(found) > 1 ? found.say.replace(/, (and (no|in|they)|because) .*$/, '') : found.say;
    this.beat(ply, [`${this.pick('look')} ${this.named(say)}.`], { marks: found.squares });
    return true;
  }

  /** Moves `from`+1 .. `to`, told as a conversation: who does what, and what for. */
  quiet(from, to) {
    if (to <= from) return;
    const { moves } = this.review;
    if (this.pace(from, to)) return;
    let i = from, text = [], start = from;
    while (i < to) {
      const b = i + 1 < to;
      const ia = this.idea(i), ib = b ? this.idea(i + 1) : '';
      const news = [this.checkNews(i), b ? this.checkNews(i + 1) : ''];
      const first = `${this.tell(i)}${ia ? `, ${ia}` : ''}`;
      if (!b) text.push(`${first}.`);
      else if (ia || news[0]) {
        text.push(`${first}.`, news[0], `${this.tell(i + 1, true)}${ib ? `, ${ib}` : ''}.`);
      } else text.push(`${first}, and ${this.tell(i + 1, true)}${ib ? `, ${ib}` : ''}.`);
      text.push(b ? news[1] : news[0]);
      i += b ? 2 : 1;
      if (i >= to || i - start >= 4) {
        const before = this.game.moves[start].fenBefore, after = this.game.moves[i - 1].fenAfter;
        if (queensOn(before) && !queensOn(after) && !/[qQ]/.test(after.split(' ')[0])) text.push(this.pick('queens'));
        if (i >= to) text.push(this.news(to));
        this.beat(start, text, { plies: i - start });
        if (!this.look(i) && i >= to) { const aside = this.aside(i); if (aside) this.beat(i, [aside]); }
        text = [];
        start = i;
      }
    }
  }

  /** Tells moves `from`+1 .. `to` in short sentences when the captures and checks fly, and in one
   *  breath when nothing much happens for the second time running. False: tell them in full. */
  pace(from, to) {
    const list = this.review.moves.slice(from, to), forcing = list.filter(isBusy).length;
    if (to - from >= 3 && forcing >= (to - from) * 0.6 && (list.some((m) => m.san.endsWith('+')) || forcing >= 4)) {
      const text = [this.pick('tense')];
      list.forEach((m, k) => {
        const back = this.recaptures(from + k) ? `${cap(made(m.san)).replace(/takes (..)/, 'takes back')}` : cap(made(m.san));
        text.push(`${back}${m.san.endsWith('+') ? '!' : '.'}`, this.checkNews(from + k));
      });
      this.ideas = [];
      this.beat(from, [...text, this.news(to)], { plies: to - from });
      return true;
    }
    if (to - from < 4 || forcing || this.runs++ % 2 === 0) return false;
    list.forEach((_, k) => this.checkNews(from + k));
    this.beat(from, [cap(`${this.pick('list')} ${list.map((m) => inList(m.san)).join(', ')}.`.trim()), this.news(to)], { plies: to - from });
    this.look(to);
    return true;
  }

  /** "Bob answers with knight f6", "Bob takes back on d5 with the pawn". */
  reply(who, san) {
    if (/x/.test(san)) return does(who, san);
    if (/^O/.test(san)) return `${who} ${made(san)}`;
    return `${who} ${this.pick('answers')} ${made(san)}`;
  }

  theory(to) {
    const name = this.review.moves[to - 1].opening;
    this.chapter(name || 'The opening');
    let from = 0;
    while (from < to) {
      const end = Math.min(to, from + GROUP);
      const list = this.review.moves.slice(from, end).map((m) => inList(m.san)).join(', ');
      this.beat(from, [from === 0 ? `${this.pick('theoryStart')} ${list}.` : cap(`${this.pick('list')} ${list}.`.trim()),
        end === to && name ? this.pick('opening', null, { n: theOpening(name) }) : ''], { plies: end - from });
      from = end;
    }
    this.openingTalk(name, to);
    if (to < this.N) this.beat(to, [this.pick('outOfBook')]);
    // A game with no quiet moment later on: the pieces are out, so now is the time.
    if (to >= OPENING_FROM && openingIdea(name) && this.openingStop(to) < 0) {
      this.openingPlans(to, to);
      if (to < this.N) this.chapter('Back to the game');
    }
  }

  /** What the opening is about, then its sidelines on the board, once the game is a few moves old. */
  openingTalk(name, to) {
    const idea = openingIdea(name), sans = this.review.moves.slice(0, to).map((m) => m.san);
    if (idea) {
      this.chapter('The idea of this opening');
      this.beat(to, [this.pick('classroom'), idea.idea], { mood: 'great' });
    }
    const others = sidelines(sans);
    if (!others.length) return;
    this.chapter('The sidelines');
    let at = -1;
    for (const line of others) {
      const X = SIDE[line.at % 2 ? 'b' : 'w'];
      this.beat(line.at, [
        line.at !== at ? this.pick('crossroads') : '',
        `${this.book.pick('couldAlso', { X })} ${line.sans.map(inList).join(', ')}, ${this.pick('thatsThe', null, { n: line.name })}.`, line.about,
      ], { line: { sans: line.sans, score: null } });
      at = line.at;
    }
    this.beat(to, [this.pick('chosen')]);
  }

  /** Where to come back to the opening: the first quiet moment once the pieces are coming out. */
  openingStop(from) {
    const { moves } = this.review;
    if (!from || !openingIdea(moves[from - 1].opening)) return -1;
    for (let ply = Math.max(from + 2, OPENING_FROM); ply < Math.min(this.N - 1, Math.max(from + 8, OPENING_UNTIL)); ply++) {
      if (moves.slice(ply - 1, ply + 1).every((m) => isQuiet(m) && !isBusy(m))) return ply;
    }
    return -1;
  }

  /** What each side hoped for from the opening, and how far it has got. */
  openingPlans(ply, from) {
    const idea = openingIdea(this.review.moves[from - 1].opening);
    this.chapter('What both sides want from the opening');
    this.beat(ply, [this.pick('openingLater')], { mood: 'great' });
    for (const c of ['w', 'b']) this.beat(ply, [this.book.pick('wantsOpening', { X: SIDE[c], n: idea[c] }), this.progress(ply, c)]);
  }

  /** "So far, Anna has castled and has one knight or bishop left to bring out." */
  progress(ply, c) {
    const b = new Board(this.game.moves[ply - 1].fenAfter), rank = c === 'w' ? '1' : '8';
    const castled = this.review.moves.slice(0, ply).some((m) => m.color === c && /^[O0]-/.test(m.san));
    const home = [['b', 'N'], ['c', 'B'], ['f', 'B'], ['g', 'N']].filter(([f, t]) => b.pieceAt(f + rank) === c + t).length;
    const king = castled ? 'has castled' : b.pieceAt(`e${rank}`) === `${c}K` ? 'hasn\'t castled yet' : '';
    const out = home ? `has ${['', 'one', 'two', 'three', 'four'][home]} of the knights and bishops still at home` : 'has no knight or bishop left at home';
    return `So far, ${this.who(c)} ${[king, out].filter(Boolean).join(' and ')}.`;
  }

  // ---------------------------------------------------------------- plans
  /** Plies where the talk can stop for a look at both sides' plans: quiet moves all around, no
   *  trade half done, a game still open. One is drawn from each stretch of the game, so they are spread out. */
  planStops(from, earliest = 0) {
    const { moves, graph } = this.review;
    const fits = [];
    for (let ply = Math.max(from + 4, 10, earliest); ply < this.N - 3; ply++) {
      const near = moves.slice(ply - 1, ply + 1);
      if (near.every((m) => isQuiet(m) && !isBusy(m)) && Math.abs(graph[ply] - 50) < 40 && !pliesToMate(near[0].scoreAfter, 'w') && !pliesToMate(near[0].scoreAfter, 'b')) fits.push(ply);
    }
    const n = Math.min(MAX_PLANS, Math.max(1, Math.floor((this.N - from) / PLANS_EVERY)));
    const span = (this.N - from) / n, stops = new Set();
    let last = -Infinity;
    for (let k = 0; k < n; k++) {
      const here = fits.filter((p) => p >= from + k * span && p < from + (k + 1) * span && p - last >= 16);
      if (!here.length) continue;
      last = here[Math.floor(this.book.random() * here.length)];
      stops.add(last);
    }
    return stops;
  }

  /** What both sides are playing for after `ply` moves. */
  /** A goal, in other words when she has given the same one before. */
  fresh(g) {
    const target = /^\w+ aims to keep piling up on the (.+) and win it/.exec(g.text)?.[1];
    if (!target) return g.text;
    const ways = ['keep piling up on the # and win it', 'bring one more attacker to the #', 'tie the defenders down to the #, then strike somewhere else'];
    this.piled = (this.piled ?? -1) + 1;
    return `Side aims to ${ways[this.piled % ways.length].replace('#', target)}.`;
  }

  plans(ply) {
    const next = this.review.moves[ply], fen = this.game.moves[ply].fenBefore;
    const ex = explainPosition(fen, next.scoreBefore && { score: next.scoreBefore, pv: toUci(fen, next.bestPvSan) });
    this.chapter(`The plans at move ${Math.floor(ply / 2) + 1}`);
    this.beat(ply, [this.pick('pause')], { mood: 'great' });
    ex.goals.forEach((g, i) => {
      if (g.squares[0]) features(fen).filter((f) => f.squares[0] === g.squares[0]).forEach((f) => this.seen.add(f.key));
      const text = this.fresh(g);
      const [n, more] = this.named(text.replace(/^\w+ aims to /, '').replace(/\.$/, '').replace(/\bits\b/g, 'the')).split(/: (.*)/);
      this.beat(ply, [this.pick(i ? 'goalToo' : 'goal', g.side, { n }), more ? `${cap(more)}.` : ''], { marks: g.squares });
    });
    this.look(ply, true);
    this.look(ply, true);
    this.beat(ply, [this.pick('onward')]);
  }

  // ---------------------------------------------------------------- moments
  /** The answer to "does X see it?", if it was asked before this move. */
  answer(m) {
    if (!this.asked) return '';
    this.asked = false;
    if (['brilliant', 'great', 'best', 'excellent', 'forced'].includes(m.classification)) return this.pick('sees', m.color);
    return m.classification === 'good' ? this.pick('almost', m.color) : this.react('blind', m);
  }

  /** Whether the reply to the error at `ply` is worth asking the viewer about. */
  ask(m) {
    if (m.ply >= this.N || moveLoss(m) < 20) return '';
    this.asked = true;
    return this.pick('ask', m.color);
  }

  error(m) {
    const X = this.who(m.color), at = m.ply - 1, loss = moveLoss(m), mv = this.game.moves[at];
    const replies = (this.review.moves[m.ply]?.bestPvSan ?? []).slice(0, 6);
    const reason = whyBad(m, replies, mv.fenBefore, mv.fenAfter), all = reason.text.map((t) => this.named(t));
    let { why, line } = this.toShow(reason, m);
    const next = this.review.moves[m.ply];
    if (next && this.puzzles.has(next.ply)) {     // the viewer is about to be asked for the answer
      this.after = { all, reason, m };
      line = null;
      why = [this.pick('hidden', m.color)];
    }
    const reply = this.answer(m), news = this.news(m.ply);
    this.checkNews(at);
    const big = loss >= 25 || m.classification === 'blunder', showBest = this.whatIfs.has(m.ply);
    const better = () => {
      const said = all.join(' ').toLowerCase().includes(brief(m.bestSan).toLowerCase());      // already named in the reason
      return said ? '' : cap(this.pick('better2', null, { n: brief(m.bestSan) }).replace(/\.$/, `${this.betterIdea(m)}.`));
    };
    if (m.classification === 'inaccuracy') {
      this.beat(at, [reply, `${does(X, m.san)}, ${this.react('mehTail', m)}.`, ...why, ...(line ? [] : [m.bestSan ? better() : '', news])], { plies: 1 });
      if (line) {
        this.beat(m.ply, line.say, { line });
        this.beat(m.ply, [m.bestSan ? better() : '', news]);
      }
      return;
    }
    if (big) this.chapter(this.doubts(m) ? `${X}'s puzzling move` : `${X}'s ${{ blunder: 'blunder', miss: 'missed chance', mistake: 'mistake' }[m.classification]}`);
    if (big && !reply && showBest) this.beat(at, [this.react('uhoh', m)]);
    const [a, b] = [m.winBefore, m.winAfter].map((w) => Math.round(povWin(w, m.color)));
    const after = [!showBest && m.bestSan ? better() : '', loss >= 25 ? this.pick('drop', m.color, { a, b }) : news];
    this.beat(at, [reply, big ? `${does(X, m.san)}.` : `${does(X, m.san)}, ${this.react(m.classification === 'miss' ? 'missTail' : 'mistakeTail', m)}.`,
      big ? this.gasp(m) : '', big ? this.timeExcuse(m) : '', ...why, ...(line ? [] : after)], { plies: 1 });
    if (line) {
      this.beat(m.ply, line.say, { line });
      this.beat(m.ply, after);
    }
    if (showBest) this.shouldHave(m);
    const ask = all.join(' ').includes(brief(replies[0] ?? '-')) || /simply takes/.test(all.join(' ')) ? '' : this.ask(m);
    if (ask) this.beat(m.ply, [ask]);
  }

  /** The better move and how it might have gone on, played out on the board. */
  shouldHave(m) {
    const X = this.who(m.color), sans = m.bestPvSan.slice(0, 5);
    const rest = sans.slice(1).map(inList);
    const good = standing(m.winBefore);
    const then = good.side === m.color ? (good.level === 2 ? `and ${X} is winning` : `and ${X} is better`)
      : good.side ? `and ${X} is still in the game` : 'and it\'s about equal';
    this.beat(m.ply - 1, [
      this.react('instead', m), `${cap(made(sans[0]))}${this.betterIdea(m)}.`,
      rest.length ? `${this.pick('couldGo')} ${rest.join(', ')}, ${then}.` : `${cap(then.slice(4))}.`,
    ], { line: { sans, score: m.scoreBefore }, arrows: m.bestUci ? [this.arrow(m.bestUci, 'good')] : [] });
    this.beat(m.ply, [this.pick('back')]);
  }

  /** "Can you find it?" before a brilliant or great move. */
  puzzle(m) {
    this.beat(m.ply - 1, [this.answer(m), this.pick(m.classification === 'brilliant' ? 'puzzleStunner' : 'puzzleGreat', m.color),
      this.pick('think')], { wait: THINK, mood: 'great' });
  }

  /** Whether the game goes on with exactly these moves from `ply`. */
  follows(ply, sans) { return sans.every((san, k) => this.review.moves[ply + k]?.san === san); }

  /** The reason for an error: `why` to say over the board, and the `line` to play out, if there
   *  is one. Not when the game itself is about to show it. */
  toShow({ text, line }, m) {
    const named = (list) => list.map((t) => this.named(t));
    if (!line) return { why: named(text), line: null };
    if (this.follows(m.ply, line.sans)) return { why: named(line.soon ? [...text.slice(0, line.at), line.soon] : text), line: null };
    return { why: named(text.slice(0, line.at)), line: { sans: line.sans, score: m.scoreAfter, say: named(line.say) } };
  }

  /** The reason for the last error, held back until the answer has been played. */
  held(ply) {
    if (!this.after) return;
    const { all, reason: { line }, m } = this.after;
    this.after = null;
    const [seen, ...sans] = line?.sans ?? [];
    // The first move of the line has just been played: go on from there, if there is more to see.
    const more = line?.rest && this.review.moves[ply - 1].san === seen && !this.follows(ply, sans);
    if (!more) {
      const soon = line?.soon && this.follows(ply - 1, line.sans);
      this.beat(ply, [this.pick('point'), ...(soon ? [...all.slice(0, line.at), this.named(line.soon)] : all)]);
      return;
    }
    this.beat(ply, [this.pick('point'), ...all.slice(0, line.at), ...line.rest.map((t) => this.named(t))], { line: { sans, score: m.scoreAfter } });
  }

  brilliant(m) {
    const X = this.who(m.color), sac = m.facts?.sac;
    this.chapter(`${X}'s stunner`);
    if (this.puzzles.has(m.ply)) this.puzzle(m);
    const offer = !sac ? '' : this.pick(sac.ignored ? 'hanging' : sac.piece ? 'gives' : 'givesStuff', m.color, { p: sac.piece, s: sac.square });
    const mate = pliesToMate(m.scoreAfter, other(m.color));
    const big = sac && !sac.ignored && /queen|rook/.test(sac.piece ?? '');
    this.beat(m.ply - 1, [this.answer(m), big ? this.pick('fakeOut', null, { p: sac.piece }) : '', `${cap(made(m.san))}!`, this.pick('wow'),
      offer, mate && povWin(m.winAfter, m.color) > 50 ? (mate <= 2 ? 'And it\'s mate next move!' : mate > 2 * FAR_MATE ? 'And it wins by force!' : `And it's mate in ${Math.ceil(mate / 2)}!`) : this.pick('works')],
    { plies: 1, marks: sac?.square ? [sac.square] : [] });
    this.said = standing(m.winAfter);
    this.held(m.ply);
    this.ifTaken(m, sac);
  }

  /** What happens if the piece is taken, when the engine's reply takes it and the game's doesn't. */
  ifTaken(m, sac) {
    const reply = this.review.moves[m.ply];
    const sans = (reply?.bestPvSan || []).slice(0, 4);
    if (!sac?.square || sans.length < 2 || reply.san === sans[0] || !sans[0].includes(`x${sac.square}`)) return;
    this.beat(m.ply, [`If ${this.who(reply.color)} ${MOVE}takes it, then ${joinList(sans.slice(1).map(inList))}.`],
      { line: { sans, score: m.scoreAfter } });
  }

  great(m) {
    if (this.puzzles.has(m.ply)) this.puzzle(m);
    this.beat(m.ply - 1, [this.answer(m), `${cap(made(m.san))}${this.idea(m.ply - 1).replace(/^(?=.)/, ', ')}!`, this.pick('sharp', m.color), this.news(m.ply)], { plies: 1 });
    this.held(m.ply);
  }

  sly(m) {
    const bait = m.facts?.bait;
    this.beat(m.ply - 1, [this.answer(m), `${does(this.who(m.color), m.san)}.`, this.pick('sneaky', m.color)], { plies: 1 });
    if (bait?.refutation) {
      this.beat(m.ply, [`If ${this.who(other(m.color))} gets greedy with ${made(bait.san)}, then ${inList(bait.refutation)}.`, this.pick('ouch')],
        { line: { sans: [bait.san, bait.refutation], score: bait.score } });
    }
    this.said = standing(m.winAfter);
  }

  mate(m) {
    this.chapter('Checkmate');
    this.beat(m.ply - 1, [this.answer(m), `${cap(made(m.san))}!`, this.pick('mated', m.color)], { plies: 1, mood: 'brilliant' });
  }

  /** A move with something of its own to say; false for a quiet one. */
  special(m) {
    const cls = m.classification;
    if (m.san.endsWith('#') && cls !== 'brilliant') this.mate(m);
    else if (cls === 'brilliant') this.brilliant(m);
    else if (cls === 'great') this.great(m);
    else if (cls === 'sly') this.sly(m);
    else if (RETRY_CLASSES.has(cls)) this.error(m);
    else if (this.asked) this.beat(m.ply - 1, [this.answer(m), `${does(this.who(m.color), m.san)}${this.idea(m.ply - 1).replace(/^(?=.)/, ', ')}.`, this.news(m.ply)], { plies: 1 });
    else return false;
    return true;
  }

  build() {
    const { review, game, N } = this;
    this.intro();
    let from = review.moves.findIndex((m) => m.classification !== 'book');
    if (from < 0) from = N;
    if (from) this.theory(from);
    else this.chapter('The game');
    const opened = from, opening = this.openingStop(from);
    const stops = this.planStops(from, opening + 8);
    let endgame = gamePhase(game.startFen) === 'endgame', mating = false;
    for (let i = from; i < N; i++) {
      const m = review.moves[i];
      const isSpecial = !isQuiet(m) || this.asked;
      const newEndgame = !endgame && gamePhase(game.moves[i].fenBefore, i + 1) === 'endgame';
      const stop = (stops.has(i) || i === opening) && !this.asked;
      if (isSpecial || newEndgame || stop || i - from >= GROUP) { this.quiet(from, i); from = i; }
      if (newEndgame) {
        endgame = true;
        this.chapter('The endgame');
        this.beat(i, [this.pick('endgame')]);
      }
      if (stop) { if (i === opening) this.openingPlans(i, opened); else this.plans(i); if (!isSpecial) this.chapter('Back to the game'); }
      if (isSpecial) {
        this.thinkBefore(m);
        this.told = m.ply;
        if (this.special(m)) from = i + 1;
      }
      const time = i + 1 < N && this.timeRemark(m);
      if (time) {
        this.quiet(from, i + 1);
        from = i + 1;
        this.beat(i + 1, [time], { mood: 'great' });
      }
      const remark = i + 1 < N && this.remark(i + 1);
      if (remark) {
        this.quiet(from, i + 1);
        from = i + 1;
        this.beat(i + 1, [this.pick(remark.key, remark.side, remark.vars)], { marks: remark.marks, mood: remark.key === 'twist' ? 'blunder' : 'great' });
      }
      const plies = pliesToMate(m.scoreAfter, other(m.color));
      if (plies && !mating && i + 1 < N) {
        this.quiet(from, i + 1);
        from = i + 1;
        if (m.classification !== 'brilliant') this.beat(i + 1, [this.pick(plies > 2 * FAR_MATE ? 'smellMateFar' : 'smellMate', m.scoreAfter.mate > 0 ? 'w' : 'b', { n: Math.ceil(plies / 2) })], { mood: 'great' });
        this.said = standing(m.winAfter);
      }
      mating = !!plies;
    }
    this.quiet(from, N);
    this.outro();
    return { title: this.title(), beats: this.beats, chapters: this.chapters, gloomy: !!this.own };
  }

  /** The video's title. Always true, if a little loud. */
  title() {
    const { moves } = this.review;
    const X = (m) => this.who(m.color).toUpperCase();
    if (this.own) return `${this.who(this.won)} beats my own engine (I'm FINE)`;
    const stunner = moves.filter((m) => m.classification === 'brilliant').sort((a, b) => povWin(b.winAfter, b.color) - povWin(a.winAfter, a.color))[0];
    if (stunner) return stunner.facts?.sac?.piece ? `${X(stunner)} gives up the ${stunner.facts.sac.piece.toUpperCase()}?! (it works)` : `${X(stunner)} finds a STUNNER`;
    const worst = moves.filter((m) => m.classification === 'blunder' && !this.doubts(m)).sort((a, b) => moveLoss(b) - moveLoss(a))[0];
    if (worst) return `The move ${X(worst)} will want to FORGET`;
    if (moves[moves.length - 1].san.endsWith('#')) return `CHECKMATE in ${Math.ceil(moves.length / 2)} moves!`;
    return `${this.names.w} vs ${this.names.b}: nobody blinks`;
  }
}

/** Whether there is a whole, classified game to talk about. */
export const canShow = (review) => !!review?.moves.length && review.moves.every((m) => m.classification);

/**
 * @param {import('../review/analysis.js').Review} review  finished (canShow)
 * @param {{w: string, b: string}} names  the players' names
 * @param {{book?: Phrasebook}} options
 */
export function buildShow(review, game, names = SIDE, options = {}) {
  return new Script(review, game, names, options).build();
}
