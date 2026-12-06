/** Standalone M0 simulation. Coordinates and distances are in map cells; time is in seconds. */
export interface Vec2 { x: number; y: number }
export interface PlayerInput {
  moveX?: number; moveY?: number; fire?: boolean; aimX?: number; aimY?: number;
  /** Keyboard weapon slot, 1 through 10 (the 0 key), or null. */
  weaponSlot?: number | null;
  previousWeapon?: boolean; nextWeapon?: boolean;
}

export type WeaponId =
  | 'pistol' | 'uzi' | 'shotgun' | 'baseball_bat' | 'grenade'
  | 'rocket_launcher' | 'rail_gun' | 'charge_pack' | 'claymore' | 'landmine';
export type WeaponKind = 'unarmed' | WeaponId;
export type ZombieKind = 'zombie' | 'strong_zombie' | 'fast_zombie' | 'red_demon';

/** Fixed slot order used by the 1-0 keys and the HUD weapon bar. */
export const WEAPON_ORDER: readonly WeaponId[] = [
  'pistol', 'uzi', 'shotgun', 'baseball_bat', 'grenade',
  'rocket_launcher', 'rail_gun', 'charge_pack', 'claymore', 'landmine',
];
export const WEAPON_NAMES: Record<WeaponId, string> = {
  pistol: '手枪', uzi: '乌兹', shotgun: '霰弹枪', baseball_bat: '球棒', grenade: '手雷',
  rocket_launcher: '火箭筒', rail_gun: '磁轨炮', charge_pack: '遥控炸药', claymore: '阔剑地雷', landmine: '地雷',
};
export interface WeaponSpec {
  kind: 'gun' | 'shotgun' | 'melee' | 'grenade' | 'rocket' | 'rail' | 'place';
  cooldown: number;
  damage: number;
  pellets?: number;
  /** Half-angle of the random pellet/round spread in radians. */
  spread?: number;
  range?: number;
  blastRadius?: number;
  fuse?: number;
  speed?: number;
}
export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  pistol: { kind: 'gun', cooldown: 1 / 3, damage: 1, speed: 8 },
  uzi: { kind: 'gun', cooldown: 0.09, damage: 1, spread: 0.055, speed: 9 },
  shotgun: { kind: 'shotgun', cooldown: 0.66, damage: 1, pellets: 7, spread: 0.42, range: 4.2, speed: 9 },
  baseball_bat: { kind: 'melee', cooldown: 0.5, damage: 3, range: 1.35 },
  grenade: { kind: 'grenade', cooldown: 0.8, damage: 6, fuse: 0.65, speed: 5.2, blastRadius: 2.2 },
  rocket_launcher: { kind: 'rocket', cooldown: 1, damage: 6, speed: 6.2, blastRadius: 2.4 },
  rail_gun: { kind: 'rail', cooldown: 1.1, damage: 4, range: 12 },
  charge_pack: { kind: 'place', cooldown: 0.4, damage: 6, blastRadius: 3 },
  claymore: { kind: 'place', cooldown: 0.4, damage: 6, blastRadius: 2.4, range: 2 },
  landmine: { kind: 'place', cooldown: 0.4, damage: 6, blastRadius: 2.4, range: 0.7 },
};
const ENEMY_HEALTH: Record<ZombieKind, number> = { zombie: 1, fast_zombie: 1, strong_zombie: 3, red_demon: 6 };
const ENEMY_DAMAGE: Record<ZombieKind, number> = { zombie: 8, fast_zombie: 6, strong_zombie: 13, red_demon: 18 };
const ENEMY_SCORE: Record<ZombieKind, number> = { zombie: 10, fast_zombie: 10, strong_zombie: 20, red_demon: 100 };
const ENEMY_SPEED: Record<ZombieKind, number> = { zombie: 1, fast_zombie: 1.9, strong_zombie: 0.78, red_demon: 1.08 };
const ENEMY_CYCLE: readonly ZombieKind[] = ['zombie', 'fast_zombie', 'strong_zombie', 'red_demon'];

export interface Player {
  id: number; position: Vec2; facing: Vec2; health: number; lives: number;
  alive: boolean; respawnIn: number; invulnerable: number; sinceDamage: number;
  fireCooldown: number; kills: number; targetId: number | null; moving: boolean;
  punchAim: Vec2 | null; punchTimer: number; punchWeapon: WeaponId | null;
  weapon: WeaponKind; weapons: WeaponId[];
}
/** A weapon lying on the ground. playerId only exists for legacy per-player pistol spawns. */
export interface WeaponPickup { weapon: WeaponId; position: Vec2; playerId?: number }
export type PistolPickup = WeaponPickup;
export interface Medkit { position: Vec2 }
export interface Enemy {
  id: number; position: Vec2; speed: number; targetId: number | null; moving: boolean;
  facing?: Vec2; entryTarget?: Vec2; kind?: ZombieKind; health?: number;
}
export interface Bullet {
  id: number; position: Vec2; velocity: Vec2; ownerId: number;
  weapon: WeaponId; damage: number; blastRadius?: number; fuse?: number; range?: number;
}
export interface PlacedExplosive {
  id: number; ownerId: number; kind: 'charge_pack' | 'claymore' | 'landmine';
  position: Vec2; facing: Vec2; armTime: number;
}
export interface WeaponSpawn { weapon: WeaponId; position: Vec2 }
export type GameEvent =
  | { type: 'shot'; playerId: number; from: Vec2; to: Vec2; direction: Vec2; weapon: WeaponId }
  | { type: 'rail'; playerId: number; from: Vec2; to: Vec2; direction: Vec2 }
  | { type: 'impact'; position: Vec2; weapon: WeaponId }
  | { type: 'weapon'; playerId: number; weapon: WeaponKind }
  | { type: 'place'; playerId: number; weapon: WeaponId; position: Vec2 }
  | { type: 'enemyHit'; playerId: number; enemyId: number; position: Vec2; amount: number }
  | { type: 'hit' | 'punch' | 'blast'; playerId: number; enemyId: number; from: Vec2; to: Vec2; score: number }
  | { type: 'punchSwing'; playerId: number; position: Vec2; facing: Vec2 }
  | { type: 'pickup'; playerId: number; weapon: WeaponId; position: Vec2 }
  | { type: 'heal'; playerId: number; amount: number; position: Vec2 }
  | { type: 'blood'; position: Vec2; enemyId: number; playerId: number }
  | { type: 'damage'; playerId: number; enemyId: number; amount: number }
  | { type: 'explosion'; position: Vec2; radius: number }
  | { type: 'death' | 'respawn'; playerId: number }
  | { type: 'wave'; wave: number }
  | { type: 'gameOver' };
