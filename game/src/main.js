// Lantern Duel — Ember & Tide.
// An original three-lane card battler: you are the Lantern Keeper, defending
// the festival bridge against the Tide Serpent's court. Play creatures into
// three lanes, trade attacks, cast charms, and bring the enemy hero from
// 30 health to 0 before your own lanterns go out.
//
// Controls: click a hand card, then a glowing lane or target. Click one of
// your ready creatures (gold ring), then an enemy to attack. Keys 1-7 pick
// a hand card, E ends the turn, Esc cancels, M mutes, Enter starts/restarts.
// Everything is drawn with canvas paths; there are no image or audio assets.

import { CARDS, CARD_BY_ID, FACTIONS, buildDeck } from './cards.js';
import { sfx, setMuted, isMuted } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 7) >>> 0;
function rng() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
if (!shot) seed = (Date.now() % 2147483647) >>> 0;

let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
}
addEventListener('resize', resize);
resize();

let uid = 1;
let G = null;          // whole match state
let screen = 'title';  // title | play | win | loss
let hits = [];         // clickable zones rebuilt every frame
let hover = null;
let mouse = { x: -99, y: -99 };
let particles = [];
let floaters = [];
let banner = null;     // { text, sub, t }
let shake = 0;
let matchToken = 0;    // invalidates pending AI steps after a restart
let time = 0;

function hero(name, title, color) {
  return { name, title, color, hp: 30, maxHp: 30, energy: 0, maxEnergy: 0,
           deck: [], hand: [], lanes: [null, null, null], fatigue: 0 };
}

function newMatch() {
  matchToken++;
  const me = hero('Lantern Keeper', 'Keeper of the Bridge', '#ffb36b');
  const foe = hero('Madame Tide', 'Serpent of the Ninth Wave', '#8fe8f2');
  me.deck = buildDeck(rng);
  foe.deck = buildDeck(rng);
  G = { me, foe, turn: 0, active: 'me', busy: false, selected: null,
        log: [], winner: null, played: 0, damageDealt: 0 };
  for (let i = 0; i < 4; i++) { draw(me, true); draw(foe, true); }
  log('The lanterns are lit. Your move, Keeper.');
  startTurn('me');
}

function log(text) {
  G.log.unshift(text);
  G.log = G.log.slice(0, 6);
  statusEl.textContent = text;
}

function draw(side, silent = false) {
  if (side.deck.length === 0) {
    side.fatigue++;
    damageHero(side, side.fatigue, 'The empty deck bites');
    return null;
  }
  const id = side.deck.pop();
  if (side.hand.length >= 7) {
    if (!silent) log(`${side.name} burns a card — hand is full.`);
    return null;
  }
  side.hand.push(id);
  if (!silent && side === G.me) sfx.draw();
  return id;
}

function makeCreature(card, owner) {
  return { uid: uid++, card, owner, atk: card.atk, hp: card.hp, maxHp: card.hp,
           ready: card.keywords.includes('rush'), ward: card.keywords.includes('ward'),
           justPlayed: true, lunge: 0, flash: 0 };
}

function startTurn(who) {
  G.active = who;
  G.selected = null;
  const side = who === 'me' ? G.me : G.foe;
  if (who === 'me') G.turn++;
  side.maxEnergy = Math.min(8, side.maxEnergy + 1);
  side.energy = side.maxEnergy;
  for (const c of side.lanes) {
    if (!c) continue;
    c.ready = true;
    c.justPlayed = false;
    if (c.card.keywords.includes('grow')) { c.atk++; c.hp++; c.maxHp++; spark(c, '#c6f09a', 8); }
  }
  draw(side);
  banner = who === 'me'
    ? { text: `Turn ${G.turn} — Your Lanterns`, sub: 'Play cards, attack, then end the turn (E)', t: 0 }
    : { text: 'Madame Tide Stirs…', sub: 'Watch the lanes', t: 0 };
  sfx.turn();
  checkEnd();
}

function lanePos(owner, lane) {
  const x = [428, 640, 852][lane];
  const y = owner === 'me' ? 452 : 238;
  return { x, y };
}
function heroPos(owner) { return owner === 'me' ? { x: 104, y: 606 } : { x: 104, y: 104 }; }

function sparkAt(x, y, color, n = 14, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = (0.3 + rng() * 0.7) * speed;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
                     life: 0.7 + rng() * 0.5, t: 0, color, r: 2 + rng() * 3.5 });
  }
}
function spark(creature, color, n) {
  const p = lanePos(creature.owner, creatureLane(creature));
  sparkAt(p.x, p.y, color, n);
}
function floatText(x, y, text, color = '#fff', size = 30) {
  floaters.push({ x, y, text, color, size, t: 0 });
}
function creatureLane(c) {
  const side = c.owner === 'me' ? G.me : G.foe;
  return side.lanes.indexOf(c);
}

function damageHero(side, amount, why = '') {
  side.hp -= amount;
  const p = heroPos(side === G.me ? 'me' : 'foe');
  floatText(p.x, p.y - 56, `-${amount}`, '#ff6b5e', 34);
  sparkAt(p.x, p.y, '#ff8a5e', 16, 160);
  shake = Math.max(shake, 5);
  sfx.hit();
  if (why) log(`${why}: ${side.name} takes ${amount}.`);
  checkEnd();
}

function damageCreature(c, amount, source = null) {
  if (amount <= 0 || c.hp <= 0) return;
  const p = lanePos(c.owner, creatureLane(c));
  if (c.ward) {
    c.ward = false;
    floatText(p.x, p.y - 84, 'WARD!', '#dcb8ff', 24);
    sparkAt(p.x, p.y, '#dcb8ff', 18);
    log(`${c.card.name}'s ward swallows the blow.`);
    return;
  }
  c.hp -= amount;
  c.flash = 1;
  floatText(p.x, p.y - 84, `-${amount}`, '#ffd166', 30);
  sparkAt(p.x, p.y, '#ffb36b', 12);
  if (source && source.card && source.card.keywords.includes('drain')) {
    const side = source.owner === 'me' ? G.me : G.foe;
    side.hp = Math.min(side.maxHp, side.hp + amount);
    const hp = heroPos(source.owner);
    floatText(hp.x, hp.y - 56, `+${amount}`, '#8fe8a8', 26);
  }
  if (c.hp <= 0) killCreature(c);
}

function killCreature(c) {
  const side = c.owner === 'me' ? G.me : G.foe;
  const lane = creatureLane(c);
  const p = lanePos(c.owner, lane);
  sparkAt(p.x, p.y, FACTIONS[c.card.faction].glow, 30, 190);
  floatText(p.x, p.y - 30, '✦', '#ffffff', 36);
  side.lanes[lane] = null;
  log(`${c.card.name} is snuffed out.`);
  sfx.death();
}

function healHero(side, amount) {
  const before = side.hp;
  side.hp = Math.min(side.maxHp, side.hp + amount);
  const p = heroPos(side === G.me ? 'me' : 'foe');
  floatText(p.x, p.y - 56, `+${side.hp - before}`, '#8fe8a8', 30);
  sparkAt(p.x, p.y, '#8fe8a8', 16, 90);
  sfx.heal();
}

function checkEnd() {
  if (!G || G.winner) return;
  if (G.foe.hp <= 0 && G.me.hp > 0) G.winner = 'me';
  else if (G.me.hp <= 0) G.winner = 'foe';
  if (G.winner) {
    screen = G.winner === 'me' ? 'win' : 'loss';
    G.busy = false;
    if (G.winner === 'me') { sfx.win(); for (let i = 0; i < 5; i++) sparkAt(240 + i * 200, 200 + (i % 2) * 120, ['#ffb36b', '#8fe8f2', '#c6f09a', '#dcb8ff', '#ffd166'][i], 36, 240); }
    else sfx.lose();
    log(G.winner === 'me' ? 'Madame Tide retreats beneath the bridge!' : 'Your lanterns gutter and die…');
  }
}

function playCreature(side, handIndex, lane) {
  const card = CARD_BY_ID[side.hand[handIndex]];
  if (side.energy < card.cost || side.lanes[lane]) return false;
  side.energy -= card.cost;
  side.hand.splice(handIndex, 1);
  const c = makeCreature(card, side === G.me ? 'me' : 'foe');
  side.lanes[lane] = c;
  if (side === G.me) G.played++;
  const p = lanePos(c.owner, lane);
  sparkAt(p.x, p.y + 60, FACTIONS[card.faction].glow, 20, 120);
  log(`${side === G.me ? 'You play' : 'Madame Tide plays'} ${card.name}.`);
  sfx.play();
  if (card.onPlay === 'draw1') draw(side);
  if (card.onPlay === 'heal3') healHero(side, 3);
  if (card.onPlay === 'buffAll') {
    for (const other of side.lanes) if (other && other !== c) { other.atk++; other.hp++; other.maxHp++; spark(other, '#c6f09a', 8); }
  }
  return true;
}

