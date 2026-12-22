import * as THREE from 'three';
import { createRng } from '../core/rng';

/** The map's size on the desk, metres: its canvas has the same shape. */
export const MAP_SIZE = { w: 0.74, d: 0.56 } as const;
const W = 1184;
const H = 896;

type Pt = readonly [number, number];

/** The sleigh's yearly round from village to village, in canvas units; it turns back in the north. */
const VILLAGES: readonly Pt[] = [
  [205, 745],
  [450, 670],
  [310, 520],
  [135, 400],
  [575, 520],
  [800, 580],
  [1040, 440],
  [905, 705],
  [655, 760],
];
const ROADS_OUT: readonly (readonly Pt[])[] = [
  [
    [42, 810],
    [205, 745],
  ],
  [
    [905, 705],
    [1000, 800],
    [1142, 815],
  ],
  [
    [1040, 440],
    [1142, 380],
  ],
  [
    [655, 760],
    [640, 854],
  ],
];
/** Where the fingers stop: north of the last village, where nothing is drawn. */
const EMPTY: Pt = [600, 270];
/** What the hand follows over the map (canvas units), ending in the empty north. */
const ROUTE: readonly Pt[] = [[655, 760], [450, 670], [575, 520], EMPTY];

const INK = '#4a3019';
const SOFT = 'rgba(74, 48, 25, 0.55)';

/**
 * Santa's map fifty years ago: roads, villages, firs, lakes and ice bridges to its very edges,
 * and in the north simply nothing (docs/ISTORIJA.md "50 metų paslaptis").
 */
export function santaMap(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (g) paint(g);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const sheet = new THREE.PlaneGeometry(MAP_SIZE.w, MAP_SIZE.d, 12, 8).rotateX(-Math.PI / 2);
  // Long rolled up: its ends still curl a little.
  const pos = sheet.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, 0.022 * Math.abs((pos.getX(i) * 2) / MAP_SIZE.w) ** 5);
  }
  sheet.computeVertexNormals();
  return new THREE.Mesh(
    sheet,
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.95, side: THREE.DoubleSide }),
  );
}

/** A point of the hand's way over the map (`k` 0..1), from the map's centre, x east and z south. */
export function mapRoute(k: number, out: THREE.Vector3): THREE.Vector3 {
  const at = THREE.MathUtils.clamp(k, 0, 1);
  curve.getPoint(at, out);
  return out;
}

const curve = new THREE.CatmullRomCurve3(
  ROUTE.map(
    ([x, y]) => new THREE.Vector3((x / W - 0.5) * MAP_SIZE.w, 0, (y / H - 0.5) * MAP_SIZE.d),
  ),
);

function paint(g: CanvasRenderingContext2D): void {
  const rng = createRng(0x50).fork('santa-map');
  g.fillStyle = '#d9ba83';
  g.fillRect(0, 0, W, H);
  // Age: darker towards the edges, and the folds.
  const age = g.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.62);
  age.addColorStop(0, 'rgba(110, 70, 30, 0)');
  age.addColorStop(1, 'rgba(110, 70, 30, 0.42)');
  g.fillStyle = age;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(96, 62, 28, 0.22)';
  g.lineWidth = 3;
  for (const x of [W / 3, (2 * W) / 3]) line(g, [x, 0], [x, H]);
  line(g, [0, H / 2], [W, H / 2]);

  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.strokeRect(26, 26, W - 52, H - 52);
  g.lineWidth = 2.5;
  g.strokeRect(42, 42, W - 84, H - 84);

  // The lakes in the west, the abyss with its rope bridges in the east.
  for (const [x, y, rx, ry] of [
    [150, 585, 78, 40],
    [290, 610, 46, 24],
  ] as const) {
    g.fillStyle = 'rgba(74, 48, 25, 0.16)';
    g.lineWidth = 4;
    g.beginPath();
    g.ellipse(x, y, rx, ry, -0.12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 2;
    for (const dy of [-0.3, 0.1, 0.45])
      line(g, [x - rx * 0.5, y + ry * dy], [x + rx * 0.4, y + ry * dy]);
  }
  for (const y of [150, 205, 260]) {
    const x = 1062 + (y - 150) * 0.1;
    g.lineWidth = 5;
    line(g, [x - 62, y], [x + 62, y - 14]);
    g.lineWidth = 2.5;
    for (let k = -2; k <= 2; k++)
      line(g, [x + k * 24, y - 13 - k * 3], [x + k * 24, y + 9 - k * 3]);
  }

  // Roads, and over them the dashed line of the sleigh.
  g.lineCap = 'round';
  g.lineJoin = 'round';
  road(g, VILLAGES, true);
  // On to the map's edges, except northwards.
  for (const way of ROADS_OUT) road(g, way, false);

  for (const [x, y] of VILLAGES) village(g, x, y);
  const firs: Pt[] = [];
  for (let i = 0; i < 900 && firs.length < 86; i++) {
    const x = rng.range(75, W - 75);
    const y = rng.range(95, H - 65);
    if (!free(x, y, firs)) continue;
    fir(g, x, y, rng.range(0.8, 1.2));
    firs.push([x, y]);
  }
  compass(g, 1062, 770);
}

