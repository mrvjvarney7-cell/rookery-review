// openingTalk.js - what Rookie knows about openings, for RookieTV: the idea of each
// opening, what both sides want, and the sidelines (from the opening book, review/openings.js).
//
//   openingIdea('Ruy Lopez: Exchange Variation') -> {idea, w, b} | null
//   sidelines(sans)  the named ways to leave the game's opening moves, after the first few:
//                    [{at: ply, sans, name: 'the Exchange Variation', family, about}]

import { bookName, bookBranches } from '../review/openings.js';

const familyOf = (name) => name.split(':')[0].trim();

// Opening -> [the idea, White's hopes, Black's hopes]
const IDEAS = {
  'Ruy Lopez': ['White\'s bishop leans on the knight that guards the e5 pawn. No rush, just long-term pressure.', 'Castle, build a centre with c3 and d4, and keep squeezing.', 'Chase that bishop, hold on to e5, and hit back in the centre when the time is right.'],
  'Italian Game': ['The bishop goes straight to c4 and stares at f7, the softest spot next to Black\'s king.', 'Quick development, pressure on f7, and a push to d4 at the right moment.', 'Develop just as fast, castle, and break with d5 if White dawdles.'],
  'Scotch Game': ['White doesn\'t wait. The centre is opened right away with d4.', 'Open lines, active pieces and more space.', 'Hit the knight on d4 and the pawn on e4 before White settles in.'],
  'Scotch Gambit': ['White opens the centre and lets a pawn go for speed.', 'Race the pieces out and aim at f7.', 'Take what\'s safe, castle, and return the pawn if it gets hot.'],
  'Four Knights Game': ['Everybody brings out both knights first. Solid, symmetrical, and a bit sneaky.', 'Keep a small initiative by moving first.', 'Copy sensibly, then break the symmetry at a good moment.'],
  'Three Knights Opening': ['Three knights out, and Black chooses how to be different.', 'Simple development and an early d4.', 'Dodge the symmetrical lines and find active squares.'],
  'Petrov\'s Defense': ['Instead of defending e5, Black attacks e4 straight back.', 'Win time by kicking the knight that lands on e4.', 'Trade the centre pawns and reach a sturdy, equal position.'],
  'Philidor Defense': ['Black props up e5 with the d-pawn. Very solid, but it shuts in the bishop on f8.', 'Take more space with d4 and develop freely.', 'Stay compact, finish developing, and wait for the right break.'],
  'Vienna Game': ['White develops the queenside knight first, keeping the f-pawn free to run.', 'Push f4 and attack on the kingside.', 'Strike in the centre with d5 before that attack gets rolling.'],
  'King\'s Gambit': ['The most romantic opening there is. White offers the f-pawn on move two!', 'Pull the e5 pawn away, build a big centre and open the f-file.', 'Keep the extra pawn or give it back at a good moment, and use White\'s airy king.'],
  'Bishop\'s Opening': ['The bishop comes out before the knight, so the f-pawn stays free.', 'Look at f7 and stay flexible.', 'Attack e4 early and fight for d5.'],
  'Ponziani Opening': ['White plays c3 early to prepare d4, and it takes away the knight\'s best square.', 'Build the full centre with d4.', 'Hit back at once with d5 or an attack on e4.'],
  'Danish Gambit': ['White throws pawns on the fire to get both bishops aimed at Black\'s king.', 'Attack before Black is developed.', 'Survive the storm, often by giving a pawn back with d5.'],
  'Center Game': ['White opens the centre at once and recaptures with the queen.', 'Castle queenside and attack.', 'Win time by developing with threats against that queen.'],
  'Sicilian Defense': ['Black fights for d4 from the side with the c-pawn, so the game is lopsided from move one.', 'Open the centre with d4 and use the lead in development to attack.', 'Press down the half-open c-file and take over in the long run.'],
  'French Defense': ['Black builds a wall on e6 and d5, and accepts a grumpy light-squared bishop behind it.', 'Use the extra space, usually on the kingside.', 'Chip away at White\'s pawn chain with c5, and sometimes f6.'],
  'Caro-Kann Defense': ['Like the French, but sturdier for the bishop: c6 supports d5 and leaves the way out open.', 'Take space and develop quickly.', 'Get the light-squared bishop out, keep a healthy pawn structure, and outlast White.'],
  'Scandinavian Defense': ['Black hits e4 immediately. Simple, direct, no small talk.', 'Gain time by chasing the piece that recaptures on d5.', 'Develop easily and keep a solid setup.'],
  'Pirc Defense': ['Black lets White have the centre, planning to attack it later.', 'Build a big centre and use it to attack.', 'Put the bishop on g7 and undermine that centre with e5 or c5.'],
  'Modern Defense': ['Black puts the bishop on g7 first and asks White to overreach.', 'Grab the centre and develop behind it.', 'Stay flexible and strike with c5, e5 or d5.'],
  'Alekhine Defense': ['The knight runs out and dares the pawns to chase it.', 'Use the pawns that come forward to keep more space.', 'Turn those far-advanced pawns into targets.'],
  'Queen\'s Gambit Declined': ['White offers the c-pawn to pull Black off d5, and Black says no thank you.', 'Pressure on d5, easy development, and play on the queenside or in the centre.', 'Stay solid, free the position with c5 or e5, and solve the light-squared bishop.'],
  'Queen\'s Gambit Accepted': ['Black takes the c4 pawn, not to keep it for ever, but to gain time.', 'Win the pawn back and build a centre with e4.', 'Break quickly with c5 and get the pieces out while White is busy.'],
  'Slav Defense': ['Black guards d5 with the c-pawn, so the light-squared bishop isn\'t locked in.', 'Pressure the centre and the queenside.', 'Keep a rock-solid centre and develop that bishop.'],
  'Semi-Slav Defense': ['Black builds a pyramid with c6, d5 and e6. It looks calm. It is not calm.', 'Break with e4 or expand on the queenside.', 'Take on c4 at the right moment and launch b5 and c5.'],
  'Tarrasch Defense': ['Black takes active pieces and accepts an isolated d-pawn.', 'Block that isolated pawn and win it later.', 'Use the open lines before the pawn becomes a weakness.'],
  'Catalan Opening': ['The Queen\'s Gambit with a bishop on g2, breathing down the long diagonal.', 'Use that bishop to press on the queenside.', 'Free the queenside, either by taking on c4 or by holding d5 firmly.'],
  'London System': ['White builds the same sturdy little house against almost anything, with the bishop on f4.', 'A safe setup, a knight on e5, and maybe a kingside attack.', 'Hit d4 with c5, bother b2 with the queen, and challenge that bishop.'],
  'Colle System': ['A quiet triangle of pawns, with one big idea: the push to e4.', 'Get ready, then open the centre with e4.', 'Develop comfortably and stop or prepare for that push.'],
  'Torre Attack': ['The bishop goes to g5 early and White skips the heavy theory.', 'Easy development and a possible e4.', 'Question the bishop and strike with c5.'],
  'Trompowsky Attack': ['On move two the bishop goes to g5 and pokes the knight.', 'Damage Black\'s pawns or gain time.', 'Take the bishop pair or grab the centre while that bishop wanders.'],
  'Queen\'s Pawn Game': ['White starts with the d-pawn and keeps the c-pawn at home for now.', 'A sound setup without too much theory.', 'Take a fair share of the centre and develop freely.'],
  'King\'s Indian Defense': ['Black gives White the whole centre, then tries to blow it up.', 'Use the space and break through on the queenside.', 'Play e5 or c5, and in many lines throw everything at White\'s king.'],
  'Grünfeld Defense': ['Black invites White to build a huge centre, just to shoot at it.', 'Make that centre roll forward.', 'Attack it with the g7 bishop, the c-pawn and everything else.'],
  'Nimzo-Indian Defense': ['The bishop pins the knight on c3, and suddenly e4 isn\'t so easy.', 'Gain the bishop pair and, in time, the centre.', 'Double White\'s c-pawns or control the e4 square.'],
  'Queen\'s Indian Defense': ['Black puts a bishop on the long diagonal to watch over e4.', 'Fight for e4 and more space.', 'Control the light squares and stay flexible.'],
  'Bogo-Indian Defense': ['A bishop check on b4 to speed up development.', 'Keep more space and perhaps the bishop pair.', 'Trade a piece, castle and equalize calmly.'],
  'Benoni Defense': ['Black accepts less space for open lines and a queenside majority.', 'Push in the centre with e4 and e5.', 'Use the long diagonal and roll the queenside pawns.'],
  'Benko Gambit': ['Black gives up a queenside pawn for pressure that lasts for ages.', 'Hold the extra pawn and finish developing.', 'Open the a- and b-files and lean on White\'s queenside.'],
  'Dutch Defense': ['Black grabs the e4 square with the f-pawn and picks a fight on the kingside.', 'Use the slightly draughty black king and break with e4.', 'Control e4 and build a kingside attack.'],
  'Budapest Defense': ['Black throws a pawn at the centre on move two and rushes the pieces out.', 'Give the pawn back in exchange for space.', 'Win the pawn back with active pieces and set traps.'],
  'Old Indian Defense': ['A quieter cousin of the King\'s Indian, with the bishop on e7.', 'Take space and develop at leisure.', 'Stay compact and break with e5.'],
  'Indian Defense': ['Black starts with the knight and doesn\'t show which defence is coming.', 'Take the centre with c4 and stay ready for anything.', 'Keep all the options open and stop an easy e4.'],
  'English Opening': ['White takes hold of d5 from the side, with the c-pawn.', 'Pressure on the light squares, often with a bishop on g2.', 'Take space in the centre, or mirror White and wait.'],
  'Réti Opening': ['Pieces first, pawns later. White attacks the centre from a distance.', 'Undermine d5 with c4 and use the long diagonal.', 'Hold the centre firmly and develop behind it.'],
  'Zukertort Opening': ['The knight goes first and White keeps every secret.', 'Stay flexible and choose a setup later.', 'Take the centre while it\'s on offer.'],
  'King\'s Indian Attack': ['White uses one setup against nearly everything: knight f3, g3, bishop g2, castle.', 'Push e4 and e5 and attack on the kingside.', 'Expand in the centre and on the queenside.'],
  'Nimzo-Larsen Attack': ['White\'s bishop goes to b2 and takes aim down the long diagonal.', 'Control e5 from far away.', 'Build a proper centre and blunt that bishop.'],
  'Bird Opening': ['The f-pawn goes first! As a bird, I fully support the name.', 'Control e5 and play on the kingside.', 'Use the slight weakness around White\'s king.'],
  'King\'s Pawn Opening': ['The oldest first move in the book: a pawn in the centre, and two pieces free to come out.', 'Follow up with d4 or fast development.', 'Answer in the centre, from the front or from the side.'],
  'King\'s Pawn Game': ['Both sides plant a pawn in the middle and stare at each other.', 'Attack e5 and get the pieces out first.', 'Hold on to e5 and develop without falling behind.'],
  'King\'s Knight Opening': ['The knight comes out and asks about the pawn on e5 straight away.', 'Develop with a threat and castle soon.', 'Look after e5, or hit back at e4.'],
  'Queen\'s Pawn Opening': ['A pawn to d4, already protected by the queen.', 'Add c4 or a quick bishop and build from there.', 'Stop White from getting e4 as well for free.'],
  'Queen\'s Gambit': ['White offers the c-pawn to pull Black away from d5. It\'s hardly a real gambit, because Black can\'t easily keep it.', 'Win control of the centre.', 'Hold d5, or take the pawn and use the time it buys.'],
  'Greco Defense': ['The queen comes out to guard e5 and takes the knight\'s favourite square.', 'Develop quickly and gain time against that queen.', 'Hold e5 and get the other pieces out somehow.'],
  'Latvian Gambit': ['Black answers an attack on e5 by throwing the f-pawn forward. Brave. Very brave.', 'Take what\'s on offer and keep a cool head.', 'Open the f-file and make the game as messy as possible.'],
  'Elephant Gambit': ['Black strikes with d5 on move two and doesn\'t count the pawns.', 'Keep the extra pawn and finish developing.', 'Use the open lines before White gets organised.'],
  'Damiano Defense': ['Black guards e5 with the f-pawn, which opens the door to the king.', 'Look hard at taking on e5 with the knight.', 'Get castled somehow, and don\'t take that knight lightly.'],
  'Gunderam Defense': ['The queen guards e5 and stands in her own bishop\'s way.', 'Take the centre with d4 and enjoy the extra development.', 'Untangle, often with d6 and g6.'],
  'Wayward Queen Attack': ['The queen flies out on move two and looks at e5 and f7.', 'Hope for a quick mistake, or a comfortable game if none comes.', 'Guard e5, chase the queen, and gain time with every step.'],
  'Bongcloud Attack': ['The king steps out on move two. This is a joke, and sometimes the joke wins.', 'Unsettle the opponent, and survive.', 'Develop normally and open the centre.'],
  'Nimzowitsch Defense': ['The knight comes out first and lets White have the big centre.', 'Play d4 and use the space.', 'Provoke those pawns forward, then attack them.'],
  'Owen Defense': ['Black\'s bishop goes to b7 and takes aim at e4 from a distance.', 'Build the full centre and protect e4 well.', 'Press on e4 with the bishop, the knight and sometimes c5.'],
  'St. George Defense': ['A pawn to a6 on move one! It once beat a world champion.', 'Take the centre and develop with no fuss.', 'Expand with b5, put the bishop on b7 and nibble at e4.'],
  'Lemming Defense': ['A knight to the edge of the board on move one. The name is a warning.', 'Take the centre and develop.', 'Bring that knight back into the game, perhaps by way of c5.'],
  'Barnes Defense': ['The f-pawn takes the knight\'s best square and loosens the king.', 'Grab the centre and open the game.', 'Stay solid and find other squares for the pieces.'],
  'Carr Defense': ['A small rook\'s pawn move that leaves the centre to White.', 'Take both centre squares.', 'Set up slowly and hit back later.'],
  'Borg Defense': ['Grob spelled backwards, and played backwards too.', 'Take the centre and aim at the weak kingside.', 'Put the bishop on g7 and hope the g-pawn is useful, not lost.'],
  'Duras Gambit': ['Black offers the f-pawn on the very first move.', 'Take it and stay careful around h5.', 'Get quick pieces and an open f-file for the pawn.'],
  'Horwitz Defense': ['Black plays e6 and keeps everything open: French, Dutch, or a Queen\'s Gambit.', 'Take the centre, or steer into a favourite opening.', 'Wait to see White\'s setup before showing the plan.'],
  'Polish Defense': ['Black grabs queenside space and clears b7 for the bishop.', 'Play e4 and hit the b-pawn.', 'Use the long diagonal and the space on the queenside.'],
  'English Defense': ['Black lets White build a huge centre and aims a bishop at it from b7.', 'Hold that centre together, especially e4.', 'Attack e4 with the bishop, a check on b4, and sometimes f5.'],
  'Kangaroo Defense': ['A bishop check on move two. Hop!', 'Block the check in a useful way and gain space.', 'Trade a piece or head for a Nimzo-Indian or Dutch setup.'],
  'Englund Gambit': ['Black throws the e-pawn at White\'s first move. It\'s mostly a box of traps.', 'Take the pawn, avoid the tricks and stay ahead.', 'Win the pawn back or catch somebody on b2.'],
  'Blackmar-Diemer Gambit': ['White gives up a pawn on move two to open lines and attack.', 'Open the f-file, castle, and go for the king.', 'Return the pawn or trade pieces until the attack runs dry.'],
  'Richter-Veresov Attack': ['The knight goes to c3 and the bishop to g5, a Ruy Lopez turned sideways.', 'Prepare e4, sometimes with f3.', 'Stop e4 and strike with c5.'],
  'Jobava London System': ['A London with the knight on c3, and a lot more bite.', 'Jump to b5, or charge the kingside pawns.', 'Cover c7 and break with c5.'],
  'Blumenfeld Countergambit': ['Black offers a wing pawn to get a mighty centre.', 'Take the pawn and hold on, or decline and stay solid.', 'Roll the centre pawns forward and aim at the kingside.'],
  'Hungarian Opening': ['White prepares the long diagonal first and decides on the rest later.', 'Put the bishop on g2 and strike at the centre from there.', 'Take the centre while it\'s free.'],
  'Van Geet Opening': ['The queenside knight goes first, in front of its own c-pawn.', 'Develop fast and keep the opponent guessing.', 'Take the centre and gain time on that knight.'],
  'Polish Opening': ['The b-pawn marches two squares. Some call it the Orangutan, after a real one in a zoo.', 'Take queenside space and use the bishop on b2.', 'Take the centre, and maybe the b-pawn too.'],
  'Grob Opening': ['The g-pawn leaps out on move one. Rude, and risky.', 'Put the bishop on g2 and set traps on the long diagonal.', 'Take the centre and use the holes on the kingside.'],
  'Van\'t Kruijs Opening': ['One quiet step with the e-pawn, giving nothing away.', 'Steer into a French or a Queen\'s Gambit with an extra move.', 'Take the centre with both hands.'],
  'Mieses Opening': ['A modest d3. White plays like Black, one move ahead.', 'Stay flexible and strike the centre later.', 'Take space with d5 and e5.'],
  'Saragossa Opening': ['A small c-pawn step to support d4 later.', 'Build a sturdy centre a move ahead of a Slav or Caro-Kann.', 'Take the centre before White does.'],
  'Anderssen\'s Opening': ['A quiet a3. White hands over the first move, and keeps b5 safe.', 'Play Black\'s openings with an extra move.', 'Take the centre and act like White.'],
  'Ware Opening': ['The a-pawn storms out while everybody else sleeps.', 'Take a bit of queenside space, or just surprise people.', 'Take the centre and say thank you.'],
  'Kádas Opening': ['The h-pawn charges first. Subtle it is not.', 'Gain kingside space, and perhaps swing a rook out.', 'Take the centre and develop calmly.'],
  'Clemenz Opening': ['A small h3, useful later and slow right now.', 'Get a normal game with one extra useful move.', 'Take the centre with d5 or e5.'],
  'Durkin Opening': ['A knight on the rim, on move one!', 'Head for c4 or c2 and a normal game.', 'Take the centre, and think about spoiling the pawns on a3.'],
  'Amar Opening': ['The knight goes to h3, where it sees very little.', 'Follow with g3 and Bg2, and get the knight back in.', 'Take the centre, and maybe swap a bishop for that knight.'],
  'Barnes Opening': ['The f-pawn steps up, takes the knight\'s square and opens a line to the king.', 'Prepare e4, and be careful.', 'Take the centre and watch the h4 to e1 diagonal.'],
};
IDEAS['King\'s Gambit Accepted'] = IDEAS['King\'s Gambit Declined'] = IDEAS['King\'s Gambit'];
IDEAS['Benko Gambit Accepted'] = IDEAS['Benko Gambit Declined'] = IDEAS['Benko Gambit'];
IDEAS['Danish Gambit Accepted'] = IDEAS['Danish Gambit Declined'] = IDEAS['Danish Gambit'];
IDEAS['Latvian Gambit Accepted'] = IDEAS['Latvian Gambit'];
IDEAS['Blackmar-Diemer Gambit Accepted'] = IDEAS['Blackmar-Diemer Gambit'];
IDEAS['Blumenfeld Countergambit Accepted'] = IDEAS['Blumenfeld Countergambit'];
IDEAS['Old Benoni Defense'] = IDEAS['Benoni Defense'];

