export const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Blood', desc: 'Win your first battle.', icon: '⚔️', coins: 50, xp: 30 },
  { id: 'wins_5', name: 'Warming Up', desc: 'Win 5 battles.', icon: '🔥', coins: 100, xp: 60 },
  { id: 'wins_25', name: 'Arena Regular', desc: 'Win 25 battles.', icon: '🏆', coins: 250, xp: 150 },
  { id: 'wins_100', name: 'Forge Legend', desc: 'Win 100 battles.', icon: '👑', coins: 1000, xp: 500 },
  { id: 'play_10', name: 'Arcade Explorer', desc: 'Play 10 matches.', icon: '🧭', coins: 80, xp: 40 },
  { id: 'play_all', name: 'Full Forge', desc: 'Play every game at least once.', icon: '🎮', coins: 300, xp: 200 },
  { id: 'friend_1', name: 'Squad Up', desc: 'Add your first friend.', icon: '🤝', coins: 50, xp: 25 },
  { id: 'friends_5', name: 'Party Starter', desc: 'Have 5 friends.', icon: '🎉', coins: 150, xp: 80 },
  { id: 'level_5', name: 'Rising Star', desc: 'Reach level 5.', icon: '⭐', coins: 150, xp: 0 },
  { id: 'level_10', name: 'Neon Veteran', desc: 'Reach level 10.', icon: '🌟', coins: 400, xp: 0 },
  { id: 'snake_500', name: 'Serpent Sensei', desc: 'Score 500+ in Neon Snake.', icon: '🐍', coins: 120, xp: 60 },
  { id: 'g2048_2048', name: 'Power of Two', desc: 'Build a 2048 tile in 2048 Rush.', icon: '🧮', coins: 200, xp: 100 },
  { id: 'trivia_perfect', name: 'Brainiac', desc: 'Get a perfect Trivia Rush.', icon: '🧠', coins: 150, xp: 80 },
  { id: 'memory_fast', name: 'Memory Master', desc: 'Clear Memory Match in under 45s.', icon: '🃏', coins: 120, xp: 60 },
  { id: 'reaction_250', name: 'Lightning Reflex', desc: 'React in under 250ms.', icon: '⚡', coins: 150, xp: 80 },
  { id: 'daily_7', name: 'Daily Grind', desc: 'Claim a 7 day login streak.', icon: '📅', coins: 300, xp: 150 }
];

export const ACHIEVEMENT_MAP = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export const RANKS = [
  { name: 'Bronze', min: 0, color: '#cd7f32', icon: '🥉' },
  { name: 'Silver', min: 5, color: '#c0c7d5', icon: '🥈' },
  { name: 'Gold', min: 15, color: '#f5c542', icon: '🥇' },
  { name: 'Platinum', min: 30, color: '#4de2ff', icon: '💠' },
  { name: 'Diamond', min: 60, color: '#8b7bff', icon: '💎' },
  { name: 'Forge Master', min: 100, color: '#ff5ea8', icon: '🔥' }
];

export const AVATARS = ['🦊', '🐉', '🤖', '👾', '🐸', '🐼', '🦁', '🐺', '🦄', '🐙', '🐵', '🦖', '😎', '🎃', '👑', '⚡'];
export const COLORS = ['#8b5cf6', '#22d3ee', '#f472b6', '#f59e0b', '#34d399', '#60a5fa', '#fb7185', '#a3e635'];

