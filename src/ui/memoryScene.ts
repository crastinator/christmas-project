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
