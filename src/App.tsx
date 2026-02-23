/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Zap, Trophy, AlertTriangle, RefreshCw, Languages, Volume2, VolumeX, LogOut, Skull, Bone } from 'lucide-react';
import confetti from 'canvas-confetti';
import { GameState, Point } from './types';

// --- Constants ---
const WIN_SCORE = 1000;
const INITIAL_AMMO = { left: 20, middle: 40, right: 20 };
const EXPLOSION_RADIUS = 40;
const EXPLOSION_DURATION = 1000; // ms
const ENEMY_SPEED_MIN = 0.5;
const ENEMY_SPEED_MAX = 1.5;
const INTERCEPTOR_SPEED = 5;

// --- Classes ---

class Explosion {
  id: string;
  x: number;
  y: number;
  radius: number = 0;
  maxRadius: number = EXPLOSION_RADIUS;
  startTime: number;
  isDead: boolean = false;
  hitEntities: Set<string> = new Set();

  constructor(x: number, y: number) {
    this.id = Math.random().toString(36).substr(2, 9);
    this.x = x;
    this.y = y;
    this.startTime = Date.now();
  }

  update() {
    const elapsed = Date.now() - this.startTime;
    const progress = elapsed / EXPLOSION_DURATION;
    
    if (progress >= 1) {
      this.isDead = true;
    } else {
      // Expand then contract
      if (progress < 0.5) {
        this.radius = (progress * 2) * this.maxRadius;
      } else {
        this.radius = (1 - (progress - 0.5) * 2) * this.maxRadius;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    const gradient = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.radius);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    gradient.addColorStop(0.4, 'rgba(255, 200, 50, 0.7)');
    gradient.addColorStop(1, 'rgba(255, 50, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.closePath();
  }
}

class Missile {
  id: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  speed: number = INTERCEPTOR_SPEED;
  isDead: boolean = false;

  constructor(startX: number, startY: number, targetX: number, targetY: number) {
    this.id = Math.random().toString(36).substr(2, 9);
    this.startX = startX;
    this.startY = startY;
    this.targetX = targetX;
    this.targetY = targetY;
    this.x = startX;
    this.y = startY;
  }

  update() {
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < this.speed) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.isDead = true;
    } else {
      this.x += (dx / distance) * this.speed;
      this.y += (dy / distance) * this.speed;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.x, this.y);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.closePath();

    // Draw head
    ctx.fillStyle = '#fff';
    ctx.fillRect(this.x - 1, this.y - 1, 2, 2);
    
    // Draw target X
    ctx.beginPath();
    ctx.moveTo(this.targetX - 3, this.targetY - 3);
    ctx.lineTo(this.targetX + 3, this.targetY + 3);
    ctx.moveTo(this.targetX + 3, this.targetY - 3);
    ctx.lineTo(this.targetX - 3, this.targetY + 3);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.stroke();
  }
}

class EnemyRocket {
  id: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  x: number;
  y: number;
  speed: number;
  isDead: boolean = false;
  isDestroyed: boolean = false;
  sparks: { x: number; y: number; life: number; vx: number; vy: number }[] = [];

  constructor(startX: number, startY: number, targets: Point[]) {
    this.id = Math.random().toString(36).substr(2, 9);
    this.startX = startX;
    this.startY = startY;
    const target = targets[Math.floor(Math.random() * targets.length)];
    this.targetX = target.x;
    this.targetY = target.y;
    this.x = this.startX;
    this.y = this.startY;
    this.speed = ENEMY_SPEED_MIN + Math.random() * (ENEMY_SPEED_MAX - ENEMY_SPEED_MIN);
  }

  update() {
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance < this.speed) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.isDead = true;
    } else {
      this.x += (dx / distance) * this.speed;
      this.y += (dy / distance) * this.speed;
    }

    // Add sparks at the head
    if (Math.random() > 0.4) {
      const angle = Math.atan2(dy, dx);
      // Sparks fly "backwards" from the head
      const sparkAngle = angle + Math.PI + (Math.random() - 0.5) * 0.8;
      const sparkSpeed = 1 + Math.random() * 2;
      this.sparks.push({
        x: this.x,
        y: this.y,
        life: 1.0,
        vx: Math.cos(sparkAngle) * sparkSpeed,
        vy: Math.sin(sparkAngle) * sparkSpeed
      });
    }

    // Update sparks
    this.sparks.forEach(s => {
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 0.15; // Fast disappearance
    });
    this.sparks = this.sparks.filter(s => s.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D) {
    // 1. Dark Red Trail with Gradient (Fades at the end)
    const trailGradient = ctx.createLinearGradient(this.startX, this.startY, this.x, this.y);
    trailGradient.addColorStop(0, 'rgba(127, 29, 29, 0)'); // Transparent at start
    trailGradient.addColorStop(1, 'rgba(127, 29, 29, 1)'); // Full color at head

    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.x, this.y);
    ctx.strokeStyle = trailGradient;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.closePath();

    // 2. Pixel Sparks
    this.sparks.forEach(s => {
      const alpha = Math.max(0, s.life);
      ctx.fillStyle = `rgba(251, 191, 36, ${alpha})`; // Yellow/Amber sparks
      ctx.fillRect(Math.floor(s.x), Math.floor(s.y), 2, 2);
    });

    // 3. Flat Oval Head with Yellow Tip
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(angle);

    // Body (Flat Oval) - Color unchanged (Dark Gray)
    ctx.fillStyle = '#333333';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Yellow Tip (Leading edge)
    ctx.fillStyle = '#fbbf24'; // Yellow
    ctx.beginPath();
    ctx.ellipse(4, 0, 2, 2.5, 0, -Math.PI / 2, Math.PI / 2);
    ctx.fill();

    ctx.restore();
  }
}