export const GAMES = [
  {
    id: 'pong',
    name: 'Neon Pong',
    tagline: 'Fast hands. Faster reflexes.',
    desc: 'The arcade classic rebuilt in neon. Slide, smash and out-react your rival in a first-to-7 rally duel.',
    category: 'Arcade',
    emoji: '🏓',
    accent: '#22d3ee',
    accent2: '#8b5cf6',
    tags: ['Realtime', 'Battle', 'Reflex'],
    online: true,
    solo: true,
    ai: true,
    featured: true,
    how: 'Move your paddle with the mouse, touch or W/S. First to 7 points wins. Hit the ball with the paddle edge to add spin.'
  },
  {
    id: 'ttt',
    name: 'Tic-Tac-Toe',
    tagline: 'Three in a row. Zero mercy.',
    desc: 'Claim the grid before your rival. Quick rounds, tense decisions and a very smug AI on hard mode.',
    category: 'Strategy',
    emoji: '❌',
    accent: '#8b5cf6',
    accent2: '#f472b6',
    tags: ['Turn-based', 'Battle', 'Classic'],
    online: true,
    solo: true,
    ai: true,
    how: 'Tap a cell to place your mark. Line up three in a row, column or diagonal to win the round.'
  },
  {
    id: 'c4',
    name: 'Connect Four',
    tagline: 'Drop discs. Build four.',
    desc: 'Stack, block and bait your opponent into a four-in-a-row trap on a glowing 7×6 board.',
    category: 'Strategy',
    emoji: '🔴',
    accent: '#fb7185',
    accent2: '#fbbf24',
    tags: ['Turn-based', 'Battle', 'Classic'],
    online: true,
    solo: true,
    ai: true,
    how: 'Pick a column to drop your disc. Connect four discs horizontally, vertically or diagonally to win.'
  },
  {
    id: 'reaction',
    name: 'Reaction Duel',
    tagline: 'Do not blink.',
    desc: 'A battle of nerves. Wait for the flash, then tap faster than your opponent. False starts give away points.',
    category: 'Reflex',
    emoji: '⚡',
    accent: '#fbbf24',
    accent2: '#fb7185',
    tags: ['Realtime', 'Battle', 'Reflex'],
    online: true,
    solo: true,
    ai: true,
    how: 'Wait for the green flash, then tap or press Space as fast as you can. First to 3 points wins. Tapping early gifts a point to your rival.'
  },
  {
    id: 'rps',
    name: 'Rock Paper Scissors',
    tagline: 'Mind games in three moves.',
    desc: 'A best-of-five showdown of pure psychology. Lock in, reveal, repeat. First to 3 takes the crown.',
    category: 'Quick',
    emoji: '✌️',
    accent: '#34d399',
    accent2: '#22d3ee',
    tags: ['Battle', 'Quick', 'Mind games'],
    online: true,
    solo: true,
    ai: true,
    how: 'Pick rock, paper or scissors before the timer ends. Rock beats scissors, scissors beat paper, paper beats rock. First to 3 wins.'
  },
  {
    id: 'memory',
    name: 'Memory Match',
    tagline: 'A sharper mind wins.',
    desc: 'Flip cards, remember the symbols and clear the board before the clock melts your score.',
    category: 'Puzzle',
    emoji: '🃏',
    accent: '#60a5fa',
    accent2: '#a3e635',
    tags: ['Solo', 'Puzzle', 'Brain'],
    online: false,
    solo: true,
    how: 'Flip two cards at a time. Matching pairs stay face-up. Clear all 8 pairs as fast as you can for a higher score.'
  },
  {
    id: 'snake',
    name: 'Neon Snake',
    tagline: 'Grow. Glow. Do not crash.',
    desc: 'The legendary snake, wired in neon. Eat orbs, grow longer and chase the high score without boxing yourself in.',
    category: 'Arcade',
    emoji: '🐍',
    accent: '#a3e635',
    accent2: '#22d3ee',
    tags: ['Solo', 'Arcade', 'High score'],
    online: false,
    solo: true,
    how: 'Steer with arrows, WASD or swipes. Eat glowing orbs to grow and score. Hitting a wall or yourself ends the run.'
  },
  {
    id: 'g2048',
    name: '2048 Rush',
    tagline: 'Slide. Merge. Ascend.',
    desc: 'Combine matching tiles in a hypnotic neon grid. Chase the 2048 tile and beyond.',
    category: 'Puzzle',
    emoji: '🧮',
    accent: '#f59e0b',
    accent2: '#f472b6',
    tags: ['Solo', 'Puzzle', 'High score'],
    online: false,
    solo: true,
    how: 'Slide tiles with arrows, WASD or swipes. Equal tiles merge. Reach 2048 to win — then keep going for a higher score.'
  },
  {
    id: 'trivia',
    name: 'Trivia Rush',
    tagline: 'Ten questions. One shot.',
    desc: 'A rapid-fire quiz across gaming, science and geography. Beat the clock and chase a perfect run.',
    category: 'Brain',
    emoji: '🧠',
    accent: '#f472b6',
    accent2: '#8b5cf6',
    tags: ['Solo', 'Brain', 'Quiz'],
    online: false,
    solo: true,
    how: 'Answer 10 questions before the timer runs out. Correct answers score points; a perfect run is 10/10.'
  }
];

for (const g of GAMES) g.thumb = `assets/thumbs/${g.id}.svg`;

export const GAME_MAP = Object.fromEntries(GAMES.map((g) => [g.id, g]));
export const ONLINE_GAMES = GAMES.filter((g) => g.online).map((g) => g.id);
export const SOLO_GAMES = GAMES.filter((g) => g.solo).map((g) => g.id);

