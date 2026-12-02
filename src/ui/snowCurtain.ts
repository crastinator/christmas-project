import { createRng } from '../core/rng';

interface Flake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  /** Flakes appear in this order as the curtain thickens, 0..1. */
  threshold: number;
}

/**
 * Full-screen snowfall that thickens until it covers the screen, hiding the switch from the room
 * into a globe (docs/ISTORIJA.md "Įskridimas"). Driven by the render loop; no timers of its own.
 */
export class SnowCurtain {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly flakes: Flake[] = [];
  private amount = 0;
  private time = 0;

  constructor(parent: HTMLElement) {
    this.canvas.className = 'snow-curtain';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    parent.append(this.canvas);
    const rng = createRng(0x5e0c).fork('snow-curtain');
    for (let i = 0; i < 520; i++) {
      this.flakes.push({
        x: rng.next(),
        y: rng.next(),
        r: rng.range(1.5, 7),
        speed: rng.range(0.12, 0.45),
        drift: rng.range(0, Math.PI * 2),
        threshold: rng.next(),
      });
    }
  }

  /** 0 = clear, 1 = screen fully covered by snow. */
  set(amount: number): void {
    this.amount = Math.min(1, Math.max(0, amount));
  }

  get value(): number {
    return this.amount;
  }

  update(frameDt: number): void {
    this.time += frameDt;
    const ctx = this.ctx;
    const visible = this.amount > 0.001;
    this.canvas.hidden = !visible;
    if (!ctx || !visible) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    const a = this.amount;
    // A white veil only in the last stretch, so the flakes read first.
    const veil = Math.max(0, (a - 0.55) / 0.45) ** 1.5;
    ctx.fillStyle = `rgba(244, 247, 251, ${veil.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f4f7fb';
    const scale = 1 + a * 2.2;
    for (const f of this.flakes) {
      if (f.threshold > a * 1.15) continue;
      const y = ((f.y + this.time * f.speed) % 1.1) - 0.05;
      const x = f.x + Math.sin(this.time * 1.3 + f.drift) * 0.015;
      ctx.globalAlpha = Math.min(1, (a * 1.15 - f.threshold) * 4) * 0.9;
      ctx.beginPath();
      ctx.arc(x * w, y * h, f.r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
