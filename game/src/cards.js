// Lantern Duel card pool. Three original factions light the festival table:
// Ember (fast, fiery), Tide (sturdy, healing) and Thorn (tricky, growing).
// Every card is invented for this game; art is drawn procedurally in main.js
// from the `art` key, so there are no image assets at all.

export const FACTIONS = {
  ember: { name: 'Ember', main: '#ff7a3c', deep: '#8f2d12', glow: '#ffb36b', ink: '#fff3e4' },
  tide:  { name: 'Tide',  main: '#2fb7c9', deep: '#0d4a63', glow: '#8fe8f2', ink: '#e6fbff' },
  thorn: { name: 'Thorn', main: '#7fc94e', deep: '#2c5a1e', glow: '#c6f09a', ink: '#f2ffe2' },
  spell: { name: 'Charm', main: '#b07fe8', deep: '#4a2570', glow: '#dcb8ff', ink: '#f7efff' },
};

// kind: 'creature' | 'spell'
// keywords: rush (attack the turn it is played), guard (enemies must attack
// it first), ward (first damage it takes is negated), grow (gains +1/+1 at
// the start of its owner's turn), drain (heals its hero for damage dealt).
export const CARDS = [
  { id: 'cinder-fox',    name: 'Cinder Fox',       faction: 'ember', kind: 'creature', cost: 1, atk: 2, hp: 1, art: 'fox',     rarity: 'common',
    text: 'Rush. A tail-tip of living coal.', keywords: ['rush'] },
  { id: 'paper-crane',   name: 'Paper Crane',      faction: 'tide',  kind: 'creature', cost: 1, atk: 1, hp: 2, art: 'crane',   rarity: 'common',
    text: 'When played, draw a card.', keywords: [], onPlay: 'draw1' },
  { id: 'sprout-imp',    name: 'Sprout Imp',       faction: 'thorn', kind: 'creature', cost: 1, atk: 1, hp: 2, art: 'sprout',  rarity: 'common',
    text: 'Grow: +1/+1 each dawn.', keywords: ['grow'] },
  { id: 'lantern-moth',  name: 'Lantern Moth',     faction: 'ember', kind: 'creature', cost: 2, atk: 2, hp: 3, art: 'moth',    rarity: 'common',
    text: 'It circles every flame, fearless.', keywords: [] },
  { id: 'reef-crab',     name: 'Reef Crab',        faction: 'tide',  kind: 'creature', cost: 2, atk: 1, hp: 5, art: 'crab',    rarity: 'common',
    text: 'Guard. Its shell is a harbour wall.', keywords: ['guard'] },
  { id: 'briar-hound',   name: 'Briar Hound',      faction: 'thorn', kind: 'creature', cost: 2, atk: 3, hp: 2, art: 'hound',   rarity: 'common',
    text: 'Thorns where its teeth should be.', keywords: [] },
  { id: 'ember-dancer',  name: 'Ember Dancer',     faction: 'ember', kind: 'creature', cost: 3, atk: 3, hp: 3, art: 'dancer',  rarity: 'rare',
    text: 'Rush. The festival starts when she spins.', keywords: ['rush'] },
  { id: 'tide-turtle',   name: 'Tide Turtle',      faction: 'tide',  kind: 'creature', cost: 3, atk: 2, hp: 6, art: 'turtle',  rarity: 'rare',
    text: 'Guard. When played, heal your hero 3.', keywords: ['guard'], onPlay: 'heal3' },
  { id: 'moss-golem',    name: 'Moss Golem',       faction: 'thorn', kind: 'creature', cost: 3, atk: 3, hp: 5, art: 'golem',   rarity: 'rare',
    text: 'Ward. Old stone, older patience.', keywords: ['ward'] },
  { id: 'spark-serpent', name: 'Spark Serpent',    faction: 'ember', kind: 'creature', cost: 4, atk: 5, hp: 3, art: 'serpent', rarity: 'rare',
    text: 'A ribbon of lightning with opinions.', keywords: [] },
  { id: 'moon-jelly',    name: 'Moon Jelly',       faction: 'tide',  kind: 'creature', cost: 4, atk: 3, hp: 5, art: 'jelly',   rarity: 'rare',
    text: 'Drain. It glows with borrowed moonlight.', keywords: ['drain'] },
  { id: 'thorn-queen',   name: 'Thorn Queen',      faction: 'thorn', kind: 'creature', cost: 5, atk: 4, hp: 6, art: 'queen',   rarity: 'epic',
    text: 'Grow. When played, give your other creatures +1/+1.', keywords: ['grow'], onPlay: 'buffAll' },
  { id: 'pyre-phoenix',  name: 'Pyre Phoenix',     faction: 'ember', kind: 'creature', cost: 6, atk: 6, hp: 5, art: 'phoenix', rarity: 'epic',
    text: 'Rush. Every ending is a beginning, loudly.', keywords: ['rush'] },
  { id: 'abyss-whale',   name: 'Abyss Whale',      faction: 'tide',  kind: 'creature', cost: 7, atk: 6, hp: 9, art: 'whale',   rarity: 'epic',
    text: 'Guard. The deep sends its regards.', keywords: ['guard'] },
  { id: 'firework',      name: 'Festival Firework', faction: 'spell', kind: 'spell', cost: 2, art: 'firework', rarity: 'common',
    text: 'Deal 3 damage to any creature or hero.', spell: 'damage3' },
  { id: 'paper-boat',    name: 'Paper Boat Wish',  faction: 'spell', kind: 'spell', cost: 2, art: 'boat',     rarity: 'common',
    text: 'Draw 2 cards. The river provides.', spell: 'draw2' },
  { id: 'lantern-oil',   name: 'Lantern Oil',      faction: 'spell', kind: 'spell', cost: 1, art: 'oil',      rarity: 'common',
    text: 'Give a friendly creature +2/+2.', spell: 'buff22' },
  { id: 'rain-of-embers', name: 'Rain of Embers',  faction: 'spell', kind: 'spell', cost: 4, art: 'rain',     rarity: 'rare',
    text: 'Deal 2 damage to all enemy creatures.', spell: 'aoe2' },
  { id: 'moon-tea',      name: 'Moon Tea',         faction: 'spell', kind: 'spell', cost: 2, art: 'tea',      rarity: 'common',
    text: 'Heal your hero 6. Still warm.', spell: 'heal6' },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

// A 35-card deck: two copies of most cards, one of each epic. Both heroes
// draw from the same recipe so matches stay fair and readable.
export function buildDeck(rng) {
  const deck = [];
  for (const card of CARDS) {
    deck.push(card.id);
    if (card.rarity !== 'epic') deck.push(card.id);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
