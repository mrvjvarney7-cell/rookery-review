// show.js - writes the script of RookieTV: Rookie talking a reviewed game through from start to
// finish. Pure functions over a finished review (analysis.js) and game (pgn.js); no DOM. The
// player is ui/tv.js.
//
//   buildShow(review, game, {w, b}) -> {title, beats, chapters: [{title, beat}]}
//
// A beat is one thing Rookie says while something happens on the board:
//   at      game ply on the board when it starts
//   plies   game moves played while Rookie talks (0 = none)
//   text    sentences, spoken and shown one after another
//   line    {sans, score}: moves tried from `at` that were not played in the game, or absent
//   arrows, marks   shown on the board during the beat
//   mood    a reaction class for Rookie, or absent (played moves react by themselves)
//   wait    ms of silence after the text, for the viewer to think

import { Board, PIECE_NAME, gamePhase } from '../chess/chess.js';
import { RETRY_CLASSES } from '../review/classes.js';
import { pliesToMate, povWin } from '../engine/score.js';
import { SIDE, other, joinList } from '../chess/words.js';
import { moveLoss, rookieNotes } from './rookie.js';

const GROUP = 6;            // most quiet moves in one breath
const MAX_WHATIFS = 5;      // errors that get "what should have been played"
const MAX_PUZZLES = 2;      // moments where the viewer is asked to find the move
const THINK = 4000;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** A move as it is said aloud: "knight takes f7, check". */
export function spoken(san) {
  const check = san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : '';
  if (/^[O0]-[O0]-[O0]/.test(san)) return `castles queenside${check}`;
  if (/^[O0]-[O0]/.test(san)) return `castles kingside${check}`;
  const m = /^([KQRBN]?)[a-h]?[1-8]?(x?)([a-h][1-8])(?:=([QRBN]))?/.exec(san);
  if (!m) return san;
  const [, piece, takes, to, promo] = m;
  const what = piece ? `${PIECE_NAME[piece]} ` : takes ? 'pawn ' : '';
  return `${what}${takes ? 'takes ' : ''}${to}${promo ? `, promoting to a ${PIECE_NAME[promo]}` : ''}${check}`;
}

/** "Anna plays knight f3", "Anna takes f7 with the knight, check", "Anna castles kingside". */
function does(who, san) {
  if (/^[O0]-/.test(san)) return `${who} ${spoken(san)}`;
  const [, piece, to, rest] = /^(\w+) takes (\w\d)(.*)$/.exec(spoken(san)) || [];
  return piece ? `${who} takes ${to} with the ${piece}${rest}` : `${who} plays ${spoken(san)}`;
}

/** The same for moves in a list: "castling kingside", "knight f3". */
const inList = (san) => spoken(san).replace('castles', 'castling');

