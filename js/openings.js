// openings.js — opening book for Rookery Review (agent B).
//
// BOOK is a text table "SAN moves from the standard start | Opening name". Every prefix of
// every line counts as "still in theory". Positions are also indexed by Board.positionKey()
// so transposed move orders are recognised (e.g. 1.d4 Nf6 2.c4 e6 3.Nf3 d5 4.Nc3 = QGD).
//
// API:
//   bookName(sans)      name of exactly this sequence (or of the position it reaches), else null
//   isBook(sans)        true while the sequence (or the position it reaches) is in theory
//   deepestName(sans)   name of the longest named prefix (by sequence or by position)
//   nameForKey(key)     name for a position key (Board.positionKey()), else null
//   isBookKey(key)      the position key is a known book position
//   BOOK_LINES          [{moves: [san...], name}]   invalidLines() -> lines that failed to replay

import { Board, STARTPOS } from './chess.js';

const BOOK = `
e4 | King's Pawn Opening
e4 e5 | King's Pawn Game
e4 e5 Nf3 | King's Knight Opening
e4 e5 Nf3 Nc6 | King's Knight Opening: Normal Variation
e4 e5 Nf3 Nc6 Bb5 | Ruy Lopez
e4 e5 Nf3 Nc6 Bb5 a6 | Ruy Lopez: Morphy Defense
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 | Ruy Lopez: Exchange Variation
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O | Ruy Lopez: Exchange Variation, Normal Line
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 | Ruy Lopez: Exchange Variation, Gligoric Variation
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O Bg4 | Ruy Lopez: Exchange Variation, Bronstein Variation
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nc3 | Ruy Lopez: Exchange Variation, Keres Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 | Ruy Lopez: Morphy Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 | Ruy Lopez: Modern Steinitz Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 c3 | Ruy Lopez: Modern Steinitz Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Na5 | Ruy Lopez: Norwegian Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 | Ruy Lopez: Morphy Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O | Ruy Lopez: Morphy Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 | Ruy Lopez: Morphy Defense, Anderssen Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 Qe2 | Ruy Lopez: Wormald Attack
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Qe2 | Ruy Lopez: Closed, Worrall Attack
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Bxc6 | Ruy Lopez: Closed, Delayed Exchange
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 | Ruy Lopez: Closed, Main Line
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 | Ruy Lopez: Closed, Chigorin Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 | Ruy Lopez: Closed, Chigorin Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Na5 Bc2 c5 d4 Qc7 | Ruy Lopez: Closed, Chigorin Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 | Ruy Lopez: Closed, Breyer Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7 | Ruy Lopez: Closed, Breyer Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Bb7 | Ruy Lopez: Closed, Zaitsev System
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Bb7 d4 Re8 | Ruy Lopez: Closed, Zaitsev System
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 h6 | Ruy Lopez: Closed, Smyslov Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nd7 | Ruy Lopez: Closed, Karpov Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Be6 | Ruy Lopez: Closed, Kholmov Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O d4 | Ruy Lopez: Closed, 9.d4
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O a4 | Ruy Lopez: Anti-Marshall, 8.a4
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O h3 | Ruy Lopez: Anti-Marshall, 8.h3
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 | Ruy Lopez: Marshall Attack
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 | Ruy Lopez: Marshall Attack
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 exd5 Nxd5 Nxe5 Nxe5 Rxe5 c6 | Ruy Lopez: Marshall Attack, Main Line
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bb7 | Ruy Lopez: Arkhangelsk Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bc5 | Ruy Lopez: Neo-Arkhangelsk Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Bc5 | Ruy Lopez: Møller Defense
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 | Ruy Lopez: Open Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6 | Ruy Lopez: Open Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 d4 b5 Bb3 d5 dxe5 Be6 c3 | Ruy Lopez: Open Variation, Main Line
e4 e5 Nf3 Nc6 Bb5 Nf6 | Ruy Lopez: Berlin Defense
e4 e5 Nf3 Nc6 Bb5 Nf6 O-O | Ruy Lopez: Berlin Defense
e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 | Ruy Lopez: Berlin Defense, Open Variation
e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 | Ruy Lopez: Berlin Defense, Berlin Wall
e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8 | Ruy Lopez: Berlin Defense, Berlin Wall
e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 | Ruy Lopez: Berlin Defense, Rio de Janeiro Variation
e4 e5 Nf3 Nc6 Bb5 Nf6 d3 | Ruy Lopez: Berlin Defense, 4.d3
e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Bc5 | Ruy Lopez: Berlin Defense, 4.d3
e4 e5 Nf3 Nc6 Bb5 f5 | Ruy Lopez: Schliemann Defense
e4 e5 Nf3 Nc6 Bb5 Bc5 | Ruy Lopez: Classical Defense
e4 e5 Nf3 Nc6 Bb5 d6 | Ruy Lopez: Steinitz Defense
e4 e5 Nf3 Nc6 Bb5 Nge7 | Ruy Lopez: Cozio Defense
e4 e5 Nf3 Nc6 Bb5 Nd4 | Ruy Lopez: Bird Variation
e4 e5 Nf3 Nc6 Bb5 g6 | Ruy Lopez: Fianchetto Defense
e4 e5 Nf3 Nc6 Bc4 | Italian Game
e4 e5 Nf3 Nc6 Bc4 Be7 | Italian Game: Hungarian Defense
e4 e5 Nf3 Nc6 Bc4 Bc5 | Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 | Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 | Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ | Italian Game: Giuoco Piano, Main Line
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 | Italian Game: Giuoco Piano, Main Line
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 | Italian Game: Giuoco Piano, Greco's Attack
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 a6 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O a6 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 d3 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Bc5 O-O | Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3 | Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 | Italian Game: Evans Gambit
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 | Italian Game: Evans Gambit Accepted
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 | Italian Game: Evans Gambit, Main Line
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O | Italian Game: Evans Gambit, Main Line
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Be7 | Italian Game: Evans Gambit, Lasker Defense
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bb6 | Italian Game: Evans Gambit Declined
e4 e5 Nf3 Nc6 Bc4 Nf6 | Italian Game: Two Knights Defense
e4 e5 Nf3 Nc6 Bc4 Nf6 d3 | Italian Game: Two Knights Defense, Modern Bishop's Opening
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 | Italian Game: Two Knights Defense, Knight Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 | Italian Game: Two Knights Defense, Knight Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 | Italian Game: Two Knights Defense, Knight Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 | Italian Game: Two Knights Defense, Polerio Defense
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 | Italian Game: Two Knights Defense, Polerio Defense
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6 Nf3 e4 Ne5 | Italian Game: Two Knights Defense, Main Line
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 | Italian Game: Two Knights Defense, Knight Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 | Italian Game: Two Knights Defense, Fried Liver Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 d4 | Italian Game: Two Knights Defense, Lolli Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 | Italian Game: Two Knights Defense, Traxler Counterattack
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 | Italian Game: Two Knights Defense, Modern Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O | Italian Game: Two Knights Defense, Modern Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Bc5 e5 | Italian Game: Two Knights Defense, Max Lange Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 | Italian Game: Two Knights Defense, Modern Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 e5 | Italian Game: Two Knights Defense, Modern Attack
e4 e5 Nf3 Nc6 d4 | Scotch Game
e4 e5 Nf3 Nc6 d4 exd4 | Scotch Game
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 | Scotch Game
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 | Scotch Game: Classical Variation
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 | Scotch Game: Classical Variation
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 | Scotch Game: Classical Variation
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nb3 | Scotch Game: Potter Variation
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 | Scotch Game: Schmidt Variation
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 | Scotch Game: Mieses Variation
e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 | Scotch Game: Steinitz Variation
e4 e5 Nf3 Nc6 d4 exd4 Bc4 | Scotch Gambit
e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 | Scotch Gambit
e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 | Scotch Gambit: Two Knights Variation
e4 e5 Nf3 Nc6 d4 exd4 c3 | Scotch Game: Göring Gambit
e4 e5 Nf3 Nc6 d4 exd4 c3 dxc3 Nxc3 | Scotch Game: Göring Gambit Accepted
e4 e5 Nf3 Nc6 c3 | Ponziani Opening
e4 e5 Nf3 Nc6 c3 Nf6 | Ponziani Opening: Jaenisch Counterattack
e4 e5 Nf3 Nc6 c3 d5 | Ponziani Opening: Leonhardt Variation
e4 e5 Nf3 Nc6 Nc3 | Three Knights Opening
e4 e5 Nf3 Nc6 Nc3 g6 | Three Knights Opening: Steinitz Defense
e4 e5 Nf3 Nc6 Nc3 Nf6 | Four Knights Game
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 | Four Knights Game: Spanish Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 | Four Knights Game: Spanish Variation, Symmetrical Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6 | Four Knights Game: Spanish Variation, Symmetrical Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Nd4 | Four Knights Game: Spanish Variation, Rubinstein Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bd6 | Four Knights Game: Spanish Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 d4 | Four Knights Game: Scotch Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 | Four Knights Game: Scotch Variation Accepted
e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nd5 | Four Knights Game: Belgrade Gambit
e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 | Four Knights Game: Italian Variation
e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 Nxe4 | Four Knights Game: Italian Variation, Noa Gambit
e4 e5 Nf3 Nc6 Nc3 Nf6 g3 | Four Knights Game: Glek System
e4 e5 Nf3 Nc6 Nc3 Nf6 a3 | Four Knights Game: Gunsberg Variation
e4 e5 Nf3 Nf6 | Petrov's Defense
e4 e5 Nf3 Nf6 Nxe5 | Petrov's Defense
e4 e5 Nf3 Nf6 Nxe5 d6 | Petrov's Defense
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 | Petrov's Defense: Classical Attack
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 | Petrov's Defense: Classical Attack
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6 O-O Be7 | Petrov's Defense: Classical Attack, Jaenisch Variation
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Nc3 | Petrov's Defense: Nimzowitsch Attack
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 Qe2 | Petrov's Defense: Cozio Attack
e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 c4 | Petrov's Defense: Kaufmann Attack
e4 e5 Nf3 Nf6 Nxe5 d6 Nxf7 | Petrov's Defense: Cochrane Gambit
e4 e5 Nf3 Nf6 Nxe5 Nc6 | Petrov's Defense: Stafford Gambit
e4 e5 Nf3 Nf6 d4 | Petrov's Defense: Steinitz Attack
e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5 | Petrov's Defense: Steinitz Attack
e4 e5 Nf3 Nf6 Nc3 | Petrov's Defense: Three Knights Game
e4 e5 Nf3 d6 | Philidor Defense
e4 e5 Nf3 d6 d4 | Philidor Defense
e4 e5 Nf3 d6 d4 exd4 | Philidor Defense: Exchange Variation
e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7 | Philidor Defense: Exchange Variation
e4 e5 Nf3 d6 d4 Nf6 | Philidor Defense: Nimzowitsch Variation
e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 | Philidor Defense: Lion Variation
e4 e5 Nf3 d6 d4 Nd7 | Philidor Defense: Hanham Variation
e4 e5 Nf3 d6 Bc4 | Philidor Defense
e4 e5 Nf3 f5 | Latvian Gambit
e4 e5 Nf3 d5 | Elephant Gambit
e4 e5 Nf3 f6 | Damiano Defense
e4 e5 Nf3 Qe7 | Gunderam Defense
e4 e5 Nc3 | Vienna Game
e4 e5 Nc3 Nf6 | Vienna Game: Falkbeer Variation
e4 e5 Nc3 Nf6 f4 | Vienna Game: Vienna Gambit
e4 e5 Nc3 Nf6 f4 d5 | Vienna Game: Vienna Gambit, Main Line
e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 | Vienna Game: Vienna Gambit, Main Line
e4 e5 Nc3 Nf6 Bc4 | Vienna Game: Stanley Variation
e4 e5 Nc3 Nf6 Bc4 Nxe4 | Vienna Game: Stanley Variation, Frankenstein-Dracula Variation
e4 e5 Nc3 Nf6 Bc4 Nxe4 Qh5 Nd6 Bb3 Nc6 | Vienna Game: Frankenstein-Dracula Variation
e4 e5 Nc3 Nf6 g3 | Vienna Game: Mieses Variation
e4 e5 Nc3 Nc6 | Vienna Game: Max Lange Defense
e4 e5 Nc3 Nc6 f4 | Vienna Game: Vienna Gambit
e4 e5 Nc3 Nc6 g3 | Vienna Game: Paulsen Variation
e4 e5 Nc3 Nc6 Bc4 | Vienna Game: Max Lange Defense
e4 e5 Nc3 Bc5 | Vienna Game: Anderssen Defense
e4 e5 f4 | King's Gambit
e4 e5 f4 exf4 | King's Gambit Accepted
e4 e5 f4 exf4 Nf3 | King's Gambit Accepted: King's Knight's Gambit
e4 e5 f4 exf4 Nf3 g5 | King's Gambit Accepted
e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 | King's Gambit Accepted: Kieseritzky Gambit
e4 e5 f4 exf4 Nf3 g5 Bc4 | King's Gambit Accepted
e4 e5 f4 exf4 Nf3 g5 Bc4 g4 O-O | King's Gambit Accepted: Muzio Gambit
e4 e5 f4 exf4 Nf3 d6 | King's Gambit Accepted: Fischer Defense
e4 e5 f4 exf4 Nf3 d5 | King's Gambit Accepted: Modern Defense
e4 e5 f4 exf4 Nf3 Be7 | King's Gambit Accepted: Cunningham Defense
e4 e5 f4 exf4 Nf3 Nf6 | King's Gambit Accepted: Schallopp Defense
e4 e5 f4 exf4 Bc4 | King's Gambit Accepted: Bishop's Gambit
e4 e5 f4 d5 | King's Gambit Declined: Falkbeer Countergambit
e4 e5 f4 Bc5 | King's Gambit Declined: Classical Variation
e4 e5 f4 Nc6 | King's Gambit Declined: Queen's Knight Defense
e4 e5 Bc4 | Bishop's Opening
e4 e5 Bc4 Nf6 | Bishop's Opening: Berlin Defense
e4 e5 Bc4 Nf6 d3 | Bishop's Opening: Berlin Defense
e4 e5 Bc4 Bc5 | Bishop's Opening: Boi Variation
e4 e5 d4 | Center Game
e4 e5 d4 exd4 Qxd4 | Center Game
e4 e5 d4 exd4 Qxd4 Nc6 Qe3 | Center Game: Paulsen Attack Variation
e4 e5 d4 exd4 c3 | Danish Gambit
e4 e5 d4 exd4 c3 dxc3 Bc4 | Danish Gambit Accepted
e4 e5 Qh5 | Wayward Queen Attack
e4 e5 Ke2 | Bongcloud Attack
e4 c5 | Sicilian Defense
e4 c5 Nf3 | Sicilian Defense
e4 c5 Nf3 d6 | Sicilian Defense: Modern Variations
e4 c5 Nf3 d6 d4 | Sicilian Defense: Open
e4 c5 Nf3 d6 d4 cxd4 | Sicilian Defense: Open
e4 c5 Nf3 d6 d4 cxd4 Nxd4 | Sicilian Defense: Open
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 | Sicilian Defense: Open
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 | Sicilian Defense: Open
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 f3 | Sicilian Defense: Prins Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 | Sicilian Defense: Najdorf Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 | Sicilian Defense: Najdorf Variation, English Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 | Sicilian Defense: Najdorf Variation, English Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e6 f3 b5 | Sicilian Defense: Najdorf Variation, English Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 Ng4 | Sicilian Defense: Najdorf Variation, English Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 | Sicilian Defense: Najdorf Variation, Main Line
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 | Sicilian Defense: Najdorf Variation, Main Line
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 | Sicilian Defense: Najdorf Variation, Poisoned Pawn Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 Qd2 Qxb2 | Sicilian Defense: Najdorf Variation, Poisoned Pawn Accepted
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 | Sicilian Defense: Najdorf Variation, Main Line
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Be7 Qf3 Qc7 O-O-O Nbd7 | Sicilian Defense: Najdorf Variation, Main Line
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 | Sicilian Defense: Najdorf Variation, Opocensky Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 | Sicilian Defense: Najdorf Variation, Opocensky Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4 | Sicilian Defense: Najdorf Variation, Sozin Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4 e6 Bb3 | Sicilian Defense: Najdorf Variation, Sozin Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 h3 | Sicilian Defense: Najdorf Variation, Adams Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 f4 | Sicilian Defense: Najdorf Variation, Amsterdam Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 g3 | Sicilian Defense: Najdorf Variation, Zagreb Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 a4 | Sicilian Defense: Najdorf Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 | Sicilian Defense: Dragon Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 | Sicilian Defense: Dragon Variation, Yugoslav Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 | Sicilian Defense: Dragon Variation, Yugoslav Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O | Sicilian Defense: Dragon Variation, Yugoslav Attack, Main Line
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 O-O-O | Sicilian Defense: Dragon Variation, Yugoslav Attack, 9.O-O-O
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 O-O-O d5 | Sicilian Defense: Dragon Variation, Yugoslav Attack, 9.O-O-O
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 | Sicilian Defense: Dragon Variation, Classical Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 Be3 Nc6 O-O O-O | Sicilian Defense: Dragon Variation, Classical Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 f4 | Sicilian Defense: Dragon Variation, Levenfish Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 | Sicilian Defense: Classical Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 | Sicilian Defense: Richter-Rauzer Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 | Sicilian Defense: Richter-Rauzer Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5 e6 Qd2 a6 O-O-O | Sicilian Defense: Richter-Rauzer Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bc4 | Sicilian Defense: Sozin Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bc4 e6 Be3 | Sicilian Defense: Velimirovic Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Be2 | Sicilian Defense: Classical Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 | Sicilian Defense: Scheveningen Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 g4 | Sicilian Defense: Scheveningen Variation, Keres Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 Be2 | Sicilian Defense: Scheveningen Variation, Classical Variation
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 Be3 | Sicilian Defense: Scheveningen Variation, English Attack
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e5 | Sicilian Defense: Venice Attack
e4 c5 Nf3 d6 Bb5+ | Sicilian Defense: Moscow Variation
e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 | Sicilian Defense: Moscow Variation
e4 c5 Nf3 d6 Bb5+ Nd7 | Sicilian Defense: Moscow Variation
e4 c5 Nf3 d6 c3 | Sicilian Defense: Delayed Alapin Variation
e4 c5 Nf3 Nc6 | Sicilian Defense: Old Sicilian
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 | Sicilian Defense: Open
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 | Sicilian Defense: Open
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 | Sicilian Defense: Lasker-Pelikan Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 | Sicilian Defense: Sveshnikov Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 | Sicilian Defense: Sveshnikov Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Bxf6 gxf6 Nd5 f5 | Sicilian Defense: Sveshnikov Variation, Main Line
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Nd5 | Sicilian Defense: Sveshnikov Variation, 7.Nd5
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6 | Sicilian Defense: Classical Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 | Sicilian Defense: Löwenthal Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 | Sicilian Defense: Kalashnikov Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 | Sicilian Defense: Accelerated Dragon
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4 | Sicilian Defense: Accelerated Dragon, Maróczy Bind
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 c4 Bg7 Be3 Nf6 Nc3 | Sicilian Defense: Accelerated Dragon, Maróczy Bind
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 | Sicilian Defense: Accelerated Dragon
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6 Bc4 | Sicilian Defense: Accelerated Dragon, Modern Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nxc6 | Sicilian Defense: Accelerated Dragon, Exchange Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e6 | Sicilian Defense: Taimanov Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Qc7 | Sicilian Defense: Taimanov Variation
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Qb6 | Sicilian Defense: Godiva Variation
e4 c5 Nf3 Nc6 Bb5 | Sicilian Defense: Nyezhmetdinov-Rossolimo Attack
e4 c5 Nf3 Nc6 Bb5 g6 | Sicilian Defense: Nyezhmetdinov-Rossolimo Attack, Fianchetto Variation
e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1 | Sicilian Defense: Nyezhmetdinov-Rossolimo Attack, Fianchetto Variation
e4 c5 Nf3 Nc6 Bb5 e6 | Sicilian Defense: Nyezhmetdinov-Rossolimo Attack
e4 c5 Nf3 Nc6 Bb5 d6 | Sicilian Defense: Nyezhmetdinov-Rossolimo Attack
e4 c5 Nf3 Nc6 c3 | Sicilian Defense: Alapin Variation
e4 c5 Nf3 Nc6 Nc3 | Sicilian Defense: Closed
e4 c5 Nf3 e6 | Sicilian Defense: French Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 | Sicilian Defense: Open
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 | Sicilian Defense: Kan Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 | Sicilian Defense: Kan Variation, Modern Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Nc3 | Sicilian Defense: Kan Variation, Knight Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 c4 | Sicilian Defense: Kan Variation, Maróczy Bind
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 | Sicilian Defense: Taimanov Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 | Sicilian Defense: Taimanov Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 | Sicilian Defense: Taimanov Variation, Bastrikov Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 | Sicilian Defense: Taimanov Variation, Bastrikov Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nb5 | Sicilian Defense: Taimanov Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 | Sicilian Defense: Open
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 | Sicilian Defense: Four Knights Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 d6 | Sicilian Defense: Scheveningen Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Bb4 | Sicilian Defense: Pin Variation
e4 c5 Nf3 e6 c3 | Sicilian Defense: Alapin Variation
e4 c5 Nf3 e6 d3 | Sicilian Defense: Delayed Alapin Variation
e4 c5 Nf3 g6 | Sicilian Defense: Hyperaccelerated Dragon
e4 c5 Nf3 Nf6 | Sicilian Defense: Nimzowitsch Variation
e4 c5 Nf3 a6 | Sicilian Defense: O'Kelly Variation
e4 c5 c3 | Sicilian Defense: Alapin Variation
e4 c5 c3 Nf6 | Sicilian Defense: Alapin Variation
e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 | Sicilian Defense: Alapin Variation
e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 | Sicilian Defense: Alapin Variation
e4 c5 c3 d5 | Sicilian Defense: Alapin Variation, Barmen Defense
e4 c5 c3 d5 exd5 Qxd5 d4 | Sicilian Defense: Alapin Variation, Barmen Defense
e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 | Sicilian Defense: Alapin Variation, Barmen Defense
e4 c5 c3 e6 | Sicilian Defense: Alapin Variation
e4 c5 c3 d6 | Sicilian Defense: Alapin Variation
e4 c5 Nc3 | Sicilian Defense: Closed
e4 c5 Nc3 Nc6 | Sicilian Defense: Closed
e4 c5 Nc3 Nc6 g3 | Sicilian Defense: Closed
e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 | Sicilian Defense: Closed, Traditional
e4 c5 Nc3 Nc6 f4 | Sicilian Defense: Grand Prix Attack
e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 | Sicilian Defense: Grand Prix Attack
e4 c5 Nc3 d6 | Sicilian Defense: Closed
e4 c5 Nc3 e6 | Sicilian Defense: Closed
e4 c5 f4 | Sicilian Defense: McDonnell Attack
e4 c5 d4 | Sicilian Defense: Smith-Morra Gambit
e4 c5 d4 cxd4 c3 | Sicilian Defense: Smith-Morra Gambit
e4 c5 d4 cxd4 c3 dxc3 Nxc3 | Sicilian Defense: Smith-Morra Gambit Accepted
e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 | Sicilian Defense: Smith-Morra Gambit Accepted
e4 c5 d4 cxd4 c3 Nf6 | Sicilian Defense: Smith-Morra Gambit Declined
e4 c5 d4 cxd4 Nf3 | Sicilian Defense: Open
e4 c5 b4 | Sicilian Defense: Wing Gambit
e4 c5 d3 | Sicilian Defense: Mengarini Variation
e4 c5 c4 | Sicilian Defense: Snyder Variation
e4 c5 Ne2 | Sicilian Defense: Keres Variation
e4 e6 | French Defense
e4 e6 d4 | French Defense
e4 e6 d4 d5 | French Defense
e4 e6 d4 d5 Nc3 | French Defense: Paulsen Variation
e4 e6 d4 d5 Nc3 Bb4 | French Defense: Winawer Variation
e4 e6 d4 d5 Nc3 Bb4 e5 | French Defense: Winawer Variation, Advance Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 | French Defense: Winawer Variation, Advance Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 | French Defense: Winawer Variation, Advance Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 | French Defense: Winawer Variation, Advance Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 | French Defense: Winawer Variation, Poisoned Pawn Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 Qc7 | French Defense: Winawer Variation, Poisoned Pawn Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Nf3 | French Defense: Winawer Variation, Positional Variation
e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Ba5 | French Defense: Winawer Variation, Retreat Variation
e4 e6 d4 d5 Nc3 Bb4 e5 b6 | French Defense: Winawer Variation, Petrosian Variation
e4 e6 d4 d5 Nc3 Bb4 e5 Qd7 | French Defense: Winawer Variation, Bogoljubow Variation
e4 e6 d4 d5 Nc3 Bb4 exd5 | French Defense: Winawer Variation, Exchange Variation
e4 e6 d4 d5 Nc3 Nf6 | French Defense: Classical Variation
e4 e6 d4 d5 Nc3 Nf6 Bg5 | French Defense: Classical Variation
e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 | French Defense: Classical Variation, Main Line
e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 | French Defense: Classical Variation, Main Line
e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 | French Defense: Classical Variation, Main Line
e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 h4 | French Defense: Alekhine-Chatard Attack
e4 e6 d4 d5 Nc3 Nf6 Bg5 Bb4 | French Defense: MacCutcheon Variation
e4 e6 d4 d5 Nc3 Nf6 Bg5 dxe4 | French Defense: Burn Variation
e4 e6 d4 d5 Nc3 Nf6 Bg5 dxe4 Nxe4 Be7 Bxf6 gxf6 | French Defense: Burn Variation
e4 e6 d4 d5 Nc3 Nf6 e5 | French Defense: Steinitz Variation
e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 | French Defense: Steinitz Variation
e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 | French Defense: Steinitz Variation, Boleslavsky Variation
e4 e6 d4 d5 Nc3 Nf6 Bd3 | French Defense: Classical Variation
e4 e6 d4 d5 Nc3 dxe4 | French Defense: Rubinstein Variation
e4 e6 d4 d5 Nc3 dxe4 Nxe4 | French Defense: Rubinstein Variation
e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7 | French Defense: Rubinstein Variation
e4 e6 d4 d5 Nc3 dxe4 Nxe4 Bd7 | French Defense: Rubinstein Variation, Fort Knox Variation
e4 e6 d4 d5 Nd2 | French Defense: Tarrasch Variation
e4 e6 d4 d5 Nd2 c5 | French Defense: Tarrasch Variation, Open System
e4 e6 d4 d5 Nd2 c5 exd5 exd5 | French Defense: Tarrasch Variation, Open System
e4 e6 d4 d5 Nd2 c5 exd5 Qxd5 | French Defense: Tarrasch Variation, Open System
e4 e6 d4 d5 Nd2 Nf6 | French Defense: Tarrasch Variation, Closed Variation
e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 | French Defense: Tarrasch Variation, Closed Variation, Main Line
e4 e6 d4 d5 Nd2 Nc6 | French Defense: Tarrasch Variation, Guimard Defense
e4 e6 d4 d5 Nd2 Be7 | French Defense: Tarrasch Variation, Morozevich Variation
e4 e6 d4 d5 Nd2 dxe4 | French Defense: Rubinstein Variation
e4 e6 d4 d5 e5 | French Defense: Advance Variation
e4 e6 d4 d5 e5 c5 | French Defense: Advance Variation
e4 e6 d4 d5 e5 c5 c3 | French Defense: Advance Variation
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 | French Defense: Advance Variation
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 | French Defense: Advance Variation, Main Line
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 | French Defense: Advance Variation, Main Line
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 cxd4 cxd4 Bd7 O-O Nxd4 | French Defense: Advance Variation, Milner-Barry Gambit
e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Bd7 | French Defense: Advance Variation, Euwe Variation
e4 e6 d4 d5 e5 c5 Nf3 | French Defense: Advance Variation, Nimzowitsch System
e4 e6 d4 d5 e5 c5 Qg4 | French Defense: Advance Variation, Nimzowitsch Gambit
e4 e6 d4 d5 exd5 | French Defense: Exchange Variation
e4 e6 d4 d5 exd5 exd5 | French Defense: Exchange Variation
e4 e6 d4 d5 exd5 exd5 Nf3 | French Defense: Exchange Variation
e4 e6 d4 d5 exd5 exd5 Bd3 | French Defense: Exchange Variation
e4 e6 d4 d5 exd5 exd5 c4 | French Defense: Exchange Variation, Monte Carlo Variation
e4 e6 d4 d5 Be3 | French Defense: Alapin Gambit
e4 e6 d3 | French Defense: King's Indian Attack
e4 e6 d3 d5 Nd2 | French Defense: King's Indian Attack
e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5 g3 Nc6 Bg2 Be7 O-O O-O | King's Indian Attack: French Variation
e4 e6 Qe2 | French Defense: Chigorin Variation
e4 e6 Nf3 | French Defense: Knight Variation
e4 e6 Nc3 | French Defense: Two Knights Variation
e4 c6 | Caro-Kann Defense
e4 c6 d4 | Caro-Kann Defense
e4 c6 d4 d5 | Caro-Kann Defense
e4 c6 d4 d5 Nc3 | Caro-Kann Defense: Main Line
e4 c6 d4 d5 Nc3 dxe4 | Caro-Kann Defense: Main Line
e4 c6 d4 d5 Nc3 dxe4 Nxe4 | Caro-Kann Defense: Main Line
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 | Caro-Kann Defense: Classical Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 | Caro-Kann Defense: Classical Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 | Caro-Kann Defense: Classical Variation, Main Line
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 | Caro-Kann Defense: Classical Variation, Main Line
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 | Caro-Kann Defense: Karpov Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Ng5 Ngf6 Bd3 e6 N1f3 Bd6 Qe2 h6 Ne4 Nxe4 Qxe4 | Caro-Kann Defense: Karpov Variation, Modern Main Line
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3 Ngf6 Nxf6+ Nxf6 | Caro-Kann Defense: Karpov Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 | Caro-Kann Defense: Two Knights Attack
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ gxf6 | Caro-Kann Defense: Bronstein-Larsen Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6 | Caro-Kann Defense: Tartakower Variation
e4 c6 d4 d5 Nc3 g6 | Caro-Kann Defense: Gurgenidze System
e4 c6 d4 d5 Nd2 | Caro-Kann Defense: Main Line
e4 c6 d4 d5 e5 | Caro-Kann Defense: Advance Variation
e4 c6 d4 d5 e5 Bf5 | Caro-Kann Defense: Advance Variation
e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 | Caro-Kann Defense: Advance Variation, Short Variation
e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4 | Caro-Kann Defense: Advance Variation, Bayonet Attack
e4 c6 d4 d5 e5 Bf5 h4 | Caro-Kann Defense: Advance Variation, Tal Variation
e4 c6 d4 d5 e5 Bf5 c4 | Caro-Kann Defense: Advance Variation, Bronstein Variation
e4 c6 d4 d5 e5 c5 | Caro-Kann Defense: Advance Variation, Botvinnik-Carls Defense
e4 c6 d4 d5 exd5 | Caro-Kann Defense: Exchange Variation
e4 c6 d4 d5 exd5 cxd5 | Caro-Kann Defense: Exchange Variation
e4 c6 d4 d5 exd5 cxd5 Bd3 | Caro-Kann Defense: Exchange Variation
e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 | Caro-Kann Defense: Exchange Variation
e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 | Caro-Kann Defense: Exchange Variation, Rubinstein Variation
e4 c6 d4 d5 exd5 cxd5 c4 | Caro-Kann Defense: Panov Attack
e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 | Caro-Kann Defense: Panov Attack
e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 | Caro-Kann Defense: Panov Attack, Main Line
e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 Nc6 | Caro-Kann Defense: Panov Attack
e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 g6 | Caro-Kann Defense: Panov Attack, Fianchetto Defense
e4 c6 d4 d5 f3 | Caro-Kann Defense: Maróczy Variation
e4 c6 Nc3 | Caro-Kann Defense: Two Knights Attack
e4 c6 Nc3 d5 Nf3 | Caro-Kann Defense: Two Knights Attack
e4 c6 Nc3 d5 Nf3 Bg4 | Caro-Kann Defense: Two Knights Attack, Mindeno Variation
e4 c6 c4 | Caro-Kann Defense: Accelerated Panov Attack
e4 c6 d3 | Caro-Kann Defense: Breyer Variation
e4 c6 Nf3 | Caro-Kann Defense: Hillbilly Attack
e4 d6 | Pirc Defense
e4 d6 d4 Nf6 | Pirc Defense
e4 d6 d4 Nf6 Nc3 | Pirc Defense
e4 d6 d4 Nf6 Nc3 g6 | Pirc Defense: Main Line
e4 d6 d4 Nf6 Nc3 g6 f4 | Pirc Defense: Austrian Attack
e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 | Pirc Defense: Austrian Attack
e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O | Pirc Defense: Austrian Attack
e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 c5 | Pirc Defense: Austrian Attack, Dragon Formation
e4 d6 d4 Nf6 Nc3 g6 Nf3 | Pirc Defense: Classical Variation
e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O | Pirc Defense: Classical Variation
e4 d6 d4 Nf6 Nc3 g6 Be3 | Pirc Defense: 150 Attack
e4 d6 d4 Nf6 Nc3 g6 Be3 c6 Qd2 | Pirc Defense: 150 Attack
e4 d6 d4 Nf6 Nc3 g6 Bg5 | Pirc Defense: Byrne Variation
e4 d6 d4 Nf6 Nc3 g6 g3 | Pirc Defense: Chinese Variation
e4 d6 d4 Nf6 Nc3 c6 | Pirc Defense: Czech Defense
e4 d6 d4 Nf6 Nc3 e5 | Pirc Defense: Pirc-Philidor
e4 d6 d4 Nf6 Nd2 | Pirc Defense
e4 d6 d4 Nf6 Bd3 | Pirc Defense
e4 g6 | Modern Defense
e4 g6 d4 | Modern Defense
e4 g6 d4 Bg7 | Modern Defense
e4 g6 d4 Bg7 Nc3 | Modern Defense: Standard Line
e4 g6 d4 Bg7 Nc3 d6 | Modern Defense: Standard Line
e4 g6 d4 Bg7 Nc3 d6 Be3 a6 | Modern Defense: Standard Line
e4 g6 d4 Bg7 Nc3 d6 f4 | Modern Defense: Three Pawns Attack
e4 g6 d4 Bg7 Nc3 c6 | Modern Defense: Gurgenidze Defense
e4 g6 d4 Bg7 Nf3 | Modern Defense
e4 g6 d4 Bg7 Nf3 d6 c3 | Modern Defense
e4 g6 d4 Bg7 c4 | Modern Defense
e4 Nf6 | Alekhine Defense
e4 Nf6 e5 | Alekhine Defense
e4 Nf6 e5 Nd5 | Alekhine Defense
e4 Nf6 e5 Nd5 d4 | Alekhine Defense
e4 Nf6 e5 Nd5 d4 d6 | Alekhine Defense
e4 Nf6 e5 Nd5 d4 d6 Nf3 | Alekhine Defense: Modern Variation
e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 | Alekhine Defense: Modern Variation, Main Line
e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7 | Alekhine Defense: Modern Variation, Main Line
e4 Nf6 e5 Nd5 d4 d6 Nf3 g6 | Alekhine Defense: Modern Variation, Alburt Variation
e4 Nf6 e5 Nd5 d4 d6 Nf3 dxe5 | Alekhine Defense: Modern Variation, Larsen Variation
e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 | Alekhine Defense
e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4 | Alekhine Defense: Four Pawns Attack
e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4 dxe5 fxe5 Nc6 Be3 Bf5 Nc3 e6 Nf3 | Alekhine Defense: Four Pawns Attack, Main Line
e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 | Alekhine Defense: Exchange Variation
e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 cxd6 | Alekhine Defense: Exchange Variation
e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 exd6 | Alekhine Defense: Exchange Variation
e4 Nf6 e5 Nd5 c4 Nb6 | Alekhine Defense: Two Pawns Attack
e4 Nf6 e5 Nd5 Nc3 | Alekhine Defense: Scandinavian Variation
e4 Nf6 e5 Nd5 Nf3 | Alekhine Defense: Two Knights Variation
e4 Nf6 e5 Ng8 | Alekhine Defense: Brooklyn Variation
e4 Nf6 Nc3 | Alekhine Defense: Scandinavian Variation
e4 Nf6 Nc3 d5 | Alekhine Defense: Scandinavian Variation
e4 d5 | Scandinavian Defense
e4 d5 exd5 | Scandinavian Defense
e4 d5 exd5 Qxd5 | Scandinavian Defense: Main Line
e4 d5 exd5 Qxd5 Nc3 | Scandinavian Defense: Main Line
e4 d5 exd5 Qxd5 Nc3 Qa5 | Scandinavian Defense: Main Line
e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 | Scandinavian Defense: Main Line
e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5 | Scandinavian Defense: Main Line, Mieses Variation
e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 Bf5 | Scandinavian Defense: Main Line
e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 | Scandinavian Defense: Main Line
e4 d5 exd5 Qxd5 Nc3 Qd6 | Scandinavian Defense: Gubinsky-Melts Defense
e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 a6 | Scandinavian Defense: Gubinsky-Melts Defense
e4 d5 exd5 Qxd5 Nc3 Qd8 | Scandinavian Defense: Valencian Variation
e4 d5 exd5 Qxd5 Nc3 Qe5+ | Scandinavian Defense: Patzer Variation
e4 d5 exd5 Qxd5 d4 | Scandinavian Defense
e4 d5 exd5 Qxd5 Nf3 | Scandinavian Defense
e4 d5 exd5 Nf6 | Scandinavian Defense: Modern Variation
e4 d5 exd5 Nf6 d4 | Scandinavian Defense: Modern Variation
e4 d5 exd5 Nf6 d4 Bg4 | Scandinavian Defense: Portuguese Gambit
e4 d5 exd5 Nf6 d4 Nxd5 | Scandinavian Defense: Marshall Variation
e4 d5 exd5 Nf6 c4 | Scandinavian Defense: Modern Variation
e4 d5 exd5 Nf6 c4 e6 | Scandinavian Defense: Icelandic-Palme Gambit
e4 d5 exd5 Nf6 c4 c6 | Scandinavian Defense: Panov Transfer
e4 d5 exd5 Nf6 Bb5+ | Scandinavian Defense: Modern Variation
e4 d5 e5 | Scandinavian Defense: Advance Variation
e4 d5 Nc3 | Scandinavian Defense
e4 b6 | Owen Defense
e4 Nc6 | Nimzowitsch Defense
e4 Nc6 Nf3 d6 | Nimzowitsch Defense: Williams Variation
e4 Nc6 d4 d5 | Nimzowitsch Defense: Scandinavian Variation
e4 a6 | St. George Defense
e4 g5 | Borg Defense
e4 h6 | Carr Defense
e4 b5 | Polish Defense
e4 f6 | Barnes Defense
e4 Na6 | Lemming Defense
e4 f5 | Duras Gambit
d4 | Queen's Pawn Opening
d4 d5 | Queen's Pawn Game
d4 d5 Nf3 | Queen's Pawn Game: Zukertort Variation
d4 d5 Nf3 Nf6 | Queen's Pawn Game
d4 d5 Nf3 Nf6 e3 | Queen's Pawn Game: Colle System
d4 d5 Nf3 Nf6 e3 e6 Bd3 | Colle System
d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 c3 | Colle System: Traditional Colle
d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 b3 | Colle System: Rubinstein-Zukertort Variation
d4 d5 Nf3 Nf6 Bf4 | London System
d4 d5 Nf3 Nf6 Bg5 | Queen's Pawn Game: Torre Attack
d4 d5 Nf3 Nf6 g3 | Queen's Pawn Game: Catalan Formation
d4 d5 Bf4 | London System
d4 d5 Bf4 Nf6 e3 | London System
d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 | London System
d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 | London System
d4 d5 Bf4 c5 | London System
d4 d5 Bf4 c5 e3 Nc6 c3 | London System
d4 d5 Nc3 | Queen's Pawn Game: Chigorin Variation
d4 d5 Nc3 Nf6 | Queen's Pawn Game: Chigorin Variation
d4 d5 Nc3 Nf6 Bf4 | Jobava London System
d4 d5 Nc3 Nf6 Bg5 | Richter-Veresov Attack
d4 d5 Nc3 Nf6 e4 | Blackmar-Diemer Gambit
d4 d5 e4 | Blackmar-Diemer Gambit
d4 d5 e4 dxe4 Nc3 Nf6 f3 | Blackmar-Diemer Gambit
d4 d5 e4 dxe4 Nc3 Nf6 f3 exf3 Nxf3 | Blackmar-Diemer Gambit Accepted
d4 d5 e3 | Queen's Pawn Game: Stonewall Attack
d4 d5 e3 Nf6 Bd3 | Queen's Pawn Game: Stonewall Attack
d4 d5 Bg5 | Queen's Pawn Game: Levitsky Attack
d4 d5 c4 | Queen's Gambit
d4 d5 c4 e6 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Bg5 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 | Queen's Gambit Declined: Orthodox Defense
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O | Queen's Gambit Declined: Orthodox Defense
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 | Queen's Gambit Declined: Orthodox Defense
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 | Queen's Gambit Declined: Orthodox Defense
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 | Queen's Gambit Declined: Orthodox Defense, Main Line
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5 | Queen's Gambit Declined: Orthodox Defense, Main Line
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 | Queen's Gambit Declined: Tartakower Defense
d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 Ne4 | Queen's Gambit Declined: Lasker Defense
d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 | Queen's Gambit Declined: Modern Variation
d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 e3 c6 Nf3 Qa5 | Queen's Gambit Declined: Cambridge Springs Defense
d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 | Queen's Gambit Declined: Exchange Variation
d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 | Queen's Gambit Declined: Exchange Variation
d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 Qc2 | Queen's Gambit Declined: Exchange Variation, Reshevsky Variation
d4 d5 c4 e6 Nc3 Nf6 Nf3 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 | Queen's Gambit Declined: Harrwitz Attack
d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 c5 | Queen's Gambit Declined: Harrwitz Attack, Main Line
d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4 | Queen's Gambit Declined: Ragozin Defense
d4 d5 c4 e6 Nc3 Nf6 Nf3 c5 | Queen's Gambit Declined: Semi-Tarrasch Defense
d4 d5 c4 e6 Nc3 Nf6 Nf3 c5 cxd5 Nxd5 | Queen's Gambit Declined: Semi-Tarrasch Defense
d4 d5 c4 e6 Nc3 Nf6 Nf3 c6 | Semi-Slav Defense
d4 d5 c4 e6 Nc3 Nf6 Nf3 dxc4 | Queen's Gambit Declined: Vienna Variation
d4 d5 c4 e6 Nc3 Nf6 Nf3 Nbd7 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Be7 | Queen's Gambit Declined: Alatortsev Variation
d4 d5 c4 e6 Nc3 c5 | Tarrasch Defense
d4 d5 c4 e6 Nc3 c5 cxd5 exd5 | Tarrasch Defense
d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O | Tarrasch Defense: Classical Variation
d4 d5 c4 e6 Nc3 c5 cxd5 cxd4 | Tarrasch Defense: Schara Gambit
d4 d5 c4 e6 Nc3 c6 | Semi-Slav Defense
d4 d5 c4 e6 Nc3 c6 e4 | Semi-Slav Defense: Marshall Gambit
d4 d5 c4 e6 Nf3 | Queen's Gambit Declined
d4 d5 c4 e6 Nf3 Nf6 | Queen's Gambit Declined
d4 d5 c4 e6 Nf3 Nf6 g3 | Catalan Opening
d4 d5 c4 e6 Nf3 Nf6 Bg5 | Queen's Gambit Declined
d4 d5 c4 c6 | Slav Defense
d4 d5 c4 c6 Nf3 | Slav Defense
d4 d5 c4 c6 Nf3 Nf6 | Slav Defense
d4 d5 c4 c6 Nf3 Nf6 Nc3 | Slav Defense: Three Knights Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 | Slav Defense: Main Line
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 | Slav Defense: Main Line
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 | Slav Defense: Czech Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O | Slav Defense: Czech Variation, Classical System
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 Ne5 | Slav Defense: Czech Variation, Krause Attack
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bg4 | Slav Defense: Steiner Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 e4 | Slav Defense: Main Line
d4 d5 c4 c6 Nf3 Nf6 Nc3 a6 | Slav Defense: Chebanenko Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 | Semi-Slav Defense
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 | Semi-Slav Defense: Normal Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 | Semi-Slav Defense: Normal Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 | Semi-Slav Defense: Normal Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 | Semi-Slav Defense: Meran Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Qc2 | Semi-Slav Defense: Anti-Meran Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 a6 | Semi-Slav Defense: Accelerated Move Order
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 | Semi-Slav Defense: Anti-Moscow Gambit
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 dxc4 | Semi-Slav Defense: Botvinnik System
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 dxc4 e4 b5 | Semi-Slav Defense: Botvinnik System
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 h6 | Semi-Slav Defense: Moscow Variation
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 h6 Bxf6 Qxf6 | Semi-Slav Defense: Moscow Variation
d4 d5 c4 c6 Nf3 Nf6 e3 | Slav Defense: Quiet Variation
d4 d5 c4 c6 Nf3 Nf6 e3 Bf5 | Slav Defense: Quiet Variation
d4 d5 c4 c6 Nf3 Nf6 cxd5 cxd5 | Slav Defense: Exchange Variation
d4 d5 c4 c6 Nc3 | Slav Defense
d4 d5 c4 c6 Nc3 Nf6 | Slav Defense
d4 d5 c4 c6 Nc3 dxc4 | Slav Defense: Winawer Countergambit
d4 d5 c4 c6 cxd5 | Slav Defense: Exchange Variation
d4 d5 c4 c6 cxd5 cxd5 | Slav Defense: Exchange Variation
d4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Bf4 | Slav Defense: Exchange Variation
d4 d5 c4 dxc4 | Queen's Gambit Accepted
d4 d5 c4 dxc4 Nf3 | Queen's Gambit Accepted
d4 d5 c4 dxc4 Nf3 Nf6 | Queen's Gambit Accepted
d4 d5 c4 dxc4 Nf3 Nf6 e3 | Queen's Gambit Accepted
d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 | Queen's Gambit Accepted: Classical Defense
d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 | Queen's Gambit Accepted: Classical Defense, Main Line
d4 d5 c4 dxc4 Nf3 Nf6 e3 Bg4 | Queen's Gambit Accepted: Janowski-Larsen Variation
d4 d5 c4 dxc4 Nf3 a6 | Queen's Gambit Accepted: Alekhine Defense
d4 d5 c4 dxc4 e4 | Queen's Gambit Accepted: Central Variation
d4 d5 c4 dxc4 e4 e5 | Queen's Gambit Accepted: Central Variation
d4 d5 c4 dxc4 e4 Nf6 | Queen's Gambit Accepted: Central Variation
d4 d5 c4 dxc4 e3 | Queen's Gambit Accepted: Old Variation
d4 d5 c4 dxc4 Nc3 | Queen's Gambit Accepted
d4 d5 c4 e5 | Queen's Gambit Declined: Albin Countergambit
d4 d5 c4 e5 dxe5 d4 | Queen's Gambit Declined: Albin Countergambit
d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 | Queen's Gambit Declined: Albin Countergambit, Normal Line
d4 d5 c4 Nc6 | Queen's Gambit Declined: Chigorin Defense
d4 d5 c4 Nc6 Nc3 dxc4 Nf3 Nf6 | Queen's Gambit Declined: Chigorin Defense
d4 d5 c4 Bf5 | Queen's Gambit Declined: Baltic Defense
d4 d5 c4 c5 | Queen's Gambit Declined: Austrian Defense
d4 d5 c4 Nf6 | Queen's Gambit Declined: Marshall Defense
d4 Nf6 | Indian Defense
d4 Nf6 Nf3 | Indian Defense: Knights Variation
d4 Nf6 Nf3 e6 | Indian Defense
d4 Nf6 Nf3 e6 Bg5 | Torre Attack
d4 Nf6 Nf3 e6 Bf4 | London System
d4 Nf6 Nf3 e6 e3 | Indian Defense
d4 Nf6 Nf3 g6 | Indian Defense
d4 Nf6 Nf3 g6 Bg5 | Torre Attack
d4 Nf6 Nf3 g6 Bf4 | London System
d4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O O-O | King's Indian Defense: Fianchetto Variation
d4 Nf6 Nf3 d5 | Queen's Pawn Game
d4 Nf6 Nf3 d5 Bf4 | London System
d4 Nf6 Bf4 | London System
d4 Nf6 Bf4 d5 e3 | London System
d4 Nf6 Bf4 g6 | London System
d4 Nf6 Bg5 | Trompowsky Attack
d4 Nf6 Bg5 Ne4 | Trompowsky Attack: Raptor Variation
d4 Nf6 Bg5 Ne4 Bf4 | Trompowsky Attack
d4 Nf6 Bg5 e6 | Trompowsky Attack
d4 Nf6 Bg5 e6 e4 | Trompowsky Attack
d4 Nf6 Bg5 c5 | Trompowsky Attack
d4 Nf6 Bg5 d5 | Trompowsky Attack
d4 Nf6 Bg5 g6 | Trompowsky Attack
d4 Nf6 Nc3 | Indian Defense
d4 Nf6 Nc3 d5 | Queen's Pawn Game: Chigorin Variation
d4 Nf6 Nc3 d5 Bg5 | Richter-Veresov Attack
d4 Nf6 c4 | Indian Defense
d4 Nf6 c4 e6 | Indian Defense: East Indian Defense
d4 Nf6 c4 e6 Nc3 | Indian Defense
d4 Nf6 c4 e6 Nc3 Bb4 | Nimzo-Indian Defense
d4 Nf6 c4 e6 Nc3 Bb4 e3 | Nimzo-Indian Defense: Rubinstein System
d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O | Nimzo-Indian Defense: Rubinstein System
d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 | Nimzo-Indian Defense: Normal Variation
d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O | Nimzo-Indian Defense: Normal Variation, Main Line
d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Ne2 | Nimzo-Indian Defense: Rubinstein System
d4 Nf6 c4 e6 Nc3 Bb4 e3 c5 | Nimzo-Indian Defense: Rubinstein System
d4 Nf6 c4 e6 Nc3 Bb4 e3 b6 | Nimzo-Indian Defense: Rubinstein System
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 | Nimzo-Indian Defense: Classical Variation
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O | Nimzo-Indian Defense: Classical Variation
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 | Nimzo-Indian Defense: Classical Variation
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 d5 | Nimzo-Indian Defense: Classical Variation
d4 Nf6 c4 e6 Nc3 Bb4 Qc2 c5 | Nimzo-Indian Defense: Classical Variation, Pirc Variation
d4 Nf6 c4 e6 Nc3 Bb4 a3 | Nimzo-Indian Defense: Sämisch Variation
d4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+ bxc3 | Nimzo-Indian Defense: Sämisch Variation
d4 Nf6 c4 e6 Nc3 Bb4 Bg5 | Nimzo-Indian Defense: Leningrad Variation
d4 Nf6 c4 e6 Nc3 Bb4 Nf3 | Nimzo-Indian Defense: Three Knights Variation
d4 Nf6 c4 e6 Nc3 Bb4 f3 | Nimzo-Indian Defense: Kmoch Variation
d4 Nf6 c4 e6 Nc3 Bb4 g3 | Nimzo-Indian Defense: Romanishin Variation
d4 Nf6 c4 e6 Nc3 Bb4 Qb3 | Nimzo-Indian Defense: Spielmann Variation
d4 Nf6 c4 e6 Nc3 d5 | Queen's Gambit Declined
d4 Nf6 c4 e6 Nc3 c5 | Indian Defense
d4 Nf6 c4 e6 Nf3 | Indian Defense
d4 Nf6 c4 e6 Nf3 b6 | Queen's Indian Defense
d4 Nf6 c4 e6 Nf3 b6 g3 | Queen's Indian Defense: Fianchetto Variation
d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 | Queen's Indian Defense: Fianchetto Variation, Nimzowitsch Variation
d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 | Queen's Indian Defense: Fianchetto Variation, Nimzowitsch Variation
d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 | Queen's Indian Defense: Fianchetto Variation
d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O | Queen's Indian Defense: Fianchetto Variation, Traditional Variation
d4 Nf6 c4 e6 Nf3 b6 a3 | Queen's Indian Defense: Petrosian Variation
d4 Nf6 c4 e6 Nf3 b6 a3 Bb7 Nc3 d5 | Queen's Indian Defense: Petrosian Variation
d4 Nf6 c4 e6 Nf3 b6 e3 | Queen's Indian Defense: Spassky System
d4 Nf6 c4 e6 Nf3 b6 Nc3 | Queen's Indian Defense: Kasparov Variation
d4 Nf6 c4 e6 Nf3 b6 Nc3 Bb4 | Nimzo-Indian Defense: Three Knights Variation
d4 Nf6 c4 e6 Nf3 Bb4+ | Bogo-Indian Defense
d4 Nf6 c4 e6 Nf3 Bb4+ Bd2 | Bogo-Indian Defense: Exchange Variation
d4 Nf6 c4 e6 Nf3 Bb4+ Bd2 Qe7 | Bogo-Indian Defense: Nimzowitsch Variation
d4 Nf6 c4 e6 Nf3 Bb4+ Bd2 a5 | Bogo-Indian Defense: Vitolins Variation
d4 Nf6 c4 e6 Nf3 Bb4+ Nbd2 | Bogo-Indian Defense: Grünfeld Variation
d4 Nf6 c4 e6 Nf3 d5 | Queen's Gambit Declined
d4 Nf6 c4 e6 Nf3 c5 | Indian Defense
d4 Nf6 c4 e6 Nf3 c5 d5 b5 | Blumenfeld Countergambit
d4 Nf6 c4 e6 g3 | Catalan Opening
d4 Nf6 c4 e6 g3 d5 | Catalan Opening
d4 Nf6 c4 e6 g3 d5 Bg2 | Catalan Opening
d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 | Catalan Opening: Open Defense
d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 Be7 O-O O-O | Catalan Opening: Open Defense, Classical Line
d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 c5 | Catalan Opening: Open Defense
d4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3 a6 | Catalan Opening: Open Defense
d4 Nf6 c4 e6 g3 d5 Bg2 Be7 | Catalan Opening: Closed
d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O | Catalan Opening: Closed
d4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O Nbd7 Qc2 c6 | Catalan Opening: Closed, Main Line
d4 Nf6 c4 e6 g3 Bb4+ | Catalan Opening: Bogo-Indian Variation
d4 Nf6 c4 e6 g3 c5 | Indian Defense
d4 Nf6 c4 g6 | Indian Defense: West Indian Defense
d4 Nf6 c4 g6 Nc3 | Indian Defense
d4 Nf6 c4 g6 Nc3 Bg7 | King's Indian Defense
d4 Nf6 c4 g6 Nc3 Bg7 e4 | King's Indian Defense: Normal Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 | King's Indian Defense: Normal Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 | King's Indian Defense: Normal Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O | King's Indian Defense: Normal Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 | King's Indian Defense: Classical Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 | King's Indian Defense: Classical Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O | King's Indian Defense: Orthodox Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 | King's Indian Defense: Orthodox Variation, Classical System
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 | King's Indian Defense: Orthodox Variation, Classical System, Main Line
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 | King's Indian Defense: Mar del Plata Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 b4 | King's Indian Defense: Orthodox Variation, Bayonet Attack
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nbd7 | King's Indian Defense: Orthodox Variation, Positional Defense
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Na6 | King's Indian Defense: Orthodox Variation, Modern System
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 d5 | King's Indian Defense: Petrosian Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 | King's Indian Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 Be3 | King's Indian Defense: Gligoric-Taimanov System
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O h3 | King's Indian Defense: Makogonov Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 | King's Indian Defense: Sämisch Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 | King's Indian Defense: Sämisch Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 e5 | King's Indian Defense: Sämisch Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 | King's Indian Defense: Sämisch Variation, Benoni Defense
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 | King's Indian Defense: Four Pawns Attack
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 | King's Indian Defense: Four Pawns Attack, Main Line
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 | King's Indian Defense: Normal Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 | King's Indian Defense: Averbakh Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nge2 | King's Indian Defense: Normal Variation
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 | King's Indian Defense: Makogonov Variation
d4 Nf6 c4 g6 Nc3 Bg7 Nf3 | King's Indian Defense
d4 Nf6 c4 g6 Nc3 Bg7 Bg5 | King's Indian Defense: Smyslov Variation
d4 Nf6 c4 g6 g3 | King's Indian Defense: Fianchetto Variation
d4 Nf6 c4 g6 g3 Bg7 Bg2 O-O Nc3 d6 Nf3 | King's Indian Defense: Fianchetto Variation
d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O | King's Indian Defense: Fianchetto Variation
d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 | King's Indian Defense: Fianchetto Variation, Classical Fianchetto
d4 Nf6 c4 g6 Nc3 d5 | Grünfeld Defense
d4 Nf6 c4 g6 Nc3 d5 cxd5 | Grünfeld Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 | Grünfeld Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 | Grünfeld Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 | Grünfeld Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 | Grünfeld Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Bc4 c5 Ne2 | Grünfeld Defense: Exchange Variation, Classical Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 | Grünfeld Defense: Exchange Variation, Modern Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Rb1 | Grünfeld Defense: Exchange Variation, Modern Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Be3 | Grünfeld Defense: Exchange Variation
d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 Na4 | Grünfeld Defense: Nadanian Attack
d4 Nf6 c4 g6 Nc3 d5 Nf3 | Grünfeld Defense: Three Knights Variation
d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 | Grünfeld Defense: Three Knights Variation
d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3 | Grünfeld Defense: Russian Variation
d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3 dxc4 Qxc4 O-O e4 | Grünfeld Defense: Russian Variation
d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Bf4 | Grünfeld Defense: Three Knights Variation
d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 e3 | Grünfeld Defense: Three Knights Variation
d4 Nf6 c4 g6 Nc3 d5 Bf4 | Grünfeld Defense: Brinckmann Attack
d4 Nf6 c4 g6 Nc3 d5 Bg5 | Grünfeld Defense: Stockholm Variation
d4 Nf6 c4 g6 Nc3 d5 Qb3 | Grünfeld Defense: Russian Variation
d4 Nf6 c4 g6 Nc3 d5 e3 | Grünfeld Defense
d4 Nf6 c4 g6 f3 | Indian Defense
d4 Nf6 c4 c5 | Benoni Defense
d4 Nf6 c4 c5 d5 | Benoni Defense
d4 Nf6 c4 c5 d5 e6 | Benoni Defense: Modern Variation
d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 | Benoni Defense: Modern Variation
d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 | Benoni Defense: Classical Variation
d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O | Benoni Defense: Classical Variation
d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 f4 | Benoni Defense: Taimanov Variation
d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 Nf3 g6 g3 | Benoni Defense: Fianchetto Variation
d4 Nf6 c4 c5 d5 e5 | Benoni Defense: Czech Benoni
d4 Nf6 c4 c5 d5 b5 | Benko Gambit
d4 Nf6 c4 c5 d5 b5 cxb5 a6 | Benko Gambit
d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 | Benko Gambit Accepted
d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6 | Benko Gambit Accepted
d4 Nf6 c4 c5 d5 b5 cxb5 a6 b6 | Benko Gambit: Half-Accepted Variation
d4 Nf6 c4 c5 d5 b5 Nf3 | Benko Gambit Declined
d4 Nf6 c4 c5 d5 d6 | Benoni Defense: Old Benoni
d4 Nf6 c4 c5 d5 g6 | Benoni Defense
d4 Nf6 c4 e5 | Budapest Defense
d4 Nf6 c4 e5 dxe5 Ng4 | Budapest Defense
d4 Nf6 c4 e5 dxe5 Ng4 Bf4 | Budapest Defense: Rubinstein Variation
d4 Nf6 c4 e5 dxe5 Ne4 | Budapest Defense: Fajarowicz Variation
d4 Nf6 c4 d6 | Old Indian Defense
d4 Nf6 c4 d6 Nc3 e5 | Old Indian Defense
d4 Nf6 c4 d6 Nc3 Nbd7 | Old Indian Defense
d4 Nf6 c4 b6 | Indian Defense
d4 Nf6 c4 c6 | Indian Defense
d4 Nf6 g3 | Indian Defense
d4 Nf6 Nd2 | Indian Defense
d4 Nf6 e3 | Indian Defense
d4 e6 | Horwitz Defense
d4 e6 c4 | Horwitz Defense
d4 e6 c4 Bb4+ | Kangaroo Defense
d4 e6 c4 b6 | English Defense
d4 f5 | Dutch Defense
d4 f5 c4 | Dutch Defense
d4 f5 c4 Nf6 | Dutch Defense
d4 f5 c4 Nf6 g3 | Dutch Defense
d4 f5 c4 Nf6 g3 g6 | Dutch Defense: Leningrad Variation
d4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6 | Dutch Defense: Leningrad Variation
d4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6 Nc3 Qe8 | Dutch Defense: Leningrad Variation, Warsaw Variation
d4 f5 c4 Nf6 g3 e6 | Dutch Defense: Classical Variation
d4 f5 c4 Nf6 g3 e6 Bg2 Be7 | Dutch Defense: Classical Variation
d4 f5 c4 Nf6 g3 e6 Bg2 Be7 Nf3 O-O O-O d6 | Dutch Defense: Classical Variation, Ilyin-Zhenevsky Variation
d4 f5 c4 Nf6 g3 e6 Bg2 d5 | Dutch Defense: Stonewall Variation
d4 f5 c4 Nf6 g3 e6 Bg2 d5 Nf3 c6 O-O Bd6 | Dutch Defense: Stonewall Variation, Modern Variation
d4 f5 c4 Nf6 Nc3 | Dutch Defense
d4 f5 g3 | Dutch Defense: Fianchetto Attack
d4 f5 g3 Nf6 Bg2 g6 | Dutch Defense: Leningrad Variation
d4 f5 Nf3 | Dutch Defense
d4 f5 Nf3 Nf6 g3 | Dutch Defense: Fianchetto Attack
d4 f5 Bg5 | Dutch Defense: Raphael Variation
d4 f5 e4 | Dutch Defense: Staunton Gambit
d4 f5 e4 fxe4 Nc3 Nf6 Bg5 | Dutch Defense: Staunton Gambit
d4 f5 Nc3 | Dutch Defense: Queen's Knight Variation
d4 f5 h3 | Dutch Defense: Korchnoi Attack
d4 e5 | Englund Gambit
d4 e5 dxe5 Nc6 | Englund Gambit
d4 c5 | Old Benoni Defense
d4 c5 d5 | Old Benoni Defense
d4 c5 d5 e5 | Old Benoni Defense: Czech Variation
d4 d6 | Queen's Pawn Game: Modern Defense
d4 d6 c4 | Queen's Pawn Game: Modern Defense
d4 d6 Nf3 | Queen's Pawn Game: Modern Defense
d4 g6 | Modern Defense
d4 g6 c4 Bg7 | Modern Defense
d4 b6 | English Defense
d4 Nc6 | Queen's Pawn Game: Chigorin Variation
d4 b5 | Polish Defense
d4 c6 | Queen's Pawn Game
c4 | English Opening
c4 e5 | English Opening: King's English Variation
c4 e5 Nc3 | English Opening: King's English Variation
c4 e5 Nc3 Nf6 | English Opening: King's English Variation, Two Knights Variation
c4 e5 Nc3 Nf6 Nf3 | English Opening: King's English Variation, Two Knights Variation
c4 e5 Nc3 Nf6 Nf3 Nc6 | English Opening: King's English Variation, Four Knights Variation
c4 e5 Nc3 Nf6 Nf3 Nc6 g3 | English Opening: King's English Variation, Four Knights Variation, Fianchetto Line
c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 | English Opening: King's English Variation, Four Knights Variation, Fianchetto Line
c4 e5 Nc3 Nf6 Nf3 Nc6 e3 | English Opening: King's English Variation, Four Knights Variation, Quiet Line
c4 e5 Nc3 Nf6 Nf3 Nc6 d4 | English Opening: King's English Variation, Four Knights Variation, Flexible Line
c4 e5 Nc3 Nf6 Nf3 Nc6 e4 | English Opening: King's English Variation, Four Knights Variation
c4 e5 Nc3 Nf6 g3 | English Opening: King's English Variation, Two Knights Variation, Fianchetto Line
c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6 | English Opening: King's English Variation, Reversed Dragon
c4 e5 Nc3 Nf6 g3 Bb4 | English Opening: King's English Variation, Two Knights Variation, Fianchetto Line
c4 e5 Nc3 Nf6 e4 | English Opening: King's English Variation, Two Knights Variation
c4 e5 Nc3 Nc6 | English Opening: King's English Variation, Reversed Closed Sicilian
c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 | English Opening: King's English Variation, Reversed Closed Sicilian
c4 e5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 | English Opening: Closed, Botvinnik System
c4 e5 Nc3 Bb4 | English Opening: King's English Variation, Kramnik-Shirov Counterattack
c4 e5 Nc3 d6 | English Opening: King's English Variation
c4 e5 g3 | English Opening: King's English Variation
c4 e5 g3 Nf6 Bg2 | English Opening: King's English Variation
c4 c5 | English Opening: Symmetrical Variation
c4 c5 Nc3 | English Opening: Symmetrical Variation
c4 c5 Nc3 Nc6 | English Opening: Symmetrical Variation
c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 | English Opening: Symmetrical Variation, Symmetrical Variation
c4 c5 Nf3 | English Opening: Symmetrical Variation
c4 c5 Nf3 Nf6 | English Opening: Symmetrical Variation
c4 c5 Nf3 Nf6 Nc3 | English Opening: Symmetrical Variation
c4 c5 Nf3 Nf6 d4 cxd4 Nxd4 | English Opening: Symmetrical Variation, Anti-Benoni Variation
c4 c5 g3 | English Opening: Symmetrical Variation
c4 Nf6 | English Opening: Anglo-Indian Defense
c4 Nf6 Nc3 | English Opening: Anglo-Indian Defense
c4 Nf6 Nc3 e6 | English Opening: Anglo-Indian Defense
c4 Nf6 Nc3 e6 e4 | English Opening: Mikenas-Carls Variation
c4 Nf6 Nc3 d5 | English Opening: Anglo-Indian Defense
c4 Nf6 Nc3 d5 cxd5 Nxd5 | English Opening: Anglo-Indian Defense, Anglo-Grünfeld Variation
c4 Nf6 Nc3 g6 | English Opening: Anglo-Indian Defense
c4 Nf6 Nf3 | English Opening: Anglo-Indian Defense
c4 Nf6 Nf3 e6 | English Opening: Anglo-Indian Defense
c4 Nf6 Nf3 g6 | English Opening: Anglo-Indian Defense
c4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O | English Opening: Anglo-Indian Defense
c4 Nf6 Nf3 b6 | English Opening: Anglo-Indian Defense, Queen's Indian Formation
c4 Nf6 g3 | English Opening: Anglo-Indian Defense
c4 e6 | English Opening: Agincourt Defense
c4 e6 Nf3 d5 | English Opening: Agincourt Defense
c4 c6 | English Opening: Caro-Kann Defensive System
c4 g6 | English Opening
c4 f5 | English Opening: Anglo-Dutch Defense
c4 b6 | English Opening
c4 d5 | English Opening
Nf3 | Zukertort Opening
Nf3 d5 | Zukertort Opening
Nf3 d5 c4 | Réti Opening
Nf3 d5 c4 d4 | Réti Opening: Advance Variation
Nf3 d5 c4 e6 | Réti Opening
Nf3 d5 c4 c6 | Réti Opening
Nf3 d5 c4 dxc4 | Réti Opening: Réti Accepted
Nf3 d5 g3 | Zukertort Opening: King's Indian Attack
Nf3 d5 g3 Nf6 Bg2 | King's Indian Attack
Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 | King's Indian Attack
Nf3 d5 g3 Nf6 Bg2 g6 O-O Bg7 d3 O-O | King's Indian Attack: Symmetrical Defense
Nf3 d5 g3 g6 | King's Indian Attack
Nf3 d5 d4 | Queen's Pawn Game
Nf3 d5 e3 | Zukertort Opening
Nf3 d5 b3 | Nimzo-Larsen Attack
Nf3 Nf6 | Zukertort Opening
Nf3 Nf6 c4 | English Opening: Anglo-Indian Defense
Nf3 Nf6 g3 | Zukertort Opening: King's Indian Attack
Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O | King's Indian Attack
Nf3 Nf6 d4 | Indian Defense: Knights Variation
Nf3 c5 | Zukertort Opening: Sicilian Invitation
Nf3 f5 | Zukertort Opening: Dutch Variation
Nf3 g6 | Zukertort Opening
Nf3 e6 | Zukertort Opening
Nf3 d6 | Zukertort Opening
Nf3 c6 | Zukertort Opening
f4 | Bird Opening
f4 d5 | Bird Opening: Dutch Variation
f4 d5 Nf3 Nf6 e3 g6 | Bird Opening
f4 e5 | Bird Opening: From's Gambit
f4 e5 fxe5 d6 | Bird Opening: From's Gambit
f4 Nf6 | Bird Opening
f4 c5 | Bird Opening
b3 | Nimzo-Larsen Attack
b3 e5 | Nimzo-Larsen Attack: Modern Variation
b3 e5 Bb2 Nc6 | Nimzo-Larsen Attack: Modern Variation
b3 d5 | Nimzo-Larsen Attack
b4 | Polish Opening
b4 e5 | Polish Opening
b4 e5 Bb2 | Polish Opening
g3 | Hungarian Opening
g3 d5 | Hungarian Opening
g3 e5 | Hungarian Opening
g4 | Grob Opening
g4 d5 | Grob Opening
e3 | Van't Kruijs Opening
d3 | Mieses Opening
c3 | Saragossa Opening
Nc3 | Van Geet Opening
Nc3 d5 | Van Geet Opening
Nc3 e5 | Van Geet Opening
a3 | Anderssen's Opening
h4 | Kádas Opening
a4 | Ware Opening
h3 | Clemenz Opening
Na3 | Durkin Opening
Nh3 | Amar Opening
f3 | Barnes Opening
`;

