import { createRng } from '../core/rng';
import { t, type StringKey } from '../i18n';
import { el } from './dom';

export interface MemoryDef {
  title: StringKey;
  lines: readonly StringKey[];
  draw(g: CanvasRenderingContext2D, w: number, h: number): void;
}

/**
 * The memory scene after a globe (docs/ISTORIJA.md K4): an illustration and a few lines of the
 * secret from 50 years ago. Placeholder art is painted on a canvas; real scenes can replace it.
 */
export class MemoryScene {
  private readonly root = el('div', 'memory');
  private readonly canvas = document.createElement('canvas');
  private readonly title = el('h2');
  private readonly text = el('div', 'memory-text');
  private readonly button = document.createElement('button');
  private onClose: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    const card = el('div', 'memory-card');
    this.canvas.className = 'memory-art';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.button.type = 'button';
    this.button.className = 'memory-continue';
    this.button.textContent = t('memory.continue');
    this.button.addEventListener('click', () => {
      this.close();
    });
    card.append(this.canvas, this.title, this.text, this.button);
    this.root.append(card);
    parent.append(this.root);
    this.root.setAttribute('aria-labelledby', 'memory-title');
    this.title.id = 'memory-title';
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(def: MemoryDef, onClose: () => void): void {
    this.onClose = onClose;
    this.title.textContent = t(def.title);
    this.text.replaceChildren(
      ...def.lines.map((key) => {
        const p = el('p');
        p.textContent = t(key);
        return p;
      }),
    );
    this.canvas.width = 640;
    this.canvas.height = 360;
    const g = this.canvas.getContext('2d');
    if (g) def.draw(g, 640, 360);
    this.root.hidden = false;
    this.button.focus();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    const done = this.onClose;
    this.onClose = null;
    done?.();
  }
}

/** Globe 1, the forest: a small green child on a nameless icy mountain looks at a far star. */
export const MEMORY_FOREST: MemoryDef = {
  title: 'memory.forest.title',
  lines: ['memory.forest.line1', 'memory.forest.line2', 'memory.forest.line3'],
  draw(g, w, h) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0d1430');
    sky.addColorStop(1, '#2b3a66');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const rng = createRng(0x50).fork('memory-forest');
    g.fillStyle = '#dfe8ff';
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = rng.range(0.3, 0.9);
      g.fillRect(rng.range(0, w), rng.range(0, h * 0.6), 1.5, 1.5);
    }
    g.globalAlpha = 1;
    // The Guiding Star, far to the right, with its light falling elsewhere.
    const sx = w * 0.8;
    const sy = h * 0.2;
    const glow = g.createRadialGradient(sx, sy, 0, sx, sy, 70);
    glow.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
    glow.addColorStop(1, 'rgba(255, 244, 214, 0)');
    g.fillStyle = glow;
    g.fillRect(sx - 70, sy - 70, 140, 140);
    star(g, sx, sy, 14, 6, '#fff4d6');
    g.fillStyle = 'rgba(255, 244, 214, 0.12)';
    g.beginPath();
    g.moveTo(sx - 4, sy);
    g.lineTo(w * 0.98, h);
    g.lineTo(w * 0.62, h);
    g.closePath();
    g.fill();
    // The icy mountain on the left, in the dark.
    g.fillStyle = '#3c4a6b';
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, h * 0.45);
    g.lineTo(w * 0.22, h * 0.28);
    g.lineTo(w * 0.36, h * 0.5);
    g.lineTo(w * 0.52, h);
    g.closePath();
    g.fill();
    g.fillStyle = '#5a6a8f';
    g.beginPath();
    g.moveTo(w * 0.15, h * 0.33);
    g.lineTo(w * 0.22, h * 0.28);
    g.lineTo(w * 0.29, h * 0.38);
    g.lineTo(w * 0.22, h * 0.36);
    g.closePath();
    g.fill();
    // The small green child, sitting on a ledge, looking at the star.
    const cx = w * 0.3;
    const cy = h * 0.47;
    g.fillStyle = '#4a6a24';
    g.beginPath();
    g.ellipse(cx, cy, 9, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(cx + 3, cy - 16, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9e1c8';
    g.fillRect(cx + 6, cy - 18, 2, 2);
    // Snowy foreground and a few firs.
    g.fillStyle = '#c9d6ea';
    g.beginPath();
    g.moveTo(0, h);
    g.quadraticCurveTo(w * 0.5, h * 0.78, w, h * 0.88);
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = '#1f3d36';
    for (const [x, s] of [
      [0.58, 1],
      [0.64, 0.7],
      [0.9, 1.2],
    ] as const) {
      g.beginPath();
      g.moveTo(w * x, h * 0.86 - 60 * s);
      g.lineTo(w * x - 18 * s, h * 0.9);
      g.lineTo(w * x + 18 * s, h * 0.9);
      g.closePath();
      g.fill();
    }
  },
};

/**
 * Globe 2, the lakes: the small green child on the frozen shore lets a letter go, and the wind
 * carries it away over the ice towards the far star.
 */