function castSpell(side, handIndex, target = null) {
  const card = CARD_BY_ID[side.hand[handIndex]];
  if (side.energy < card.cost) return false;
  side.energy -= card.cost;
  side.hand.splice(handIndex, 1);
  if (side === G.me) G.played++;
  log(`${side === G.me ? 'You cast' : 'Madame Tide casts'} ${card.name}.`);
  sfx.spell();
  const foeSide = side === G.me ? G.foe : G.me;
  switch (card.spell) {
    case 'damage3':
      if (target && target.hero) damageHero(target.hero, 3, card.name);
      else if (target) damageCreature(target, 3);
      break;
    case 'draw2': draw(side); draw(side); break;
    case 'buff22':
      if (target) { target.atk += 2; target.hp += 2; target.maxHp += 2; spark(target, '#ffd166', 18); floatText(lanePos(target.owner, creatureLane(target)).x, lanePos(target.owner, creatureLane(target)).y - 90, '+2/+2', '#ffd166', 26); }
      break;
    case 'aoe2':
      for (const c of [...foeSide.lanes]) if (c) damageCreature(c, 2);
      shake = Math.max(shake, 4);
      break;
    case 'heal6': healHero(side, 6); break;
  }
  checkEnd();
  return true;
}

function attack(attacker, target) {
  // target: a creature, or { hero: side }
  attacker.ready = false;
  attacker.lunge = 1;
  sfx.attack();
  const from = lanePos(attacker.owner, creatureLane(attacker));
  if (target.hero) {
    damageHero(target.hero, attacker.atk, attacker.card.name);
    if (attacker.owner === 'me') G.damageDealt += attacker.atk;
    log(`${attacker.card.name} strikes ${target.hero.name} for ${attacker.atk}.`);
  } else {
    const to = lanePos(target.owner, creatureLane(target));
    sparkAt((from.x + to.x) / 2, (from.y + to.y) / 2, '#ffffff', 18, 170);
    log(`${attacker.card.name} clashes with ${target.card.name}.`);
    const atkDmg = attacker.atk, defDmg = target.atk;
    damageCreature(target, atkDmg, attacker);
    if (attacker.hp > 0) damageCreature(attacker, defDmg, target);
  }
  checkEnd();
}

function legalAttackTargets(attacker) {
  const foeSide = attacker.owner === 'me' ? G.foe : G.me;
  const guards = foeSide.lanes.filter((c) => c && c.card.keywords.includes('guard'));
  if (guards.length) return guards;
  return [...foeSide.lanes.filter(Boolean), { hero: foeSide }];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function aiTurn(token) {
  await sleep(750);
  if (token !== matchToken || G.winner) return;
  const ai = G.foe;
  // Play cards: best affordable creature first, spells when they matter.
  let guard = 0;
  while (guard++ < 8 && !G.winner) {
    const options = ai.hand.map((id, i) => ({ card: CARD_BY_ID[id], i }))
      .filter(({ card }) => card.cost <= ai.energy);
    if (!options.length) break;
    const creatures = options.filter(({ card }) => card.kind === 'creature')
      .sort((a, b) => (b.card.cost - a.card.cost));
    const emptyLane = ai.lanes.findIndex((c) => !c);
    const spell = options.find(({ card }) => card.kind === 'spell' && aiSpellWorth(card));
    if (creatures.length && emptyLane >= 0 && (!spell || creatures[0].card.cost >= 3)) {
      playCreature(ai, creatures[0].i, emptyLane);
    } else if (spell) {
      aiCast(spell);
    } else if (creatures.length && emptyLane >= 0) {
      playCreature(ai, creatures[0].i, emptyLane);
    } else break;
    await sleep(620);
    if (token !== matchToken || G.winner) return;
  }
  // Attack with everything ready.
  for (let lane = 0; lane < 3; lane++) {
    const c = ai.lanes[lane];
    if (!c || !c.ready || G.winner) continue;
    const targets = legalAttackTargets(c);
    let target = targets.find((t) => t.hero && G.me.hp <= c.atk)
      || targets.filter((t) => !t.hero && t.hp <= c.atk && t.atk < c.hp)
          .sort((a, b) => b.atk - a.atk)[0]
      || targets.find((t) => t.hero)
      || targets[0];
    attack(c, target);
    await sleep(680);
    if (token !== matchToken || G.winner) return;
  }
  await sleep(420);
  if (token !== matchToken || G.winner) return;
  G.busy = false;
  startTurn('me');
}

function aiSpellWorth(card) {
  const ai = G.foe;
  switch (card.spell) {
    case 'damage3': return G.me.hp <= 3 || G.me.lanes.some((c) => c && c.hp <= 3 && c.atk >= 3);
    case 'aoe2': return G.me.lanes.filter(Boolean).length >= 2;
    case 'heal6': return ai.hp <= 16;
    case 'draw2': return ai.hand.length <= 4;
    case 'buff22': return ai.lanes.some((c) => c && c.ready);
    default: return false;
  }
}

function aiCast({ card, i }) {
  const ai = G.foe;
  let target = null;
  if (card.spell === 'damage3') {
    if (G.me.hp <= 3) target = { hero: G.me };
    else target = G.me.lanes.filter((c) => c && c.hp <= 3).sort((a, b) => b.atk - a.atk)[0] || { hero: G.me };
  }
  if (card.spell === 'buff22') target = ai.lanes.filter(Boolean).sort((a, b) => b.atk - a.atk)[0];
  castSpell(ai, i, target);
}

function endTurn() {
  if (screen !== 'play' || G.active !== 'me' || G.busy || G.winner) return;
  G.selected = null;
  G.busy = true;
  log('You lower your lantern. Madame Tide moves.');
  startTurn('foe');
  aiTurn(matchToken);
}

// ---------------------------------------------------------------- drawing
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
function text(str, x, y, size, color, align = 'center', weight = 700, font = 'Georgia, "Times New Roman", serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color, lh = size * 1.22) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(line, x, yy, size, color, 'center', 600); yy += lh; line = word;
    } else line = trial;
  }
  if (line) text(line, x, yy, size, color, 'center', 600);
  return yy;
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a1030'); sky.addColorStop(0.45, '#16204e');
  sky.addColorStop(0.72, '#1d2a5e'); sky.addColorStop(1, '#0d1434');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  // stars
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.3) % W, y = (i * 97.7) % 330;
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(time * 0.7 + i));
    circle(x, y, i % 7 === 0 ? 2 : 1.2, '#dfe9ff');
  }
  ctx.globalAlpha = 1;
  // moon + halo
  const halo = ctx.createRadialGradient(1140, 74, 8, 1140, 74, 120);
  halo.addColorStop(0, 'rgba(255,240,200,0.55)'); halo.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = halo; ctx.fillRect(1000, 0, 280, 220);
  circle(1140, 74, 34, '#f7ead0'); circle(1126, 64, 30, '#16204e');
  // distant rooftops and bridge silhouette
  ctx.fillStyle = '#0c1230';
  ctx.beginPath(); ctx.moveTo(0, 356);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x + 40, 322 + ((x / 80) % 3) * 14), ctx.lineTo(x + 80, 356);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  // river sheen at the bottom
  const river = ctx.createLinearGradient(0, 560, 0, H);
  river.addColorStop(0, 'rgba(47,183,201,0)'); river.addColorStop(1, 'rgba(47,183,201,0.20)');
  ctx.fillStyle = river; ctx.fillRect(0, 560, W, 160);
  for (let i = 0; i < 26; i++) {
    const x = (i * 211 + Math.sin(time * 0.8 + i) * 14 + W) % W;
    ctx.globalAlpha = 0.16; ctx.fillStyle = '#bfefff';
    ctx.fillRect(x, 612 + (i % 5) * 20, 34 + (i % 4) * 16, 2.5);
  }
  ctx.globalAlpha = 1;
  // festival table felt
  const felt = ctx.createRadialGradient(640, 350, 120, 640, 350, 560);
  felt.addColorStop(0, 'rgba(38,84,74,0.92)'); felt.addColorStop(0.75, 'rgba(24,58,56,0.92)');
  felt.addColorStop(1, 'rgba(16,40,44,0.55)');
  rr(196, 128, 888, 452, 42); ctx.fillStyle = felt; ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; ctx.lineWidth = 3; ctx.stroke();
  rr(210, 142, 860, 424, 34); ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1.5; ctx.stroke();
  // hanging lanterns on strings
  drawLanternString(60, 6, 470, 54, 5, '#ff9a4d');
  drawLanternString(810, 54, 1240, 4, 5, '#2fb7c9');
  drawLanternString(430, 2, 860, 2, 4, '#ffd166');
}