/** Parsed lines: [{moves: [san...], name}]. */
export const BOOK_LINES = BOOK.split('\n')
  .map((l) => l.trim())
  .filter((l) => l && l.includes('|'))
  .map((l) => {
    const i = l.indexOf('|');
    return { moves: l.slice(0, i).trim().split(/\s+/), name: l.slice(i + 1).trim() };
  });

let _index = null;

/** Normalise a FEN or position key to "placement side castling ep". */
function key4(k) { return String(k).trim().split(/\s+/).slice(0, 4).join(' '); }

/** Replays every book line once (lazily) and builds the indexes. */
function index() {
  if (_index) return _index;
  const seqNames = new Map();    // "e4 e5 Nf3" -> name (exact sequence)
  const seqPrefixes = new Set(); // every prefix of every line (space-joined SAN)
  const keyNames = new Map();    // position key -> name (first line reaching it wins)
  const keyBook = new Set();     // position keys of every prefix position
  const bad = [];
  for (const line of BOOK_LINES) {
    const b = new Board(STARTPOS);
    const done = [];
    let ok = true;
    for (const san of line.moves) {
      if (!b.move(san)) { ok = false; break; }
      done.push(san);
      seqPrefixes.add(done.join(' '));
      keyBook.add(key4(b.positionKey()));
    }
    if (!ok) { bad.push(line); continue; }
    seqNames.set(done.join(' '), line.name);
    const k = key4(b.positionKey());
    if (!keyNames.has(k)) keyNames.set(k, line.name);
  }
  _index = { seqNames, seqPrefixes, keyNames, keyBook, bad };
  return _index;
}