export function openingIdea(name) {
  const found = name && IDEAS[familyOf(name)];
  return found ? { idea: found[0], w: found[1], b: found[2] } : null;
}

// Something to say about a sideline: [its name, the words, the openings they are true for].
// The first that matches wins.
const ABOUT = [
  [/Fried Liver/, 'White throws a knight at f7 and drags the king into the open.'],
  [/Traxler/, 'Black ignores the threat to f7 and attacks. Completely wild.'],
  [/Evans Gambit/, 'White gives up the b-pawn to win time for the centre.'],
  [/Giuoco Pianissimo/, 'That\'s Italian for the very quiet game.'],
  [/Giuoco Piano/, 'The quiet game, although it doesn\'t have to stay quiet.'],
  [/Two Knights Defense/, 'Black attacks e4 instead of copying the bishop.'],
  [/Marshall Attack/, 'Black gives up a pawn for a dangerous kingside attack.'],
  [/Berlin Wall/, 'The queens come off early, and Black is very hard to beat.'],
  [/Berlin Defense/, 'Solid as a brick, and Black goes after e4.', /Ruy/],
  [/Schliemann|Jaenisch/, 'Black lashes out with the f-pawn.', /Ruy/],
  [/Jaenisch/, 'Black leaves e5 alone and goes straight for e4.', /Ponziani/],
  [/Najdorf/, 'One little pawn move to a6, and a mountain of theory.'],
  [/Reversed Dragon/, 'A Dragon with the colours swapped, so White has it with an extra move.'],
  [/Accelerated Dragon/, 'The bishop heads for g7 without wasting time on d6.'],
  [/Dragon/, 'The bishop goes to g7 and breathes fire down the long diagonal.'],
  [/Sveshnikov|Kalashnikov/, 'Black kicks the knight with e5 and lives with a hole on d5.'],
  [/Yugoslav Attack/, 'White castles queenside and storms the kingside.'],
  [/Smith-Morra/, 'White offers a pawn for open files and quick pieces.'],
  [/Alapin/, 'White prepares d4 with the c-pawn and avoids the main lines.'],
  [/Grand Prix/, 'White pushes the f-pawn and heads for the king.'],
  [/Maróczy Bind/, 'White clamps down on d5 with pawns on c4 and e4.'],
  [/Closed Sicilian|^Closed$/, 'The centre stays shut, and everybody manoeuvres.'],
  [/Poisoned Pawn/, 'Somebody\'s queen goes hunting for a pawn that may not be free.'],
  [/Winawer/, 'The bishop pins the knight on c3 and the pawns get messy.', /French/],
  [/Four Pawns Attack/, 'Four pawns in a row. Greedy, and scary.'],
  [/Muzio/, 'White gives up a whole knight to get at the king. No, really.'],
  [/Cochrane Gambit/, 'White takes on f7 with a knight on move four and chases the king.', /Petrov/],
  [/Stafford Gambit/, 'A pawn for a pile of traps. Watch every move.'],
  [/Halloween Gambit/, 'A knight for a pawn, and a big scary centre. Trick or treat!'],
  [/Belgrade Gambit/, 'The knight jumps to d5 and dares Black to work it all out.'],
  [/Allgaier|Kieseritzky/, 'The h-pawn breaks up Black\'s kingside pawns, and the knight lives dangerously.', /King's Gambit/],
  [/Göring Gambit/, 'White offers a pawn or two for open lines in the centre.'],
  [/Urusov Gambit/, 'White gives a pawn and gets a very quick attack on f7.'],
  [/Zaitsev/, 'Black piles up on e4 and is ready for a sharp fight.', /Ruy/],
  [/Breyer/, 'The knight goes all the way home to b8, just to find a better square. I like it.', /Ruy/],
  [/Chigorin/, 'The knight steps to the edge so the c-pawn can run.', /Ruy/],
  [/Arkhangelsk/, 'Black\'s bishop takes the long diagonal and stares at e4.', /Ruy/],
  [/Taimanov/, 'Flexible, and the queen often comes to c7.', /Sicilian/],
  [/Taimanov/, 'White\'s check on b5 makes this one of the sharpest tries.', /Benoni/],
  [/Kan Variation/, 'A small, flexible setup that waits to see what White does.', /Sicilian/],
  [/Scheveningen/, 'Two modest centre pawns, on d6 and e6, that are very hard to crack.', /Sicilian/],
  [/Keres Attack/, 'White throws the g-pawn forward before Black has castled.', /Sicilian/],
  [/Richter-Rauzer/, 'The bishop comes to g5, and White gets ready to castle queenside.'],
  [/Velimirovic/, 'White castles queenside and starts sacrificing. Bring popcorn.'],
  [/Rossolimo|Moscow Variation/, 'The bishop comes to b5 and skips the big open lines.', /Sicilian/],
  [/MacCutcheon/, 'Black answers a pin with a pin.'],
  [/Rubinstein Variation/, 'Solid and sensible, named after one of the greatest endgame players.', /French/],
  [/Tartakower/, 'Black accepts doubled pawns and gets easy development for them.', /Caro-Kann/],
  [/Lasker Defense/, 'Black trades pieces early to ease the squeeze.', /Queen's Gambit/],
  [/Cambridge Springs/, 'The queen slides to a5 and sets up a sneaky pin.'],
  [/Botvinnik System/, 'One of the wildest lines in chess. Pawns fly everywhere.', /Semi-Slav/],
  [/^Meran Variation/, 'Black takes on c4 and expands on the queenside.', /Semi-Slav/],
  [/Ragozin/, 'A mix of the Queen\'s Gambit and the Nimzo-Indian.'],
  [/Mar del Plata/, 'White breaks through on the queenside, Black goes for the king. A race!', /King's Indian/],
  [/Bayonet Attack/, 'A pawn charges up the board early to gain space.'],
  [/Averbakh Variation/, 'The bishop on g5 makes Black\'s usual e5 push awkward.', /King's Indian/],
  [/Sämisch/, 'A sturdy pawn on f3, and White is ready to attack.', /King's Indian/],
  [/Sämisch/, 'White asks the bishop to decide at once, and accepts doubled pawns.', /Nimzo-Indian/],
  [/Leningrad/, 'The bishop heads for g7, in King\'s Indian style.', /Dutch/],
  [/Leningrad/, 'White\'s bishop goes to g5 and pins right back.', /Nimzo-Indian/],
  [/Swedish Variation/, 'Black pushes the c-pawn on and claims queenside space.', /Tarrasch/],
  [/From\'s Gambit/, 'Black gives a pawn to open lines straight at White\'s king.'],
  [/Falkbeer|Countergambit|Counterattack/, 'Why accept a gambit when you can offer your own?'],
  [/Frankenstein/, 'Yes, that is the real name. It\'s a monster of a line.'],
  [/Bongcloud/, 'The king goes for a walk. I have no further comment.'],
  [/Marshall Defense|Wayward Queen/, 'Not the most respected choice, but you will meet it.'],
  [/Gambit Declined/, 'The offered pawn is politely left alone.'],
  [/Gambit Accepted/, 'The offered pawn gets eaten.'],
  [/Gambit/, 'Somebody gives up a pawn to get going faster.'],
  [/Exchange/, 'An early trade, and a simpler game.'],
  [/Advance/, 'The e-pawn marches on and grabs space.', /French|Caro-Kann/],
  [/Fianchetto/, 'A bishop settles on the long diagonal.'],
  [/Symmetrical/, 'Copycat chess, until somebody blinks.'],
  [/Stonewall/, 'A wall of pawns on the dark or light squares, and hard to break.'],
  [/^Open$|Open (Variation|Defense|System)/, 'The centre opens up and the pieces get busy.'],
];

const aboutLine = (name, family) => ABOUT.find(([re, , only]) => re.test(name.replace(/^the /, '')) && (!only || only.test(family)))?.[1] ?? '';

const LAST_WORD = /(Variations?|Attack|Defen[sc]e|Gambit|System|Line|Game|Opening|Countergambit|Counterattack|Wall|Bind|Accepted|Declined|Order|Transfer|Formation|Dragon|Colle|Sicilian|Benoni|Exchange|Invitation|Fianchetto|Pianissimo|Piano)$/;

/** "the Exchange Variation" from "Ruy Lopez: Exchange Variation"; null when there's no name. */
function shortName(name) {
  const rest = name.includes(':') ? name.slice(name.indexOf(':') + 1).trim() : name;
  const last = rest.split(',').pop().trim();
  if (/\d/.test(last) || /^(Main Line|Normal|Standard|Quiet|Traditional|Modern Variations|Half)/.test(last)) return null;
  const said = LAST_WORD.test(last) ? last : `${last} line`;
  return /^[A-Z]\S*('s|s') /.test(said) && !/^(King's|Queen's|Bishop's)/.test(said) ? said : `the ${said}`;
}

const MOST = 4;            // sidelines in one tour
const EARLIEST = 5;        // half-moves played before one is worth a stop: nobody needs a tour at move one
const LONGEST = 8;         // moves shown before a sideline gets its name
const PER_FAMILY_CHOICE = 3;  // other openings mentioned at one early move

/** The named sidelines around the opening moves `sans`, in the order they come up. The ones
 *  within the game's own opening come before other openings when there are too many. */
export function sidelines(sans) {
  const family = familyOf(bookName(sans) ?? '');
  const seen = new Set(), own = [], others = [];
  const add = (list, at, branch, from) => {
    const name = shortName(from ? familyOf(branch.name) : branch.name);
    if (!name || seen.has(name)) return;
    seen.add(name);
    list.push({ at, sans: branch.sans, name, family: familyOf(branch.name), size: branch.size,
      about: from ? IDEAS[familyOf(branch.name)]?.[0] ?? '' : aboutLine(name, familyOf(branch.name)) });
  };
  for (let k = 0; k <= sans.length; k++) {      // names the game itself goes through
    const n = k && bookName(sans.slice(0, k));
    if (n) { seen.add(shortName(n)); seen.add(shortName(familyOf(n))); }
  }
  for (let at = EARLIEST; at <= sans.length; at++) {
    const here = [];
    for (const branch of bookBranches(sans.slice(0, at))) {
      if (branch.sans[0] === sans[at]) continue;
      if (familyOf(branch.name) === family) { if (branch.sans.length <= LONGEST) add(own, at, branch, false); }
      else here.push(branch);
    }
    here.slice(0, PER_FAMILY_CHOICE).forEach((b) => add(others, at, { ...b, sans: b.sans.slice(0, 4) }, true));
  }
  // The well-covered ones first, and the ones there is something to say about.
  const worth = (s) => s.size + (s.about ? 4 : 0);
  const bySize = (a, b) => worth(b) - worth(a);
  const kept = own.sort(bySize).slice(0, MOST - Math.min(2, others.length));
  kept.push(...others.sort(bySize).slice(0, Math.min(3, MOST - kept.length)));
  return kept.sort((a, b) => a.at - b.at || b.size - a.size);
}