function drawLanternString(x1, y1, x2, y2, n, color) {
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 66, x2, y2); ctx.stroke();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + 66) + t * t * y2;
    const sway = Math.sin(time * 1.3 + i * 1.7 + x1) * 3;
    const glow = ctx.createRadialGradient(x + sway, y + 22, 2, x + sway, y + 22, 44);
    glow.addColorStop(0, 'rgba(255,196,110,0.65)'); glow.addColorStop(1, 'rgba(255,196,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(x + sway - 46, y - 24, 92, 92);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sway, y + 8); ctx.stroke();
    ctx.save(); ctx.translate(x + sway, y + 24);
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(120,40,10,0.55)'; ctx.lineWidth = 1.4;
    for (const k of [-0.6, -0.3, 0, 0.3, 0.6]) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(k) * 22 + 3, 18, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#5a3418'; ctx.fillRect(-7, -21, 14, 4); ctx.fillRect(-7, 17, 14, 4);
    ctx.strokeStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(0, 21); ctx.lineTo(0, 32); ctx.stroke();
    ctx.restore();
  }
}

// Procedural card art: a little painted scene per archetype, clipped to the
// card's art window. Coordinates are local: window is w x h at (x, y).
function drawArt(card, x, y, w, h) {
  const f = FACTIONS[card.faction];
  ctx.save();
  rr(x, y, w, h, 8); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, f.deep); g.addColorStop(0.62, f.main); g.addColorStop(1, f.glow);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  circle(x + w * 0.78, y + h * 0.24, w * 0.13, 'rgba(255,246,220,0.92)');
  ctx.fillStyle = 'rgba(10,16,48,0.35)';
  ctx.beginPath(); ctx.moveTo(x, y + h);
  ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.66, x + w * 0.55, y + h * 0.86);
  ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.7, x + w, y + h * 0.9);
  ctx.lineTo(x + w, y + h); ctx.fill();
  for (let i = 0; i < 7; i++) circle(x + ((i * 37) % 100) / 100 * w, y + ((i * 23) % 45) / 100 * h, 1.4, 'rgba(255,255,255,0.8)');
  const cx = x + w / 2, cy = y + h * 0.58, s = Math.min(w, h) / 100;
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const ink = 'rgba(16,14,40,0.88)', lite = 'rgba(255,248,232,0.95)';
  const eye = (ex, ey, r = 3.4) => { circle(ex, ey, r, lite); circle(ex, ey, r * 0.5, ink); };
  switch (card.art) {
    case 'fox': case 'hound': {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(-6, 16, 34, 19, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(16, 2); ctx.lineTo(44, -8); ctx.lineTo(30, 14); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, -4); ctx.lineTo(10, -30); ctx.lineTo(28, -12); ctx.fill();
      ctx.beginPath(); ctx.moveTo(28, -10); ctx.lineTo(34, -34); ctx.lineTo(42, -12); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-36, 8); ctx.quadraticCurveTo(-66, -16, -52, -38);
      ctx.quadraticCurveTo(-34, -18, -26, 2); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(-52, -38); ctx.quadraticCurveTo(-44, -24, -50, -12); ctx.quadraticCurveTo(-58, -24, -52, -38); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 7;
      for (const lx of [-24, 12]) { ctx.beginPath(); ctx.moveTo(lx, 30); ctx.lineTo(lx - 3, 48); ctx.stroke(); }
      eye(28, -4); break;
    }
    case 'crane': case 'phoenix': {
      ctx.strokeStyle = ink; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-44, 26); ctx.quadraticCurveTo(-8, -34, 34, -40); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-44, 26); ctx.quadraticCurveTo(2, 6, 40, 30); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(0, 8, 30, 15, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(20, -2); ctx.quadraticCurveTo(38, -24, 52, -22); ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.moveTo(52, -26); ctx.lineTo(72, -18); ctx.lineTo(52, -14); ctx.fill();
      ctx.strokeStyle = card.art === 'phoenix' ? '#ffd166' : lite; ctx.lineWidth = 5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-26, 16 + i * 4); ctx.quadraticCurveTo(-52, 30 + i * 9, -66, 18 + i * 12); ctx.stroke(); }
      eye(46, -24, 3); break;
    }
    case 'sprout': case 'queen': {
      ctx.strokeStyle = ink; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, 48); ctx.quadraticCurveTo(-4, 10, 0, -12); ctx.stroke();
      ctx.fillStyle = ink;
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, -8);
        ctx.quadraticCurveTo(d * 42, -34, d * 52, -6);
        ctx.quadraticCurveTo(d * 24, 8, 0, 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, 14);
        ctx.quadraticCurveTo(d * 34, 2, d * 40, 24);
        ctx.quadraticCurveTo(d * 16, 30, 0, 24); ctx.fill();
      }
      circle(0, -26, 17, ink);
      if (card.art === 'queen') {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath(); ctx.moveTo(-18, -40); ctx.lineTo(-12, -60); ctx.lineTo(-4, -44);
        ctx.lineTo(4, -64); ctx.lineTo(12, -44); ctx.lineTo(19, -58); ctx.lineTo(18, -38); ctx.fill();
      } else { circle(0, -48, 7, '#ffd166'); }
      eye(-6, -28, 3); eye(7, -28, 3); break;
    }
    case 'moth': case 'jelly': {
      ctx.fillStyle = 'rgba(16,14,40,0.75)';
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(d * 34, -14, 34, 19, d * -0.55, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(d * 28, 18, 26, 14, d * 0.5, 0, Math.PI * 2); ctx.fill();
        circle(d * 40, -20, 7, '#ffd166'); circle(d * 40, -20, 3.4, ink);
      }
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(0, 2, 11, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 4;
      for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 4, -30); ctx.quadraticCurveTo(d * 22, -52, d * 34, -46); ctx.stroke(); }
      circle(0, -34, 10, ink); eye(-4, -36, 2.6); eye(4, -36, 2.6);
      if (card.art === 'jelly') {
        ctx.strokeStyle = 'rgba(255,248,232,0.85)'; ctx.lineWidth = 4;
        for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 12, 30); ctx.quadraticCurveTo(i * 12 + 8, 48, i * 12, 62); ctx.stroke(); }
      }
      break;
    }
    case 'crab': case 'turtle': case 'whale': {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(0, 8, 46, 30, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-46, 6, 92, 12);
      ctx.strokeStyle = 'rgba(255,248,232,0.5)'; ctx.lineWidth = 3;
      for (const k of [-28, 0, 28]) { ctx.beginPath(); ctx.arc(k, 10, 17, Math.PI, 0); ctx.stroke(); }
      circle(52, -2, 14, ink); eye(56, -6, 3.2);
      ctx.strokeStyle = ink; ctx.lineWidth = 8;
      for (const lx of [-34, -12, 14, 34]) { ctx.beginPath(); ctx.moveTo(lx, 16); ctx.lineTo(lx - 6, 40); ctx.stroke(); }
      if (card.art === 'crab') {
        for (const d of [-1, 1]) {
          circle(d * 58, -26, 15, ink);
          ctx.fillStyle = f.glow; ctx.beginPath(); ctx.moveTo(d * 58, -26); ctx.lineTo(d * 74, -40); ctx.lineTo(d * 70, -18); ctx.fill();
          ctx.fillStyle = ink;
        }
      }
      if (card.art === 'whale') {
        ctx.beginPath(); ctx.moveTo(-44, 0); ctx.lineTo(-76, -30); ctx.lineTo(-70, 4); ctx.lineTo(-78, 30); ctx.fill();
        ctx.fillStyle = 'rgba(255,248,232,0.9)';
        for (let i = 0; i < 5; i++) circle(-6 + i * 5 - 10, -44 - Math.abs(i - 2) * -6, 3.4, 'rgba(255,248,232,0.9)');
      }
      break;
    }
    case 'dancer': {
      ctx.fillStyle = ink;
      circle(0, -42, 13, ink);
      ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(-8, 6, -34, 46);
      ctx.quadraticCurveTo(0, 34, 36, 46); ctx.quadraticCurveTo(10, 4, 4, -30); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-2, -22); ctx.quadraticCurveTo(-38, -38, -52, -16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, -22); ctx.quadraticCurveTo(36, -46, 54, -34); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      for (const [px, py] of [[-56, -12], [58, -30], [-30, 30], [34, 22], [0, -64]]) {
        ctx.beginPath(); ctx.moveTo(px, py - 11); ctx.quadraticCurveTo(px + 7, py, px, py + 11);
        ctx.quadraticCurveTo(px - 7, py, px, py - 11); ctx.fill();
      }
      eye(-4, -44, 2.6); eye(5, -44, 2.6); break;
    }
    case 'golem': {
      ctx.fillStyle = ink;
      rr(-30, -18, 60, 58, 12); ctx.fill();
      rr(-17, -48, 34, 32, 9); ctx.fill();
      rr(-56, -10, 22, 52, 10); ctx.fill(); rr(34, -10, 22, 52, 10); ctx.fill();
      rr(-26, 38, 20, 22, 7); ctx.fill(); rr(8, 38, 20, 22, 7); ctx.fill();
      ctx.fillStyle = '#7fc94e';
      for (const [px, py, r] of [[-14, -50, 10], [8, -54, 12], [-34, -16, 9], [26, 6, 8]]) circle(px, py, r, '#7fc94e');
      circle(-7, -34, 4, '#ffd166'); circle(8, -34, 4, '#ffd166');
      ctx.strokeStyle = 'rgba(255,248,232,0.55)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-18, 8); ctx.lineTo(0, 22); ctx.lineTo(16, 6); ctx.stroke();
      break;
    }
    case 'serpent': {
      ctx.strokeStyle = ink; ctx.lineWidth = 17;
      ctx.beginPath(); ctx.moveTo(-58, 38);
      ctx.bezierCurveTo(-20, -6, 26, 52, 30, 6);
      ctx.bezierCurveTo(32, -22, 8, -30, 30, -46); ctx.stroke();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(42, -48, 19, 13, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(58, -50); ctx.lineTo(76, -56); ctx.moveTo(58, -46); ctx.lineTo(74, -40); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      for (const [px, py] of [[-34, 16], [-2, 26], [24, 20], [16, -16]]) {
        ctx.beginPath(); ctx.moveTo(px, py - 13); ctx.lineTo(px + 6, py); ctx.lineTo(px - 2, py + 2); ctx.lineTo(px + 4, py + 14); ctx.lineTo(px - 7, py + 1); ctx.lineTo(px - 1, py - 1); ctx.fill();
      }
      eye(44, -52, 3.4); break;
    }
    case 'firework': case 'rain': {
      const bursts = card.art === 'firework' ? [[0, -16, 46], [-44, 22, 26], [46, 26, 24]] : [[-38, -34, 24], [30, -40, 28], [0, 6, 20]];
      for (const [bx, by, br] of bursts) {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.strokeStyle = i % 2 ? '#ffd166' : lite; ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.moveTo(bx + Math.cos(a) * br * 0.3, by + Math.sin(a) * br * 0.3);
          ctx.lineTo(bx + Math.cos(a) * br, by + Math.sin(a) * br); ctx.stroke();
          circle(bx + Math.cos(a) * br, by + Math.sin(a) * br, 3, '#ffb36b');
        }
        circle(bx, by, 5, lite);
      }
      if (card.art === 'rain') {
        ctx.strokeStyle = '#ffb36b'; ctx.lineWidth = 4;
        for (let i = 0; i < 9; i++) { const px = -60 + i * 15; ctx.beginPath(); ctx.moveTo(px, 18 + (i % 3) * 12); ctx.lineTo(px - 7, 44 + (i % 3) * 12); ctx.stroke(); }
      }
      break;
    }
    case 'boat': {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-58, 22); ctx.lineTo(58, 22); ctx.lineTo(34, 48); ctx.lineTo(-34, 48); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, -52); ctx.lineTo(40, 16); ctx.fill();
      ctx.fillStyle = 'rgba(255,248,232,0.92)';
      ctx.beginPath(); ctx.moveTo(-4, 16); ctx.lineTo(-4, -40); ctx.lineTo(-36, 14); ctx.fill();
      circle(0, -58, 7, '#ffd166');
      ctx.strokeStyle = 'rgba(255,248,232,0.8)'; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-56 + i * 8, 60 + i * 2); ctx.quadraticCurveTo(-20, 50 + i * 4, 14, 60 + i * 2); ctx.quadraticCurveTo(40, 66, 58, 58); ctx.stroke(); }
      break;
    }
    case 'oil': {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(0, 26, 30, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-9, -16, 18, 22);
      ctx.strokeStyle = ink; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(26, 14); ctx.quadraticCurveTo(52, 6, 44, -18); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(0, -62); ctx.quadraticCurveTo(17, -34, 8, -18);
      ctx.quadraticCurveTo(0, -10, -8, -18); ctx.quadraticCurveTo(-17, -34, 0, -62); ctx.fill();
      circle(0, -28, 6, '#fff3d6');
      break;
    }
    case 'tea': {
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.moveTo(-42, -6); ctx.lineTo(42, -6);
      ctx.quadraticCurveTo(38, 38, 0, 42); ctx.quadraticCurveTo(-38, 38, -42, -6); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(50, 12, 17, -1.2, 1.4); ctx.stroke();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.ellipse(0, -6, 42, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,232,0.9)'; ctx.lineWidth = 4.5;
      for (const px of [-18, 0, 18]) {
        ctx.beginPath(); ctx.moveTo(px, -22);
        ctx.bezierCurveTo(px - 10, -38, px + 10, -48, px, -64); ctx.stroke();
      }
      circle(0, 16, 9, '#f7ead0'); circle(-4, 13, 7.5, ink);
      break;
    }
    default: {
      circle(0, 0, 34, ink); eye(-11, -6); eye(11, -6);
      ctx.strokeStyle = lite; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 8, 16, 0.25, Math.PI - 0.25); ctx.stroke();
    }
  }
  ctx.restore();
  rr(x, y, w, h, 8);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}