/** Book lines that failed to replay (should be empty; checked by tests). */
export function invalidLines() { return index().bad; }

/** Number of distinct book lines. */
export function bookSize() { return index().seqNames.size; }

function keyAfter(sans) {
  const b = new Board(STARTPOS);
  for (const s of sans) if (!b.move(s)) return null;
  return b.positionKey();
}

export function nameForKey(key) {
  if (!key) return null;
  return index().keyNames.get(key4(key)) ?? null;
}

export function isBookKey(key) {
  if (!key) return false;
  return index().keyBook.has(key4(key));
}

/** Name of exactly this SAN sequence (or of the position it reaches), else null. */
export function bookName(sans) {
  const ix = index();
  const seq = sans.join(' ');
  if (ix.seqNames.has(seq)) return ix.seqNames.get(seq);
  return nameForKey(keyAfter(sans));
}

/** True while the sequence is a prefix of a book line, or reaches a book position. */
export function isBook(sans) {
  if (!sans.length) return true;
  const ix = index();
  if (ix.seqPrefixes.has(sans.join(' '))) return true;
  return isBookKey(keyAfter(sans));
}

/** Name of the longest named prefix of the sequence (sequence or position match). */
export function deepestName(sans) {
  const ix = index();
  const b = new Board(STARTPOS);
  const done = [];
  let name = null;
  for (const s of sans) {
    if (!b.move(s)) break;
    done.push(s);
    const n = ix.seqNames.get(done.join(' ')) ?? ix.keyNames.get(key4(b.positionKey()));
    if (n) name = n;
  }
  return name;
}