/** Room for a fir: clear of what is drawn already, and of the empty north. */
function free(x: number, y: number, firs: readonly Pt[]): boolean {
  // The empty north: an oval nobody has drawn in.
  if (Math.hypot((x - EMPTY[0]) / 400, (y - 160) / 270) < 1) return false;
  if (Math.hypot(x - 1062, y - 770) < 105) return false;
  if (x > 960 && y < 300) return false;
  if (Math.hypot((x - 200) / 170, (y - 595) / 66) < 1) return false;
  for (const [vx, vy] of VILLAGES) if (Math.hypot(x - vx, y - vy) < 74) return false;
  for (let i = 0; i < VILLAGES.length; i++) {
    const a = VILLAGES[i];
    const b = VILLAGES[(i + 1) % VILLAGES.length];
    if (a && b && toSegment(x, y, a, b) < 34) return false;
  }
  return firs.every(([tx, ty]) => Math.hypot((x - tx) * 1.2, y - ty) > 46);
}

function toSegment(x: number, y: number, a: Pt, b: Pt): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const k = THREE.MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k);
}

function line(g: CanvasRenderingContext2D, a: Pt, b: Pt): void {
  g.beginPath();
  g.moveTo(...a);
  g.lineTo(...b);
  g.stroke();
}

function road(g: CanvasRenderingContext2D, way: readonly Pt[], closed: boolean): void {
  g.beginPath();
  way.forEach(([x, y], i) => {
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  if (closed) g.closePath();
  g.strokeStyle = 'rgba(120, 78, 38, 0.45)';
  g.lineWidth = 15;
  g.stroke();
  g.setLineDash([20, 14]);
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.stroke();
  g.setLineDash([]);
}

/** Three little houses, one of them a church. */
function village(g: CanvasRenderingContext2D, x: number, y: number): void {
  for (const [dx, dy, s] of [
    [-25, 4, 1],
    [23, 8, 1.05],
    [0, -14, 1.15],
  ] as const) {
    const [w, h] = [17 * s, 19 * s];
    const [cx, cy] = [x + dx, y + dy];
    g.fillStyle = '#ead2a0';
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.rect(cx - w, cy - h * 0.2, w * 2, h);
    g.fill();
    g.stroke();
    g.fillStyle = '#7a4a26';
    g.beginPath();
    g.moveTo(cx - w * 1.3, cy - h * 0.2);
    g.lineTo(cx, cy - h * 1.25);
    g.lineTo(cx + w * 1.3, cy - h * 0.2);
    g.closePath();
    g.fill();
    g.stroke();
  }
}

function fir(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.strokeStyle = SOFT;
  g.fillStyle = 'rgba(74, 48, 25, 0.5)';
  g.lineWidth = 4;
  line(g, [x, y], [x, y + 10 * s]);
  for (const [top, wide, low] of [
    [-34, 11, -14],
    [-22, 15, 2],
  ] as const) {
    g.beginPath();
    g.moveTo(x, y + top * s);
    g.lineTo(x + wide * s, y + low * s);
    g.lineTo(x - wide * s, y + low * s);
    g.closePath();
    g.fill();
  }
}

/** The rose's long point shows the north, where the hand goes. */
function compass(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(x, y, 34, 0, Math.PI * 2);
  g.stroke();
  for (const [angle, length] of [
    [0, 74],
    [Math.PI / 2, 46],
    [Math.PI, 46],
    [-Math.PI / 2, 46],
  ] as const) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, -length);
      g.lineTo(side * 10, -10);
      g.lineTo(0, 0);
      g.closePath();
      g.fillStyle = side < 0 ? INK : '#ead2a0';
      g.fill();
      g.stroke();
    }
    g.restore();
  }
}