export interface GameState {
  map: readonly string[]; players: Player[]; enemies: Enemy[]; bullets: Bullet[]; pickups: WeaponPickup[];
  medkits: Medkit[]; explosives: PlacedExplosive[]; wave: number;
  phase: 'preparing' | 'combat' | 'cleared' | 'gameOver'; phaseTime: number;
  remainingToSpawn: number; score: number; kills: number; multiplier: number;
  highestMultiplier: number; multiplierTime: number; elapsed: number; paused: boolean;
}
export interface GameOptions {
  players?: 1 | 2; seed?: number; map?: readonly string[]; medkits?: readonly Vec2[];
  /** Fixed weapon pickups, used by the sandbox arena. */
  weapons?: readonly WeaponSpawn[];
  /** Weapons the player starts with; the first one is equipped. */
  startWeapons?: readonly WeaponId[];
}
export const FIXED_STEP = 1 / 60;
/** Punch range is measured between centers; pickup radius is measured from the player center. */
export const PUNCH_RANGE = 1, PUNCH_COOLDOWN = 0.5, PICKUP_RADIUS = 0.3;
/** Delay from the swing to the fist landing, matched by the punch animation. */
export const PUNCH_IMPACT = 0.075;
export const MEDKIT_RADIUS = 0.45, MEDKIT_HEAL = 25;
export const BULLET_SPEED = 8, BULLET_RADIUS = 0.08;
/** Oil drums explode when shot, chain to nearby drums and hurt everything in this radius. */
export const BARREL_BLAST_RADIUS = 2.2, BARREL_PLAYER_DAMAGE = 40;
/** Melee hits must fall inside this forward cone around the aim direction. */
const PUNCH_COS = 0.3;
export const DEFAULT_MAP: readonly string[] = [
  '...W..W...', '.WWW..WWW.', '.....W....', '.WW....WW.', '..........',
];
const PLAYER_RADIUS = 0.22, ENEMY_RADIUS = 0.2;
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
const copy = (p: Vec2): Vec2 => ({ x: p.x, y: p.y });
const decayInterval = (m: number): number => Math.max(0.25, 3 - 0.025 * (Math.min(m, 100) - 1));

/** Muzzle offset from the player center in tiles: [forward, lateral] toward the gun hand. */
const MUZZLE_OFFSETS: Partial<Record<WeaponId, readonly [number, number]>> = {
  pistol: [0.55, 0.26],
  uzi: [0.68, 0.26],
  shotgun: [0.91, 0.26],
  grenade: [0.42, 0.26],
  rocket_launcher: [0.85, 0.26],
  rail_gun: [0.97, 0.26],
};

/** A fixed-step simulation; no browser, renderer, input, or timer dependencies. */
export class Game {
  readonly state: GameState;
  private accumulator = 0;
  private rng: number;
  private nextEnemyId = 1;
  private nextBulletId = 1;
  private nextExplosiveId = 1;
  private spawnTimer = 0;
  private spawnWait = 0;
  private events: GameEvent[] = [];
  private readonly cells: Vec2[] = [];
  private readonly entries: Vec2[] = [];
  private readonly medkitSpawns: Medkit[];
  private readonly weaponSpawns: WeaponSpawn[];
  private readonly playerCount: 1 | 2;
  private readonly startWeapons: readonly WeaponId[];