const RARITY_GEM = { common: '#cfd8e3', rare: '#4db8ff', epic: '#c77dff' };

// Draws one card centred at (cx, cy). opts: scale, creature (live stats),
// dim (unaffordable), glow (selected / targetable), faceDown.
function drawCard(card, cx, cy, w, opts = {}) {
  const h = w * 1.38;
  const x = cx - w / 2, y = cy - h / 2;
  const f = FACTIONS[card.faction];
  ctx.save();
  if (opts.angle) { ctx.translate(cx, cy); ctx.rotate(opts.angle); ctx.translate(-cx, -cy); }
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  const body = ctx.createLinearGradient(x, y, x, y + h);
  body.addColorStop(0, f.main); body.addColorStop(0.5, f.deep); body.addColorStop(1, '#141033');
  rr(x, y, w, h, w * 0.09); ctx.fillStyle = body; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = opts.glow ? '#ffd166' : 'rgba(255,225,170,0.75)';
  ctx.lineWidth = opts.glow ? 4.5 : 2.2; ctx.stroke();
  if (opts.glow) { rr(x - 5, y - 5, w + 10, h + 10, w * 0.11); ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 3; ctx.stroke(); }
  // name plate (shifted right so the cost orb never covers the name)
  rr(x + w * 0.21, y + h * 0.035, w * 0.72, h * 0.105, 7);
  ctx.fillStyle = 'rgba(12,10,36,0.78)'; ctx.fill();
  const nameSize = Math.max(9.5, Math.min(w * 0.11, (w * 0.68) / Math.max(6, card.name.length * 0.56)));
  text(card.name, cx + w * 0.07, y + h * 0.09, nameSize, f.ink);
  // art window
  drawArt(card, x + w * 0.08, y + h * 0.16, w * 0.84, h * 0.44);
  // faction + rarity
  text(f.name.toUpperCase(), cx, y + h * 0.635, w * 0.082, f.glow, 'center', 700, 'Verdana, sans-serif');
  ctx.save(); ctx.translate(cx, y + h * 0.685); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = RARITY_GEM[card.rarity]; ctx.fillRect(-w * 0.032, -w * 0.032, w * 0.064, w * 0.064);
  ctx.restore();
  // rules text
  wrap(card.text, cx, y + h * 0.745, w * 0.82, Math.max(9, w * 0.087), 'rgba(255,250,240,0.94)', w * 0.112);
  // cost orb
  const costR = w * 0.125;
  const orb = ctx.createRadialGradient(x + costR * 0.7, y + costR * 0.6, 2, x + costR, y + costR, costR * 1.25);
  orb.addColorStop(0, '#bfe9ff'); orb.addColorStop(0.55, '#2f8fd0'); orb.addColorStop(1, '#144a7a');
  circle(x + costR * 0.92, y + costR * 0.92, costR, orb);
  ctx.beginPath(); ctx.arc(x + costR * 0.92, y + costR * 0.92, costR, 0, Math.PI * 2);
  ctx.strokeStyle = '#dff4ff'; ctx.lineWidth = 2; ctx.stroke();
  text(String(card.cost), x + costR * 0.92, y + costR * 0.95, w * 0.17, '#ffffff');
  // attack / health badges for creatures
  if (card.kind === 'creature') {
    const atk = opts.creature ? opts.creature.atk : card.atk;
    const hp = opts.creature ? opts.creature.hp : card.hp;
    const hurt = opts.creature && hp < opts.creature.maxHp;
    const buffed = opts.creature && (atk > card.atk || opts.creature.maxHp > card.hp);
    badge(x + w * 0.16, y + h * 0.93, w * 0.135, '#e8a13a', '⚔', atk, buffed ? '#b6ff9e' : '#fff');
    badge(x + w * 0.84, y + h * 0.93, w * 0.135, hurt ? '#c0392b' : '#3f9e4d', '♥', hp, hurt ? '#ffd2c9' : '#fff');
    if (opts.creature && opts.creature.ward) {
      ctx.beginPath(); ctx.arc(cx, y + h * 0.38, w * 0.47, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(220,184,255,0.85)'; ctx.lineWidth = 3;
      ctx.setLineDash([8, 7]); ctx.stroke(); ctx.setLineDash([]);
    }
    if (opts.creature && opts.creature.flash > 0) {
      rr(x, y, w, h, w * 0.09);
      ctx.fillStyle = `rgba(255,90,70,${opts.creature.flash * 0.45})`; ctx.fill();
    }
  } else {
    text('✦ CHARM ✦', cx, y + h * 0.93, w * 0.1, '#dcb8ff', 'center', 700, 'Verdana, sans-serif');
  }
  if (opts.dim) { rr(x, y, w, h, w * 0.09); ctx.fillStyle = 'rgba(8,8,26,0.52)'; ctx.fill(); }
  ctx.restore();
  return { x, y, w, h };
}
function badge(x, y, r, color, glyph, value, valueColor) {
  circle(x, y, r, color);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  text(glyph, x - r * 0.42, y + 1, r * 0.82, 'rgba(255,255,255,0.9)');
  text(String(value), x + r * 0.34, y + 1, r * 1.05, valueColor);
}

function drawCardBack(cx, cy, w, angle = 0) {
  const h = w * 1.38, x = cx - w / 2, y = cy - h / 2;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.translate(-cx, -cy);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#27407c'); g.addColorStop(0.55, '#16265c'); g.addColorStop(1, '#0d183f');
  rr(x, y, w, h, w * 0.09); ctx.fillStyle = g; ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,209,102,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  rr(x + 7, y + 7, w - 14, h - 14, w * 0.07);
  ctx.strokeStyle = 'rgba(143,232,242,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  // lantern emblem
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.42);
  glow.addColorStop(0, 'rgba(255,196,110,0.8)'); glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(cx - w * 0.45, cy - w * 0.45, w * 0.9, w * 0.9);
  ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.2, w * 0.26, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ff9a4d'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,10,0.6)'; ctx.lineWidth = 1.3;
  for (const k of [-0.55, 0, 0.55]) { ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(k) * w * 0.34 + 2.5, w * 0.26, 0, 0, Math.PI * 2); ctx.stroke(); }
  ctx.fillStyle = '#5a3418'; ctx.fillRect(cx - w * 0.11, cy - w * 0.31, w * 0.22, 4);
  ctx.fillRect(cx - w * 0.11, cy + w * 0.27, w * 0.22, 4);
  ctx.restore();
}