class EnemyShip {
  x: number;
  y: number;
  speed: number;
  canvasWidth: number;
  health: number = 6;
  hitTimer: number = 0;
  isDead: boolean = false;

  constructor(canvasWidth: number) {
    this.canvasWidth = canvasWidth;
    this.x = Math.random() * canvasWidth;
    this.y = 30 + Math.random() * 80;
    this.speed = (0.3 + Math.random() * 0.6) * (Math.random() > 0.5 ? 1 : -1);
  }

  takeDamage() {
    if (this.isDead) return false;
    this.health -= 1;
    this.hitTimer = 10; // 10 frames of red flash
    if (this.health <= 0) {
      this.isDead = true;
      return true; // Was destroyed
    }
    return false;
  }

  update() {
    if (this.isDead) return;
    this.x += this.speed;
    if (this.x > this.canvasWidth + 60) this.x = -60;
    if (this.x < -60) this.x = this.canvasWidth + 60;
    if (this.hitTimer > 0) this.hitTimer--;
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Ship Hull (Dark Cyber Gray or Red if hit)
    ctx.fillStyle = this.hitTimer > 0 ? '#ef4444' : '#1a1b26';
    ctx.fillRect(-25, -6, 50, 12); // Hull
    ctx.fillRect(-12, 6, 24, 6);   // Underside
    ctx.fillRect(-8, -12, 16, 6);  // Bridge

    if (!this.isDead) {
      // Neon Details
      ctx.fillStyle = '#ff00ff'; // Magenta
      ctx.fillRect(-18, -2, 4, 4);
      ctx.fillRect(14, -2, 4, 4);
      
      ctx.fillStyle = '#00f2ff'; // Cyan
      ctx.fillRect(-6, 8, 12, 2);

      // Engine Glow (Pulsing)
      const engineSize = 4 + Math.sin(Date.now() / 150) * 2;
      ctx.fillStyle = '#f43f5e';
      if (this.speed > 0) {
        ctx.fillRect(-29, -3, engineSize, 6);
      } else {
        ctx.fillRect(25, -3, engineSize, 6);
      }
    } else {
      // Draw some smoke/fire for destroyed ship
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(-15, -15, 10, 10);
      ctx.fillRect(5, -10, 8, 8);
    }

    ctx.restore();
  }
}

const DigitalBackground = () => {
  const [streams, setStreams] = useState<{ id: number; text: string; top?: string; left?: string; vertical: boolean; duration: number; delay: number }[]>([]);

  useEffect(() => {
    const chars = '0123456789ABCDEFHIJKLMNOPQRSTUVWXYZ@#$%&*';
    const newStreams = [];
    // Vertical streams
    for (let i = 0; i < 25; i++) {
      newStreams.push({
        id: i,
        text: Array.from({ length: 30 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''),
        left: `${Math.random() * 100}%`,
        vertical: true,
        duration: 8 + Math.random() * 12,
        delay: Math.random() * 5
      });
    }
    // Horizontal streams
    for (let i = 0; i < 25; i++) {
      newStreams.push({
        id: i + 25,
        text: Array.from({ length: 30 }, () => chars[Math.floor(Math.random() * chars.length)]).join(''),
        top: `${Math.random() * 100}%`,
        vertical: false,
        duration: 8 + Math.random() * 12,
        delay: Math.random() * 5
      });
    }
    setStreams(newStreams);
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-30 font-mono text-lg text-gray-400 select-none">
      {streams.map((s) => (
        <motion.div
          key={s.id}
          initial={s.vertical ? { y: '-100%' } : { x: '-100%' }}
          animate={s.vertical ? { y: '1000%' } : { x: '1000%' }}
          transition={{
            duration: s.duration,
            repeat: Infinity,
            ease: "linear",
            delay: s.delay
          }}
          style={{
            position: 'absolute',
            top: s.top || '0',
            left: s.left || '0',
            writingMode: s.vertical ? 'vertical-rl' : 'horizontal-tb',
            letterSpacing: '0.5em'
          }}
        >
          {s.text}
        </motion.div>
      ))}
    </div>
  );
};

const FallingBones = () => {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
      {Array.from({ length: 60 }).map((_, i) => {
        const isLeft = i % 2 === 0;
        const xPos = isLeft ? Math.random() * 25 : 75 + Math.random() * 25;
        const drift = (Math.random() - 0.5) * 5;
        return (
          <motion.div
            key={i}
            initial={{ y: -100, x: `${xPos}%`, rotate: 0, opacity: 0 }}
            animate={{ 
              y: ['-10vh', '110vh'], 
              x: [`${xPos}%`, `${xPos + drift}%`],
              rotate: [0, 360 * (Math.random() > 0.5 ? 1 : -1)],
              opacity: [0, 0.5, 0.5, 0]
            }}
            transition={{ 
              duration: 2 + Math.random() * 4, 
              repeat: Infinity, 
              ease: "linear",
              delay: Math.random() * 10
            }}
            className="absolute text-white/20"
          >
            <Bone size={12 + Math.random() * 28} />
          </motion.div>
        );
      })}
    </div>
  );
};

// --- Audio Manager ---
class SoundManager {
  ctx: AudioContext | null = null;
  enabled: boolean = true;

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }

  playLaunch() {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playExplosion() {
    if (!this.enabled || !this.ctx) return;
    
    // Create white noise for a better "blast" sound
    const bufferSize = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(20, this.ctx.currentTime + 0.5);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.5);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start();
    noise.stop(this.ctx.currentTime + 0.5);
    
    // Add a low thump
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(100, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(10, this.ctx.currentTime + 0.2);
    oscGain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    oscGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.2);
    osc.connect(oscGain);
    oscGain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  }

  playWhizz() {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    // High to low frequency sweep for "whizz" effect
    osc.frequency.setValueAtTime(1500, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(400, this.ctx.currentTime + 0.4);
    
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.04, this.ctx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.4);
  }

  playHit() {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(60, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(20, this.ctx.currentTime + 0.5);
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.5);
  }

  playReload() {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(440, this.ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  }

  playStart() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.00, 523.25].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      gain.gain.setValueAtTime(0.1, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.1 + 0.2);
      osc.connect(gain);
      gain.connect(this.ctx!.destination);
      osc.start(now + i * 0.1);
      osc.stop(now + i * 0.1 + 0.2);
    });
  }

  playSiren() {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const now = this.ctx.currentTime;
    
    // Classic rising and falling siren pitch
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.linearRampToValueAtTime(600, now + 1.5);
    osc.frequency.linearRampToValueAtTime(300, now + 3);
    osc.frequency.linearRampToValueAtTime(600, now + 4.5);
    osc.frequency.linearRampToValueAtTime(300, now + 6);
    
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.5);
    gain.gain.setValueAtTime(0.1, now + 5.5);
    gain.gain.linearRampToValueAtTime(0, now + 6);
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 6);
  }
}