export const MEMORY_LAKES: MemoryDef = {
  title: 'memory.lakes.title',
  lines: ['memory.lakes.line1', 'memory.lakes.line2', 'memory.lakes.line3'],
  draw(g, w, h) {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.7);
    sky.addColorStop(0, '#0b1230');
    sky.addColorStop(1, '#27406b');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const rng = createRng(0x51).fork('memory-lakes');
    g.fillStyle = '#dfe8ff';
    for (let i = 0; i < 80; i++) {
      g.globalAlpha = rng.range(0.3, 0.9);
      g.fillRect(rng.range(0, w), rng.range(0, h * 0.5), 1.5, 1.5);
    }
    // A faint aurora over the lakes.
    for (const [y, c] of [
      [0.2, 'rgba(93, 255, 176, 0.18)'],
      [0.28, 'rgba(143, 123, 255, 0.14)'],
    ] as const) {
      g.strokeStyle = c;
      g.lineWidth = 26;
      g.beginPath();
      g.moveTo(-20, h * y);
      g.bezierCurveTo(w * 0.3, h * (y - 0.12), w * 0.6, h * (y + 0.1), w + 20, h * (y - 0.05));
      g.stroke();
    }
    g.globalAlpha = 1;
    star(g, w * 0.84, h * 0.14, 10, 4, '#fff4d6');
    // Far hills and the frozen lake.
    g.fillStyle = '#34446a';
    g.beginPath();
    g.moveTo(0, h * 0.58);
    g.quadraticCurveTo(w * 0.25, h * 0.46, w * 0.5, h * 0.56);
    g.quadraticCurveTo(w * 0.75, h * 0.48, w, h * 0.56);
    g.lineTo(w, h * 0.62);
    g.lineTo(0, h * 0.62);
    g.closePath();
    g.fill();
    const ice = g.createLinearGradient(0, h * 0.6, 0, h);
    ice.addColorStop(0, '#8fb3d9');
    ice.addColorStop(1, '#bcd8ee');
    g.fillStyle = ice;
    g.fillRect(0, h * 0.6, w, h * 0.4);
    g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const y = h * (0.66 + i * 0.05);
      g.beginPath();
      g.moveTo(rng.range(0, w * 0.5), y);
      g.lineTo(rng.range(w * 0.5, w), y + rng.range(-3, 3));
      g.stroke();
    }
    // The shore in front, with the child standing on it.
    g.fillStyle = '#dbe5f3';
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, h * 0.74);
    g.quadraticCurveTo(w * 0.22, h * 0.7, w * 0.4, h * 0.82);
    g.quadraticCurveTo(w * 0.45, h * 0.92, w * 0.42, h);
    g.closePath();
    g.fill();
    const cx = w * 0.24;
    const cy = h * 0.72;
    g.fillStyle = '#4a6a24';
    g.beginPath();
    g.ellipse(cx, cy, 9, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(cx + 2, cy - 17, 7, 0, Math.PI * 2);
    g.fill();
    // An arm raised: the letter has just left the hand.
    g.strokeStyle = '#4a6a24';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx + 6, cy - 6);
    g.lineTo(cx + 16, cy - 20);
    g.stroke();
    // The letter on the wind, its path dotted over the ice towards the star.
    g.fillStyle = 'rgba(255, 244, 214, 0.55)';
    for (let i = 0; i < 9; i++) {
      const k = i / 9;
      g.beginPath();
      g.arc(
        cx + 24 + k * w * 0.36,
        cy - 28 - Math.sin(k * Math.PI) * h * 0.14 - k * h * 0.08,
        1.6,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    const lx = cx + 24 + w * 0.38;
    const ly = cy - 30 - h * 0.1;
    g.save();
    g.translate(lx, ly);
    g.rotate(-0.35);
    g.fillStyle = '#f1e6c8';
    g.fillRect(-11, -8, 22, 16);
    g.strokeStyle = '#3a4a78';
    g.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-8, -4 + i * 4);
      g.lineTo(6 - i * 3, -4 + i * 4);
      g.stroke();
    }
    g.fillStyle = '#c8323c';
    g.beginPath();
    g.arc(0, 5, 2.5, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // A pair of firs on the shore.
    g.fillStyle = '#1f3d36';
    for (const [x, s] of [
      [0.06, 1.1],
      [0.13, 0.8],
    ] as const) {
      g.beginPath();
      g.moveTo(w * x, h * 0.74 - 56 * s);
      g.lineTo(w * x - 16 * s, h * 0.78);
      g.lineTo(w * x + 16 * s, h * 0.78);
      g.closePath();
      g.fill();
    }
  },
};