  constructor(options: GameOptions = {}) {
    const map = [...(options.map ?? DEFAULT_MAP)];
    if (!map.length || !map[0].length || map.some(row => row.length !== map[0].length || /[^.WB]/.test(row))) {
      throw new Error('Map must be a nonempty rectangular grid of . W and B');
    }
    this.playerCount = options.players ?? 1;
    if (this.playerCount !== 1 && this.playerCount !== 2) throw new Error('players must be 1 or 2');
    this.medkitSpawns = (options.medkits ?? []).map(pos => {
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) throw new Error('Medkit positions must be finite');
      return { position: copy(pos) };
    });
    this.weaponSpawns = (options.weapons ?? []).map(spawn => {
      if (!WEAPON_ORDER.includes(spawn.weapon)) throw new Error(`Unknown weapon: ${spawn.weapon}`);
      if (!Number.isFinite(spawn.position.x) || !Number.isFinite(spawn.position.y)) throw new Error('Weapon positions must be finite');
      return { weapon: spawn.weapon, position: copy(spawn.position) };
    });
    this.startWeapons = (options.startWeapons ?? []).filter(weapon => WEAPON_ORDER.includes(weapon));
    this.rng = (options.seed ?? 1) >>> 0;
    for (let y = 0; y < map.length; y++) for (let x = 0; x < map[0].length; x++) {
      if (map[y][x] !== '.') continue;
      const p = { x: x + 0.5, y: y + 0.5 };
      this.cells.push(p);
      if (x === 0 || y === 0 || x === map[0].length - 1 || y === map.length - 1) this.entries.push(p);
    }
    if (!this.cells.length || !this.entries.length) throw new Error('Map needs open cells and an open boundary entry');
    const reachable = this.flow(this.cells[0], map);
    if (this.cells.some(p => reachable[Math.floor(p.y)][Math.floor(p.x)] < 0)) throw new Error('Map must be connected');
    const center = { x: map[0].length / 2, y: map.length / 2 };
    const starts = [...this.cells].sort((a, b) => dist(a, center) - dist(b, center));
    if (starts.length < this.playerCount) throw new Error('Map needs one open cell per player');
    const players: Player[] = Array.from({ length: this.playerCount }, (_, i) => ({
      id: i + 1, position: copy(starts[i]), facing: { x: 1, y: 0 }, health: 100, lives: 3,
      alive: true, respawnIn: 0, invulnerable: 0, sinceDamage: 0, fireCooldown: 0, kills: 0, targetId: null,
      moving: false, punchAim: null, punchTimer: 0, punchWeapon: null,
      weapon: this.startWeapons[0] ?? 'unarmed', weapons: [...this.startWeapons],
    }));
    // Prefer a nearby free cell, keeping pickups and starting positions distinct when possible.
    const occupied = [...players.map(p => p.position)];
    const pickups: WeaponPickup[] = this.weaponSpawns.length
      ? this.weaponSpawns.map(spawn => ({ weapon: spawn.weapon, position: copy(spawn.position) }))
      : players.map(p => {
        const field = this.flow(p.position, map);
        const ranked = [...this.cells].sort((a, b) => field[Math.floor(a.y)][Math.floor(a.x)] - field[Math.floor(b.y)][Math.floor(b.x)]);
        const position = ranked.find(c => !occupied.some(o => dist(c, o) < 1e-8)) ?? p.position;
        occupied.push(position);
        return { playerId: p.id, weapon: 'pistol' as const, position: copy(position) };
      });
    this.state = { map, players, enemies: [], bullets: [], pickups,
      medkits: this.medkitSpawns.map(m => ({ position: copy(m.position) })), explosives: [], wave: 1, phase: 'preparing', phaseTime: 3,
      remainingToSpawn: 0, score: 0, kills: 0, multiplier: 1, highestMultiplier: 1,
      multiplierTime: 0, elapsed: 0, paused: false };
  }

  /** Advance by real seconds, consuming whole 1/60 s steps. Inputs are ordered by player index.
   * Paused updates discard time. Events persist until drainEvents() is called. */
  update(seconds: number, inputs: readonly PlayerInput[] = []): void {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error('seconds must be finite and nonnegative');
    if (this.state.paused || this.state.phase === 'gameOver') return;
    this.accumulator += seconds;
    while (this.accumulator + 1e-10 >= FIXED_STEP) {
      this.accumulator = Math.max(0, this.accumulator - FIXED_STEP);
      this.step(inputs);
      if (this.isGameOver()) break;
    }
  }
  private isGameOver(): boolean { return this.state.phase === 'gameOver'; }
  setPaused(paused: boolean): void { this.state.paused = paused; }
  drainEvents(): GameEvent[] { const result = this.events; this.events = []; return result; }
  private random(): number { this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0; return this.rng / 4294967296; }
  /** Movement and pathing treat barrels as blocked; sight passes over them until they explode. */
  private wall(x: number, y: number, map = this.state.map): boolean {
    return y < 0 || y >= map.length || x < 0 || x >= map[0].length || map[y][x] === 'W' || map[y][x] === 'B';
  }
  private opaque(x: number, y: number, map = this.state.map): boolean {
    return y < 0 || y >= map.length || x < 0 || x >= map[0].length || map[y][x] === 'W';
  }
  private barrelAt(x: number, y: number): boolean {
    return this.state.map[y]?.[x] === 'B';
  }
  /** Remove a destroyed drum so it stops blocking movement and can no longer be shot. */
  private clearBarrel(x: number, y: number): void {
    const rows = this.state.map;
    if (rows[y]?.[x] !== 'B') return;
    const next = [...rows];
    next[y] = rows[y].slice(0, x) + '.' + rows[y].slice(x + 1);
    this.state.map = next;
  }
  private fits(p: Vec2, radius: number): boolean {
    for (let y = Math.floor(p.y - radius); y <= Math.floor(p.y + radius); y++) {
      for (let x = Math.floor(p.x - radius); x <= Math.floor(p.x + radius); x++) {
        if (!this.wall(x, y)) continue;
        const cx = Math.max(x, Math.min(p.x, x + 1)), cy = Math.max(y, Math.min(p.y, y + 1));
        if ((p.x - cx) ** 2 + (p.y - cy) ** 2 < radius ** 2) return false;
      }
    }
    return true;
  }
  private move(p: Vec2, dx: number, dy: number, radius: number): void {
    // Subdivide so even unusually large moves cannot cross a wall.
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radius / 2)));
    for (let i = 0; i < count; i++) {
      const x = { x: p.x + dx / count, y: p.y };
      if (this.fits(x, radius)) p.x = x.x;
      const y = { x: p.x, y: p.y + dy / count };
      if (this.fits(y, radius)) p.y = y.y;
    }
  }
  private separateEnemies(enemies: Enemy[], dt: number): void {
    // Accumulate pairwise corrections from the same positions to avoid update-order bias.
    const corrections = enemies.map(() => ({ x: 0, y: 0 }));
    const spacing = ENEMY_RADIUS * 2;
    for (let i = 0; i < enemies.length; i++) for (let j = i + 1; j < enemies.length; j++) {
      const a = enemies[i], b = enemies[j];
      if (a.entryTarget || b.entryTarget) continue;
      let dx = b.position.x - a.position.x, dy = b.position.y - a.position.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= spacing) continue;
      if (distance < 1e-8) {
        // Identical positions still need a deterministic, opposite direction for each pair.
        const low = Math.min(a.id, b.id), high = Math.max(a.id, b.id);
        const angle = ((Math.imul(low, 73856093) ^ Math.imul(high, 19349663)) >>> 0) / 4294967296 * Math.PI * 2;
        const sign = a.id <= b.id ? 1 : -1;
        dx = Math.cos(angle) * sign; dy = Math.sin(angle) * sign;
      } else { dx /= distance; dy /= distance; }
      const push = (spacing - distance) * 0.5;
      corrections[i].x -= dx * push; corrections[i].y -= dy * push;
      corrections[j].x += dx * push; corrections[j].y += dy * push;
    }
    for (let i = 0; i < enemies.length; i++) {
      const correction = corrections[i], length = Math.hypot(correction.x, correction.y);
      if (length === 0) continue;
      const scale = Math.min(1, 1.2 * dt / length);
      this.move(enemies[i].position, correction.x * scale, correction.y * scale, ENEMY_RADIUS);
    }
  }
  /** Exact segment vs wall AABBs, including corner touches. Barrels do not block sight. */
  hasLineOfSight(a: Vec2, b: Vec2): boolean {
    for (let y = 0; y < this.state.map.length; y++) for (let x = 0; x < this.state.map[0].length; x++) {
      if (!this.opaque(x, y)) continue;
      let lo = 0, hi = 1;
      for (const [origin, delta, min, max] of [[a.x, b.x - a.x, x, x + 1], [a.y, b.y - a.y, y, y + 1]]) {
        if (Math.abs(delta) < 1e-12) { if (origin < min || origin > max) { lo = 2; break; } }
        else { const t1 = (min - origin) / delta, t2 = (max - origin) / delta; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); }
      }
      if (lo <= hi) return false;
    }
    return true;
  }
  private flow(target: Vec2, map = this.state.map): number[][] {
    const field = map.map(row => Array<number>(row.length).fill(-1));
    const x = Math.floor(target.x), y = Math.floor(target.y);
    if (this.wall(x, y, map)) return field;
    const queue: [number, number][] = [[x, y]]; field[y][x] = 0;
    for (let i = 0; i < queue.length; i++) {
      const [cx, cy] = queue[i];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.wall(nx, ny, map) && field[ny][nx] === -1) { field[ny][nx] = field[cy][cx] + 1; queue.push([nx, ny]); }
      }
    }
    return field;
  }
  private startWave(): void {
    const level = Math.min(this.state.wave, 100);
    this.state.medkits = this.medkitSpawns.map(m => ({ position: copy(m.position) }));
    this.state.remainingToSpawn = Math.ceil((10 + 5 * (level - 1)) * (this.playerCount === 2 ? 1.7 : 1));
    this.state.phase = 'combat'; this.state.phaseTime = 0; this.spawnTimer = 0; this.spawnWait = 0;
    for (const player of this.state.players) { player.punchAim = null; player.punchTimer = 0; player.punchWeapon = null; }
    this.events.push({ type: 'wave', wave: this.state.wave });
  }
  private step(inputs: readonly PlayerInput[]): void {
    const s = this.state, dt = FIXED_STEP;
    s.elapsed += dt;
    if (s.multiplier > 1) {
      s.multiplierTime -= dt;
      while (s.multiplier > 1 && s.multiplierTime <= 0) {
        s.multiplier--; if (s.multiplier > 1) s.multiplierTime += decayInterval(s.multiplier); else s.multiplierTime = 0;
      }
    }
    for (const enemy of s.enemies) enemy.moving = false;
    for (const p of s.players) {
      p.moving = false;
      p.invulnerable = Math.max(0, p.invulnerable - dt); p.fireCooldown = Math.max(0, p.fireCooldown - dt);
      if (!p.alive) {
        if (p.lives > 0 && (p.respawnIn -= dt) <= 0) this.respawn(p);
        continue;
      }
      p.sinceDamage += dt;
      if (p.sinceDamage > 5) p.health = Math.min(100, p.health + 5 * dt);
      const input = inputs[p.id - 1] ?? {};
      let x = Number.isFinite(input.moveX) ? input.moveX! : 0, y = Number.isFinite(input.moveY) ? input.moveY! : 0;
      const length = Math.hypot(x, y); if (length > 1) { x /= length; y /= length; }
      const before = copy(p.position);
      this.move(p.position, x * 2.5 * dt, y * 2.5 * dt, PLAYER_RADIUS);
      p.moving = dist(p.position, before) > 1e-8;
      const aimX = Number.isFinite(input.aimX) ? input.aimX! : 0;
      const aimY = Number.isFinite(input.aimY) ? input.aimY! : 0;
      const aimLength = Math.hypot(aimX, aimY);
      if (aimLength > 0.001) p.facing = { x: aimX / aimLength, y: aimY / aimLength };
      else if (length > 0) p.facing = { x: x / Math.min(length, 1), y: y / Math.min(length, 1) };
      this.switchWeapon(p, input);
      const pickup = s.pickups.find(item =>
        (item.playerId === undefined || item.playerId === p.id) &&
        !p.weapons.includes(item.weapon) &&
        dist(item.position, p.position) <= PICKUP_RADIUS &&
        this.hasLineOfSight(p.position, item.position),
      );
      if (pickup) {
        p.weapons.push(pickup.weapon);
        p.weapons.sort((a, b) => WEAPON_ORDER.indexOf(a) - WEAPON_ORDER.indexOf(b));
        p.weapon = pickup.weapon;
        p.targetId = null;
        s.pickups = s.pickups.filter(item => item !== pickup);
        this.events.push({ type: 'pickup', playerId: p.id, weapon: pickup.weapon, position: copy(pickup.position) });
      }
      const medkit = s.medkits.find(item => dist(item.position, p.position) <= MEDKIT_RADIUS);
      if (medkit && p.health < 100) {
        const amount = Math.min(MEDKIT_HEAL, 100 - p.health);
        p.health += amount;
        s.medkits = s.medkits.filter(item => item !== medkit);
        this.events.push({ type: 'heal', playerId: p.id, amount, position: copy(medkit.position) });
      }
      if (input.fire && p.fireCooldown <= 1e-10) this.shoot(p);
    }
    // Melee hits land when the visible punch or bat swing reaches full extension.
    for (const p of s.players) {
      if (p.punchTimer <= 0) continue;
      p.punchTimer -= dt;
      if (p.punchTimer > 0) continue;
      p.punchTimer = 0;
      const aim = p.punchAim;
      const meleeWeapon = p.punchWeapon;
      p.punchAim = null;
      p.punchWeapon = null;
      if (!p.alive || !aim) continue;
      const spec = meleeWeapon ? WEAPON_SPECS[meleeWeapon] : undefined;
      const range = spec?.range ?? PUNCH_RANGE;
      const damage = spec?.damage ?? 1;
      let target: Enemy | undefined;
      let closest = Infinity;
      for (const enemy of s.enemies) {
        const dx = enemy.position.x - p.position.x, dy = enemy.position.y - p.position.y;
        const distance = Math.hypot(dx, dy);
        if (distance > range) continue;
        const facingDot = distance > 1e-6 ? (dx * aim.x + dy * aim.y) / distance : 1;
        if (facingDot < PUNCH_COS) continue;
        if (!this.hasLineOfSight(p.position, enemy.position)) continue;
        if (distance < closest) { closest = distance; target = enemy; }
      }
      if (target) this.damageEnemy(p, target, damage, 'punch');
    }
    // Bullets, rockets and grenades travel independently and hit whatever is in their path.
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const bullet = s.bullets[i];
      bullet.position.x += bullet.velocity.x * dt;
      bullet.position.y += bullet.velocity.y * dt;
      const owner = s.players.find(p => p.id === bullet.ownerId);
      if (bullet.fuse !== undefined) {
        // Thrown grenades arc over walls and explode on their fuse.
        bullet.fuse -= dt;
        if (bullet.fuse <= 0) {
          s.bullets.splice(i, 1);
          this.explodeAt(owner, bullet.position, bullet.blastRadius ?? 2, bullet.damage);
        }
        continue;
      }
      const bx = Math.floor(bullet.position.x), by = Math.floor(bullet.position.y);
      if (bullet.range !== undefined) {
        bullet.range -= Math.hypot(bullet.velocity.x, bullet.velocity.y) * dt;
        if (bullet.range <= 0) { s.bullets.splice(i, 1); continue; }
      }
      if (this.opaque(bx, by)) {
        s.bullets.splice(i, 1);
        if (bullet.blastRadius) this.explodeAt(owner, bullet.position, bullet.blastRadius, bullet.damage);
        else this.events.push({ type: 'impact', position: copy(bullet.position), weapon: bullet.weapon });
        continue;
      }
      const target = s.enemies.find(e => dist(e.position, bullet.position) <= ENEMY_RADIUS + BULLET_RADIUS);
      if (target) {
        s.bullets.splice(i, 1);
        if (bullet.blastRadius) this.explodeAt(owner, target.position, bullet.blastRadius, bullet.damage);
        else if (owner) this.damageEnemy(owner, target, bullet.damage, 'hit');
        continue;
      }
      // Drums detonate when a bullet reaches their cell; the blast clears nearby drums too.
      if (this.barrelAt(bx, by)) {
        s.bullets.splice(i, 1);
        this.explodeBarrel(owner, { x: bx + 0.5, y: by + 0.5 });
      }
    }
    // Armed mines and claymores watch for enemies stepping into their trigger zone.
    for (const explosive of [...s.explosives]) {
      if (explosive.kind === 'charge_pack') continue;
      explosive.armTime = Math.max(0, explosive.armTime - dt);
      if (explosive.armTime > 0) continue;
      const spec = WEAPON_SPECS[explosive.kind];
      const trigger = spec.range ?? 1;
      const armed = s.enemies.some(enemy => {
        const dx = enemy.position.x - explosive.position.x, dy = enemy.position.y - explosive.position.y;
        const distance = Math.hypot(dx, dy);
        if (distance > trigger) return false;
        if (explosive.kind === 'claymore' && distance > 1e-6) {
          return (dx * explosive.facing.x + dy * explosive.facing.y) / distance >= 0.25;
        }
        return true;
      });
      if (!armed) continue;
      s.explosives = s.explosives.filter(item => item !== explosive);
      const owner = s.players.find(p => p.id === explosive.ownerId);
      this.explodeAt(owner, explosive.position, spec.blastRadius ?? 2, spec.damage);
    }
    if (s.phase === 'preparing' || s.phase === 'cleared') {
      s.phaseTime -= dt;
      if (s.phaseTime <= 1e-10) {
        if (s.phase === 'cleared') { s.wave++; for (const p of s.players) if (p.alive) p.health = Math.min(100, p.health + 20); }
        this.startWave();
      }
    }
    if (s.phase !== 'combat') return;
    const living = s.players.filter(p => p.alive);
    if (living.length && s.remainingToSpawn > 0 && s.enemies.length < Math.min(60, Math.ceil((10 + 5 * (Math.min(s.wave, 100) - 1)) * (this.playerCount === 2 ? 1.7 : 1)))) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const ranked = this.entries.map(p => ({ p, distance: Math.min(...living.map(player => dist(p, player.position))) })).sort ( (a, b) => b.distance - a.distance);
        const safe = ranked.filter(e => e.distance >= 3);
        this.spawnWait += dt;
        if (safe.length || this.spawnWait >= 2) {
          const entry = safe.length ? safe[Math.floor(this.random() * safe.length)].p : ranked[0].p;
          const mapWidth = s.map[0].length, mapHeight = s.map.length;
          let ox = 0, oy = 0;
          if (entry.x < 1) ox = -1.5; else if (entry.x > mapWidth - 1) ox = 1.5;
          if (entry.y < 1) oy = -1.5; else if (entry.y > mapHeight - 1) oy = 1.5;
          const kind = ENEMY_CYCLE[(this.nextEnemyId - 1) % ENEMY_CYCLE.length];
          const spawn = { x: entry.x + ox, y: entry.y + oy };
          s.enemies.push({
            id: this.nextEnemyId++, position: spawn, entryTarget: copy(entry),
            speed: (0.45 + this.random() * 0.35) * ENEMY_SPEED[kind] * Math.min(1 + 0.04 * (Math.min(s.wave, 100) - 1), 1.5),
            targetId: null, moving: false, kind, health: ENEMY_HEALTH[kind],
          });
          s.remainingToSpawn--; this.spawnWait = 0;
          this.spawnTimer += Math.max(0.25, 1 - 0.01 * (Math.min(s.wave, 100) - 1)) / (this.playerCount === 2 ? 1.7 : 1);
          this.spawnTimer = Math.max(0, this.spawnTimer);
        }
      }
    }
    const fields = living.map(p => ({ player: p, field: this.flow(p.position) }));
    for (const enemy of s.enemies) {
      if (enemy.entryTarget) {
        const target = enemy.entryTarget;
        const dx = target.x - enemy.position.x, dy = target.y - enemy.position.y;
        const distance = Math.hypot(dx, dy);
        const step = enemy.speed * dt;
        if (distance <= step || distance < 1e-6) {
          enemy.position.x = target.x; enemy.position.y = target.y;
          enemy.entryTarget = undefined;
        } else {
          enemy.position.x += (dx / distance) * step;
          enemy.position.y += (dy / distance) * step;
          enemy.facing = { x: dx / distance, y: dy / distance };
        }
        enemy.moving = true;
        continue;
      }
      const ex = Math.floor(enemy.position.x), ey = Math.floor(enemy.position.y);
      const choices = fields.filter(f => f.field[ey][ex] >= 0).sort((a, b) => a.field[ey][ex] - b.field[ey][ex] || dist(enemy.position, a.player.position) - dist(enemy.position, b.player.position));
      if (!choices.length) continue;
      const chosen = choices[0], target = chosen.player; enemy.targetId = target.id;
      let destination = target.position;
      if (chosen.field[ey][ex] > 0) {
        let best = chosen.field[ey][ex];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = ex + dx, ny = ey + dy;
          if (!this.wall(nx, ny) && chosen.field[ny][nx] >= 0 && chosen.field[ny][nx] < best) { best = chosen.field[ny][nx]; destination = { x: nx + 0.5, y: ny + 0.5 }; }
        }
      }
      const d = dist(enemy.position, destination);
      if (d > 0.001) {
        const before = copy(enemy.position);
        this.move(enemy.position, (destination.x - enemy.position.x) / d * Math.min(d, enemy.speed * dt), (destination.y - enemy.position.y) / d * Math.min(d, enemy.speed * dt), ENEMY_RADIUS);
        const dx = enemy.position.x - before.x, dy = enemy.position.y - before.y;
        const moved = Math.hypot(dx, dy);
        enemy.moving = moved > 1e-8;
        if (enemy.moving) enemy.facing = { x: dx / moved, y: dy / moved };
      }
    }
    this.separateEnemies(s.enemies, dt);
    for (const enemy of s.enemies) {
      for (const p of living) if (p.alive && p.invulnerable <= 0 && dist(p.position, enemy.position) < PLAYER_RADIUS + ENEMY_RADIUS) {
        this.damage(p, enemy.id, ENEMY_DAMAGE[enemy.kind ?? 'zombie']);
        if (this.isGameOver()) return;
      }
    }
    if (s.remainingToSpawn === 0 && s.enemies.length === 0) { s.phase = 'cleared'; s.phaseTime = 2; }
  }
  /** Number keys select a fixed slot; Q/E (gamepad bumpers) cycle through owned weapons. */
  private switchWeapon(player: Player, input: PlayerInput): void {
    let next: WeaponId | undefined;
    if (input.weaponSlot !== null && input.weaponSlot !== undefined) {
      const desired = WEAPON_ORDER[input.weaponSlot - 1];
      if (desired && player.weapons.includes(desired)) next = desired;
    } else if (input.previousWeapon || input.nextWeapon) {
      const owned = WEAPON_ORDER.filter(weapon => player.weapons.includes(weapon));
      if (owned.length) {
        const current = owned.indexOf(player.weapon as WeaponId);
        const step = input.nextWeapon ? 1 : -1;
        next = owned[(current < 0 ? 0 : current + step + owned.length) % owned.length];
      }
    }
    if (!next || next === player.weapon) return;
    player.weapon = next;
    this.events.push({ type: 'weapon', playerId: player.id, weapon: next });
  }

  private shoot(player: Player): void {
    const length = Math.hypot(player.facing.x, player.facing.y);
    const direction = length > 1e-6
      ? { x: player.facing.x / length, y: player.facing.y / length }
      : { x: 1, y: 0 };
    player.targetId = null;
    if (player.weapon === 'unarmed') {
      player.fireCooldown = PUNCH_COOLDOWN;
      player.punchAim = copy(direction);
      player.punchWeapon = null;
      player.punchTimer = PUNCH_IMPACT;
      this.events.push({ type: 'punchSwing', playerId: player.id, position: copy(player.position), facing: copy(direction) });
      return;
    }
    const weapon = player.weapon;
    const spec = WEAPON_SPECS[weapon];
    player.fireCooldown = spec.cooldown;
    // Spawn from the held gun's muzzle: forward along the aim plus a sideways
    // offset toward the positive-X hand, matching the rigged weapon mount.
    const [muzzleForward, muzzleSide] = MUZZLE_OFFSETS[weapon] ?? [0.5, 0.3];
    let from = {
      x: player.position.x + direction.x * muzzleForward + direction.y * muzzleSide,
      y: player.position.y + direction.y * muzzleForward - direction.x * muzzleSide,
    };
    let aimPoint = { x: player.position.x + direction.x * 5, y: player.position.y + direction.y * 5 };
    // A zombie pressed against the player sits behind a long barrel. Fire from
    // the body at that enemy so point-blank shots still connect.
    let closeTarget: Enemy | undefined;
    let closeDistance = Infinity;
    for (const enemy of this.state.enemies) {
      const dx = enemy.position.x - player.position.x, dy = enemy.position.y - player.position.y;
      const distance = Math.hypot(dx, dy);
      if (distance > muzzleForward + 0.35 || distance < 1e-6 || distance >= closeDistance) continue;
      if ((dx * direction.x + dy * direction.y) / distance < 0.35) continue;
      if (!this.hasLineOfSight(player.position, enemy.position)) continue;
      closeTarget = enemy;
      closeDistance = distance;
    }
    if (closeTarget) {
      from = { x: player.position.x + direction.x * 0.3, y: player.position.y + direction.y * 0.3 };
      aimPoint = copy(closeTarget.position);
    }
    // Aim slightly inward so the offset muzzle still shoots through the crosshair;
    // five tiles is the usual engagement range, and the angle stays under 4 degrees.
    const aimLength = Math.hypot(aimPoint.x - from.x, aimPoint.y - from.y) || 1;
    const muzzleDirection = {
      x: (aimPoint.x - from.x) / aimLength,
      y: (aimPoint.y - from.y) / aimLength,
    };
    if (weapon === 'baseball_bat') {
      player.punchAim = copy(direction);
      player.punchWeapon = weapon;
      player.punchTimer = PUNCH_IMPACT;
      this.events.push({ type: 'punchSwing', playerId: player.id, position: copy(player.position), facing: copy(direction) });
      return;
    }
    if (weapon === 'charge_pack') {
      const charges = this.state.explosives.filter(item => item.ownerId === player.id && item.kind === 'charge_pack');
      if (charges.length) {
        this.state.explosives = this.state.explosives.filter(item => !charges.includes(item));
        for (const charge of charges) this.explodeAt(player, charge.position, spec.blastRadius ?? 2, spec.damage);
        return;
      }
      this.placeExplosive(player, weapon);
      return;
    }
    if (weapon === 'claymore' || weapon === 'landmine') {
      this.placeExplosive(player, weapon);
      return;
    }
    if (weapon === 'rail_gun') {
      this.fireRail(player, muzzleDirection, from, spec);
      return;
    }
    const to = { x: from.x + muzzleDirection.x * 0.2, y: from.y + muzzleDirection.y * 0.2 };
    this.events.push({ type: 'shot', playerId: player.id, from: copy(from), to: copy(to), direction: copy(muzzleDirection), weapon });
    if (weapon === 'shotgun') {
      for (let i = 0; i < (spec.pellets ?? 1); i++) {
        const spread = ((i / Math.max(1, (spec.pellets ?? 1) - 1)) * 2 - 1) * (spec.spread ?? 0)
          + (this.random() - 0.5) * (spec.spread ?? 0) * 0.35;
        const pelletDirection = { x: muzzleDirection.x * Math.cos(spread) - muzzleDirection.y * Math.sin(spread), y: muzzleDirection.x * Math.sin(spread) + muzzleDirection.y * Math.cos(spread) };
        this.spawnBullet(player, from, pelletDirection, weapon, spec);
      }
      return;
    }
    let shotDirection = muzzleDirection;
    if (spec.spread) {
      const spread = (this.random() - 0.5) * 2 * spec.spread;
      const cos = Math.cos(spread), sin = Math.sin(spread);
      shotDirection = {
        x: muzzleDirection.x * cos - muzzleDirection.y * sin,
        y: muzzleDirection.x * sin + muzzleDirection.y * cos,
      };
    }
    this.spawnBullet(player, from, shotDirection, weapon, spec);
  }

  private spawnBullet(player: Player, from: Vec2, direction: Vec2, weapon: WeaponId, spec: WeaponSpec): void {
    const speed = spec.speed ?? BULLET_SPEED;
    this.state.bullets.push({
      id: this.nextBulletId++, position: copy(from),
      velocity: { x: direction.x * speed, y: direction.y * speed },
      ownerId: player.id, weapon, damage: spec.damage,
      blastRadius: spec.blastRadius, fuse: spec.fuse,
      range: spec.kind === 'shotgun' ? spec.range : undefined,
    });
  }

  private fireRail(player: Player, direction: Vec2, from: Vec2, spec: WeaponSpec): void {
    const range = spec.range ?? 12;
    let distance = range;
    // Clip the beam at the first wall so it cannot shine through solid cover.
    for (let travelled = 0; travelled <= range; travelled += 0.08) {
      const x = from.x + direction.x * travelled, y = from.y + direction.y * travelled;
      if (this.opaque(Math.floor(x), Math.floor(y))) { distance = Math.max(0, travelled - 0.08); break; }
    }
    const to = { x: from.x + direction.x * distance, y: from.y + direction.y * distance };
    this.events.push({ type: 'shot', playerId: player.id, from: copy(from), to: copy(to), direction: copy(direction), weapon: 'rail_gun' });
    this.events.push({ type: 'rail', playerId: player.id, from: copy(from), to: copy(to), direction: copy(direction) });
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    for (const enemy of [...this.state.enemies]) {
      const vx = enemy.position.x - from.x, vy = enemy.position.y - from.y;
      const projection = vx * direction.x + vy * direction.y;
      if (projection < 0 || projection > length) continue;
      const perpendicular = Math.abs(vx * direction.y - vy * direction.x);
      if (perpendicular > ENEMY_RADIUS + 0.12) continue;
      if (!this.hasLineOfSight(from, enemy.position)) continue;
      this.damageEnemy(player, enemy, spec.damage, 'hit');
    }
  }

  private placeExplosive(player: Player, weapon: 'charge_pack' | 'claymore' | 'landmine'): void {
    const length = Math.hypot(player.facing.x, player.facing.y);
    const facing = length > 1e-6 ? { x: player.facing.x / length, y: player.facing.y / length } : { x: 1, y: 0 };
    const forward = weapon === 'claymore' ? 0.45 : weapon === 'landmine' ? 0 : 0.2;
    const position = { x: player.position.x + facing.x * forward, y: player.position.y + facing.y * forward };
    const own = this.state.explosives.filter(item => item.ownerId === player.id);
    if (own.length >= 8) this.state.explosives = this.state.explosives.filter(item => item !== own[0]);
    this.state.explosives.push({
      id: this.nextExplosiveId++, ownerId: player.id, kind: weapon, position: copy(position), facing: copy(facing),
      armTime: weapon === 'claymore' ? 0.6 : weapon === 'landmine' ? 0.35 : 0,
    });
    this.events.push({ type: 'place', playerId: player.id, weapon, position: copy(position) });
  }

  /** Damage one enemy, only scoring and reporting a death once its health reaches zero. */
  private damageEnemy(player: Player | undefined, target: Enemy, amount: number, type: 'hit' | 'punch' | 'blast'): void {
    target.health = (target.health ?? 1) - amount;
    if (target.health > 0) {
      this.events.push({ type: 'enemyHit', playerId: player?.id ?? 0, enemyId: target.id, position: copy(target.position), amount });
      return;
    }
    this.eliminate(player, target, type);
  }

  /** Blast a point, hurting enemies and chaining into nearby drums behind cover. */
  private explodeAt(owner: Player | undefined, origin: Vec2, radius: number, damage: number): void {
    const blast = copy(origin);
    this.events.push({ type: 'explosion', position: copy(blast), radius });
    for (const enemy of [...this.state.enemies]) {
      if (dist(enemy.position, blast) > radius) continue;
      if (!this.hasLineOfSight(blast, enemy.position)) continue;
      this.damageEnemy(owner, enemy, damage, 'blast');
    }
    for (let y = Math.floor(blast.y - radius); y <= Math.floor(blast.y + radius); y++) {
      if (y < 0 || y >= this.state.map.length) continue;
      for (let x = Math.floor(blast.x - radius); x <= Math.floor(blast.x + radius); x++) {
        if (x < 0 || x >= this.state.map[0].length || !this.barrelAt(x, y)) continue;
        const center = { x: x + 0.5, y: y + 0.5 };
        if (dist(center, blast) > radius || !this.hasLineOfSight(blast, center)) continue;
        this.explodeBarrel(owner, center);
      }
    }
  }
  /** Detonate a drum, blasting zombies and players in range and chaining into nearby drums. */
  private explodeBarrel(owner: Player | undefined, origin: Vec2): void {
    const pending: Vec2[] = [copy(origin)];
    const destroyed = new Set<string>();
    while (pending.length) {
      const center = pending.shift()!;
      const cx = Math.floor(center.x), cy = Math.floor(center.y);
      const key = `${cx},${cy}`;
      if (destroyed.has(key) || !this.barrelAt(cx, cy)) continue;
      destroyed.add(key);
      this.clearBarrel(cx, cy);
      const blast = { x: cx + 0.5, y: cy + 0.5 };
      this.events.push({ type: 'explosion', position: copy(blast), radius: BARREL_BLAST_RADIUS });
      for (const enemy of [...this.state.enemies]) {
        if (dist(enemy.position, blast) > BARREL_BLAST_RADIUS) continue;
        if (!this.hasLineOfSight(blast, enemy.position)) continue;
        this.eliminate(owner, enemy, 'blast');
      }
      for (const player of this.state.players) {
        if (!player.alive || dist(player.position, blast) > BARREL_BLAST_RADIUS) continue;
        if (!this.hasLineOfSight(blast, player.position)) continue;
        this.damage(player, -1, BARREL_PLAYER_DAMAGE);
      }
      // Queue every drum inside this blast; walls still shield the shockwave.
      for (let y = Math.floor(blast.y - BARREL_BLAST_RADIUS); y <= Math.floor(blast.y + BARREL_BLAST_RADIUS); y++) {
        if (y < 0 || y >= this.state.map.length) continue;
        for (let x = Math.floor(blast.x - BARREL_BLAST_RADIUS); x <= Math.floor(blast.x + BARREL_BLAST_RADIUS); x++) {
          if (x < 0 || x >= this.state.map[0].length || !this.barrelAt(x, y)) continue;
          const cell = { x: x + 0.5, y: y + 0.5 };
          if (dist(cell, blast) > BARREL_BLAST_RADIUS) continue;
          if (!this.hasLineOfSight(blast, cell)) continue;
          pending.push(cell);
        }
      }
    }
  }
  private eliminate(player: Player | undefined, target: Enemy, type: 'hit' | 'punch' | 'blast'): void {
    if (player) player.kills++;
    this.state.kills++; this.state.multiplier = Math.min(999, this.state.multiplier + 1);
    this.state.highestMultiplier = Math.max(this.state.highestMultiplier, this.state.multiplier);
    const points = ENEMY_SCORE[target.kind ?? 'zombie'] * this.state.multiplier;
    this.state.score += points; this.state.multiplierTime = decayInterval(this.state.multiplier);
    this.events.push({ type, playerId: player?.id ?? 0, enemyId: target.id, from: copy(player?.position ?? target.position), to: copy(target.position), score: points });
    this.events.push({ type: 'blood', position: copy(target.position), enemyId: target.id, playerId: player?.id ?? 0 });
    this.state.enemies = this.state.enemies.filter(e => e !== target);
  }
  private damage(player: Player, enemyId: number, amount = 8): void {
    player.health = Math.max(0, player.health - amount); player.sinceDamage = 0; player.invulnerable = 0.3;
    this.events.push({ type: 'damage', playerId: player.id, enemyId, amount });
    if (player.health > 0) return;
    player.alive = false; player.moving = false; player.lives--; player.respawnIn = player.lives > 0 ? 4 : 0; player.targetId = null;
    player.punchAim = null; player.punchTimer = 0; player.punchWeapon = null;
    this.events.push({ type: 'death', playerId: player.id });
    if (this.state.players.every(p => !p.alive && p.lives === 0)) { this.state.phase = 'gameOver'; this.events.push({ type: 'gameOver' }); }
  }
  private respawn(player: Player): void {
    const ranked = [...this.cells].sort((a, b) => {
      const nearest = (p: Vec2) => this.state.enemies.length ? Math.min(...this.state.enemies.map(e => dist(p, e.position))) : 0;
      return nearest(b) - nearest(a);
    });
    player.position = copy(ranked[0]); player.health = 100; player.alive = true; player.respawnIn = 0;
    player.punchAim = null; player.punchTimer = 0; player.punchWeapon = null;
    player.invulnerable = 2; player.sinceDamage = 0; this.events.push({ type: 'respawn', playerId: player.id });
  }
}
export function createGame(options: GameOptions = {}): Game { return new Game(options); }