const soundManager = new SoundManager();

// --- Main Component ---

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [score, setScore] = useState(0);
  const [ammo, setAmmo] = useState<number[]>([]);
  const [lang, setLang] = useState<'en' | 'zh'>('zh');
  const [isMuted, setIsMuted] = useState(false);
  const [difficulty, setDifficulty] = useState<'normal' | 'hard' | 'infinite'>('normal');
  const [winScore, setWinScore] = useState(1000);
  const [isReloading, setIsReloading] = useState(false);
  const [reloadCountdown, setReloadCountdown] = useState(0);
  const destroyedCountRef = useRef(0);
  const hasReloadedOnceRef = useRef(false);
  const reloadTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  
  // Game entities
  const missilesRef = useRef<Missile[]>([]);
  const enemiesRef = useRef<EnemyRocket[]>([]);
  const shipsRef = useRef<EnemyShip[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const batteriesRef = useRef<{ x: number; y: number; active: boolean }[]>([]);
  const citiesRef = useRef<{ x: number; y: number; active: boolean; cars: { yOffset: number; xOffset: number; speed: number; color: string }[] }[]>([]);
  const muzzleParticlesRef = useRef<{ x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }[]>([]);
  const starsRef = useRef<{ x: number; y: number; opacity: number; size: number }[]>([]);
  const terrainRef = useRef<{ x: number; y: number }[]>([]);
  const buildingRef = useRef<{ x: number; y: number; startTime: number }[]>([]);
  
  const requestRef = useRef<number>();
  const lastEnemySpawnRef = useRef<number>(0);
  const lastClickRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });

  // Initialize stars once
  useEffect(() => {
    const stars = [];
    for (let i = 0; i < 100; i++) {
      stars.push({
        x: Math.random() * 800,
        y: Math.random() * 600,
        opacity: Math.random(),
        size: Math.random() > 0.8 ? 2 : 1
      });
    }
    starsRef.current = stars;
  }, []);

  const t = {
    en: {
      title: "Jack's Homeland Defense",
      start: "Start Mission",
      score: "Score",
      ammo: "Ammo",
      win: "Victory!",
      lose: "Defeat",
      playAgain: "Play Again",
      instructions: "Click to intercept rockets. Protect the cities!",
      successMsg: "You have defended the sector!",
      failMsg: "The defense line has collapsed.",
    },
    zh: {
      title: "Jack的家园防线",
      start: "开始任务",
      score: "得分",
      ammo: "弹药",
      win: "胜利！",
      lose: "失败",
      playAgain: "再玩一次",
      instructions: "点击发射拦截导弹。保护城市！",
      successMsg: "你成功保卫了家园！",
      failMsg: "防线已全面崩溃。",
    }
  }[lang];

  const initGame = useCallback((mode?: 'normal' | 'hard' | 'infinite') => {
    const selectedMode = mode || difficulty;
    setDifficulty(selectedMode);
    
    const targetScore = selectedMode === 'infinite' ? 2000 : (selectedMode === 'hard' ? 1500 : 1000);
    setWinScore(targetScore);

    soundManager.init();
    soundManager.playStart();
    soundManager.playSiren();
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const w = canvas.width;
    const h = canvas.height;

    // 3 Batteries
    batteriesRef.current = [
      { x: w * 0.1, y: h - 20, active: true },
      { x: w * 0.5, y: h - 20, active: true },
      { x: w * 0.9, y: h - 20, active: true },
    ];

    // 6 Cities
    const neonColors = ['#00f2ff', '#ff00ff', '#7aa2f7'];
    citiesRef.current = [
      { x: w * 0.2, y: h - 15, active: true, cars: [] },
      { x: w * 0.3, y: h - 15, active: true, cars: [] },
      { x: w * 0.4, y: h - 15, active: true, cars: [] },
      { x: w * 0.6, y: h - 15, active: true, cars: [] },
      { x: w * 0.7, y: h - 15, active: true, cars: [] },
      { x: w * 0.8, y: h - 15, active: true, cars: [] },
    ].map((city, i) => ({
      ...city,
      cars: Array.from({ length: 2 }).map(() => ({
        xOffset: (Math.random() - 0.5) * 40,
        yOffset: -10 - Math.random() * 30,
        speed: (0.5 + Math.random() * 1) * (Math.random() > 0.5 ? 1 : -1),
        color: neonColors[i % neonColors.length]
      }))
    }));

    // Terrain
    const terrain = [];
    for (let x = 0; x <= w; x += 40) {
      terrain.push({ x, y: h - 10 - Math.random() * 15 });
    }
    terrainRef.current = terrain;

    missilesRef.current = [];
    enemiesRef.current = [];
    explosionsRef.current = [];
    buildingRef.current = [];
    
    const shipCount = selectedMode === 'hard' ? 4 : 3;
    shipsRef.current = Array.from({ length: shipCount }).map(() => new EnemyShip(w));
    
    destroyedCountRef.current = 0;
    hasReloadedOnceRef.current = false;
    setIsReloading(false);
    setReloadCountdown(0);
    if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    setScore(0);
    
    const baseAmmoValues = selectedMode === 'hard' ? 
      [INITIAL_AMMO.left + 10, INITIAL_AMMO.middle + 10, INITIAL_AMMO.right + 10] : 
      [INITIAL_AMMO.left, INITIAL_AMMO.middle, INITIAL_AMMO.right];
    setAmmo(baseAmmoValues);
    
    setGameState(GameState.PLAYING);
  }, [difficulty]);

  useEffect(() => {
    soundManager.enabled = !isMuted;
  }, [isMuted]);

  const handleCanvasClick = (e: React.MouseEvent | React.TouchEvent) => {
    if (gameState !== GameState.PLAYING) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    // Double click detection for city-to-battery conversion (Hard Mode only)
    const now = Date.now();
    const timeDiff = now - lastClickRef.current.time;
    const distDiff = Math.sqrt(Math.pow(x - lastClickRef.current.x, 2) + Math.pow(y - lastClickRef.current.y, 2));
    
    if (difficulty === 'hard' && timeDiff < 300 && distDiff < 20) {
      // Check if any battery is destroyed
      const hasDestroyedBattery = batteriesRef.current.some(b => !b.active);
      if (hasDestroyedBattery && score >= 250) {
        // Check if clicked on an active city
        const cityIndex = citiesRef.current.findIndex(c => c.active && Math.sqrt(Math.pow(c.x - x, 2) + Math.pow(c.y - y, 2)) < 20);
        if (cityIndex !== -1) {
          const city = citiesRef.current[cityIndex];
          city.active = false;
          buildingRef.current.push({ x: city.x, y: city.y - 5, startTime: Date.now() });
          setScore(prev => prev - 250);
          soundManager.playReload();
          return;
        }
      }
    }
    lastClickRef.current = { time: now, x, y };

    // Check if clicked on an active city (to prevent firing)
    const isOnCity = citiesRef.current.some((c, i) => {
      if (!c.active) return false;
      const height = 25 + (i % 3) * 8;
      const width = 16;
      return x >= c.x - width / 2 && x <= c.x + width / 2 && y >= c.y - height && y <= c.y;
    });

    if (isOnCity) return;

    // Find closest active battery with ammo
    let bestBattery = -1;
    let minDist = Infinity;

    batteriesRef.current.forEach((b, i) => {
      if (b.active && (difficulty === 'infinite' || ammo[i] > 0)) {
        const d = Math.abs(b.x - x);
        if (d < minDist) {
          minDist = d;
          bestBattery = i;
        }
      }
    });

    if (bestBattery !== -1) {
      const b = batteriesRef.current[bestBattery];
      missilesRef.current.push(new Missile(b.x, b.y - 20, x, y));
      soundManager.playLaunch();
      
      // Spawn muzzle effects (smoke and sparks)
      for (let i = 0; i < 8; i++) {
        const isSpark = Math.random() > 0.5;
        muzzleParticlesRef.current.push({
          x: b.x,
          y: b.y - 20,
          vx: (Math.random() - 0.5) * 4,
          vy: -Math.random() * 3 - 1,
          life: 1.0,
          color: isSpark ? '#fbbf24' : 'rgba(200, 200, 200, 0.5)',
          size: isSpark ? 2 : 4
        });
      }

      if (difficulty !== 'infinite') {
        setAmmo(prev => {
          const next = [...prev];
          next[bestBattery] -= 1;
          return next;
        });
      }
    }
  };

  const gameLoop = useCallback((time: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw Pixel Starry Sky
    starsRef.current.forEach(star => {
      ctx.fillStyle = `rgba(255, 255, 255, ${star.opacity * (0.5 + Math.sin(time / 500 + star.x) * 0.5)})`;
      ctx.fillRect(star.x, star.y, star.size, star.size);
    });

    // Draw Terrain Undulations
    ctx.beginPath();
    ctx.moveTo(0, canvas.height);
    terrainRef.current.forEach((p, i) => {
      if (i === 0) ctx.lineTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.lineTo(canvas.width, canvas.height);
    ctx.fillStyle = '#0d0d0d';
    ctx.fill();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.closePath();

    if (gameState === GameState.PLAYING) {
      // Spawn enemies (only if not reloading)
      const baseInterval = difficulty === 'hard' ? 1200 : 2000;
      const spawnInterval = baseInterval - Math.min(score, 800);
      if (!isReloading && time - lastEnemySpawnRef.current > spawnInterval) {
        const targets = [
          ...citiesRef.current.filter(c => c.active),
          ...batteriesRef.current.filter(b => b.active)
        ];
        const activeShips = shipsRef.current.filter(s => !s.isDead);
        if (targets.length > 0 && activeShips.length > 0) {
          // Fire from a random active ship
          const ship = activeShips[Math.floor(Math.random() * activeShips.length)];
          enemiesRef.current.push(new EnemyRocket(ship.x, ship.y + 10, targets));
          soundManager.playWhizz();
          lastEnemySpawnRef.current = time;
        }
      }

      // Update & Draw Ships
      shipsRef.current.forEach(ship => {
        ship.update();
        ship.draw(ctx);
      });

      // Update & Draw Missiles
      missilesRef.current.forEach((m, i) => {
        m.update();
        m.draw(ctx);
        if (m.isDead) {
          explosionsRef.current.push(new Explosion(m.x, m.y));
          missilesRef.current.splice(i, 1);
        }
      });

      // Update & Draw Explosions
      explosionsRef.current.forEach((exp, i) => {
        exp.update();
        exp.draw(ctx);
        
        // Check collision with enemies
        enemiesRef.current.forEach((en, j) => {
          if (exp.hitEntities.has(en.id)) return;
          const dx = en.x - exp.x;
          const dy = en.y - exp.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < exp.radius) {
            exp.hitEntities.add(en.id);
            en.isDestroyed = true;
            soundManager.playExplosion();
            setScore(prev => prev + 20);
            
            // Only increment and trigger reload if not already in reloading state
            if (!isReloading) {
              destroyedCountRef.current += 1;
              const threshold = hasReloadedOnceRef.current ? 25 : 10;
              
              if (destroyedCountRef.current >= threshold) {
                destroyedCountRef.current = 0;
                hasReloadedOnceRef.current = true;
                setIsReloading(true);
                setReloadCountdown(10);
                soundManager.playReload();
                
                if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
                if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);

                // Countdown interval for UI
                countdownIntervalRef.current = window.setInterval(() => {
                  setReloadCountdown(prev => Math.max(0, prev - 1));
                }, 1000);

                reloadTimerRef.current = window.setTimeout(() => {
                  setIsReloading(false);
                  setReloadCountdown(0);
                  soundManager.playSiren();
                  if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
                  // Reset spawn timer to 0 to ensure immediate attack on next frame
                  lastEnemySpawnRef.current = 0;
                }, 10000);
              }
            }
          }
        });

        // Check collision with ships
        shipsRef.current.forEach((ship, idx) => {
          const shipId = `ship-${idx}`;
          if (!ship.isDead && !exp.hitEntities.has(shipId)) {
            const dx = ship.x - exp.x;
            const dy = ship.y - exp.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            // Ship is roughly 50x24, so use a radius of 20 for collision
            if (dist < exp.radius + 20) {
              exp.hitEntities.add(shipId);
              const destroyed = ship.takeDamage();
              if (destroyed) {
                soundManager.playExplosion();
                explosionsRef.current.push(new Explosion(ship.x, ship.y));
                setScore(prev => prev + 400);
              }
            }
          }
        });

        if (exp.isDead) {
          explosionsRef.current.splice(i, 1);
        }
      });

      // Update & Draw Enemies
      enemiesRef.current.forEach((en, i) => {
        en.update();
        en.draw(ctx);

        if (en.isDestroyed) {
          explosionsRef.current.push(new Explosion(en.x, en.y));
          enemiesRef.current.splice(i, 1);
        } else if (en.isDead) {
          // Hit target
          explosionsRef.current.push(new Explosion(en.x, en.y));
          
          // Check what was hit
          citiesRef.current.forEach(c => {
            if (Math.abs(c.x - en.x) < 5 && Math.abs(c.y - en.y) < 5) {
              c.active = false;
              soundManager.playHit();
            }
          });
          batteriesRef.current.forEach(b => {
            if (Math.abs(b.x - en.x) < 5 && Math.abs(b.y - en.y) < 5) {
              b.active = false;
              soundManager.playHit();
            }
          });

          enemiesRef.current.splice(i, 1);
        }
      });

      // Draw Ground
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, canvas.height - 10, canvas.width, 10);

      // Draw Cities (Cyber Skyscraper Style)
      citiesRef.current.forEach((c, i) => {
        if (c.active) {
          const height = 25 + (i % 3) * 8; // Varied heights: 25, 33, 41
          const width = 16;
          
          // Building Body (Dark Cyber Gray)
          ctx.fillStyle = '#1a1b26'; 
          ctx.fillRect(c.x - width/2, c.y - height, width, height);
          
          // Side highlight for depth
          ctx.fillStyle = '#24283b';
          ctx.fillRect(c.x + width/4, c.y - height, width/4, height);

          // Neon Windows
          const neonColors = ['#00f2ff', '#ff00ff', '#7aa2f7']; // Cyan, Magenta, Soft Blue
          const windowColor = neonColors[i % neonColors.length];
          
          for (let row = 0; row < (height - 5) / 6; row++) {
            // Randomize window state slightly for "living" city feel
            const isLit = (Math.sin(time / 1000 + i + row) > -0.2);
            if (isLit) {
              ctx.fillStyle = windowColor;
              ctx.fillRect(c.x - 5, c.y - height + 5 + row * 6, 3, 3);
              ctx.fillRect(c.x + 2, c.y - height + 5 + row * 6, 3, 3);
            }
          }
          
          // Rooftop Details (Antennas)
          ctx.strokeStyle = '#414868';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(c.x - 3, c.y - height);
          ctx.lineTo(c.x - 3, c.y - height - 6);
          ctx.moveTo(c.x + 3, c.y - height);
          ctx.lineTo(c.x + 3, c.y - height - 10);
          ctx.stroke();
          
          // Antenna Tip Glow
          ctx.fillStyle = '#ff0000'; // Red warning light
          if (Math.sin(time / 200) > 0) {
            ctx.fillRect(c.x + 2, c.y - height - 12, 2, 2);
          }

          // Cyber Flying Cars
          c.cars.forEach(car => {
            car.xOffset += car.speed;
            // Wrap around city bounds
            if (car.xOffset > 30) car.xOffset = -30;
            if (car.xOffset < -30) car.xOffset = 30;

            const carX = c.x + car.xOffset;
            const carY = c.y + car.yOffset;

            // Draw tiny car
            ctx.fillStyle = car.color;
            ctx.fillRect(carX - 1, carY, 3, 1);
            // Glow
            ctx.shadowBlur = 4;
            ctx.shadowColor = car.color;
            ctx.fillRect(carX, carY, 1, 1);
            ctx.shadowBlur = 0;
          });
          
        } else {
          // Ruined state (Cyber Ruins)
          ctx.fillStyle = '#16161e';
          ctx.fillRect(c.x - 8, c.y - 4, 16, 4);
          ctx.fillStyle = '#0f0f14';
          ctx.fillRect(c.x - 5, c.y - 7, 4, 3);
          ctx.fillRect(c.x + 2, c.y - 6, 3, 2);
        }
      });

      // Draw Batteries
      batteriesRef.current.forEach((b, i) => {
        if (b.active) {
          // Cyber Pixel Tower (Milky White)
          ctx.fillStyle = '#f5f5f0'; // Milky White
          // Base
          ctx.fillRect(b.x - 12, b.y - 4, 24, 4);
          // Body
          ctx.fillRect(b.x - 8, b.y - 12, 16, 8);
          // Top Neck
          ctx.fillRect(b.x - 4, b.y - 16, 8, 4);
          // Head/Muzzle
          ctx.fillRect(b.x - 6, b.y - 20, 12, 4);
          
          // Accents (Darker gray for cyber look)
          ctx.fillStyle = '#a0a095';
          ctx.fillRect(b.x - 2, b.y - 10, 4, 4); // Center detail
          
          // Ammo count indicator
          const count = difficulty === 'infinite' ? '∞' : (ammo[i] || 0);
          ctx.fillStyle = '#fff';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(count.toString(), b.x, b.y + 8);
        } else {
          // Ruined Battery (Gray and Black, broken shape)
          ctx.fillStyle = '#4b5563'; // Gray
          ctx.fillRect(b.x - 10, b.y - 4, 20, 4); // Broken base
          ctx.fillRect(b.x - 6, b.y - 8, 12, 4);  // Lower body fragment
          
          ctx.fillStyle = '#111827'; // Black
          ctx.fillRect(b.x - 4, b.y - 12, 4, 4);  // Middle fragment
          ctx.fillRect(b.x + 2, b.y - 6, 3, 2);   // Small debris
          
          ctx.fillStyle = '#374151'; // Darker gray
          ctx.fillRect(b.x - 8, b.y - 6, 3, 2);   // Small debris
        }
      });

      // Draw Construction Sites
      buildingRef.current.forEach((b, i) => {
        const elapsed = Date.now() - b.startTime;
        if (elapsed >= 5000) {
          batteriesRef.current.push({ x: b.x, y: b.y, active: true });
          setAmmo(prev => [...prev, 25]);
          buildingRef.current.splice(i, 1);
          soundManager.playReload();
        } else {
          // Draw scaffolding/progress
          const progress = elapsed / 5000;
          ctx.fillStyle = '#4b5563';
          ctx.fillRect(b.x - 10, b.y - 4, 20, 4);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(b.x - 10, b.y - 6, 20 * progress, 2);
          
          ctx.fillStyle = '#fff';
          ctx.font = '8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('BUILDING...', b.x, b.y - 15);
        }
      });

      // Update & Draw Muzzle Particles
      muzzleParticlesRef.current.forEach((p, i) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.1; // Fast disappear
        
        if (p.life <= 0) {
          muzzleParticlesRef.current.splice(i, 1);
        } else {
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.life;
          ctx.fillRect(p.x, p.y, p.size, p.size);
          ctx.globalAlpha = 1.0;
        }
      });

      // Win/Loss Check
      if (score >= winScore) {
        setGameState(GameState.WON);
        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
      } else if (batteriesRef.current.every(b => !b.active)) {
        setGameState(GameState.LOST);
      }

      // Draw Reloading Text
      if (isReloading) {
        ctx.fillStyle = '#a855f7'; // Purple
        ctx.font = '18px "Press Start 2P"';
        ctx.textAlign = 'center';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#a855f7';
        
        const isAllClear = enemiesRef.current.length === 0;
        let reloadText = '';
        if (lang === 'zh') {
          reloadText = isAllClear ? `是否继续? ${reloadCountdown}s` : `敌方装填中... ${reloadCountdown}s`;
        } else {
          reloadText = isAllClear ? `CONTINUE? ${reloadCountdown}s` : `ENEMY RELOADING... ${reloadCountdown}s`;
        }
        
        ctx.fillText(reloadText, canvas.width / 2, 100);
        ctx.shadowBlur = 0;
      }
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  }, [gameState, score, ammo, difficulty, isReloading, winScore]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameLoop]);

  // Resize handler
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const parent = canvas.parentElement;
      if (!parent) return;
      
      // Maintain aspect ratio 4:3
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      
      canvas.width = 800;
      canvas.height = 600;
    };

    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="min-h-screen text-white font-sans flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Header HUD */}
      <div className="w-full max-w-4xl flex justify-between items-center mb-4 px-4 py-2 bg-[#151619]/90 border border-white/10 rounded-xl shadow-2xl backdrop-blur-md">
        <div className="flex items-center gap-4">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono">{t.score}</span>
            <span className="text-2xl font-mono font-bold text-emerald-400">{score.toString().padStart(5, '0')}</span>
          </div>
          <div className="h-8 w-[1px] bg-white/10 mx-2" />
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-widest text-white/40 font-mono">Target</span>
            <span className="text-2xl font-mono font-bold text-white/80">{winScore}</span>
          </div>
        </div>

        <h1 className="hidden md:block text-xl font-pixel text-red-600 drop-shadow-[2px_2px_0px_rgba(0,0,0,1)]">
          {t.title}
        </h1>

        <div className="flex items-center gap-4">
          {gameState === GameState.PLAYING && (
            <button 
              onClick={() => setGameState(GameState.START)}
              className="p-2 hover:bg-red-500/20 rounded-lg transition-colors flex items-center gap-2 text-xs uppercase tracking-tighter font-mono text-red-500"
            >
              <LogOut size={14} />
              {lang === 'zh' ? '退出' : 'Exit'}
            </button>
          )}
          <button 
            onClick={() => setIsMuted(m => !m)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors flex items-center gap-2 text-xs uppercase tracking-tighter font-mono text-white/60"
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            {isMuted ? 'Muted' : 'Sound'}
          </button>
          <button 
            onClick={() => setLang(l => l === 'en' ? 'zh' : 'en')}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors flex items-center gap-2 text-xs uppercase tracking-tighter font-mono text-white/60"
          >
            <Languages size={14} />
            {lang === 'en' ? '中文' : 'EN'}
          </button>
        </div>
      </div>

      {/* Game Container */}
      <div className="relative w-full max-w-4xl aspect-[4/3] bg-black checkered-bg rounded-2xl overflow-hidden border-2 border-white/5 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
        <canvas
          ref={canvasRef}
          onMouseDown={handleCanvasClick}
          onTouchStart={handleCanvasClick}
          className="w-full h-full cursor-crosshair relative z-10"
        />

        {/* Overlay Screens */}
        <AnimatePresence>
          {gameState === GameState.START && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/95 flex flex-col items-center justify-center p-8 text-center z-20"
            >
              {/* Digital Gibberish Background */}
              <DigitalBackground />
              
              {/* Decorative Background Elements */}
              <div className="absolute inset-0 overflow-hidden pointer-events-none opacity-20">
                <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-red-500/10 rounded-full blur-[100px] animate-pulse" />
              </div>

              <motion.div
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className="relative z-10 max-w-2xl w-full"
              >
                <div className="mb-8 inline-flex p-6 bg-red-600/10 rounded-3xl border-2 border-red-600/30 shadow-[0_0_30px_rgba(220,38,38,0.2)]">
                  <Shield className="text-red-500 w-16 h-16 animate-bounce" />
                </div>
                
                <h2 className="text-5xl md:text-7xl font-pixel text-red-600 mb-4 drop-shadow-[4px_4px_0px_rgba(0,0,0,1)] tracking-tighter">
                  {t.title}
                </h2>
                
                <div className="h-1 w-32 bg-red-600 mx-auto mb-8 rounded-full shadow-[0_0_10px_rgba(220,38,38,0.5)]" />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 text-left">
                  <div className="bg-white/5 p-4 rounded-2xl backdrop-blur-sm">
                    <div className="flex items-center gap-3 mb-2">
                      <Zap size={18} className="text-amber-400" />
                      <span className="font-pixel text-[10px] uppercase text-white/80">Mission</span>
                    </div>
                    <p className="text-xs font-mono text-white/50 leading-relaxed">
                      {lang === 'zh' ? '拦截敌方宇宙舰艇发射的导弹，保卫下方的赛博城市。' : 'Intercept missiles fired from enemy ships to protect the cyber cities below.'}
                    </p>
                  </div>
                  <div className="bg-white/5 p-4 rounded-2xl backdrop-blur-sm">
                    <div className="flex items-center gap-3 mb-2">
                      <Target size={18} className="text-blue-400" />
                      <span className="font-pixel text-[10px] uppercase text-white/80">Controls</span>
                    </div>
                    <p className="text-xs font-mono text-white/50 leading-relaxed">
                      {lang === 'zh' ? '点击屏幕发射拦截弹。点击位置即为爆炸中心。' : 'Click the screen to fire interceptors. The click location is the explosion center.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row items-center justify-center gap-4">
                  <button
                    onClick={() => initGame('normal')}
                    className="group relative w-full md:w-auto px-8 py-4 bg-red-600 hover:bg-red-500 text-white font-bold rounded-2xl transition-all hover:scale-105 active:scale-95 flex flex-col items-center justify-center gap-1 overflow-hidden shadow-[4px_4px_0px_rgba(0,0,0,1)]"
                  >
                    <div className="flex items-center gap-2">
                      <Zap size={20} className="group-hover:animate-pulse" />
                      <span className="uppercase tracking-tighter font-pixel text-sm">{lang === 'zh' ? '普通模式' : 'Normal Mode'}</span>
                    </div>
                    <span className="text-[8px] font-mono opacity-60 uppercase tracking-widest">3 Ships | 1000 Pts</span>
                  </button>

                  <button
                    onClick={() => initGame('hard')}
                    className="group relative w-full md:w-auto px-8 py-4 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-2xl transition-all hover:scale-105 active:scale-95 flex flex-col items-center justify-center gap-1 overflow-hidden shadow-[4px_4px_0px_rgba(0,0,0,1)]"
                  >
                    <div className="flex items-center gap-2">
                      <Zap size={20} className="group-hover:animate-pulse" />
                      <span className="uppercase tracking-tighter font-pixel text-sm">{lang === 'zh' ? '困难模式' : 'Hard Mode'}</span>
                    </div>
                    <span className="text-[8px] font-mono opacity-60 uppercase tracking-widest">4 Ships | 1500 Pts | +10 Ammo</span>
                  </button>

                  <button
                    onClick={() => initGame('infinite')}
                    className="group relative w-full md:w-auto px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-2xl transition-all hover:scale-105 active:scale-95 flex flex-col items-center justify-center gap-1 overflow-hidden shadow-[4px_4px_0px_rgba(0,0,0,1)]"
                  >
                    <div className="flex items-center gap-2">
                      <Zap size={20} className="group-hover:animate-pulse" />
                      <span className="uppercase tracking-tighter font-pixel text-sm">{lang === 'zh' ? '无限弹药' : 'Infinite Ammo'}</span>
                    </div>
                    <span className="text-[8px] font-mono opacity-60 uppercase tracking-widest">No Limit | 2000 Pts</span>
                  </button>
                  
                  <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-xl border border-white/10 font-mono text-[10px] text-white/40 uppercase tracking-widest">
                    <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                    System Online
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}

          {(gameState === GameState.WON || gameState === GameState.LOST) && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center z-20"
            >
              {gameState === GameState.LOST && <FallingBones />}
              
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 15 }}
                className="relative z-10"
              >
                <div className={`mb-6 inline-flex p-6 rounded-full border ${gameState === GameState.WON ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-red-500/10 border-red-500/20'}`}>
                  {gameState === GameState.WON ? (
                    <Trophy className="text-emerald-400 w-16 h-16" />
                  ) : (
                    <div className="relative">
                      <AlertTriangle className="text-red-400 w-12 h-12 absolute -top-8 -left-8 opacity-40 animate-pulse" />
                      <AlertTriangle className="text-red-400 w-10 h-10 absolute -top-6 -right-10 opacity-30 animate-bounce" />
                      <AlertTriangle className="text-red-400 w-8 h-8 absolute -bottom-4 -left-12 opacity-20 animate-pulse" />
                      <AlertTriangle className="text-red-400 w-16 h-16 absolute -top-4 -left-4 opacity-50 animate-pulse" />
                      <Skull className="text-white w-24 h-24 drop-shadow-[0_0_15px_rgba(255,255,255,0.5)]" />
                    </div>
                  )}
                </div>
                <h2 className={`text-4xl md:text-5xl font-pixel mb-4 drop-shadow-[4px_4px_0px_rgba(0,0,0,1)] ${gameState === GameState.WON ? 'text-emerald-400' : 'text-red-500'}`}>
                  {gameState === GameState.WON ? t.win : t.lose}
                </h2>
                <p className="text-white/60 mb-8 font-mono text-sm uppercase tracking-widest">
                  {gameState === GameState.WON ? t.successMsg : t.failMsg}
                </p>
                
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8">
                  <div className="text-[10px] uppercase tracking-widest text-white/40 mb-1 font-mono">Final Score</div>
                  <div className="text-4xl font-mono font-bold text-white">{score}</div>
                </div>

                <button
                  onClick={initGame}
                  className="group relative px-8 py-4 bg-white text-black font-bold rounded-xl transition-all hover:scale-105 active:scale-95 flex items-center gap-3 shadow-[4px_4px_0px_rgba(0,0,0,0.5)]"
                >
                  <RefreshCw size={20} className="group-hover:rotate-180 transition-transform duration-500" />
                  <span className="uppercase tracking-tighter font-pixel text-xs">{t.playAgain}</span>
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer Controls / Info */}
      <div className="w-full max-w-4xl mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#151619] border border-white/10 p-4 rounded-xl flex items-center gap-4">
          <div className="p-3 bg-blue-500/10 rounded-lg">
            <Shield size={20} className="text-blue-400" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-white/40 font-mono">Defense Status</div>
            <div className="text-sm font-medium">6 Cities Protected</div>
          </div>
        </div>
        
        <div className="bg-[#151619] border border-white/10 p-4 rounded-xl flex items-center gap-4">
          <div className="p-3 bg-amber-500/10 rounded-lg">
            <Target size={20} className="text-amber-400" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-white/40 font-mono">Weapon Systems</div>
            <div className="text-sm font-medium">3 Active Batteries</div>
          </div>
        </div>

        <div className="bg-[#151619] border border-white/10 p-4 rounded-xl flex items-center gap-4">
          <div className="p-3 bg-purple-500/10 rounded-lg">
            <Zap size={20} className="text-purple-400" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-white/40 font-mono">Sector</div>
            <div className="text-sm font-medium">Nova Sector 7G</div>
          </div>
        </div>
      </div>

      {/* Retro scanline effect */}
      <div className="pointer-events-none fixed inset-0 z-50 opacity-[0.03] bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]" />
    </div>
  );
}
