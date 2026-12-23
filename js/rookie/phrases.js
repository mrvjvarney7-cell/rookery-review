// phrases.js - Rookie's stock of lines for RookieTV, and the phrasebook that deals them out so
// that a line only comes back when every other one of its kind has been used.
//
// {X} is the player a line is about, {Y} the opponent, {p} a piece, {s} a square, {n} a number,
// {t} a length of time ("39 seconds"; in longThink and thinkBefore "a whole 39 seconds"),
// {a} and {b} percentages. A line that would only be true sometimes doesn't belong here.

export const PHRASES = {
  // ------------------------------------------------------------ beginning
  hello: [
    'Caw caw, chess birds! Rookie here, live from my nest.',
    'Hello hello, my little fledglings! It\'s Rookie, back on the perch.',
    'Welcome to RookieTV, the only chess channel run by an actual rook!',
    'Ruffle those feathers and grab a snack. It\'s Rookie time!',
    'Good morning, good evening, good whatever it is in your tree! I\'m Rookie.',
    'Oh! You\'re early. I was just polishing my shiny things. Hi, I\'m Rookie!',
    'Is this thing on? Tap tap. Caw. Yes! Welcome to RookieTV!',
    'Settle down in the back row, sparrows. The show is starting!',
    'Fresh coffee, fresh worms, fresh chess. Welcome to RookieTV!',
    'Another day, another game to pick apart with my beak. Hello, everybirdy!',
  ],
  teaseStunner: [
    'Stick around, because there is a move in this game that made me drop my breakfast worm.',
    'There is a move coming that I have already watched four times. You\'ll know it when you see it.',
    'Somebody in this game plays something outrageous. I won\'t say who. Yet.',
    'I need you awake for this one, because there\'s a proper stunner in it.',
    'There\'s a move in here I would happily have tattooed on my wing.',
  ],
  teaseBlunders: [
    'There are {n} blunders in this one, so hold on to your feathers.',
    'I counted {n} blunders. Nobody is safe.',
    'This game has {n} blunders in it. It is chaos, and I love chaos.',
    'With {n} blunders to get through, we\'d better start.',
  ],
  teaseBlunder: [
    'There\'s one big blunder in this game. Try to spot it before I start shrieking.',
    'One move in here is a real stinker. Let\'s see if you catch it.',
    'It only takes one bad move, and this game has exactly one blunder.',
    'Somewhere in here, somebody has a very bad moment. Just the one.',
  ],
  // Top engines are playing. Rookie knows her place.
  // What makes this game worth watching (story.js).
  hookHunt: ['One of these kings ends up on {s}. Let\'s find out how.', 'By the end of this, somebody\'s king is standing on {s}. Kings do not belong on {s}.', 'There\'s a king in this game that goes for a walk all the way to {s}. It\'s not a nice walk.'],
  hookTwist: ['Around move {n}, one side is completely winning. That side loses. Let\'s see how on earth that happens.', 'Whatever you believe at move {n}, don\'t believe it. This one has a twist.', 'Somebody has this game in the bag by move {n}, and then drops the bag.'],
  hookQueen: ['Somebody gives away a queen in this game. On purpose. Stay for that.', 'A queen gets sacrificed today, and I need you to see it.'],
  hookBehind: ['Somebody in this game is ahead on material and gets checkmated anyway. Watch closely.', 'Today\'s lesson: you can have more pieces and still lose your king.'],
  hookKnight: ['At some point a horse walks right up to the king\'s front door. You\'ll see.', 'Keep an eye on the knights today. One of them has no manners.'],
  strongBoth: [
    'I should confess something. These two are a lot stronger than me, but I\'ll see if I can help explain their moves.',
    'A word of warning: both of these players see much further than I do. I\'ll do my best to explain what they\'re up to.',
    'I\'m a small bird, and these two are giants. If a move looks strange to me, they probably know something I don\'t.',
  ],
  strongOne: [
    'I should confess something. {X} is a lot stronger than me, but I\'ll see if I can help explain the moves.',
    'A word of warning: {X} sees much further than I do. I\'ll do my best to explain what it\'s up to.',
    'I\'m a small bird, and {X} is a giant. If one of its moves looks strange to me, it probably knows something I don\'t.',
  ],
  // Rookery, the engine Rookie runs on, loses this game.
  ownIntro: [
    'I\'m not proud of this one. {X} is my own engine, and this game doesn\'t end well.',
    'Full disclosure: {X} is the engine inside my own head, and today it loses. Be gentle.',
    'I did ask if we could show a different game. {X} is family, and {X} loses this one. But a good bird shows the losses too.',
    'It\'s raining outside, and you\'re about to see why. {X} is one of ours, and it loses this game.',
    'Right. Deep breath. This is one of {X}\'s games, and it\'s not one for the nest wall.',
  ],
  ownError: [
    'I\'m not proud of this one.', 'That\'s my own engine, everyone. My own engine.', 'We don\'t talk about this move at home.',
    'Could everybody look out of the window for a second?', 'I\'ll be having a quiet word with {X} later.', 'I\'d like to say that was somebody else. It was us.',
    'My cheeks are red. You can\'t see it, because of the feathers.', 'And to think I share a brain with that.', 'Please don\'t clip this bit.',
  ],
  ownEnd: [
    'I\'m not proud of this one. But we show them all on this channel.', 'It\'s fine. I\'m fine. There\'s just something in my eye.',
    'No excuses. {X} goes back to the training nest.', 'Could we agree not to mention this to the pigeons?',
    'That one stings. We dust off our feathers and we come back.', 'I\'d ask for a rematch, but I need a minute first.',
  ],
  ownSlip: [
    'And from our side, a masterclass in letting a good position slip away.', 'We also gave a masterclass today: how to be better and still lose.',
    'The painful part? {X} was better in this game. A masterclass in how not to finish the job.',
  ],
  // {n}: what the winner did well, checked in show.js.
  masterclass: [
    'That was a masterclass in {n} from {X}.', 'If you want a masterclass in {n}, watch {X}\'s moves again.',
    'Credit where it\'s due: {X} just gave us a masterclass in {n}.', 'Take notes, fledglings. That was a masterclass in {n}, by {X}.',
    'You can call that one a masterclass in {n}. Well played, {X}.',
  ],
  noHomework: ['No homework today. I\'m the one who should be taking lessons from these two.', 'I have no advice for these two. I was taking notes the whole time.', 'I won\'t tell those two how to play chess. I\'ll just say thank you for the lesson.'],
  teaseClean: [
    'No blunders here, just two sides having a proper fight.',
    'This one is tidy. Suspiciously tidy. Let me show you.',
    'There isn\'t a single blunder in it. I checked twice.',
    'Nobody blunders in this one, so it\'s all about the small things.',
  ],
  theoryStart: ['We start with', 'Off we go:', 'The game begins', 'Here come the first moves:', 'It opens with', 'Clocks on, and it\'s'],
  opening: ['And that is {n}.', 'That gives us {n}.', 'Which makes it {n}.', 'And there it is: {n}.', 'If you\'re keeping notes, this is {n}.'],
  outOfBook: [
    'From here on, they are out of my opening book.', 'And that\'s the last page of my opening book.',
    'My opening book ends here, so now they have to think.', 'No more theory. From now on it\'s just brains and beaks.',
    'And we are out of book. This is where the fun starts.', 'That\'s the end of the known path. Into the woods we go.',
  ],

  // ------------------------------------------------------------ in between
  list: ['', 'We continue with', 'Then', 'Next up:', 'After that,', 'On we go:', 'The game goes on with', 'Now we get', '', 'What follows is', 'They carry on:'],
  aside: [
    'Nice and calm so far.', 'So far, so sensible.', 'Nobody is in a hurry.', 'Sorry, there was a crumb on my desk.',
    'I\'m keeping one eye on this. The other eye is also on this.', 'You can feel something brewing.', 'Quiet moves, but don\'t fall asleep.',
    'I\'m going to need more coffee.', 'Everybody\'s being very polite.', 'Hold on, let me fluff my feathers. Okay. Go on.',
    'If you hear tapping, that\'s the woodpecker upstairs.', 'All perfectly reasonable.', 'Small steps. Small, sneaky steps.',
    'I have no complaints. That\'s rare for me.', 'This is the part where the pigeons stop watching. Their loss.',
    'Just shuffling the furniture around.', 'My mother would call this good posture.', 'I\'d nod, but I\'d lose my place.',
    'Still with me? Good.', 'Nothing on fire yet.',
  ],
  queens: ['And the queens come off the board.', 'The queens are gone! It just got a lot quieter.', 'Queens off. Long live the queens.', 'And with that, both queens fly away.'],
  level: ['And we are level again.', 'So it\'s all square. Anybody\'s game.', 'Everything is balanced once more.', 'And just like that, it\'s even.', 'Back to zero. Nobody is better.', 'The scales tip back to the middle.'],
  winning: ['{X} is completely winning now.', 'At this point {X} is just winning.', 'This should be over. {X} is winning.', 'If {X} plays sensibly from here, that\'s the game.', '{X} has one claw on the trophy.', 'It\'s {X}\'s game to lose now.'],
  better: ['{X} is starting to take over.', 'And I like {X}\'s position here.', '{X} has the upper wing.', 'If I had to pick a side, I\'d be {X}.', 'That\'s an edge for {X}.', 'I\'d rather have {X}\'s pieces now.'],
  slipping: ['{X} is still better, but it\'s not over any more.', '{X} had this wrapped up, and now it\'s only better.', 'Still good for {X}, but the door is open again.', '{X} has let {Y} back in a little.'],
  endgame: ['And we have reached an endgame. Kings, wake up!', 'Most of the pieces have flown away, so this is an endgame now.', 'Endgame time! Every pawn is precious now.', 'And here we are in the endgame, where kings finally earn their keep.', 'The board is emptying out. Welcome to the endgame.'],

  // ------------------------------------------------------------ what each side wants
  pause: [
    'Let\'s stop here for a second. What does each side actually want?', 'Quick break from the moves. What are they both up to?',
    'Let me freeze the picture here and look at the plans.', 'Before we go on: if you sat down at this board, what would you play for?',
    'Good moment to zoom out. What is the plan here?', 'Hop up on the perch with me and look at the whole board.',
  ],
  goal: ['{X} wants to {n}.', '{X}\'s plan is to {n}.', 'If I were {X}, I\'d look to {n}.', 'For {X}, the job is to {n}.', '{X} should be trying to {n}.'],
  goalToo: ['And {X}? The plan there is to {n}.', '{X}, meanwhile, wants to {n}.', 'On the other side, {X} is hoping to {n}.', 'And over in {X}\'s camp, the idea is to {n}.', 'As for {X}, it\'s time to {n}.'],
  onward: ['Right, let\'s see who gets there first.', 'Keep that in mind. On we go.', 'Okay, unfreeze!', 'Now you know what to look for.', 'Let\'s see if they agree with me.', 'And back to the action.'],

  // ------------------------------------------------------------ things going wrong
  mehTail: ['which isn\'t quite right', 'and that\'s a little loose', 'which is slightly off', 'and there was something better', 'which I don\'t love', 'and that\'s a bit careless', 'which gives a little something away', 'and Rookery2 frowns at that'],
  mehTailStrong: ['which surprises me a little', 'and my numbers dip a touch', 'which wouldn\'t have been my first choice', 'and I\'d have gone another way, for what that\'s worth', 'and I can\'t quite follow that one'],
  mistakeTailStrong: ['and that one puzzles me', 'which my numbers don\'t like', 'and I can\'t make that add up', 'and I didn\'t expect that at all'],
  missTailStrong: ['and I thought there was more here', 'and I expected something sharper', 'and I had my eye on something else'],
  mistakeTail: ['and that\'s a mistake', 'and that\'s the wrong idea', 'which is a real mistake', 'and I don\'t like that at all', 'and that one is going to hurt', 'which goes wrong', 'and that\'s the wrong branch'],
  missTail: ['and the chance is gone', 'and that misses something big', 'but there was much more here', 'and walks right past a gift'],
  answers: ['answers with', 'replies with', 'goes', 'responds with', 'comes back with', 'plays'],
  look: ['Notice that', 'You can see that', 'Look at what\'s going on:', 'And keep in mind that', 'What matters here is that', 'See how', 'One thing to remember:', 'Meanwhile,'],
  checksGone: ['No more checks. {X} has run out of them, and the king can breathe.', 'And that\'s the last of the checks. There simply aren\'t any more.', '{X} is out of checks now.'],
  checksStop: ['No more checks for the moment.', '{X} stops checking and goes for something quieter.', 'The checks can wait, says {X}.'],
  hidden: ['There\'s a trick hiding in this position now.', 'It looks fine. It is not fine.', 'And there\'s a hole in it. Look closely.', 'Something has just gone very wrong for {X}, and it\'s not obvious.'],
  point: ['So here\'s what was wrong with the move before.', 'And that\'s the point.', 'Now you can see why the last move was so bad.'],
  resigns: ['And here {X} resigns, because {n}.', '{X} has seen enough and resigns: {n}.', 'And that\'s it. {X} tips the king over, because {n}.'],
  better2: ['{n} was better.', 'I prefer {n}.', '{n} was the move.', 'Rookery2 likes {n} more.', 'I\'d have gone for {n}.', '{n} was stronger.'],
  uhohStrong: ['This next one puzzles me.', 'Now, help me out with the next move.', 'I had to look at the next move twice.', 'And here comes one I didn\'t expect.'],
  mistakeStrong: ['Maybe it sees something I don\'t.', 'It looks wrong to me, but look who\'s playing.', 'Either that\'s a slip, or it\'s over my head.', 'Take my opinion with a pinch of birdseed.'],
  blunderStrong: ['My numbers fall off a cliff, but {X} looks much deeper than I do.', 'I would call that a blunder, if I dared.', 'Either that\'s a rare slip, or it\'s far over my head.', 'That can\'t be right. Or I can\'t be right.'],
  missStrong: ['I thought there was something here. Maybe {X} saw why not.', 'I was looking at something else, but what do I know?', 'Maybe my idea had a hole in it.'],
  insteadStrong: ['Here\'s what I would have played, for what it\'s worth.', 'Let me show you what I expected.', 'My own idea was this.', 'This is the move I was looking at.'],
  uhoh: ['Now, watch {X} very closely here.', '{X} to move. And this is where it goes wrong.', 'Okay. Deep breath, everyone.', 'I have to warn you about the next move.', 'Cover the little ones\' eyes for this.', '{X} is thinking. {X} should think a bit longer.', 'You may want to look away. I can\'t.', 'And now. Oh dear. And now.'],
  blunder: ['Oh no. No, no, no.', 'My feathers just fell off.', 'What is that?!', 'I nearly fell off my perch.', 'Caaaw! Why?!', 'Somebody hide the scoresheet.', 'I just spat out my coffee.', 'That hurt me physically.', 'I need a moment. Okay. No, another moment.', 'And that is a blunder, ladies and gentlebirds.', 'Even the pigeons are laughing.', 'I\'ve seen eggs with better ideas.', 'Take it back! Oh. You can\'t.'],
  mistake: ['Ooh, I don\'t like that.', 'That\'s a mistake.', 'Hmm. That one hurts.', 'And that\'s the wrong branch.', 'Nope. Not that one.', 'That\'s going to leave a mark.', 'Oh, that\'s a pity.', 'My tail feathers are drooping.', 'Wrong tree, my friend.', 'Tempting, but no.'],
  miss: ['It was right there!', 'What a chance to throw away!', 'The door was open!', 'The worm was on the plate!', 'So close to something lovely.', 'That was a gift, and it went back in the box.', 'You had one job!', 'I can see it. Why can\'t they see it?'],
  drop: ['{X}\'s winning chances go from {a} percent to {b}.', 'That takes {X} from {a} percent down to {b}.', 'On the big scoreboard, {X} drops from {a} percent to {b}.', '{X} had {a} percent before that. Now it\'s {b}.', 'Winning chances for {X}: {a} percent before, {b} after.'],
  instead: ['So what should {X} have played?', 'Let me rewind that.', 'Here\'s what I would have done.', 'Back up, back up. Look at this instead.', 'Give me the pieces for a second.', 'What was the right move?', 'In a kinder world, {X} plays this.', 'Now let me show you the good version.'],
  couldGo: ['After that it could go', 'Then maybe', 'One way it might continue is', 'You might see', 'From there, perhaps'],
  back: ['But that\'s not what happened.', 'Back to the real game.', 'Sadly, back to reality.', 'Okay, put the pieces back.', 'Lovely. Didn\'t happen.', 'Anyway! Where were we?', 'That was the dream. Here\'s the game.', 'Rewind, rewind. Here we are.'],
  ask: ['Does {Y} see it?', 'Will {Y} make {X} pay?', 'Over to {Y}. Is it going to be punished?', 'Now, can {Y} find the best reply?', 'All eyes on {Y}.', 'This is a chance for {Y}. Well?'],
  sees: ['And yes, {X} sees it!', 'Oh yes. {X} is wide awake.', 'Of course {X} finds it.', '{X} does not need to be asked twice.', 'Punished! Nicely done.', '{X} pounces!', 'Sharp eyes, {X}.'],
  almost: ['Well, almost.', 'Not quite the best, but fine.', 'Close enough.', 'A decent answer, if not the best one.'],
  blindStrong: ['And no, {X} has another idea.', '{X} goes for something else.', 'Not what I had in mind, but {X} must have a reason.'],
  blind: ['And no! {X} misses it!', 'No! {X} looks right past it!', 'Oh, {X}. It was there.', 'Nope! {X} lets it go.', 'Ah, {X} walks right by it!'],

  // ------------------------------------------------------------ things going right
  puzzleStunner: ['Stop everything. {X} to move, and there is a stunner on the board.', 'Hold it right there. {X} has something spectacular.', 'Freeze! There\'s a brilliant move for {X} here.', 'This is it. This is the moment. {X} to move.'],
  puzzleGreat: ['{X} to move, and only one move does the job.', 'Careful now. {X} has exactly one good move.', 'Tricky moment for {X}. There\'s one right answer.', 'Here\'s a little test. One move works for {X}, and the rest don\'t.'],
  think: ['Can you find it? I\'ll give you a moment.', 'Have a look. I\'ll hum quietly.', 'Take a few seconds. No peeking at the engine.', 'See it? I\'ll wait.', 'Your turn. Tick, tock.', 'Think like a bird. Look at the whole board.'],
  wow: ['Are you kidding me?!', 'Ca-caw! What a move!', 'I am flapping. I am actually flapping.', 'Somebody frame that!', 'That is ridiculous. I love it!', 'I got goosebumps, and I\'m not even a goose!', 'Oh, that is filthy!', 'Every bird in this tree just stood up!'],
  hanging: ['The {p} on {s} is hanging, and {X} does not care!', '{X} leaves the {p} on {s} just sitting there!', 'Yes, the {p} on {s} can be taken. {X} knows!'],
  gives: ['{X} just gives away the {p}!', '{X} puts the {p} right in the fire!', 'That\'s a whole {p}, on the house, from {X}!', 'Take my {p}, says {X}!'],
  givesStuff: ['{X} just gives up material!', '{X} is throwing pieces around like breadcrumbs!', 'Material? {X} doesn\'t need material!'],
  works: ['And it works!', 'And the best part? It\'s completely sound!', 'And Rookery2 agrees with every bit of it!', 'And it holds up!'],
  sharp: ['The only move, and {X} finds it.', 'Everything else lets it slip. Very sharp from {X}.', 'That is a sharp eye. Almost bird-like, {X}.', 'One good move on the board, and {X} plays it.', '{X} threads the needle.', 'I\'d give that a shiny button, and I don\'t give those away.', 'Exactly right, and nothing else would do.'],
  sneaky: ['Ooh, that\'s sneaky. It\'s a trap!', 'Hehe. {X} is setting a trap.', 'Careful, {Y}. That one has teeth.', 'That move is wearing a fake moustache. It\'s a trap!'],
  ouch: ['Ouch.', 'Snap!', 'Goodbye.', 'And the cage closes.'],
  countdown: ['{X} is {a}. {X} is also {n} from being checkmated. Watch.', 'Look at the board: {X} is {a}. And {n} from now, {X} is checkmated.', '{X} is {a}, and it won\'t help. Checkmate is {n} away.'],
  callback: ['Remember {n}? I showed you that move earlier. Here it is.', 'And there it is: {n}, the move I showed you before.', 'You\'ve seen that one already. I put {n} on the board a moment ago.'],
  fakeOut: ['Nobody would give up a {p} here. Right? Right?', 'You\'d never let go of a {p} in a position like this. Would you?', 'The {p} is safe, of course. Of course it is.'],
  defiance: ['That square is guarded. The {p} has read the sign and walked in anyway.', 'Yes, the {p} on {s} can be taken. No, that\'s not a mistake.', 'The {p} just sits down on {s} and dares {Y} to do something about it.'],
  rude: ['There\'s a horse on the king\'s doorstep, and nobody can make it leave.', 'Look at that knight on {s}. It\'s standing right in the king\'s face, and it can\'t be taken.', 'The knight has walked up to {Y}\'s king and parked there. So rude. I love it.'],
  kingHunt: ['This king started on {a}. It\'s now on {s}, without a coat.', '{X}\'s king has left {a} and got all the way to {s}. That is not where kings live.', 'Somebody call {X}\'s king a taxi. It\'s on {s}, and home was {a}.'],
  lateRiser: ['Move {n}, and that {p} has finally got out of bed.', 'That\'s the {p}\'s first move of the whole game. On move {n}. Good morning!', 'It took {n} moves, but the {p} has joined the party.'],
  trapped: ['Count the {p}\'s safe squares. I\'ll wait. It\'s zero.', 'The {p} on {s} would like to leave. There\'s nowhere to go.', '{X}\'s {p} is attacked, and every way out is closed. The cage is shut.'],
  twist: ['Plot twist! Everything was going so well for {X}.', 'And that\'s the twist. {X} was winning this, and now it\'s all gone.', 'Did you feel that? {X} had this game, and it just flew out of the window.'],
  marching: ['That pawn has packed a lunch. It\'s not coming back.', 'The pawn on {s} can smell the finish line.', 'Two more steps, and that pawn on {s} becomes a queen.'],
  turning: ['Remember this move. This is where the game turns.', 'If you want the moment that decided it, you just saw it.', 'This is the turning point. From here on, {X} never looks back.'],
  // The clocks, in games that have them.
  longThink: [
    'This move took {t}!', 'That one took {t}! I could have built a nest.', 'And {X} spent {t} on it. The worms went cold.',
    '{X} thought about that for {t}. I started counting my own feathers.', 'That took {t}. Somebody was having a proper think.',
    'You didn\'t see it, but {X} sat there for {t} before playing that.',
  ],
  thinkBefore: [
    'And now the clock ticks. {X} thinks about the next move for {t}!', 'The next move takes {t}! Let\'s see what came out of it.',
    '{X} stops here and thinks for {t}.', 'Tick, tock. {X} spends {t} on this next one.',
    'I\'ll spare you the wait, but {X} took {t} over the next move.',
  ],
  allThat: ['All that thinking, for this!', 'And that\'s what came out of all that thinking.', 'So long on the nest, and the egg is still cracked.', 'Sometimes you think so long that you talk yourself into it.'],
  tooFast: ['And it took {t}! There was time for a second look.', 'That was played in {t}. Slow down, {X}. The clock was fine.', '{X} spent {t} on that. It shows.'],
  noTime: ['To be fair, there was hardly any time left on the clock.', 'That\'s what time trouble does to you.', 'Blame the clock for that one. {X} was nearly out of time.'],
  lowTime: ['{X} is down to {t}!', 'Look at the clock! {X} has {t} left.', 'Time trouble! {X} has only {t} to go.', 'The clock is now the scariest piece on the board. {X} has {t} left.'],
  longest: ['The longest think of the game was {n}, by {X}: {t}.', '{X} thought longest of all, over {n}: {t}.', 'And the prize for sitting still goes to {X}, with {t} over {n}.'],
  tense: ['Here we go!', 'Buckle up.', 'Now it gets fast.', 'Hold on to your feathers.', 'And now it kicks off.'],
  smellMate: ['I can smell checkmate. {X} has mate in {n}.', 'It\'s mate in {n} for {X}. The king has nowhere left to hide.', 'Somebody warn the king: {X} has mate in {n}.', 'There\'s no way out now. It\'s mate in {n} for {X}.'],
  smellMateFar: ['I can smell checkmate. It\'s a long way off, but {X} can force it.', 'With perfect play, {X} can force checkmate from here. It just takes a while.', 'Somewhere far down this road there\'s a checkmate for {X}, and nobody can stop it.', 'Rookery2 has already seen the end of this one: {X} can force checkmate, many moves from now.'],
  mated: ['It\'s all over. {X} wins!', 'The king is in the cage! {X} wins!', 'And that\'s the game! {X} wins!', 'Ding ding ding! {X} wins!', 'Nowhere to run, nowhere to fly. {X} wins!'],

  // ------------------------------------------------------------ the end
  accuracy: ['Accuracy time.', 'Let\'s see the report cards.', 'And now, the numbers.', 'Time to weigh the worms.', 'How well did they play?'],
  favourite: ['My move of the game?', 'If I could keep one move from this, it would be this one.', 'Best moment?', 'The golden feather goes to this one.', 'Which move will I be telling the other rooks about?'],
  wall: ['That one goes on the nest wall.', 'I\'m having it framed.', 'I would watch that again. I will watch that again.', 'Chef\'s peck.', 'Delicious.'],
  learn: ['What can we learn?', 'So, homework.', 'Take this home with you.', 'Rookie\'s advice corner.'],
  bye: [
    'If you enjoyed that, smash the like button. There isn\'t one, so just caw at your screen.',
    'Thanks for watching! Subscribe by leaving a shiny object on your windowsill.',
    'That\'s all from me. I have a worm in the oven.',
    'My coffee is cold and my seat is warm, so that must be the end of the show.',
    'Tell your friends. Tell your pigeons.',
    'If you want more, bring me another game. I\'ll be here. I live here.',
    'And now I\'m going to go and sit on something shiny.',
  ],
  signoff: ['This was Rookie. See you in the next one!', 'Rookie out. Caw!', 'Fly safe, chess birds!', 'Keep your king warm and your beak dry. Bye!', 'I\'ve been Rookie, you\'ve been lovely. Bye bye!'],

  // ------------------------------------------------------------ the opening talk
  classroom: ['Let\'s talk about this opening properly.', 'First, the opening. Notebooks out!', 'Nobody is skipping the theory on my channel. Let\'s go.', 'So what is this opening all about?'],
  openingLater: ['The pieces are finding their places now, so let\'s see what this opening is really about.', 'This is a good moment to go back to the opening. What were they both hoping for?', 'Now that the first moves are behind us, here\'s what this opening is meant to give each side.'],
  wantsOpening: ['What does {X} want from it? {n}', 'For {X}, the dream is this. {n}', '{X}\'s side of the story? {n}'],
  crossroads: ['We\'re at a fork in the branch here.', 'Let me stop at this move, because there are other paths.', 'This is a good place to look around.', 'Now, what else is there?', 'Not the only move, of course.'],
  couldAlso: ['{X} can also go', 'There\'s also', 'Another idea for {X} is', 'Some people prefer', 'You\'ll also run into', '{X} could try', 'Or how about'],
  thatsThe: ['which is {n}', 'and that\'s called {n}', 'better known as {n}', 'and that gives you {n}', 'also known as {n}'],
  chosen: ['But in our game, back to business.', 'In this game, though, they went another way.', 'Right, that\'s the tour. Back to the game.', 'Okay! Let\'s see what they actually chose.', 'Enough sightseeing. Back to the game.'],
};

/** Deals out PHRASES. random() decides the order; keep one phrasebook for several shows and
 *  the later ones start with the lines the earlier ones didn't use. */
export class Phrasebook {
  constructor(random = Math.random) {
    this.random = random;
    this.left = new Map();
    this.last = new Map();
  }

  /** The next line of kind `key` with its {placeholders} filled in. */
  pick(key, vars = {}) {
    let left = this.left.get(key);
    if (!left?.length) {
      left = PHRASES[key].slice();
      for (let i = left.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [left[i], left[j]] = [left[j], left[i]];
      }
      // Not the same line twice in a row when the pile is shuffled again.
      if (left.length > 1 && left[left.length - 1] === this.last.get(key)) left.unshift(left.pop());
      this.left.set(key, left);
    }
    const line = left.pop();
    this.last.set(key, line);
    return line.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
  }
}

/** A repeatable random() for tests. */
export function seeded(seed) {
  let x = (seed % 2147483646) + 1;
  return () => { x = (x * 48271) % 2147483647; return x / 2147483647; };
}