function drawHero(owner) {
  const side = owner === 'me' ? G.me : G.foe;
  const p = heroPos(owner);
  const targetable = isTargetable({ hero: side });
  const active = G.active === owner && !G.winner;
  ctx.save();
  if (active) {
    const pulse = 1 + Math.sin(time * 3) * 0.04;
    ctx.beginPath(); ctx.arc(p.x, p.y, 62 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 3.5; ctx.stroke();
  }
  if (targetable) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 66 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 4.5; ctx.stroke();
  }
  const g = ctx.createRadialGradient(p.x - 18, p.y - 22, 8, p.x, p.y, 60);
  if (owner === 'me') { g.addColorStop(0, '#ffd9a0'); g.addColorStop(0.6, '#c96a2e'); g.addColorStop(1, '#6e3410'); }
  else { g.addColorStop(0, '#b8f2f7'); g.addColorStop(0.6, '#1d7d99'); g.addColorStop(1, '#0b3c55'); }
  circle(p.x, p.y, 56, g);
  ctx.beginPath(); ctx.arc(p.x, p.y, 56, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffe1aa'; ctx.lineWidth = 3; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(p.x, p.y, 53, 0, Math.PI * 2); ctx.clip();
  if (owner === 'me') {
    // lantern keeper: hood, warm face, held lantern
    ctx.fillStyle = '#7a3c14';
    ctx.beginPath(); ctx.moveTo(p.x - 44, p.y + 56); ctx.quadraticCurveTo(p.x, p.y - 66, p.x + 44, p.y + 56); ctx.fill();
    circle(p.x, p.y - 6, 27, '#f2c894');
    ctx.fillStyle = '#5a2c0e';
    ctx.beginPath(); ctx.arc(p.x, p.y - 16, 28, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    circle(p.x - 10, p.y - 6, 3.4, '#2a1608'); circle(p.x + 10, p.y - 6, 3.4, '#2a1608');
    ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(p.x, p.y + 6, 10, 0.3, Math.PI - 0.3); ctx.stroke();
    circle(p.x - 19, p.y + 4, 6, 'rgba(255,140,110,0.55)'); circle(p.x + 19, p.y + 4, 6, 'rgba(255,140,110,0.55)');
    const lx = p.x + 38, ly = p.y + 30;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34);
    glow.addColorStop(0, 'rgba(255,210,130,0.95)'); glow.addColorStop(1, 'rgba(255,210,130,0)');
    ctx.fillStyle = glow; ctx.fillRect(lx - 36, ly - 36, 72, 72);
    ctx.beginPath(); ctx.ellipse(lx, ly, 11, 14, 0, 0, Math.PI * 2); ctx.fillStyle = '#ffb36b'; ctx.fill();
    ctx.strokeStyle = '#5a3418'; ctx.lineWidth = 1.6; ctx.stroke();
  } else {
    // Madame Tide: serpent coils, fin crest, sly eyes
    ctx.strokeStyle = '#0d4a63'; ctx.lineWidth = 17; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - 48, p.y + 48);
    ctx.bezierCurveTo(p.x - 6, p.y + 6, p.x + 34, p.y + 44, p.x + 22, p.y - 2);
    ctx.bezierCurveTo(p.x + 14, p.y - 34, p.x - 16, p.y - 30, p.x - 4, p.y - 50); ctx.stroke();
    ctx.fillStyle = '#2fb7c9';
    for (let i = 0; i < 5; i++) {
      const a = -2.4 + i * 0.5;
      ctx.beginPath();
      ctx.moveTo(p.x - 4 + Math.cos(a) * 18, p.y - 44 + Math.sin(a) * 12);
      ctx.lineTo(p.x - 4 + Math.cos(a) * 40, p.y - 44 + Math.sin(a) * 30 - 12);
      ctx.lineTo(p.x - 4 + Math.cos(a + 0.45) * 18, p.y - 44 + Math.sin(a + 0.45) * 12);
      ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(p.x - 2, p.y - 42, 21, 15, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = '#35c4d6'; ctx.fill();
    circle(p.x - 9, p.y - 47, 3.6, '#fff'); circle(p.x - 9, p.y - 47, 1.8, '#08303f');
    circle(p.x + 7, p.y - 50, 3.6, '#fff'); circle(p.x + 7, p.y - 50, 1.8, '#08303f');
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(p.x + 16, p.y - 38); ctx.lineTo(p.x + 30, p.y - 42);
    ctx.moveTo(p.x + 16, p.y - 35); ctx.lineTo(p.x + 29, p.y - 31); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const [bx, by, br] of [[-36, -26, 5], [-28, -44, 3.6], [36, 18, 4.4], [28, -18, 3]]) circle(p.x + bx, p.y + by, br, 'rgba(255,255,255,0.5)');
  }
  ctx.restore();
  // health heart
  const hx = p.x + 46, hy = p.y + 42;
  ctx.save(); ctx.translate(hx, hy);
  ctx.beginPath();
  ctx.moveTo(0, 15); ctx.bezierCurveTo(-24, -2, -17, -22, 0, -10);
  ctx.bezierCurveTo(17, -22, 24, -2, 0, 15);
  ctx.fillStyle = side.hp <= 8 ? '#ff4757' : '#e8435f'; ctx.fill();
  ctx.strokeStyle = '#ffe1aa'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
  text(String(side.hp), hx, hy - 1, 19, '#ffffff');
  ctx.restore();
  text(side.name, p.x, p.y + (owner === 'me' ? -76 : 78), 19, '#fff6e0');
  text(side.title, p.x, p.y + (owner === 'me' ? -54 : 100), 12.5, 'rgba(220,232,255,0.78)', 'center', 600);
  hits.push({ x: p.x - 60, y: p.y - 60, w: 120, h: 120, action: 'hero', owner });
}

function drawEnergyAndDeck(owner) {
  const side = owner === 'me' ? G.me : G.foe;
  const p = heroPos(owner);
  const y = owner === 'me' ? p.y + 84 : p.y + 132;
  for (let i = 0; i < 8; i++) {
    const x = p.x - 63 + i * 18;
    const filled = i < side.energy, available = i < side.maxEnergy;
    if (filled) {
      const g = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 9);
      g.addColorStop(0, '#d8f4ff'); g.addColorStop(1, '#2f8fd0');
      circle(x, y, 7.5, g);
    } else circle(x, y, 7.5, available ? 'rgba(120,170,220,0.35)' : 'rgba(255,255,255,0.10)');
    ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(220,240,255,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  text(`${side.energy}/${side.maxEnergy}`, p.x + 84, y, 15, '#bfe9ff');
  // deck pile
  const dx = 1176, dy = owner === 'me' ? 596 : 112;
  drawCardBack(dx, dy, 74, owner === 'me' ? 0.05 : -0.05);
  drawCardBack(dx - 5, dy - 5, 74, owner === 'me' ? -0.03 : 0.03);
  rr(dx - 26, dy + 44, 52, 24, 12); ctx.fillStyle = 'rgba(10,14,40,0.85)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,170,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
  text(`🂠 ${side.deck.length}`, dx, dy + 57, 14, '#ffe9bd', 'center', 700, 'Verdana, sans-serif');
  if (owner === 'me') text('YOUR DECK', dx, dy + 84, 11, 'rgba(220,232,255,0.75)', 'center', 700, 'Verdana, sans-serif');
}

function isTargetable(target) {
  if (!G || G.active !== 'me' || G.busy || G.winner || !G.selected) return false;
  const sel = G.selected;
  if (sel.type === 'creature') {
    const attacker = G.me.lanes[sel.lane];
    if (!attacker) return false;
    return legalAttackTargets(attacker).some((t) =>
      target.hero ? t.hero === target.hero : t === target);
  }
  if (sel.type === 'hand') {
    const card = CARD_BY_ID[G.me.hand[sel.index]];
    if (!card || card.kind !== 'spell') return false;
    if (card.spell === 'damage3') return true;
    if (card.spell === 'buff22') return !target.hero && target.owner === 'me';
  }
  return false;
}

function drawBoard() {
  // lane slots
  for (const owner of ['foe', 'me']) {
    const side = owner === 'me' ? G.me : G.foe;
    for (let lane = 0; lane < 3; lane++) {
      const p = lanePos(owner, lane);
      const c = side.lanes[lane];
      const playable = G.selected && G.selected.type === 'hand' && owner === 'me' && !c
        && CARD_BY_ID[G.me.hand[G.selected.index]]?.kind === 'creature';
      rr(p.x - 70, p.y - 92, 140, 184, 16);
      ctx.fillStyle = playable ? 'rgba(255,209,102,0.20)' : 'rgba(8,20,30,0.34)';
      ctx.fill();
      ctx.strokeStyle = playable ? '#ffd166' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = playable ? 3.4 : 1.6;
      if (!c) ctx.setLineDash([7, 7]);
      ctx.stroke(); ctx.setLineDash([]);
      if (!c) text(owner === 'me' ? 'LANE' : '·', p.x, p.y, 15, 'rgba(255,255,255,0.30)', 'center', 700, 'Verdana, sans-serif');
      hits.push({ x: p.x - 70, y: p.y - 92, w: 140, h: 184, action: 'lane', owner, lane });
      if (c) {
        const lungeY = c.lunge > 0 ? Math.sin(c.lunge * Math.PI) * (owner === 'me' ? -34 : 34) : 0;
        const bob = Math.sin(time * 2 + c.uid * 1.7) * 2.2;
        const selected = G.selected && G.selected.type === 'creature' && owner === 'me' && G.selected.lane === lane;
        const targetable = isTargetable(c);
        if (owner === 'me' && c.ready && G.active === 'me' && !G.busy) {
          ctx.beginPath(); ctx.arc(p.x, p.y + bob, 96 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 3; ctx.stroke();
        }
        if (targetable) {
          ctx.beginPath(); ctx.arc(p.x, p.y + bob, 100 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
          ctx.strokeStyle = '#ff6b5e'; ctx.lineWidth = 4; ctx.stroke();
        }
        drawCard(c.card, p.x, p.y + bob + lungeY, 132, { creature: c, glow: selected || targetable });
        if (owner === 'me' && !c.ready && G.active === 'me') {
          text(c.justPlayed ? 'summoning…' : 'spent', p.x, p.y + 104, 13, 'rgba(220,232,255,0.8)', 'center', 700, 'Verdana, sans-serif');
        }
        if (c.card.keywords.includes('guard')) text('🛡 GUARD', p.x, p.y - 104, 13, '#ffe9bd', 'center', 700, 'Verdana, sans-serif');
      }
    }
  }
  // centre divider with turn medallion
  ctx.strokeStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 2;
  ctx.setLineDash([3, 9]);
  ctx.beginPath(); ctx.moveTo(250, 345); ctx.lineTo(1030, 345); ctx.stroke();
  ctx.setLineDash([]);
  circle(640, 345, 25, '#1a2456');
  ctx.beginPath(); ctx.arc(640, 345, 25, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; ctx.stroke();
  text('⚔', 640, 346, 21, '#ffd166');
}

function handLayout() {
  const n = G.me.hand.length;
  const spacing = n <= 4 ? 138 : Math.max(96, 620 / n);
  const startX = 640 - ((n - 1) * spacing) / 2;
  return G.me.hand.map((id, i) => ({
    id, i, x: startX + i * spacing,
    y: 598 + Math.abs(i - (n - 1) / 2) * 6,
    angle: (i - (n - 1) / 2) * 0.045,
  }));
}

function drawHand() {
  // enemy hand backs along the top
  const n = G.foe.hand.length;
  for (let i = 0; i < n; i++) {
    const x = 640 + (i - (n - 1) / 2) * 56;
    drawCardBack(x, 52, 62, (i - (n - 1) / 2) * 0.06);
  }
  if (n) text(`${n} cards in her hand`, 640, 112, 12.5, 'rgba(220,232,255,0.7)', 'center', 600);
  // your hand
  const layout = handLayout();
  const ordered = [...layout].sort((a, b) => (hover === a.i ? 1 : 0) - (hover === b.i ? 1 : 0));
  for (const slot of ordered) {
    const card = CARD_BY_ID[slot.id];
    const affordable = card.cost <= G.me.energy && G.active === 'me' && !G.busy;
    const selected = G.selected && G.selected.type === 'hand' && G.selected.index === slot.i;
    const lifted = hover === slot.i || selected;
    const w = lifted ? 158 : 124;
    const y = lifted ? 538 : slot.y;
    drawCard(card, slot.x, y, w, {
      angle: lifted ? 0 : slot.angle,
      dim: !affordable && G.active === 'me',
      glow: selected || (affordable && hover === slot.i),
    });
    text(String(slot.i + 1), slot.x - w / 2 + 12, y + w * 0.69 - 12, 12, 'rgba(255,255,255,0.65)', 'center', 700, 'Verdana, sans-serif');
    hits.push({ x: slot.x - 62, y: slot.y - 86, w: 124, h: 172, action: 'hand', index: slot.i });
  }
}

function drawHud() {
  // hint bar
  let hint = '';
  if (G.winner) hint = 'Press Enter to play again';
  else if (G.busy || G.active === 'foe') hint = 'Madame Tide is taking her turn…';
  else if (G.selected?.type === 'hand') {
    const card = CARD_BY_ID[G.me.hand[G.selected.index]];
    hint = card.kind === 'creature' ? `Choose a glowing lane for ${card.name} (Esc to cancel)`
      : `Choose a target for ${card.name} (Esc to cancel)`;
  } else if (G.selected?.type === 'creature') hint = 'Choose a red-ringed enemy to attack (Esc to cancel)';
  else hint = 'Click a card to play it · click a gold-ringed creature to attack · E ends turn';
  rr(300, 686, 680, 30, 15); ctx.fillStyle = 'rgba(8,12,36,0.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,170,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  text(hint, 640, 702, 15, '#ffe9bd', 'center', 600);
  // battle log
  rr(1096, 196, 168, 196, 14); ctx.fillStyle = 'rgba(8,12,36,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,170,0.28)'; ctx.lineWidth = 1.4; ctx.stroke();
  text('BATTLE LOG', 1180, 216, 12, '#ffd166', 'center', 700, 'Verdana, sans-serif');
  G.log.slice(0, 5).forEach((line, i) => {
    wrap(line, 1180, 240 + i * 30, 152, 11.5, i === 0 ? '#fff6e0' : 'rgba(220,232,255,0.66)', 14);
  });
  // end turn button
  const canEnd = G.active === 'me' && !G.busy && !G.winner;
  const bx = 1096, by = 420, bw = 168, bh = 58;
  const g = ctx.createLinearGradient(bx, by, bx, by + bh);
  if (canEnd) { g.addColorStop(0, '#ffb36b'); g.addColorStop(1, '#d96a1e'); }
  else { g.addColorStop(0, '#4a5578'); g.addColorStop(1, '#2c3554'); }
  rr(bx, by, bw, bh, 16); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = canEnd ? '#ffe1aa' : 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2.4; ctx.stroke();
  text(canEnd ? 'END TURN ▸' : 'HER TURN…', bx + bw / 2, by + bh / 2 - 8, 19, canEnd ? '#3a1c05' : '#c8d4f2');
  text(canEnd ? 'press E' : 'please wait', bx + bw / 2, by + bh / 2 + 15, 12, canEnd ? 'rgba(58,28,5,0.75)' : 'rgba(200,212,242,0.7)', 'center', 600);
  hits.push({ x: bx, y: by, w: bw, h: bh, action: 'end' });
  // mute + restart chips
  for (const [x, label, action] of [[24, isMuted() ? '🔇 M' : '🔊 M', 'mute'], [104, '↻ restart', 'restart']]) {
    rr(x, 16, action === 'mute' ? 66 : 96, 32, 16);
    ctx.fillStyle = 'rgba(8,12,36,0.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,170,0.35)'; ctx.lineWidth = 1.3; ctx.stroke();
    text(label, x + (action === 'mute' ? 33 : 48), 33, 14, '#ffe9bd', 'center', 700, 'Verdana, sans-serif');
    hits.push({ x, y: 16, w: action === 'mute' ? 66 : 96, h: 32, action });
  }
  text(`Turn ${Math.max(1, G.turn)}`, 104, 264, 15, 'rgba(255,233,189,0.9)', 'center', 700, 'Verdana, sans-serif');
}

function drawBanner() {
  if (!banner || banner.t > 1.9) return;
  const a = banner.t < 0.25 ? banner.t / 0.25 : banner.t > 1.45 ? Math.max(0, (1.9 - banner.t) / 0.45) : 1;
  ctx.save(); ctx.globalAlpha = a;
  rr(390, 300, 500, 92, 20); ctx.fillStyle = 'rgba(10,14,44,0.88)'; ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6; ctx.stroke();
  text(banner.text, 640, 332, 32, '#ffe9bd');
  text(banner.sub, 640, 366, 15.5, 'rgba(220,232,255,0.9)', 'center', 600);
  ctx.restore();
}

function drawFx(dt) {
  for (const p of particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.vx *= 0.985;
    const a = Math.max(0, 1 - p.t / p.life);
    ctx.globalAlpha = a; circle(p.x, p.y, p.r * a + 0.6, p.color);
  }
  ctx.globalAlpha = 1;
  particles = particles.filter((p) => p.t < p.life);
  for (const f of floaters) {
    f.t += dt; f.y -= 46 * dt;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.25);
    ctx.font = `800 ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,10,30,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  floaters = floaters.filter((f) => f.t < 1.25);
}

function drawTitle() {
  drawBackground();
  // a fan of showcase cards
  const showcase = ['pyre-phoenix', 'abyss-whale', 'thorn-queen', 'ember-dancer', 'moon-jelly'];
  showcase.forEach((id, i) => {
    const x = 640 + (i - 2) * 196;
    const y = 470 + Math.abs(i - 2) * 26 + Math.sin(time * 1.6 + i) * 5;
    drawCard(CARD_BY_ID[id], x, y, 168, { angle: (i - 2) * 0.09, glow: i === 2 });
  });
  ctx.save();
  ctx.shadowColor = 'rgba(255,150,60,0.65)'; ctx.shadowBlur = 34;
  text('LANTERN DUEL', 640, 118, 84, '#ffe9bd');
  ctx.restore();
  text('— EMBER & TIDE —', 640, 172, 26, '#8fe8f2', 'center', 700, 'Verdana, sans-serif');
  wrap('Madame Tide has come to drown the festival. Command foxes, cranes, golems and one very smug whale across three lanes, cast charms, and snuff her lantern before she snuffs yours.',
    640, 216, 760, 19, 'rgba(240,246,255,0.95)', 26);
  const bx = 490, by = 268, bw = 300, bh = 62;
  const pulse = 1 + Math.sin(time * 3.2) * 0.02;
  ctx.save(); ctx.translate(640, by + bh / 2); ctx.scale(pulse, pulse); ctx.translate(-640, -(by + bh / 2));
  const g = ctx.createLinearGradient(bx, by, bx, by + bh);
  g.addColorStop(0, '#ffb36b'); g.addColorStop(1, '#d96a1e');
  rr(bx, by, bw, bh, 18); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffe1aa'; ctx.lineWidth = 3; ctx.stroke();
  text('🏮  LIGHT THE LANTERNS', 640, by + bh / 2 + 1, 23, '#3a1c05');
  ctx.restore();
  hits.push({ x: bx, y: by, w: bw, h: bh, action: 'start' });
  text('Click a card, then a lane · gold ring = ready to attack · Guard must be attacked first · E = end turn',
    640, 690, 15.5, 'rgba(255,233,189,0.92)', 'center', 600);
}

function drawEnd() {
  drawBackground();
  drawBoard(); drawHero('foe'); drawHero('me');
  ctx.fillStyle = screen === 'win' ? 'rgba(20,26,10,0.45)' : 'rgba(10,8,30,0.58)';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.shadowColor = screen === 'win' ? 'rgba(255,190,80,0.8)' : 'rgba(90,140,255,0.7)';
  ctx.shadowBlur = 36;
  text(screen === 'win' ? '✦ VICTORY ✦' : 'THE TIDE PREVAILS', 640, 238, 66, screen === 'win' ? '#ffe9bd' : '#bfe9ff');
  ctx.restore();
  wrap(screen === 'win'
    ? 'Madame Tide bows beneath the bridge, and a thousand lanterns answer yours. The festival burns on.'
    : 'The river takes the bridge, the stalls, and the last of the light. Relight, Keeper — the deck remembers.',
    640, 300, 720, 20, 'rgba(240,246,255,0.96)', 28);
  rr(440, 348, 400, 104, 18); ctx.fillStyle = 'rgba(8,12,36,0.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,170,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  text(`Turns taken        ${G.turn}`, 640, 378, 19, '#ffe9bd');
  text(`Cards played       ${G.played}`, 640, 406, 19, '#ffe9bd');
  text(`Damage to Madame   ${G.damageDealt}`, 640, 434, 19, '#ffe9bd');
  const bx = 490, by = 486, bw = 300, bh = 60;
  const g = ctx.createLinearGradient(bx, by, bx, by + bh);
  g.addColorStop(0, '#ffb36b'); g.addColorStop(1, '#d96a1e');
  rr(bx, by, bw, bh, 18); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffe1aa'; ctx.lineWidth = 3; ctx.stroke();
  text('↻  PLAY AGAIN', 640, by + bh / 2 + 1, 23, '#3a1c05');
  hits.push({ x: bx, y: by, w: bw, h: bh, action: 'start' });
  text('or press Enter', 640, by + bh + 28, 14.5, 'rgba(220,232,255,0.85)', 'center', 600);
}

// ------------------------------------------------------------------ input
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (canvas.width / rect.width);
  const py = (e.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
}
function hitAt(x, y) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

function selectHand(index) {
  if (G.active !== 'me' || G.busy || G.winner) return;
  const card = CARD_BY_ID[G.me.hand[index]];
  if (!card) return;
  if (card.cost > G.me.energy) {
    sfx.error();
    log(`Not enough energy for ${card.name} — it costs ${card.cost}, you have ${G.me.energy}.`);
    return;
  }
  if (card.kind === 'spell' && !['damage3', 'buff22'].includes(card.spell)) {
    castSpell(G.me, index);
    G.selected = null;
    return;
  }
  if (card.kind === 'spell' && card.spell === 'buff22' && !G.me.lanes.some(Boolean)) {
    sfx.error(); log('Lantern Oil needs a friendly creature on the table.');
    return;
  }
  if (card.kind === 'creature' && !G.me.lanes.some((c) => !c)) {
    sfx.error(); log('All three of your lanes are full.');
    return;
  }
  G.selected = { type: 'hand', index };
  sfx.select();
}

function handleClick(x, y) {
  const hit = hitAt(x, y);
  if (screen === 'title' || screen === 'win' || screen === 'loss') {
    if (hit && hit.action === 'start') { screen = 'play'; newMatch(); }
    return;
  }
  if (!hit) { if (G.selected) { G.selected = null; } return; }
  if (hit.action === 'mute') { setMuted(!isMuted()); return; }
  if (hit.action === 'restart') { newMatch(); return; }
  if (hit.action === 'end') { endTurn(); return; }
  if (G.active !== 'me' || G.busy || G.winner) return;
  if (hit.action === 'hand') { selectHand(hit.index); return; }
  const sel = G.selected;
  if (hit.action === 'lane') {
    const side = hit.owner === 'me' ? G.me : G.foe;
    const occupant = side.lanes[hit.lane];
    if (sel?.type === 'hand') {
      const card = CARD_BY_ID[G.me.hand[sel.index]];
      if (card.kind === 'creature' && hit.owner === 'me' && !occupant) {
        if (playCreature(G.me, sel.index, hit.lane)) G.selected = null;
        return;
      }
      if (card.kind === 'spell' && occupant && isTargetable(occupant)) {
        if (castSpell(G.me, sel.index, occupant)) G.selected = null;
        return;
      }
    }
    if (sel?.type === 'creature' && occupant && isTargetable(occupant)) {
      const attacker = G.me.lanes[sel.lane];
      G.selected = null;
      attack(attacker, occupant);
      return;
    }
    if (hit.owner === 'me' && occupant) {
      if (occupant.ready) { G.selected = { type: 'creature', lane: hit.lane }; sfx.select(); }
      else { sfx.error(); log(occupant.justPlayed ? `${occupant.card.name} is still arriving — it can attack next turn (Rush creatures attack at once).` : `${occupant.card.name} has already attacked this turn.`); }
      return;
    }
    if (occupant && hit.owner === 'foe') {
      log(`${occupant.card.name}: ${occupant.atk} attack, ${occupant.hp} health${occupant.card.keywords.length ? ', ' + occupant.card.keywords.join(', ') : ''}.`);
    }
    return;
  }
  if (hit.action === 'hero') {
    const side = hit.owner === 'me' ? G.me : G.foe;
    if (sel?.type === 'creature' && isTargetable({ hero: side })) {
      const attacker = G.me.lanes[sel.lane];
      G.selected = null;
      attack(attacker, { hero: side });
      return;
    }
    if (sel?.type === 'hand') {
      const card = CARD_BY_ID[G.me.hand[sel.index]];
      if (card.kind === 'spell' && card.spell === 'damage3') {
        if (castSpell(G.me, sel.index, { hero: side })) G.selected = null;
        return;
      }
    }
    log(`${side.name} — ${side.hp} health, ${side.hand.length} cards in hand, ${side.deck.length} in deck.`);
  }
}

canvas.addEventListener('pointermove', (e) => {
  mouse = toGame(e);
  hover = null;
  if (screen === 'play' && G) {
    const hit = hitAt(mouse.x, mouse.y);
    if (hit && hit.action === 'hand') hover = hit.index;
  }
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toGame(e);
  handleClick(p.x, p.y);
});
addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'm') { setMuted(!isMuted()); return; }
  if (screen !== 'play') {
    if (key === 'enter' || key === ' ') { screen = 'play'; newMatch(); }
    return;
  }
  if (!G) return;
  if (key === 'escape') G.selected = null;
  else if (key === 'e') endTurn();
  else if (/^[1-7]$/.test(key)) selectHand(Number(key) - 1);
});

// ------------------------------------------------------------- shot scenes
function setupShot(kind) {
  newMatch();
  banner = null;
  if (kind === 'start') { screen = 'title'; return; }
  screen = 'play';
  // A lively mid-game table for the play screenshot.
  G.turn = 6;
  G.me.hp = 24; G.foe.hp = 19;
  G.me.maxEnergy = 6; G.me.energy = 4;
  G.foe.maxEnergy = 6; G.foe.energy = 0;
  const place = (side, lane, id, ready = true, hpDelta = 0) => {
    const c = makeCreature(CARD_BY_ID[id], side === G.me ? 'me' : 'foe');
    c.ready = ready; c.justPlayed = false; c.hp += hpDelta;
    side.lanes[lane] = c;
  };
  place(G.foe, 0, 'reef-crab', false, -2);
  place(G.foe, 1, 'spark-serpent', false);
  place(G.foe, 2, 'moon-jelly', false, -1);
  place(G.me, 0, 'ember-dancer');
  place(G.me, 1, 'moss-golem', true, -1);
  place(G.me, 2, 'briar-hound', false);
  G.me.hand = ['pyre-phoenix', 'firework', 'paper-crane', 'lantern-oil', 'tide-turtle'];
  G.foe.hand = ['cinder-fox', 'rain-of-embers', 'sprout-imp'];
  G.log = ['Ember Dancer spins into the left lane.', 'Madame Tide answers with a Spark Serpent.', 'Your gold-ringed creatures are ready.'];
  if (kind === 'win' || kind === 'loss') {
    G.played = 14; G.damageDealt = 31; G.turn = 9;
    G.winner = kind === 'win' ? 'me' : 'foe';
    if (kind === 'win') G.foe.hp = 0; else G.me.hp = 0;
    screen = kind;
  }
}

// ------------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  if (banner) banner.t += dt;
  shake = Math.max(0, shake - dt * 26);
  if (G) {
    for (const side of [G.me, G.foe]) for (const c of side.lanes) {
      if (!c) continue;
      c.flash = Math.max(0, c.flash - dt * 2.4);
      c.lunge = Math.max(0, c.lunge - dt * 2.6);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070b22';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const sx = shake ? (rng() - 0.5) * shake * 2 : 0;
  const sy = shake ? (rng() - 0.5) * shake * 2 : 0;
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox + sx * view.scale, view.oy + sy * view.scale);
  hits = [];
  if (screen === 'title') drawTitle();
  else if (screen === 'win' || screen === 'loss') drawEnd();
  else {
    drawBackground();
    drawBoard();
    drawHero('foe'); drawHero('me');
    drawEnergyAndDeck('foe'); drawEnergyAndDeck('me');
    drawHand();
    drawHud();
    drawBanner();
  }
  drawFx(dt);
  requestAnimationFrame(frame);
}

if (shot) setupShot(shot);
requestAnimationFrame(frame);