export const CATEGORIES = ['All', 'Battle', 'Arcade', 'Strategy', 'Puzzle', 'Brain', 'Quick'];

export const EMOTES = ['👋', '🔥', '😂', '😱', '🎯', '👏', '🤝', '😤', '🧠', '⚡'];

export const TRIVIA_QUESTIONS = [
  { q: 'Which company created the Mario franchise?', a: ['Nintendo', 'Sega', 'Sony', 'Microsoft'], c: 0 },
  { q: 'What does "RPG" stand for in gaming?', a: ['Rapid Play Game', 'Role-Playing Game', 'Real Physics Game', 'Rocket Propelled Grenade'], c: 1 },
  { q: 'How many squares are on a standard chessboard?', a: ['36', '49', '64', '81'], c: 2 },
  { q: 'Which planet is known as the Red Planet?', a: ['Venus', 'Mars', 'Jupiter', 'Mercury'], c: 1 },
  { q: 'What is the chemical symbol for gold?', a: ['Ag', 'Gd', 'Au', 'Go'], c: 2 },
  { q: 'Which game features the character Master Chief?', a: ['Halo', 'Doom', 'Destiny', 'Quake'], c: 0 },
  { q: 'How many players are on a standard football (soccer) team on the pitch?', a: ['9', '10', '11', '12'], c: 2 },
  { q: 'What does "CPU" stand for?', a: ['Central Processing Unit', 'Computer Power Unit', 'Central Program Utility', 'Core Performance Unit'], c: 0 },
  { q: 'Which country invented paper?', a: ['India', 'China', 'Egypt', 'Greece'], c: 1 },
  { q: 'What is the largest ocean on Earth?', a: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], c: 3 },
  { q: 'In Minecraft, what do you need to make a crafting table?', a: ['4 wood planks', '4 cobblestone', '2 sticks', '3 iron ingots'], c: 0 },
  { q: 'Which is the fastest land animal?', a: ['Lion', 'Cheetah', 'Horse', 'Greyhound'], c: 1 },
  { q: 'What year was the first iPhone released?', a: ['2005', '2007', '2009', '2010'], c: 1 },
  { q: 'How many sides does a hexagon have?', a: ['5', '6', '7', '8'], c: 1 },
  { q: 'Which element has the atomic number 1?', a: ['Oxygen', 'Helium', 'Hydrogen', 'Carbon'], c: 2 },
  { q: 'What is the capital of Japan?', a: ['Osaka', 'Kyoto', 'Tokyo', 'Seoul'], c: 2 },
  { q: 'Which studio developed The Witcher 3?', a: ['CD Projekt Red', 'Bethesda', 'Ubisoft', 'Rockstar'], c: 0 },
  { q: 'What does "NPC" stand for?', a: ['New Player Character', 'Non-Playable Character', 'Network PC', 'Narrative Point Character'], c: 1 },
  { q: 'How many bits are in a byte?', a: ['4', '8', '16', '32'], c: 1 },
  { q: 'Which superhero is known as the Dark Knight?', a: ['Superman', 'Batman', 'Iron Man', 'Spider-Man'], c: 1 },
  { q: 'What is the hardest natural substance on Earth?', a: ['Gold', 'Iron', 'Diamond', 'Quartz'], c: 2 },
  { q: 'Which console is made by Sony?', a: ['Switch', 'Xbox', 'PlayStation', 'Steam Deck'], c: 2 },
  { q: 'What is the plural of "cactus"?', a: ['Cactuses', 'Cacti', 'Cactus', 'Cactie'], c: 1 },
  { q: 'How many continents are there?', a: ['5', '6', '7', '8'], c: 2 },
  { q: 'What language is primarily used for styling web pages?', a: ['HTML', 'CSS', 'SQL', 'Python'], c: 1 },
  { q: 'Who is the Greek god of the sea?', a: ['Zeus', 'Hades', 'Poseidon', 'Apollo'], c: 2 },
  { q: 'In chess, which piece can only move diagonally?', a: ['Rook', 'Knight', 'Bishop', 'Pawn'], c: 2 },
  { q: 'What does "FPS" mean in gaming?', a: ['First-Person Shooter', 'Frames Per Second', 'Both A and B', 'Fast Play System'], c: 2 },
  { q: 'Which country is home to the kangaroo?', a: ['Australia', 'New Zealand', 'South Africa', 'Brazil'], c: 0 },
  { q: 'How many hearts does an octopus have?', a: ['1', '2', '3', '4'], c: 2 }
];
