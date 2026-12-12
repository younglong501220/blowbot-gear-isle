import { audio } from './audio';
import { GB_HEIGHT, GB_WIDTH, PALETTES, PHYSICS } from './constants';
import { createGreenGreensLevel, LevelData } from './levels';
import {
  Block,
  Enemy,
  GameScreenState,
  Item,
  PaletteColors,
  PaletteKey,
  Particle,
  Player,
  Projectile,
} from './types';

export class BotEngine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;

  state: GameScreenState = 'TITLE';
  paletteKey: PaletteKey = 'pea';
  palette: PaletteColors = PALETTES.pea;
  showScanlines: boolean = false;

  level!: LevelData;
  player!: Player;
  projectiles: Projectile[] = [];
  particles: Particle[] = [];

  camX: number = 0;
  bossActive: boolean = false;
  bossDefeated: boolean = false;
  highScore: number = 0;

  // Input states
  keys: Record<string, boolean> = {};
  jumpPressedPrev: boolean = false;
  actionPressedPrev: boolean = false;
  pausePressedPrev: boolean = false;

  // External state listener for React UI synchronization
  onStateChange?: (stats: {
    hp: number;
    score: number;
    lives: number;
    state: GameScreenState;
    bossHp?: number;
    bossActive: boolean;
  }) => void;

  private animFrameId: number | null = null;
  private lastTime: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;

    // Load highscore
    try {
      const saved = localStorage.getItem('blowbot_high_score');
      if (saved) this.highScore = parseInt(saved, 10) || 0;
    } catch {
      // Ignored
    }

    this.initGame();
  }

  setPalette(key: PaletteKey) {
    this.paletteKey = key;
    this.palette = PALETTES[key] || PALETTES.pea;
  }

  setScanlines(enabled: boolean) {
    this.showScanlines = enabled;
  }

  initGame() {
    this.level = createGreenGreensLevel();
    this.player = {
      x: 28,
      y: 104,
      w: 14,
      h: 14,
      vx: 0,
      vy: 0,
      facing: 1,
      state: 'normal',
      hp: 6,
      maxHp: 6,
      lives: 2,
      score: 0,
      grounded: true,
      invincibleTimer: 0,
      animTick: 0,
      mouthContent: null,
      danceTimer: 0,
      floatFlapTimer: 0,
    };
    this.projectiles = [];
    this.particles = [];
    this.camX = 0;
    this.bossActive = false;
    this.bossDefeated = false;
    this.state = 'TITLE';
    this.notifyState();
  }

  startPlay() {
    audio.init();
    audio.resume();
    audio.startBGM();
    this.state = 'PLAYING';
    this.notifyState();
  }

  togglePause() {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      audio.stopBGM();
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      audio.startBGM();
    }
    this.notifyState();
  }

  restart() {
    const score = this.player?.score || 0;
    if (score > this.highScore) {
      this.highScore = score;
      try {
        localStorage.setItem('blowbot_high_score', score.toString());
      } catch {
        // Ignored
      }
    }
    this.initGame();
    this.startPlay();
  }

  private notifyState() {
    if (this.onStateChange) {
      const boss = this.level?.enemies?.find((e) => e.type === 'rust_mill');
      this.onStateChange({
        hp: this.player?.hp ?? 6,
        score: this.player?.score ?? 0,
        lives: this.player?.lives ?? 2,
        state: this.state,
        bossHp: boss ? boss.hp : undefined,
        bossActive: this.bossActive,
      });
    }
  }

  // --- Input handling ---
  handleKeyDown(key: string) {
    audio.init();
    const k = key.toLowerCase();
    this.keys[k] = true;
    this.keys[key] = true;
  }

  handleKeyUp(key: string) {
    const k = key.toLowerCase();
    this.keys[k] = false;
    this.keys[key] = false;
  }

  setVirtualInput(action: 'left' | 'right' | 'up' | 'down' | 'a' | 'b' | 'start' | 'select', pressed: boolean) {
    audio.init();
    if (action === 'left') this.keys['arrowleft'] = pressed;
    if (action === 'right') this.keys['arrowright'] = pressed;
    if (action === 'up') this.keys['arrowup'] = pressed;
    if (action === 'down') this.keys['arrowdown'] = pressed;
    if (action === 'a') this.keys[' '] = pressed; // Jump / Fly
    if (action === 'b') this.keys['x'] = pressed; // Action: Inhale / Spit
    if (action === 'start') this.keys['enter'] = pressed;
  }

  // --- Main Update ---
  update() {
    if (this.state === 'PAUSED') return;

    if (this.state === 'TITLE') {
      const enter = this.keys['enter'] || this.keys[' '] || this.keys['x'] || this.keys['z'];
      if (enter && !this.pausePressedPrev) {
        this.startPlay();
      }
      this.pausePressedPrev = !!enter;
      return;
    }

    if (this.state === 'GAME_OVER' || this.state === 'VICTORY') {
      const enter = this.keys['enter'] || this.keys[' '] || this.keys['x'] || this.keys['z'];
      if (enter && !this.pausePressedPrev) {
        this.restart();
      }
      this.pausePressedPrev = !!enter;

      if (this.state === 'VICTORY' && this.player) {
        this.player.animTick++;
        this.player.danceTimer++;
        // Spawn victory confetti stars
        if (Math.random() < 0.2) {
          this.particles.push({
            x: this.player.x + Math.random() * 20 - 5,
            y: this.player.y - 10 + Math.random() * 20,
            vx: (Math.random() - 0.5) * 1.5,
            vy: -Math.random() * 2,
            life: 25,
            maxLife: 25,
            char: '★',
          });
        }
      }
      return;
    }

    // Pause toggle
    const pauseKey = this.keys['enter'] || this.keys['p'] || this.keys['escape'];
    if (pauseKey && !this.pausePressedPrev) {
      this.togglePause();
      this.pausePressedPrev = true;
      return;
    }
    this.pausePressedPrev = !!pauseKey;

    const p = this.player;
    p.animTick++;
    if (p.invincibleTimer > 0) p.invincibleTimer--;

    // Read Movement Keys
    const left = this.keys['arrowleft'] || this.keys['a'];
    const right = this.keys['arrowright'] || this.keys['d'];
    const up = this.keys['arrowup'] || this.keys['w'] || this.keys[' '];
    const down = this.keys['arrowdown'] || this.keys['s'];
    const action = this.keys['x'] || this.keys['j'] || this.keys['z'];

    const jumpTrigger = up && !this.jumpPressedPrev;
    this.jumpPressedPrev = !!up;
    const actionTrigger = action && !this.actionPressedPrev;
    this.actionPressedPrev = !!action;

    // 1. Horizontal Movement
    const speed = p.state === 'full' ? PHYSICS.FULL_SPEED : PHYSICS.WALK_SPEED;
    if (left) {
      p.vx = -speed;
      p.facing = -1;
    } else if (right) {
      p.vx = speed;
      p.facing = 1;
    } else {
      p.vx = 0;
    }

    // 2. Action & State Machine
    if (p.state === 'normal') {
      // Inhaling (Hold Action)
      if (action) {
        p.state = 'inhaling';
        audio.startInhaleLoop();
      } else {
        audio.stopInhaleLoop();
      }

      // Jump or Fly
      if (jumpTrigger) {
        if (p.grounded) {
          p.vy = PHYSICS.JUMP_POWER;
          p.grounded = false;
          audio.playJump();
        } else {
          // Mid-air jump => Inhale air & take flight!
          p.state = 'flying';
          p.vy = PHYSICS.FLY_FLAP_POWER;
          audio.playFly();
        }
      }
    } else if (p.state === 'inhaling') {
      if (!action) {
        p.state = 'normal';
        audio.stopInhaleLoop();
      } else {
        // Suction hitbox in front of the nozzle
        const suctionBox = {
          x: p.facing === 1 ? p.x + p.w : p.x - PHYSICS.INHALE_RANGE_X,
          y: p.y - 4,
          w: PHYSICS.INHALE_RANGE_X,
          h: p.h + 8,
        };

        // Suction Wind Particles
        if (Math.random() < 0.6) {
          this.particles.push({
            x: suctionBox.x + (p.facing === 1 ? suctionBox.w : 0),
            y: suctionBox.y + Math.random() * suctionBox.h,
            vx: p.facing * -2.8,
            vy: (Math.random() - 0.5) * 0.8,
            life: 14,
            maxLife: 14,
          });
        }

        // Pull and swallow enemies
        for (let i = this.level.enemies.length - 1; i >= 0; i--) {
          const e = this.level.enemies[i];
          if (!e.canInhale) continue;

          if (this.checkAABB(suctionBox, e)) {
            // Drag toward the nozzle
            e.x += (p.x - e.x) * 0.28;
            e.y += (p.y - e.y) * 0.28;

            if (Math.abs(e.x - p.x) < 8) {
              this.level.enemies.splice(i, 1);
              p.state = 'full';
              p.mouthContent = 'enemy';
              audio.playSwallow();
              break;
            }
          }
        }

        // Pull in falling nuts dropped by the Rust Mill or Plug Hoppers
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
          const proj = this.projectiles[i];
          if (proj.type === 'nut' && this.checkAABB(suctionBox, proj)) {
            proj.x += (p.x - proj.x) * 0.35;
            proj.y += (p.y - proj.y) * 0.35;
            if (Math.abs(proj.x - p.x) < 10) {
              this.projectiles.splice(i, 1);
              p.state = 'full';
              p.mouthContent = 'scrap';
              audio.playSwallow();
              break;
            }
          }
        }
      }
    } else if (p.state === 'full') {
      audio.stopInhaleLoop();

      // Jump while full is heavier
      if (jumpTrigger && p.grounded) {
        p.vy = PHYSICS.FULL_JUMP_POWER;
        p.grounded = false;
        audio.playJump();
      }

      // Spit out STAR projectile!
      if (actionTrigger) {
        p.state = 'normal';
        p.mouthContent = null;
        audio.playSpitStar();
        this.projectiles.push({
          id: `scrap_${Date.now()}_${Math.random()}`,
          type: 'scrap',
          x: p.facing === 1 ? p.x + p.w + 2 : p.x - 12,
          y: p.y + 1,
          w: 10,
          h: 10,
          vx: p.facing * PHYSICS.STAR_SPEED,
          vy: 0,
          life: 140,
          fromPlayer: true,
          rotation: 0,
        });

        // Spit recoil particles
        for (let k = 0; k < 4; k++) {
          this.particles.push({
            x: p.x + 7,
            y: p.y + 7,
            vx: (Math.random() - 0.5) * 1.5,
            vy: (Math.random() - 0.5) * 1.5,
            life: 10,
            maxLife: 10,
          });
        }
      }

      // Press Down / S to swallow and digest!
      if (down) {
        p.state = 'normal';
        p.mouthContent = null;
        p.score += 200;
        if (p.hp < p.maxHp) p.hp++;
        audio.playSwallow();
        for (let k = 0; k < 5; k++) {
          this.particles.push({
            x: p.x + 7,
            y: p.y + 7,
            vx: (Math.random() - 0.5) * 1.8,
            vy: -Math.random() * 2,
            life: 15,
            maxLife: 15,
            char: '♥',
          });
        }
      }
    } else if (p.state === 'flying') {
      audio.stopInhaleLoop();

      // Flap wings to elevate
      if (jumpTrigger) {
        p.vy = PHYSICS.FLY_FLAP_POWER;
        p.floatFlapTimer = 12;
        audio.playFly();
      }

      // Spit out Air Puff and cancel flight
      if (actionTrigger) {
        p.state = 'normal';
        audio.playSpitPuff();
        this.projectiles.push({
          id: `puff_${Date.now()}_${Math.random()}`,
          type: 'puff',
          x: p.facing === 1 ? p.x + p.w + 1 : p.x - 9,
          y: p.y + 3,
          w: 8,
          h: 8,
          vx: p.facing * PHYSICS.PUFF_SPEED,
          vy: 0,
          life: 30,
          fromPlayer: true,
        });
      }
    }

    // 3. Gravity and Physics Integration
    const gravity = p.state === 'flying' ? PHYSICS.GRAVITY_FLYING : PHYSICS.GRAVITY_NORMAL;
    const maxFall = p.state === 'flying' ? PHYSICS.MAX_FALL_FLYING : PHYSICS.MAX_FALL_NORMAL;
    p.vy = Math.min(p.vy + gravity, maxFall);

    // X collision
    p.x += p.vx;
    this.resolveMapCollision(p);

    // Y collision
    p.grounded = false;
    p.y += p.vy;
    this.resolveMapCollision(p);

    // Land on ground stops flight
    if (p.grounded && p.state === 'flying') {
      p.state = 'normal';
    }

    // Boundary check
    if (p.x < 4) p.x = 4;
    if (p.x > this.level.width - 24) p.x = this.level.width - 24;

    // Pit Fall Death
    if (p.y > GB_HEIGHT + 10) {
      p.hp = 0;
      audio.playHit();
      this.handlePlayerDeath();
      return;
    }

    // 4. Camera Follow
    if (p.x >= this.level.bossArenaX) {
      this.bossActive = true;
      // Lock camera to boss arena
      const targetCamX = this.level.bossArenaX;
      this.camX += (targetCamX - this.camX) * 0.15;
    } else {
      const targetCamX = Math.max(0, Math.min(p.x - 72, this.level.width - GB_WIDTH));
      this.camX += (targetCamX - this.camX) * 0.18;
    }

    // 5. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.x += proj.vx;
      proj.y += proj.vy;
      proj.life--;

      if (proj.rotation !== undefined) {
        proj.rotation += 0.3;
      }

      // Star / Puff vs Blocks
      if (proj.fromPlayer) {
        for (let b = this.level.blocks.length - 1; b >= 0; b--) {
          const block = this.level.blocks[b];
          if (block.destructible && this.checkAABB(proj, block)) {
            this.level.blocks.splice(b, 1);
            p.score += 100;
            audio.playBreakBlock();

            // Block explosion debris
            for (let d = 0; d < 6; d++) {
              this.particles.push({
                x: block.x + 8,
                y: block.y + 8,
                vx: (Math.random() - 0.5) * 2.5,
                vy: (Math.random() - 0.5) * 2.5,
                life: 14,
                maxLife: 14,
              });
            }

            if (proj.type === 'puff') proj.life = 0;
            break;
          }
        }
      }

      // Projectiles vs Enemies
      for (let eIdx = this.level.enemies.length - 1; eIdx >= 0; eIdx--) {
        const enemy = this.level.enemies[eIdx];
        if (proj.fromPlayer && this.checkAABB(proj, enemy)) {
          if (enemy.type === 'spike_mine') {
            // Spike Mine reflects or destroys projectile
            proj.life = 0;
            audio.playHit();
            break;
          }

          enemy.hp -= proj.type === 'scrap' ? 2 : 1;
          audio.playHit();

          if (enemy.hp <= 0) {
            if (enemy.type === 'rust_mill') {
              this.defeatBoss(enemy);
            } else {
              this.level.enemies.splice(eIdx, 1);
              p.score += 400;
            }
          }

          // Stars pierce regular enemies; puffs vanish on hit
          if (proj.type === 'puff' || enemy.type === 'rust_mill') {
            proj.life = 0;
          }
          break;
        }
      }

      // Enemy projectiles vs player (gusts, dropped nuts)
      if (!proj.fromPlayer && p.invincibleTimer === 0 && this.checkAABB(proj, p)) {
        this.hurtPlayer();
        proj.life = 0;
      }

      if (proj.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }

    // 6. Update Enemies
    for (let i = this.level.enemies.length - 1; i >= 0; i--) {
      const enemy = this.level.enemies[i];

      if (enemy.type === 'gear_beetle') {
        enemy.x += enemy.vx;
        enemy.vy = Math.min(enemy.vy + 0.2, 3);
        enemy.y += enemy.vy;

        // Ground check
        if (enemy.y > 114) {
          enemy.y = 114;
          enemy.vy = 0;
        }
        // Patrol turnaround
        if (enemy.x < 10 || enemy.x > this.level.width - 20) {
          enemy.vx *= -1;
          enemy.facing = enemy.vx > 0 ? 1 : -1;
        }
      } else if (enemy.type === 'paper_bat') {
        enemy.t = (enemy.t || 0) + 0.06;
        enemy.x += enemy.vx;
        enemy.y = (enemy.baseY || 40) + Math.sin(enemy.t) * 16;
        if (enemy.x < 20 || enemy.x > this.level.width - 30) enemy.vx *= -1;
      } else if (enemy.type === 'plug_hopper') {
        enemy.actionTimer = (enemy.actionTimer || 60) - 1;
        if (enemy.actionTimer <= 0) {
          enemy.actionTimer = 90;
          // Toss a nut towards player
          this.projectiles.push({
            id: `nut_${Date.now()}_${Math.random()}`,
            type: 'nut',
            x: enemy.x - 4,
            y: enemy.y - 2,
            w: 8,
            h: 8,
            vx: -1.2,
            vy: -1.8,
            life: 160,
            fromPlayer: false,
          });
        }
      } else if (enemy.type === 'spike_mine') {
        enemy.t = (enemy.t || 0) + 0.05;
        enemy.y = (enemy.baseY || 60) + Math.sin(enemy.t) * 28;
      } else if (enemy.type === 'rust_mill') {
        this.updateRustMill(enemy);
      }

      // Enemy collision with player
      if (p.invincibleTimer === 0 && this.checkAABB(p, enemy)) {
        this.hurtPlayer();
      }
    }

    // 7. Update Pickable Items
    for (const item of this.level.items) {
      if (!item.collected && this.checkAABB(p, item)) {
        item.collected = true;
        if (item.type === 'power_cell') {
          p.hp = p.maxHp;
          p.score += 1000;
          audio.playItem();
        } else if (item.type === 'nut') {
          p.hp = Math.min(p.maxHp, p.hp + 2);
          p.score += 300;
          audio.playItem();
        } else if (item.type === 'warp_gear') {
          this.triggerVictory();
        }
      }
    }

    // 8. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const part = this.particles[i];
      part.x += part.vx;
      part.y += part.vy;
      part.life--;
      if (part.life <= 0) this.particles.splice(i, 1);
    }

    this.notifyState();
  }

  // --- Boss: Rust Mill AI ---
  private updateRustMill(boss: Enemy) {
    if (!this.bossActive || this.bossDefeated) return;

    boss.actionTimer = (boss.actionTimer || 80) - 1;

    // Routine attack cycle: blast exhaust, or rattle the tower to drop nuts!
    if (boss.actionTimer <= 0) {
      boss.actionTimer = 85 + Math.floor(Math.random() * 30);
      const attackType = Math.random() < 0.5 ? 'puff' : 'nuts';

      if (attackType === 'puff') {
        // Blow air puffs across arena
        audio.playMillGust();
        this.projectiles.push({
          id: `mill_gust_${Date.now()}`,
          type: 'mill_gust',
          x: boss.x - 8,
          y: boss.y + 40,
          w: 12,
          h: 12,
          vx: -2.3,
          vy: 0,
          life: 140,
          fromPlayer: false,
        });
      } else {
        // Rattle the tower: drop 2 nuts from above
        for (let i = 0; i < 2; i++) {
          const dropX = boss.x - 20 - i * 36 - Math.random() * 20;
          this.projectiles.push({
            id: `mill_nut_${Date.now()}_${i}`,
            type: 'nut',
            x: dropX,
            y: boss.y + 10,
            w: 8,
            h: 8,
            vx: -0.3,
            vy: 1.8,
            life: 200,
            fromPlayer: false,
          });
        }
      }
    }
  }

  private defeatBoss(boss: Enemy) {
    this.bossDefeated = true;
    this.player.score += 5000;
    audio.playStageClear();

    // Puff of steam as the mill's engine stalls
    for (let i = 0; i < 20; i++) {
      this.particles.push({
        x: boss.x + 8,
        y: boss.y + 35,
        vx: -Math.random() * 1.5,
        vy: Math.random() * 2,
        life: 40 + i * 4,
        maxLife: 40 + i * 4,
        color: this.palette.light,
      });
    }

    // Spawn the Warp Gear at the center of the arena
    this.level.items.push({
      id: 'warp_gear',
      type: 'warp_gear',
      x: boss.x - 55,
      y: 92,
      w: 16,
      h: 16,
      collected: false,
    });
  }

  private triggerVictory() {
    this.state = 'VICTORY';
    this.player.state = 'dancing';
    audio.playStageClear();
    this.notifyState();
  }

  private hurtPlayer() {
    const p = this.player;
    p.hp--;
    p.invincibleTimer = 60; // 1 second of invulnerability
    p.vy = -2.6;
    p.vx = -p.facing * 2.2;
    audio.playHit();

    if (p.state === 'flying' || p.state === 'full') {
      p.state = 'normal';
      p.mouthContent = null;
    }

    if (p.hp <= 0) {
      this.handlePlayerDeath();
    }
  }

  private handlePlayerDeath() {
    const p = this.player;
    p.lives--;
    audio.playGameOver();

    if (p.lives < 0) {
      this.state = 'GAME_OVER';
    } else {
      // Respawn at section checkpoint
      p.hp = p.maxHp;
      p.x = Math.max(28, this.camX + 20);
      p.y = 80;
      p.vx = 0;
      p.vy = 0;
      p.state = 'normal';
      p.invincibleTimer = 90;
    }
    this.notifyState();
  }

  // --- Collision helper ---
  checkAABB(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private resolveMapCollision(entity: Player) {
    const allSolids = [...this.level.solids, ...this.level.blocks];

    for (const s of allSolids) {
      if (this.checkAABB(entity, s)) {
        // Vertical collision
        if (entity.vy > 0 && entity.y + entity.h - entity.vy <= s.y + 4) {
          entity.y = s.y - entity.h;
          entity.vy = 0;
          entity.grounded = true;
        } else if (entity.vy < 0 && entity.y - entity.vy >= s.y + s.h - 4) {
          entity.y = s.y + s.h;
          entity.vy = 0;
        }
        // Horizontal collision
        else if (entity.vx > 0 && entity.x + entity.w - entity.vx <= s.x + 4) {
          entity.x = s.x - entity.w;
          entity.vx = 0;
        } else if (entity.vx < 0 && entity.x - entity.vx >= s.x + s.w - 4) {
          entity.x = s.x + s.w;
          entity.vx = 0;
        }
      }
    }
  }

  // --- Rendering ---
  render() {
    const ctx = this.ctx;
    const pal = this.palette;

    // Fill screen with background
    ctx.fillStyle = pal.lightest;
    ctx.fillRect(0, 0, GB_WIDTH, GB_HEIGHT);

    if (this.state === 'TITLE') {
      this.renderTitleScreen();
      return;
    }

    ctx.save();
    ctx.translate(-Math.floor(this.camX), 0);

    // 1. Parallax Distant Hills & Clouds
    this.renderBackground();

    // 2. Terrain & Blocks
    this.renderTerrain();

    // 3. Items
    this.renderItems();

    // 4. Projectiles
    this.renderProjectiles();

    // 5. Enemies & Rust Mill
    this.renderEnemies();

    // 6. Blowbot
    this.renderBot();

    // 7. Particles
    this.renderParticles();

    ctx.restore();

    // 8. HUD bar (bottom 16px)
    this.renderHUD();

    // 9. Overlay Screens (Victory / Game Over / Pause)
    if (this.state === 'PAUSED') {
      this.renderPauseOverlay();
    } else if (this.state === 'VICTORY') {
      this.renderVictoryOverlay();
    } else if (this.state === 'GAME_OVER') {
      this.renderGameOverOverlay();
    }

    // 10. Optional LCD Dot Matrix / Scanline shader simulation
    if (this.showScanlines) {
      this.renderScanlines();
    }
  }

  private renderBackground() {
    const ctx = this.ctx;
    const pal = this.palette;

    // Soft rolling hills (draw at 0.4x parallax)
    const hillParallax = this.camX * 0.4;
    ctx.fillStyle = pal.light;

    for (let x = -60; x < this.level.width + 100; x += 120) {
      ctx.beginPath();
      ctx.arc(x - hillParallax, 115, 40, Math.PI, 0);
      ctx.fill();
    }

    // Fluffy clouds
    ctx.fillStyle = pal.light;
    const clouds = [
      { x: 50, y: 25, r: 12 },
      { x: 190, y: 18, r: 16 },
      { x: 340, y: 28, r: 14 },
      { x: 520, y: 20, r: 15 },
      { x: 740, y: 24, r: 14 },
      { x: 920, y: 16, r: 18 },
      { x: 1100, y: 22, r: 14 },
      { x: 1280, y: 18, r: 16 },
    ];
    for (const c of clouds) {
      const cx = c.x - this.camX * 0.2;
      ctx.beginPath();
      ctx.arc(cx, c.y, c.r, 0, Math.PI * 2);
      ctx.arc(cx + c.r * 0.7, c.y + 2, c.r * 0.8, 0, Math.PI * 2);
      ctx.arc(cx - c.r * 0.7, c.y + 2, c.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderTerrain() {
    const ctx = this.ctx;
    const pal = this.palette;

    // Solids
    ctx.fillStyle = pal.dark;
    ctx.strokeStyle = pal.darkest;
    ctx.lineWidth = 1;

    for (const s of this.level.solids) {
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeRect(s.x + 0.5, s.y + 0.5, s.w - 1, s.h - 1);

      // Light grassy top edge
      ctx.fillStyle = pal.lightest;
      ctx.fillRect(s.x, s.y, s.w, 2);
      // Small decorative grass tufts
      ctx.fillStyle = pal.darkest;
      for (let tx = s.x + 4; tx < s.x + s.w - 4; tx += 12) {
        ctx.fillRect(tx, s.y - 1, 1, 1);
        ctx.fillRect(tx + 1, s.y - 2, 1, 2);
      }
      ctx.fillStyle = pal.dark;
    }

    // Crates (breakable)
    for (const b of this.level.blocks) {
      ctx.fillStyle = pal.light;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = pal.darkest;
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      // Inner frame and X brace
      ctx.strokeRect(b.x + 2.5, b.y + 2.5, b.w - 5, b.h - 5);
      ctx.beginPath();
      ctx.moveTo(b.x + 3, b.y + 3);
      ctx.lineTo(b.x + b.w - 3, b.y + b.h - 3);
      ctx.moveTo(b.x + b.w - 3, b.y + 3);
      ctx.lineTo(b.x + 3, b.y + b.h - 3);
      ctx.stroke();
    }
  }

  private renderItems() {
    const ctx = this.ctx;
    const pal = this.palette;

    for (const item of this.level.items) {
      if (item.collected) continue;

      if (item.type === 'power_cell') {
        // Power Cell: battery with a lightning bolt (full heal)
        ctx.fillStyle = pal.dark;
        ctx.strokeStyle = pal.darkest;
        ctx.lineWidth = 1;
        ctx.fillRect(item.x + 2, item.y + 1, 8, 11);
        ctx.strokeRect(item.x + 2.5, item.y + 1.5, 7, 10);
        ctx.fillStyle = pal.darkest;
        ctx.fillRect(item.x + 4, item.y - 1, 4, 2);
        ctx.fillStyle = pal.lightest;
        ctx.fillRect(item.x + 6, item.y + 3, 2, 3);
        ctx.fillRect(item.x + 4, item.y + 6, 4, 1);
        ctx.fillRect(item.x + 4, item.y + 7, 2, 3);
      } else if (item.type === 'nut') {
        this.drawHexNut(item.x + 5, item.y + 5, 4.5);
      } else if (item.type === 'warp_gear') {
        // Warp Gear: floating cog that ends the stage
        const floatY = item.y + Math.sin(this.player.animTick * 0.1) * 3;
        const gx = item.x + 8;
        const gy = floatY + 8;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(this.player.animTick * 0.05);
        ctx.fillStyle = pal.darkest;
        for (let i = 0; i < 8; i++) {
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-1.5, -8, 3, 3);
        }
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.lightest;
        ctx.beginPath();
        ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  private drawHexNut(cx: number, cy: number, r: number) {
    const ctx = this.ctx;
    const pal = this.palette;
    ctx.fillStyle = pal.dark;
    ctx.strokeStyle = pal.darkest;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.lightest;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderProjectiles() {
    const ctx = this.ctx;
    const pal = this.palette;

    for (const p of this.projectiles) {
      if (p.type === 'scrap') {
        // Spinning compressed scrap cube
        ctx.save();
        ctx.translate(p.x + 5, p.y + 5);
        if (p.rotation) ctx.rotate(p.rotation);

        ctx.fillStyle = pal.darkest;
        ctx.fillRect(-4, -4, 8, 8);
        ctx.fillStyle = pal.light;
        ctx.fillRect(-3, -3, 3, 2);
        ctx.fillRect(1, 0, 2, 3);
        ctx.fillStyle = pal.lightest;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      } else if (p.type === 'puff') {
        // Air Puff
        ctx.fillStyle = pal.lightest;
        ctx.strokeStyle = pal.darkest;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x + 4, p.y + 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.type === 'nut') {
        // Falling hex nut
        this.drawHexNut(p.x + 4, p.y + 4, 4);
      } else if (p.type === 'mill_gust') {
        // Exhaust gust from the Rust Mill
        ctx.fillStyle = pal.light;
        ctx.strokeStyle = pal.darkest;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x + 6, p.y + 6, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.darkest;
        ctx.fillRect(p.x + 4, p.y + 4, 3, 3);
      }
    }
  }

  private renderEnemies() {
    const ctx = this.ctx;
    const pal = this.palette;

    for (const e of this.level.enemies) {
      if (e.type === 'gear_beetle') {
        // Gear Beetle: domed shell with a gear-tooth rim and one front eye
        const cx = e.x + e.w / 2;
        const cy = e.y + e.h / 2 + 1;
        ctx.fillStyle = pal.dark;
        ctx.strokeStyle = pal.darkest;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 7, 5, 0, Math.PI, 0);
        ctx.lineTo(cx + 7, cy + 2);
        ctx.lineTo(cx - 7, cy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Gear teeth on the dome
        ctx.fillStyle = pal.darkest;
        for (let i = -1; i <= 1; i++) ctx.fillRect(cx + i * 4 - 1, cy - 7, 2, 2);
        // Shell seam
        ctx.fillRect(cx - 0.5, cy - 4, 1, 6);
        // Front eye
        ctx.fillStyle = pal.lightest;
        ctx.fillRect(cx + e.facing * 5 - 1, cy - 2, 2, 2);
        // Scuttling legs
        const step = Math.sin(this.player.animTick * 0.3) > 0 ? 1 : 0;
        ctx.fillStyle = pal.darkest;
        ctx.fillRect(e.x + 2 + step, e.y + e.h - 2, 2, 2);
        ctx.fillRect(e.x + e.w / 2 - 1, e.y + e.h - 2 + step, 2, 2);
        ctx.fillRect(e.x + e.w - 4 - step, e.y + e.h - 2, 2, 2);
      } else if (e.type === 'paper_bat') {
        // Paper Bat: folded-paper diamond body with triangle wings
        const cx = e.x + 6;
        const cy = e.y + 6;
        const up = Math.sin(this.player.animTick * 0.4) > 0;
        ctx.fillStyle = pal.lightest;
        ctx.strokeStyle = pal.darkest;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 6, cy + (up ? -5 : 3));
        ctx.lineTo(cx - 1, cy);
        ctx.lineTo(cx - 2, cy + 3);
        ctx.closePath();
        ctx.moveTo(cx + 6, cy + (up ? -5 : 3));
        ctx.lineTo(cx + 1, cy);
        ctx.lineTo(cx + 2, cy + 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.dark;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx + 3, cy);
        ctx.lineTo(cx, cy + 4);
        ctx.lineTo(cx - 3, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.lightest;
        ctx.fillRect(cx + (e.vx > 0 ? 0 : -1), cy - 1, 1, 1);
      } else if (e.type === 'plug_hopper') {
        // Plug Hopper: a hopping spark-plug creature
        ctx.fillStyle = pal.lightest;
        ctx.strokeStyle = pal.darkest;
        ctx.lineWidth = 1;
        ctx.fillRect(e.x + 3, e.y + 5, 6, 7);
        ctx.strokeRect(e.x + 3.5, e.y + 5.5, 5, 6);
        // Metal hex collar + electrode
        ctx.fillStyle = pal.dark;
        ctx.fillRect(e.x + 2, e.y + 3, 8, 2);
        ctx.fillStyle = pal.darkest;
        ctx.fillRect(e.x + 5, e.y, 2, 3);
        ctx.fillRect(e.x + 5, e.y, 4, 1);
        // Eyes
        ctx.fillRect(e.x + 4, e.y + 7, 1, 2);
        ctx.fillRect(e.x + 7, e.y + 7, 1, 2);
        // Spring feet
        ctx.fillStyle = pal.dark;
        ctx.fillRect(e.x + 3, e.y + 12, 2, 2);
        ctx.fillRect(e.x + 7, e.y + 12, 2, 2);
      } else if (e.type === 'spike_mine') {
        // Spike Mine: armored sphere, 8 studs, blinking lamp (no face)
        const cx = e.x + 7;
        const cy = e.y + 7;
        ctx.fillStyle = pal.darkest;
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          ctx.fillRect(Math.round(cx + Math.cos(a) * 6) - 1, Math.round(cy + Math.sin(a) * 6) - 1, 2, 2);
        }
        ctx.fillStyle = pal.dark;
        ctx.fillRect(cx - 4, cy - 0.5, 8, 1);
        if (Math.floor(this.player.animTick / 15) % 2 === 0) {
          ctx.fillStyle = pal.lightest;
          ctx.fillRect(cx - 1, cy - 3, 2, 2);
        }
      } else if (e.type === 'rust_mill') {
        this.renderRustMill(e);
      }
    }
  }

  private renderRustMill(boss: Enemy) {
    const ctx = this.ctx;
    const pal = this.palette;
    ctx.strokeStyle = pal.darkest;
    ctx.lineWidth = 1;

    // Tapered tower body
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.moveTo(boss.x + 8, boss.y + 26);
    ctx.lineTo(boss.x + 36, boss.y + 26);
    ctx.lineTo(boss.x + 42, boss.y + 96);
    ctx.lineTo(boss.x + 2, boss.y + 96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rivet rows / plating seams
    ctx.fillStyle = pal.dark;
    for (let ry = 36; ry < 92; ry += 14) {
      ctx.fillRect(boss.x + 6, boss.y + ry, 32, 1);
      ctx.fillRect(boss.x + 10, boss.y + ry + 3, 1, 1);
      ctx.fillRect(boss.x + 33, boss.y + ry + 3, 1, 1);
    }

    // Cap + hub
    ctx.fillStyle = pal.dark;
    ctx.fillRect(boss.x + 6, boss.y + 18, 32, 9);
    ctx.strokeRect(boss.x + 6.5, boss.y + 18.5, 31, 8);

    // Rotating four-blade sail (spins fast while blowing, stops when beaten)
    const blowing = !!(boss.actionTimer && boss.actionTimer < 20) && !this.bossDefeated;
    const angle = this.bossDefeated ? 0.3 : this.player.animTick * (blowing ? 0.35 : 0.08);
    const hx = boss.x + 22;
    const hy = boss.y + 14;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);
    ctx.fillStyle = pal.lightest;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillRect(2, -2.5, 18, 5);
      ctx.strokeRect(2.5, -2, 17, 4);
    }
    ctx.restore();
    ctx.fillStyle = pal.darkest;
    ctx.beginPath();
    ctx.arc(hx, hy, 3, 0, Math.PI * 2);
    ctx.fill();

    // Porthole eye
    ctx.fillStyle = pal.darkest;
    ctx.beginPath();
    ctx.arc(boss.x + 16, boss.y + 44, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = this.bossDefeated ? pal.dark : pal.lightest;
    if (this.bossDefeated) {
      ctx.fillRect(boss.x + 12, boss.y + 43, 8, 2);
    } else {
      ctx.fillRect(boss.x + 13, boss.y + 42, 3, 3);
    }

    // Exhaust vent (opens while blowing)
    ctx.fillStyle = pal.darkest;
    if (blowing) {
      ctx.fillRect(boss.x - 2, boss.y + 62, 12, 10);
    } else {
      for (let i = 0; i < 3; i++) ctx.fillRect(boss.x + 2, boss.y + 63 + i * 3, 8, 1);
    }

    // Base footings
    ctx.fillRect(boss.x - 2, boss.y + 92, 14, 4);
    ctx.fillRect(boss.x + 32, boss.y + 92, 14, 4);
  }

  private renderBot() {
    const ctx = this.ctx;
    const pal = this.palette;
    const p = this.player;

    // Hurt flashing
    if (p.invincibleTimer % 4 >= 2) return;

    ctx.save();
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    ctx.translate(cx, cy);
    const f = p.facing;

    let hw = 6, hh = 5;           // half width / height of the chassis box
    if (p.state === 'full') { hw = 8; hh = 7; }
    if (p.state === 'flying') { hw = 7; hh = 6; }
    const bob = p.state === 'dancing' ? Math.round(Math.sin(p.danceTimer * 0.3) * 1.5) : 0;

    ctx.strokeStyle = pal.darkest;
    ctx.lineWidth = 1;

    // Treads
    ctx.fillStyle = pal.darkest;
    ctx.fillRect(-hw + 1, hh - 1 + bob, hw * 2 - 2, 3);
    ctx.fillStyle = pal.dark;
    const roll = Math.floor(p.animTick / 3) % 2;
    for (let tx = -hw + 2 + roll; tx < hw - 1; tx += 3) ctx.fillRect(tx, hh + bob, 1, 1);

    // Chassis box
    ctx.fillStyle = pal.lightest;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh + bob, hw * 2, hh * 2, 2);
    ctx.fill();
    ctx.stroke();

    // Tank gauge when full
    if (p.state === 'full') {
      ctx.fillStyle = pal.dark;
      ctx.fillRect(-f * 5 - 1, -3 + bob, 3, 7);
    }

    // Visor with one LED eye
    ctx.fillStyle = pal.darkest;
    ctx.fillRect(f * 1 - 3, -hh + 2 + bob, 6, 3);
    ctx.fillStyle = pal.lightest;
    ctx.fillRect(f * 2 - 1, -hh + 3 + bob, 2, 1);

    // Front nozzle
    ctx.fillStyle = pal.dark;
    if (p.state === 'inhaling') {
      ctx.beginPath();
      ctx.moveTo(f * hw, -1 + bob);
      ctx.lineTo(f * (hw + 5), -5 + bob);
      ctx.lineTo(f * (hw + 5), 5 + bob);
      ctx.lineTo(f * hw, 2 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Suction lines
      ctx.fillStyle = pal.light;
      const t = p.animTick % 6;
      ctx.fillRect(f * (hw + 7 + t), -3 + bob, f * 3, 1);
      ctx.fillRect(f * (hw + 9 + t), 2 + bob, f * 3, 1);
    } else {
      ctx.fillRect(f > 0 ? hw : -hw - 3, 0 + bob, 3, 3);
    }

    // Head propeller / antenna
    ctx.fillStyle = pal.darkest;
    ctx.fillRect(-0.5, -hh - 3 + bob, 1, 3);
    if (p.state === 'flying') {
      const span = Math.abs(Math.sin(p.animTick * 0.6)) * 6 + 1;
      ctx.fillRect(-span, -hh - 4 + bob, span * 2, 1.5);
    } else if (p.state === 'dancing') {
      ctx.fillStyle = Math.floor(p.danceTimer / 6) % 2 ? pal.lightest : pal.dark;
      ctx.fillRect(-1.5, -hh - 5 + bob, 3, 3);
    } else {
      ctx.fillRect(-1.5, -hh - 4 + bob, 3, 1.5);
    }

    ctx.restore();
  }

  private renderParticles() {
    const ctx = this.ctx;
    const pal = this.palette;

    for (const part of this.particles) {
      if (part.char) {
        ctx.fillStyle = pal.darkest;
        ctx.font = '8px monospace';
        ctx.fillText(part.char, part.x, part.y);
      } else {
        ctx.fillStyle = part.color || pal.darkest;
        ctx.fillRect(part.x, part.y, 2, 2);
      }
    }
  }

  private renderHUD() {
    const ctx = this.ctx;
    const pal = this.palette;

    // Bottom 16px UI banner
    ctx.fillStyle = pal.darkest;
    ctx.fillRect(0, 128, GB_WIDTH, 16);

    ctx.fillStyle = pal.lightest;
    ctx.font = '8px monospace';

    // Player HP
    ctx.fillText('HP', 4, 139);
    for (let i = 0; i < this.player.maxHp; i++) {
      if (i < this.player.hp) {
        ctx.fillStyle = pal.lightest;
        ctx.fillRect(18 + i * 5, 132, 4, 7);
      } else {
        ctx.strokeStyle = pal.light;
        ctx.strokeRect(18 + i * 5 + 0.5, 132.5, 3, 6);
      }
    }

    // Score
    const scoreStr = this.player.score.toString().padStart(6, '0');
    ctx.fillStyle = pal.lightest;
    ctx.fillText(`${scoreStr}`, 54, 139);

    // Lives
    ctx.fillText(`x${Math.max(0, this.player.lives)}`, 108, 139);
    // Little bot icon for lives
    ctx.fillStyle = pal.light;
    ctx.fillRect(99, 133, 6, 5);
    ctx.fillStyle = pal.darkest;
    ctx.fillRect(100, 134, 4, 1);

    // Stage tag
    ctx.fillStyle = pal.lightest;
    ctx.fillText('1-1', 134, 139);

    // If the Rust Mill is active, display Boss HP bar at top
    if (this.bossActive) {
      const boss = this.level.enemies.find((e) => e.type === 'rust_mill');
      if (boss && boss.hp > 0) {
        ctx.fillStyle = pal.darkest;
        ctx.fillRect(94, 4, 62, 13);
        ctx.fillStyle = pal.lightest;
        ctx.font = '7px monospace';
        ctx.fillText('BOSS', 96, 13);
        for (let i = 0; i < boss.maxHp; i++) {
          if (i < boss.hp) {
            ctx.fillRect(122 + i * 5, 7, 4, 6);
          } else {
            ctx.strokeStyle = pal.light;
            ctx.strokeRect(122 + i * 5 + 0.5, 7.5, 3, 5);
          }
        }
      }
    }
  }

  private renderTitleScreen() {
    const ctx = this.ctx;
    const pal = this.palette;

    ctx.fillStyle = pal.darkest;
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚙ BLOWBOT ⚙', GB_WIDTH / 2, 38);

    ctx.font = '8px monospace';
    ctx.fillText('ADVENTURE ON GEAR ISLE', GB_WIDTH / 2, 52);

    // Big bot portrait
    const kx = GB_WIDTH / 2;
    const ky = 76;
    ctx.strokeStyle = pal.darkest;
    ctx.lineWidth = 1.5;
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.roundRect(kx - 11, ky - 9, 22, 18, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.darkest;
    ctx.fillRect(kx - 7, ky - 6, 14, 5);
    ctx.fillRect(kx - 13, ky + 9, 26, 4);
    ctx.fillRect(kx + 11, ky + 1, 5, 4);
    ctx.fillRect(kx - 0.5, ky - 14, 1, 5);
    const span = Math.abs(Math.sin(Date.now() / 90)) * 9 + 1;
    ctx.fillRect(kx - span, ky - 15, span * 2, 1.5);
    ctx.fillStyle = pal.lightest;
    ctx.fillRect(kx + 1, ky - 5, 3, 2);

    // Flashing Press Start
    const tick = Math.floor(Date.now() / 500) % 2;
    if (tick === 0) {
      ctx.fillStyle = pal.darkest;
      ctx.fillText('PRESS START / SPACE', GB_WIDTH / 2, 106);
    }

    ctx.font = '7px monospace';
    ctx.fillStyle = pal.dark;
    ctx.fillText('ORIGINAL WEB GAME 2026', GB_WIDTH / 2, 126);
    ctx.textAlign = 'left';
  }

  private renderPauseOverlay() {
    const ctx = this.ctx;
    const pal = this.palette;

    ctx.fillStyle = pal.darkest;
    ctx.fillRect(40, 52, 80, 28);
    ctx.strokeStyle = pal.lightest;
    ctx.strokeRect(41.5, 53.5, 77, 25);

    ctx.fillStyle = pal.lightest;
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', GB_WIDTH / 2, 69);
    ctx.textAlign = 'left';
  }

  private renderVictoryOverlay() {
    const ctx = this.ctx;
    const pal = this.palette;

    ctx.fillStyle = pal.darkest;
    ctx.fillRect(25, 42, 110, 48);
    ctx.strokeStyle = pal.lightest;
    ctx.strokeRect(26.5, 43.5, 107, 45);

    ctx.fillStyle = pal.lightest;
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('★ STAGE CLEAR! ★', GB_WIDTH / 2, 57);
    ctx.fillText('CONGRATULATIONS!!', GB_WIDTH / 2, 69);
    ctx.font = '7px monospace';
    ctx.fillText('PRESS START TO RESTART', GB_WIDTH / 2, 81);
    ctx.textAlign = 'left';
  }

  private renderGameOverOverlay() {
    const ctx = this.ctx;
    const pal = this.palette;

    ctx.fillStyle = pal.darkest;
    ctx.fillRect(35, 48, 90, 38);
    ctx.strokeStyle = pal.lightest;
    ctx.strokeRect(36.5, 49.5, 87, 35);

    ctx.fillStyle = pal.lightest;
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', GB_WIDTH / 2, 64);
    ctx.font = '7px monospace';
    ctx.fillText('PRESS START TO RETRY', GB_WIDTH / 2, 76);
    ctx.textAlign = 'left';
  }

  private renderScanlines() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    for (let y = 0; y < GB_HEIGHT; y += 2) {
      ctx.fillRect(0, y, GB_WIDTH, 1);
    }
  }

  // --- Animation loop ---
  start() {
    const step = (time: number) => {
      this.update();
      this.render();
      this.animFrameId = requestAnimationFrame(step);
    };
    this.animFrameId = requestAnimationFrame(step);
  }

  stop() {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    audio.stopBGM();
    audio.stopInhaleLoop();
  }
}