/** Player names short enough to say often: "Morphy" for "Paul Morphy" or "Morphy, Paul". */
export function sayNames(names) {
  const short = (c) => {
    const n = String(names[c] || '').trim();
    if (!n || n === '?' || /[/&]/.test(n)) return SIDE[c];
    if (n.includes(',')) return n.split(',')[0].trim() || SIDE[c];
    const words = n.split(/\s+/);
    const last = words[words.length - 1];
    return words.length > 1 && /^\p{L}[\p{L}'’-]+$/u.test(last) ? last : n;
  };
  const out = { w: short('w'), b: short('b') };
  return out.w.toLowerCase() === out.b.toLowerCase() ? { ...SIDE } : out;
}

/** Takes turns through each list of phrasings, starting at a place that depends on the game. */
function phrasebook(seed) {
  const at = new Map();
  return (key, list) => {
    const i = at.get(key) ?? seed;
    at.set(key, i + 1);
    return list[i % list.length];
  };
}

/** How things stand with White's win% `w`: {side, level 0 (equal) | 1 (better) | 2 (winning)}. */
function standing(w) {
  const side = w >= 50 ? 'w' : 'b', p = povWin(w, side);
  return p >= 90 ? { side, level: 2 } : p >= 65 ? { side, level: 1 } : { side: null, level: 0 };
}

const queensOn = (fen) => /q/.test(fen.split(' ')[0]) && /Q/.test(fen.split(' ')[0]);

class Script {
  constructor(review, game, names) {
    Object.assign(this, { review, game, fullNames: names, names: sayNames(names) });
    this.N = game.moves.length;
    this.pick = phrasebook(game.moves.reduce((s, m) => s + m.uci.charCodeAt(0) + m.uci.charCodeAt(3), this.N));
    this.beats = [];
    this.chapters = [];
    this.said = { side: null, level: 0 };     // the standing Rookie last told the viewer
    this.asked = false;                       // "does Black see it?" is waiting for its answer
    const byLoss = review.moves.filter((m) => RETRY_CLASSES.has(m.classification) && m.classification !== 'inaccuracy' && m.bestPvSan.length)
      .sort((a, b) => moveLoss(b) - moveLoss(a));
    this.whatIfs = new Set(byLoss.slice(0, MAX_WHATIFS).map((m) => m.ply));
    const finds = (cls) => review.moves.filter((m) => m.classification === cls).map((m) => m.ply);
    this.puzzles = new Set([...finds('brilliant'), ...finds('great')].slice(0, MAX_PUZZLES));
  }

  beat(at, text, extra = {}) {
    const said = text.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (said.length) this.beats.push({ at, plies: 0, text: said, arrows: [], marks: [], ...extra });
  }

  /** A chapter starting at the next beat. */
  chapter(title) {
    const last = this.chapters[this.chapters.length - 1];
    if (last?.beat === this.beats.length) last.title = title;
    else this.chapters.push({ title, beat: this.beats.length });
  }

  who(c) { return this.names[c]; }

  // ---------------------------------------------------------------- opening and closing words
  intro() {
    const { headers } = this.game, n = this.fullNames;
    const known = (h) => (h && !/^[?.\s-]*$/.test(h) ? h : '');
    const year = /^\d{4}/.exec(known(headers.Date) || '')?.[0];
    const sides = this.names.w === 'White' && this.names.b === 'Black' ? 'White against Black'
      : `${n.w} with the white pieces against ${n.b} with the black pieces`;
    const event = known(headers.Event);
    this.chapter('Intro');
    this.beat(0, [
      this.pick('hello', ['Caw caw, chess birds! Rookie here, live from my nest.', 'Hello hello, my little fledglings! It is Rookie, back on the perch.',
        'Welcome to RookieTV, the only chess channel run by an actual rook!']),
      `Today it's ${sides}${year ? `, from ${year}` : ''}.`,
      event && !/casual|rated|live chess|game/i.test(event) ? `The event: ${event}.` : '',
      this.teaser(),
    ], { mood: 'great' });
  }

  teaser() {
    const c = (cls) => this.review.moves.filter((m) => m.classification === cls).length;
    const stunners = c('brilliant'), blunders = c('blunder');
    if (stunners) return `Stick around, because there ${stunners === 1 ? 'is a move' : `are ${stunners} moves`} in this game that made me drop my breakfast worm.`;
    if (blunders >= 2) return `There are ${blunders} blunders in this one, so hold on to your feathers.`;
    if (blunders) return 'One move is going to decide this game, and it is not a good one.';
    return this.pick('tease', ['No big blunders here, just two sides having a proper fight.', 'This one is tidy. Suspiciously tidy. Let me show you.']);
  }

  outro() {
    const { review, game, N } = this;
    const end = new Board(game.moves[N - 1].fenAfter).outcome();
    const win = { '1-0': 'w', '0-1': 'b' }[game.result];
    const how = String(game.headers.Termination || '');
    let result;
    if (end?.reason === 'checkmate') result = '';
    else if (end) result = `And that's a draw: ${end.reason}.`;
    else if (game.result === '1/2-1/2') result = 'And here they shake wings. It\'s a draw.';
    else if (win) {
      const by = /time|forfeit/i.test(how) ? ' on time' : /resign/i.test(how) ? ' by resignation' : '';
      const lost = povWin(review.graph[N], win) < 50;
      result = `And that's where it ends. ${this.who(win)} wins${by}${lost ? ', which is wild, because the position says otherwise' : ''}.`;
    } else result = 'And that\'s as far as the moves go.';

    const { w, b } = review.players;
    const acc = (p) => Math.round(p.accuracy);
    const { moments, tips } = rookieNotes(review, game, this.names);
    const shine = moments.find((m) => m.kind === 'shine');
    this.chapter('Rookie\'s verdict');
    this.beat(N, [
      result,
      N > 1 ? `Accuracy time. ${this.who('w')}: ${acc(w)} percent. ${this.who('b')}: ${acc(b)} percent.` : '',
    ], { mood: win ? 'brilliant' : 'great' });
    if (shine) {
      const m = review.moves[shine.ply - 1];
      this.beat(shine.ply, [`My move of the game? ${cap(spoken(m.san))}, by ${this.who(m.color)}. That one goes on the nest wall.`],
        { arrows: [this.arrow(m.uci, 'good')], mood: 'great' });
    }
    this.beat(N, [
      tips[0] ? `What can we learn? ${tips.slice(0, 2).join(' ')}` : '',
      this.pick('bye', ['If you enjoyed that, smash the like button. There isn\'t one, so just caw at your screen.',
        'Thanks for watching! Subscribe by leaving a shiny object on your windowsill.',
        'That\'s all from me. I have a worm in the oven.']),
      'This was Rookie. See you in the next one!',
    ], { mood: 'brilliant' });
  }

  // ---------------------------------------------------------------- the moves
  arrow(uci, kind) { return { from: uci.slice(0, 2), to: uci.slice(2, 4), kind }; }

  /** What to say about who is better after `ply` moves, if it has changed since last time. */
  news(ply) {
    const now = standing(this.review.graph[ply]), was = this.said;
    if (now.side === was.side && now.level === was.level) return '';
    this.said = now;
    if (!now.side) return this.pick('level', ['And we are level again.', 'So it\'s all square. Anybody\'s game.', 'Everything is balanced once more.']);
    const X = this.who(now.side);
    if (now.level === 2) return this.pick('winning', [`${X} is completely winning now.`, `At this point ${X} is just winning.`, `This should be over. ${X} is winning.`]);
    if (was.level === 2 && was.side === now.side) return `${X} is still better, but it's not over any more.`;
    return this.pick('better', [`${X} is starting to take over.`, `And I like ${X}'s position here.`, `${X} has the upper wing.`]);
  }

  aside() {
    return this.pick('aside', ['', 'Nice and calm so far.', '', 'So far, so sensible.', '', 'Nobody is in a hurry.', '',
      'Sorry, there was a crumb on my desk.', '', 'I\'m keeping one eye on this. The other eye is also on this.']);
  }

  /** Moves `from`+1 .. `to`, read out in one go. */
  quiet(from, to) {
    if (to <= from) return;
    const ms = this.review.moves.slice(from, to);
    const list = ms.map((m) => inList(m.san)), [a, b] = ms;
    const text = [ms.length === 1 ? `${does(this.who(a.color), a.san)}.`
      : ms.length === 2 ? `${does(this.who(a.color), a.san)}, and ${does(this.who(b.color), b.san)}.`
        : this.pick('list', ['', 'We continue with ', 'Then ', 'Next up: ']) + `${list.join(', ')}.`].map(cap);
    const before = this.game.moves[from].fenBefore, after = this.game.moves[to - 1].fenAfter;
    if (queensOn(before) && !queensOn(after) && !/[qQ]/.test(after.split(' ')[0])) text.push('And the queens come off the board.');
    text.push(this.news(to) || this.aside());
    this.beat(from, text, { plies: to - from });
  }

  theory(to) {
    const name = this.review.moves[to - 1].opening;
    this.chapter(name || 'The opening');
    let from = 0;
    while (from < to) {
      const end = Math.min(to, from + GROUP);
      const list = this.review.moves.slice(from, end).map((m) => spoken(m.san)).join(', ');
      this.beat(from, [from === 0 ? `We start with ${list}.` : `${cap(list)}.`,
        end === to && name ? `And that is ${/^[AEIOU]/.test(name) ? 'an opening called ' : 'the '}${name}.`.replace('the The ', 'the ') : ''], { plies: end - from });
      from = end;
    }
    if (to < this.N) this.beats[this.beats.length - 1].text.push('From here on, they are out of my opening book.');
  }

  /** The answer to "does X see it?", if it was asked before this move. */
  answer(m) {
    if (!this.asked) return '';
    this.asked = false;
    const X = this.who(m.color);
    if (['brilliant', 'great', 'best', 'excellent', 'forced'].includes(m.classification)) return `And yes, ${X} sees it!`;
    return m.classification === 'good' ? 'Well, almost.' : `And no! ${X} misses it!`;
  }

  /** Whether the reply to the error at `ply` is worth asking the viewer about. */
  ask(m) {
    if (m.ply >= this.N || moveLoss(m) < 20) return '';
    this.asked = true;
    return `Does ${this.who(other(m.color))} see it?`;
  }

  error(m) {
    const X = this.who(m.color), at = m.ply - 1, loss = moveLoss(m);
    const why = m.facts?.why ? `${cap(m.facts.why).replace(/White|Black/, (s) => this.who(s === 'White' ? 'w' : 'b'))}.` : '';
    const toldBy = /upper hand|lost|equalize|winning position/.test(why);    // says who is better already
    const reply = this.answer(m);
    const change = this.news(m.ply), news = toldBy ? '' : change;
    if (m.classification === 'inaccuracy') {
      this.beat(at, [reply, `${does(X, m.san)}.`, `${this.pick('meh', ['Hmm, not ideal.', 'A little sloppy.', 'I would not have played that, and I am a bird.'])} ${why}`,
        m.bestSan ? `${cap(spoken(m.bestSan))} was better.` : '', news], { plies: 1 });
      return;
    }
    const big = loss >= 25 || m.classification === 'blunder';
    if (big) this.chapter(`${X}'s ${{ blunder: 'blunder', miss: 'missed chance', mistake: 'mistake' }[m.classification]}`);
    if (big && !reply && this.whatIfs.has(m.ply)) {
      this.beat(at, [this.pick('uhoh', [`Now, watch ${X} very closely here.`, `${X} to move. And this is where it goes wrong.`, 'Okay. Deep breath, everyone.'])]);
    }
    const drop = `${X}'s winning chances go from ${Math.round(povWin(m.winBefore, m.color))} percent to ${Math.round(povWin(m.winAfter, m.color))}.`;
    const gasp = { blunder: ['Oh no. No, no, no.', 'My feathers just fell off.', 'What is that?!', 'I nearly fell off my perch.'],
      mistake: ['Ooh, I don\'t like that.', 'That\'s a mistake.', 'Hmm. That one hurts.'],
      miss: ['It was right there!', 'What a chance to throw away!', 'The door was open!'] }[m.classification];
    const showBest = this.whatIfs.has(m.ply);
    this.beat(at, [reply, `${does(X, m.san)}.`, this.pick(m.classification, gasp), why, loss >= 15 ? drop : news], { plies: 1 });
    if (showBest) this.shouldHave(m);
    const ask = this.ask(m);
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
      this.pick('instead', [`So what should ${X} have played?`, 'Let me rewind that.', 'Here\'s what I would have done.']) + ` ${cap(spoken(sans[0]))}!`,
      rest.length ? `After that it could go ${rest.join(', ')}, ${then}.` : `${cap(then.slice(4))}.`,
    ], { line: { sans, score: m.scoreBefore }, arrows: m.bestUci ? [this.arrow(m.bestUci, 'good')] : [] });
    this.beat(m.ply, [this.pick('back', ['But that\'s not what happened.', 'Back to the real game.', 'Sadly, back to reality.'])]);
  }

  /** "Can you find it?" before a brilliant or great move. */
  puzzle(m) {
    const X = this.who(m.color);
    this.beat(m.ply - 1, [this.answer(m),
      m.classification === 'brilliant' ? `Stop everything. ${X} to move, and there is a stunner on the board.` : `${X} to move, and only one move does the job.`,
      'Can you find it? I\'ll give you a moment.'], { wait: THINK, mood: 'great' });
  }

  brilliant(m) {
    const X = this.who(m.color), sac = m.facts?.sac;
    this.chapter(`${X}'s stunner`);
    if (this.puzzles.has(m.ply)) this.puzzle(m);
    const offer = !sac ? '' : sac.ignored ? `The ${sac.piece} on ${sac.square} is hanging, and ${X} does not care!`
      : sac.piece ? `${X} just gives away the ${sac.piece}!` : `${X} just gives up material!`;
    const mate = pliesToMate(m.scoreAfter, other(m.color));
    this.beat(m.ply - 1, [this.answer(m), `${cap(spoken(m.san))}!`, this.pick('wow', ['Are you kidding me?!', 'Ca-caw! What a move!', 'I am flapping. I am actually flapping.']),
      offer, mate && povWin(m.winAfter, m.color) > 50 ? (mate <= 2 ? 'And it\'s mate next move!' : `And it's mate in ${Math.ceil(mate / 2)}!`) : 'And it works!'], { plies: 1, marks: sac?.square ? [sac.square] : [] });
    this.said = standing(m.winAfter);
    this.ifTaken(m, sac);
  }

  /** What happens if the piece is taken, when the engine's reply takes it and the game's doesn't. */
  ifTaken(m, sac) {
    const reply = this.review.moves[m.ply];
    const sans = (reply?.bestPvSan || []).slice(0, 4);
    if (!sac?.square || sans.length < 2 || reply.san === sans[0] || !sans[0].includes(`x${sac.square}`)) return;
    this.beat(m.ply, [`If ${this.who(reply.color)} takes it, then ${joinList(sans.slice(1).map(inList))}.`],
      { line: { sans, score: m.scoreAfter } });
  }

  great(m) {
    const X = this.who(m.color);
    if (this.puzzles.has(m.ply)) this.puzzle(m);
    this.beat(m.ply - 1, [this.answer(m), `${cap(spoken(m.san))}!`,
      this.pick('sharp', [`The only move, and ${X} finds it.`, `Everything else lets it slip. Very sharp from ${X}.`, `That is a sharp eye. Almost bird-like, ${X}.`]), this.news(m.ply)], { plies: 1 });
  }

  sly(m) {
    const X = this.who(m.color), bait = m.facts?.bait;
    this.beat(m.ply - 1, [this.answer(m), `${does(X, m.san)}.`, 'Ooh, that\'s sneaky. It\'s a trap!'], { plies: 1 });
    if (bait?.refutation) {
      this.beat(m.ply, [`If ${this.who(other(m.color))} gets greedy with ${spoken(bait.san)}, then ${inList(bait.refutation)}. Ouch.`],
        { line: { sans: [bait.san, bait.refutation], score: bait.score } });
    }
    this.said = standing(m.winAfter);
  }

  mate(m) {
    this.chapter('Checkmate');
    this.beat(m.ply - 1, [this.answer(m), `${cap(spoken(m.san))}!`, `It's all over. ${this.who(m.color)} wins!`], { plies: 1, mood: 'brilliant' });
  }

  /** A move with something of its own to say; false for a quiet one. */
  special(m) {
    const cls = m.classification;
    if (m.san.endsWith('#') && cls !== 'brilliant') this.mate(m);
    else if (cls === 'brilliant') this.brilliant(m);
    else if (cls === 'great') this.great(m);
    else if (cls === 'sly') this.sly(m);
    else if (RETRY_CLASSES.has(cls)) this.error(m);
    else if (this.asked) this.beat(m.ply - 1, [this.answer(m), `${cap(spoken(m.san))}.`, this.news(m.ply)], { plies: 1 });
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
    let endgame = gamePhase(game.startFen) === 'endgame', mating = false;
    for (let i = from; i < N; i++) {
      const m = review.moves[i];
      const isSpecial = !['best', 'excellent', 'good', 'forced', 'book'].includes(m.classification) || m.san.endsWith('#') || this.asked;
      const newEndgame = !endgame && gamePhase(game.moves[i].fenBefore, i + 1) === 'endgame';
      if (isSpecial || newEndgame || i - from >= GROUP) { this.quiet(from, i); from = i; }
      if (newEndgame) {
        endgame = true;
        this.chapter('The endgame');
        this.beat(i, [this.pick('end', ['And we have reached an endgame. Kings, wake up!', 'Most of the pieces have flown away, so this is an endgame now.'])]);
      }
      if (isSpecial && this.special(m)) from = i + 1;
      const plies = pliesToMate(m.scoreAfter, other(m.color));
      if (plies && !mating && i + 1 < N) {
        this.quiet(from, i + 1);
        from = i + 1;
        const X = this.who(m.scoreAfter.mate > 0 ? 'w' : 'b');
        if (m.classification !== 'brilliant') this.beat(i + 1, [`I can smell checkmate. ${X} has mate in ${Math.ceil(plies / 2)}.`], { mood: 'great' });
        this.said = standing(m.winAfter);
      }
      mating = !!plies;
    }
    this.quiet(from, N);
    this.outro();
    return { title: this.title(), beats: this.beats, chapters: this.chapters };
  }

  /** The video's title. Always true, if a little loud. */
  title() {
    const { moves } = this.review;
    const X = (m) => this.who(m.color).toUpperCase();
    const stunner = moves.filter((m) => m.classification === 'brilliant').sort((a, b) => povWin(b.winAfter, b.color) - povWin(a.winAfter, a.color))[0];
    if (stunner) return stunner.facts?.sac?.piece ? `${X(stunner)} gives up the ${stunner.facts.sac.piece.toUpperCase()}?! (it works)` : `${X(stunner)} finds a STUNNER`;
    const worst = moves.filter((m) => m.classification === 'blunder').sort((a, b) => moveLoss(b) - moveLoss(a))[0];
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
 */
export function buildShow(review, game, names = SIDE) {
  return new Script(review, game, names).build();
}
