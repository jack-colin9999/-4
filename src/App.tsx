/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Target, Zap, Trophy, AlertTriangle, RefreshCw, Languages } from 'lucide-react';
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

  constructor(width: number, height: number, targets: Point[]) {
    this.id = Math.random().toString(36).substr(2, 9);
    this.startX = Math.random() * width;
    this.startY = -10;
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
    // 1. Dark Red Trail
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.x, this.y);
    ctx.strokeStyle = '#7f1d1d'; // Dark red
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

// --- Main Component ---

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [score, setScore] = useState(0);
  const [ammo, setAmmo] = useState(INITIAL_AMMO);
  const [lang, setLang] = useState<'en' | 'zh'>('zh');
  
  // Game entities
  const missilesRef = useRef<Missile[]>([]);
  const enemiesRef = useRef<EnemyRocket[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const batteriesRef = useRef<{ x: number; y: number; active: boolean }[]>([]);
  const citiesRef = useRef<{ x: number; y: number; active: boolean }[]>([]);
  
  const requestRef = useRef<number>();
  const lastEnemySpawnRef = useRef<number>(0);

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

  const initGame = useCallback(() => {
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
    citiesRef.current = [
      { x: w * 0.2, y: h - 15, active: true },
      { x: w * 0.3, y: h - 15, active: true },
      { x: w * 0.4, y: h - 15, active: true },
      { x: w * 0.6, y: h - 15, active: true },
      { x: w * 0.7, y: h - 15, active: true },
      { x: w * 0.8, y: h - 15, active: true },
    ];

    missilesRef.current = [];
    enemiesRef.current = [];
    explosionsRef.current = [];
    setScore(0);
    setAmmo(INITIAL_AMMO);
    setGameState(GameState.PLAYING);
  }, []);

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

    // Find closest active battery with ammo
    let bestBattery = -1;
    let minDist = Infinity;

    const currentAmmo = { ...ammo };
    const batteryKeys: (keyof typeof INITIAL_AMMO)[] = ['left', 'middle', 'right'];

    batteriesRef.current.forEach((b, i) => {
      if (b.active && currentAmmo[batteryKeys[i]] > 0) {
        const d = Math.abs(b.x - x);
        if (d < minDist) {
          minDist = d;
          bestBattery = i;
        }
      }
    });

    if (bestBattery !== -1) {
      const b = batteriesRef.current[bestBattery];
      missilesRef.current.push(new Missile(b.x, b.y, x, y));
      
      const key = batteryKeys[bestBattery];
      setAmmo(prev => ({ ...prev, [key]: prev[key] - 1 }));
    }
  };

  const gameLoop = useCallback((time: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (gameState === GameState.PLAYING) {
      // Spawn enemies
      if (time - lastEnemySpawnRef.current > 2000 - Math.min(score, 800)) {
        const targets = [
          ...citiesRef.current.filter(c => c.active),
          ...batteriesRef.current.filter(b => b.active)
        ];
        if (targets.length > 0) {
          enemiesRef.current.push(new EnemyRocket(canvas.width, canvas.height, targets));
          lastEnemySpawnRef.current = time;
        }
      }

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
          const dx = en.x - exp.x;
          const dy = en.y - exp.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < exp.radius) {
            en.isDestroyed = true;
            setScore(prev => prev + 20);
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
            if (Math.abs(c.x - en.x) < 5 && Math.abs(c.y - en.y) < 5) c.active = false;
          });
          batteriesRef.current.forEach(b => {
            if (Math.abs(b.x - en.x) < 5 && Math.abs(b.y - en.y) < 5) b.active = false;
          });

          enemiesRef.current.splice(i, 1);
        }
      });

      // Draw Ground
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, canvas.height - 10, canvas.width, 10);

      // Draw Cities
      citiesRef.current.forEach(c => {
        if (c.active) {
          ctx.fillStyle = '#60a5fa';
          ctx.fillRect(c.x - 8, c.y - 12, 16, 12);
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(c.x - 4, c.y - 8, 3, 3);
          ctx.fillRect(c.x + 1, c.y - 8, 3, 3);
        } else {
          ctx.fillStyle = '#333';
          ctx.fillRect(c.x - 8, c.y - 4, 16, 4);
        }
      });

      // Draw Batteries
      batteriesRef.current.forEach((b, i) => {
        if (b.active) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(b.x - 10, b.y);
          ctx.lineTo(b.x + 10, b.y);
          ctx.lineTo(b.x, b.y - 15);
          ctx.fill();
          ctx.closePath();
          
          // Ammo count indicator
          const batteryKeys: (keyof typeof INITIAL_AMMO)[] = ['left', 'middle', 'right'];
          const count = ammo[batteryKeys[i]];
          ctx.fillStyle = '#fff';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(count.toString(), b.x, b.y + 8);
        }
      });

      // Win/Loss Check
      if (score >= WIN_SCORE) {
        setGameState(GameState.WON);
        confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
      } else if (batteriesRef.current.every(b => !b.active)) {
        setGameState(GameState.LOST);
      }
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  }, [gameState, score, ammo]);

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
            <span className="text-2xl font-mono font-bold text-white/80">{WIN_SCORE}</span>
          </div>
        </div>

        <h1 className="hidden md:block text-xl font-pixel text-red-600 drop-shadow-[2px_2px_0px_rgba(0,0,0,1)]">
          {t.title}
        </h1>

        <div className="flex items-center gap-4">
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
              className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center z-20"
            >
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
              >
                <div className="mb-6 inline-flex p-4 bg-red-500/10 rounded-full border border-red-500/20">
                  <Shield className="text-red-500 w-12 h-12" />
                </div>
                <h2 className="text-3xl md:text-4xl font-pixel text-red-600 mb-6 drop-shadow-[3px_3px_0px_rgba(0,0,0,1)]">{t.title}</h2>
                <p className="text-white/60 mb-8 max-w-md font-mono text-sm uppercase tracking-wide">
                  {t.instructions}
                </p>
                <button
                  onClick={initGame}
                  className="group relative px-8 py-4 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-all hover:scale-105 active:scale-95 flex items-center gap-3 overflow-hidden shadow-[4px_4px_0px_rgba(0,0,0,1)]"
                >
                  <Zap size={20} className="group-hover:animate-pulse" />
                  <span className="uppercase tracking-tighter font-pixel text-xs">{t.start}</span>
                </button>
              </motion.div>
            </motion.div>
          )}

          {(gameState === GameState.WON || gameState === GameState.LOST) && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center z-20"
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', damping: 15 }}
              >
                <div className={`mb-6 inline-flex p-6 rounded-full border ${gameState === GameState.WON ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-red-500/10 border-red-500/20'}`}>
                  {gameState === GameState.WON ? (
                    <Trophy className="text-emerald-400 w-16 h-16" />
                  ) : (
                    <AlertTriangle className="text-red-400 w-16 h-16" />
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