export const MEMORY_BRIDGES: MemoryDef = {
  title: 'memory.bridges.title',
  lines: ['memory.bridges.line1', 'memory.bridges.line2', 'memory.bridges.line3'],
  draw(g, w, h) {
    g.save();
    g.scale(w / 640, h / 360);
    const wall = g.createLinearGradient(0, 0, 640, 360);
    wall.addColorStop(0, '#241c33');
    wall.addColorStop(1, '#593844');
    g.fillStyle = wall;
    g.fillRect(0, 0, 640, 360);
    g.fillStyle = '#795661';
    g.fillRect(35, 29, 182, 191);
    g.fillStyle = '#12243f';
    g.fillRect(43, 36, 166, 177);
    const rng = createRng(0xb412).fork('memory-bridges');
    g.fillStyle = '#bad2eb';
    for (let i = 0; i < 35; i++) g.fillRect(rng.range(46, 205), rng.range(40, 207), 2, 2);
    star(g, 84, 66, 10, 4, '#e6ecf9');
    g.fillStyle = '#344968';
    g.beginPath();
    g.moveTo(43, 200);
    g.lineTo(129, 128);
    g.lineTo(209, 195);
    g.lineTo(209, 213);
    g.lineTo(43, 213);
    g.fill();
    g.fillStyle = '#795661';
    g.fillRect(122, 34, 7, 182);
    g.fillRect(42, 114, 166, 6);
    const glow = g.createRadialGradient(459, 153, 10, 459, 153, 205);
    glow.addColorStop(0, 'rgba(255, 207, 135, 0.47)');
    glow.addColorStop(1, 'rgba(255, 207, 135, 0)');
    g.fillStyle = glow;
    g.fillRect(240, 0, 400, 350);

    // Santa behind the desk, bent over the letter.
    g.fillStyle = '#922f44';
    g.beginPath();
    g.ellipse(314, 234, 91, 83, -0.15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e6bca3';
    g.beginPath();
    g.ellipse(343, 141, 40, 37, 0.13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#bd4354';
    g.beginPath();
    g.moveTo(302, 130);
    g.quadraticCurveTo(270, 69, 323, 68);
    g.quadraticCurveTo(359, 69, 383, 122);
    g.fill();
    g.strokeStyle = '#f3e5d7';
    g.lineWidth = 13;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(306, 128);
    g.quadraticCurveTo(340, 107, 380, 125);
    g.stroke();
    g.beginPath();
    g.moveTo(314, 150);
    g.quadraticCurveTo(325, 175, 375, 159);
    g.quadraticCurveTo(377, 205, 343, 206);
    g.quadraticCurveTo(306, 184, 314, 150);
    g.fill();
    g.strokeStyle = '#502d3d';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(350, 142);
    g.lineTo(360, 146);
    g.moveTo(369, 140);
    g.lineTo(376, 144);
    g.stroke();

    g.fillStyle = '#53353d';
    g.fillRect(120, 262, 460, 98);
    g.fillStyle = '#804c40';
    g.beginPath();
    g.moveTo(88, 265);
    g.lineTo(184, 206);
    g.lineTo(543, 206);
    g.lineTo(611, 265);
    g.fill();
    g.fillStyle = '#b67c5b';
    g.fillRect(86, 260, 527, 14);
    // Map, with rivers and settlements but no mountain marked.
    g.save();
    g.translate(474, 230);
    g.rotate(-0.09);
    g.fillStyle = '#ddc190';
    g.fillRect(-57, -22, 111, 42);
    g.strokeStyle = '#6e8d95';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-44, 13);
    g.bezierCurveTo(-15, -21, 21, 20, 33, -18);
    g.stroke();
    g.fillStyle = '#9b5b4b';
    for (const [x, y] of [
      [-38, -9],
      [-23, 8],
      [2, -11],
      [37, 4],
    ] as const)
      g.fillRect(x, y, 4, 4);
    g.restore();
    g.strokeStyle = '#ab3e4d';
    g.lineWidth = 21;
    g.beginPath();
    g.moveTo(278, 209);
    g.quadraticCurveTo(290, 242, 354, 225);
    g.stroke();
    g.save();
    g.translate(375, 210);
    g.rotate(0.24);
    g.fillStyle = '#f9e4b7';
    g.fillRect(-20, -25, 45, 50);
    g.fillStyle = '#736276';
    for (let i = 0; i < 4; i++) g.fillRect(-13, -16 + i * 7, 26 - (i % 2) * 5, 1.7);
    g.restore();
    g.fillStyle = '#deb69e';
    g.beginPath();
    g.ellipse(354, 228, 11, 7, -0.35, 0, Math.PI * 2);
    g.fill();
    // A slip of paper in the dark seam of the drawer hints at what happens next.
    g.fillStyle = '#302235';
    g.fillRect(338, 287, 180, 52);
    g.fillStyle = '#b08b70';
    g.fillRect(349, 299, 158, 36);
    g.fillStyle = '#e5c592';
    g.fillRect(367, 294, 21, 5);
    g.fillStyle = '#51333b';
    g.fillRect(414, 309, 28, 8);
    g.restore();
  },
};

function star(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r1: number,
  r2: number,
  c: string,
): void {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? r1 : r2;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}
