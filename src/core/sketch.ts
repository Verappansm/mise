// Stand-in sketches built from strokes, in a 1000-unit-wide space.
// Used for seed boards, the stand-in figure palette and framing guides.
import { uid } from './model';
import type { Layer, Point, Stroke } from './types';

export const INK = '#1C1A17';
export const MOVE_RED = '#C0283A';
export const MOVE_BLUE = '#3B6EA8';

const P = (x: number, y: number, p = 0.5): Point => ({ x, y, p });

function s(kind: Stroke['kind'], points: Point[], o: Partial<Stroke> = {}): Stroke {
  return { id: uid('st'), kind, layer: 'line', color: INK, width: 3, opacity: 1, points, ...o };
}
export const line = (x1: number, y1: number, x2: number, y2: number, o: Partial<Stroke> = {}) => s('line', [P(x1, y1), P(x2, y2)], o);
export const rect = (x: number, y: number, w: number, h: number, o: Partial<Stroke> = {}) => s('rect', [P(x, y), P(x + w, y + h)], o);
export const ellipse = (cx: number, cy: number, rx: number, ry: number, o: Partial<Stroke> = {}) => s('ellipse', [P(cx - rx, cy - ry), P(cx + rx, cy + ry)], o);
export const path = (pts: [number, number][], o: Partial<Stroke> = {}) => s('free', pts.map(([x, y]) => P(x, y)), o);
export const arrow = (pts: [number, number][], color = MOVE_RED) => s('arrow', pts.map(([x, y]) => P(x, y)), { color, layer: 'camera', width: 3 });

function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 24): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

/** Head-and-shoulders stand-in. */
export function bust(cx: number, base: number, scale = 1, layer: Layer = 'figures'): Stroke[] {
  const r = 48 * scale;
  const headY = base - 210 * scale;
  return [
    ellipse(cx, headY, r, r * 1.1, { layer }),
    path([[cx - r, headY - 10 * scale], [cx - r * 0.3, headY - r * 0.75], [cx + r, headY - 14 * scale]], { layer, width: 2 }),
    { ...path(arc(cx, base, 140 * scale, 150 * scale, Math.PI, Math.PI * 2), { layer }), hatch: true },
  ];
}

/** Standing figure stand-in. */
export function figure(cx: number, feet: number, h = 120, layer: Layer = 'figures'): Stroke[] {
  const head = h * 0.13;
  return [
    ellipse(cx, feet - h + head, head, head, { layer, width: 2.5 }),
    path([[cx - head * 0.9, feet - h + head * 2.2], [cx - head * 1.1, feet], [cx - head * 0.2, feet], [cx, feet - h * 0.35], [cx + head * 0.2, feet], [cx + head * 1.1, feet], [cx + head * 0.9, feet - h + head * 2.2], [cx - head * 0.9, feet - h + head * 2.2]], { layer, width: 2.5 }),
  ];
}

function waves(y: number, x0: number, x1: number, n = 4): Stroke[] {
  const out: Stroke[] = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.3)) / n + (i % 2) * 40;
    out.push(path([[x, y + i * 18], [x + 50, y + i * 18 - 4], [x + 110, y + i * 18 + 2]], { width: 2, layer: 'tone' }));
  }
  return out;
}

function ferry(x: number, y: number, w = 300): Stroke[] {
  const h = w * 0.18;
  const out = [
    path([[x, y], [x + w, y], [x + w * 0.94, y + h], [x + w * 0.05, y + h], [x, y]]),
    rect(x + w * 0.1, y - h * 0.9, w * 0.8, h * 0.9),
    rect(x + w * 0.35, y - h * 1.6, w * 0.3, h * 0.7),
  ];
  for (let i = 0; i < 6; i++) out.push(rect(x + w * 0.14 + i * w * 0.12, y - h * 0.65, w * 0.07, h * 0.4, { width: 2 }));
  return out;
}

function lamp(x: number, base: number, h = 230): Stroke[] {
  return [
    line(x, base, x, base - h),
    path([[x, base - h], [x + 40, base - h]]),
    path([[x + 22, base - h + 4], [x + 50, base - h + 4], [x + 36, base - h + 16], [x + 22, base - h + 4]]),
    ellipse(x + 36, base - h + 10, 48, 48, { width: 1.5, opacity: 0.7 }),
    path([[x + 40, base - h + 20], [x + 110, base]], { width: 1.5, opacity: 0.7 }),
  ];
}

type Preset = (h: number) => Stroke[];

export const PRESETS: Record<string, Preset> = {
  'ferry-wide': (h) => [
    line(0, h * 0.22, 1000, h * 0.22), line(0, h * 0.3, 1000, h * 0.3),
    line(100, h * 0.3, 100, h * 0.55), line(380, h * 0.3, 380, h * 0.55),
    ...ferry(80, h * 0.7, 340),
    rect(620, h * 0.66, 380, h * 0.08),
    ...figure(790, h * 0.66, 110),
    ...lamp(860, h * 0.66, 200),
    ...waves(h * 0.82, 50, 900),
  ],
  'bust-mcu': (h) => [
    ellipse(140, h * 0.35, 40, 40, { width: 1.5 }), ellipse(250, h * 0.28, 60, 60, { width: 1.5 }), ellipse(380, h * 0.22, 22, 22, { width: 1.5 }),
    line(0, h * 0.75, 1000, h * 0.72),
    ...bust(620, h * 1.02, 1.25),
  ],
  'cu-glass': (h) => [
    rect(30, 30, 940, h - 60, { width: 5 }),
    { ...rect(40, 40, 440, h - 80, { width: 1 }), hatch: true, layer: 'tone' },
    line(480, 30, 480, h - 30, { width: 4 }),
    ...bust(700, h * 1.05, 1.3),
    path(arc(700, h + 10, 110, 110, Math.PI, Math.PI * 2), { width: 4 }),
  ],
  'ots-jetty': (h) => [
    { ...path(arc(200, h * 1.05, 220, h * 0.72, Math.PI, Math.PI * 2)), hatch: true },
    rect(420, h * 0.6, 580, h * 0.1),
    ...figure(650, h * 0.6, 100),
    ...lamp(700, h * 0.6, 200),
    ...waves(h * 0.8, 460, 960, 3),
  ],
  'insert-throttle': (h) => [
    { ...rect(120, h * 0.55, 650, h * 0.38, { width: 2 }), hatch: true, layer: 'tone' },
    line(500, h * 0.82, 640, h * 0.3, { width: 7 }),
    ellipse(660, h * 0.24, 70, 38),
    path([[620, h * 0.22], [690, h * 0.2]], { width: 2 }), path([[620, h * 0.27], [690, h * 0.26]], { width: 2 }),
    path([[750, h * 0.12], [800, h * 0.22], [790, h * 0.34]], { color: MOVE_RED, layer: 'camera', width: 4 }),
    line(800, h * 0.4, 1000, h * 0.46, { width: 2 }),
  ],
  'jetty-pan': (h) => [
    line(0, h * 0.55, 1000, h * 0.55),
    ...[60, 200, 340, 480].map((x) => ellipse(x, h * 0.55, 14, 14, { width: 2 })),
    ...figure(260, h * 0.55, 110), ...lamp(300, h * 0.55, 180),
    ...ferry(560, h * 0.72, 440),
    arrow([[880, h * 0.38], [740, h * 0.4], [600, h * 0.4]]),
    ...waves(h * 0.82, 40, 520, 3),
  ],
  'two-shot': (h) => [line(0, h * 0.82, 1000, h * 0.82), ...bust(330, h * 1.05, 1.15), ...bust(700, h * 1.05, 1.15)],
  'note': (h) => [
    path([[230, h * 0.12], [720, h * 0.05], [760, h * 0.72], [260, h * 0.8], [230, h * 0.12]]),
    line(300, h * 0.3, 620, h * 0.26, { width: 2 }), line(310, h * 0.42, 540, h * 0.39, { width: 2 }), line(320, h * 0.54, 650, h * 0.5, { width: 2 }),
    ellipse(620, h * 0.52, 22, 22, { width: 2 }),
    { ...path(arc(1000, h * 1.15, 200, h * 0.55, Math.PI, Math.PI * 1.55)), hatch: true },
  ],
  'bridge': (h) => [
    { ...rect(0, 0, 1000, h * 0.35, { width: 1 }), hatch: true, layer: 'tone' },
    line(0, h * 0.35, 1000, h * 0.35, { width: 4 }), line(0, h * 0.42, 1000, h * 0.42),
    line(320, h * 0.42, 320, h * 0.75), line(360, h * 0.42, 360, h * 0.75), line(690, h * 0.42, 690, h * 0.75), line(730, h * 0.42, 730, h * 0.75),
    ...ferry(380, h * 0.8, 260),
    ...waves(h * 0.86, 40, 900, 4),
  ],
  'kitchen': (h) => [
    line(0, h * 0.62, 1000, h * 0.62), { ...rect(0, h * 0.62, 1000, h * 0.38, { width: 1 }), hatch: true, layer: 'tone' },
    line(100, 0, 100, h * 0.62),
    rect(580, h * 0.1, 220, h * 0.42), line(690, h * 0.1, 690, h * 0.52), line(580, h * 0.31, 800, h * 0.31),
    rect(430, h * 0.46, 70, h * 0.16), path([[520, h * 0.62], [530, h * 0.48], [580, h * 0.48], [590, h * 0.62]]),
    path([[400, h], [520, h * 0.66]], { width: 1.5 }), path([[800, h * 0.62], [860, h]], { width: 1.5 }),
  ],
  'filter': (h) => [
    rect(370, h * 0.38, 260, h * 0.62),
    path([[440, h * 0.3], [420, h * 0.18], [450, h * 0.04]], { width: 2 }), path([[540, h * 0.3], [560, h * 0.18], [530, h * 0.04]], { width: 2 }),
    { ...path([[230, h * 0.48], [300, h * 0.36], [380, h * 0.45], [330, h * 0.6], [250, h * 0.6], [230, h * 0.48]]), hatch: true },
    { ...path([[770, h * 0.48], [700, h * 0.36], [620, h * 0.45], [670, h * 0.6], [750, h * 0.6], [770, h * 0.48]]), hatch: true },
  ],
  'drip': (h) => [
    path([[250, 0], [250, h * 0.35], [280, h * 0.42], [720, h * 0.42], [750, h * 0.35], [750, 0]]),
    ...[320, 380, 440, 500, 560, 620, 680].map((x) => ellipse(x, h * 0.4, 7, 7, { width: 6 })),
    path([[500, h * 0.45], [500, h * 0.68]], { width: 2 }), ellipse(500, h * 0.72, 12, 12, { width: 8 }),
    { ...path([[260, h * 0.86], [740, h * 0.86], [740, h], [260, h], [260, h * 0.86]]), hatch: true },
  ],
  'doorway': (h) => [
    line(0, h * 0.7, 340, h * 0.7), line(660, h * 0.7, 1000, h * 0.7),
    { ...rect(340, h * 0.04, 320, h * 0.96), hatch: true, layer: 'tone' },
    ...figure(500, h * 0.98, h * 0.88),
  ],
  'pour': (h) => [
    { ...path([[160, h * 0.85], [210, h * 0.4], [270, h * 0.3], [310, h * 0.42], [250, h * 0.88], [160, h * 0.85]]), hatch: true },
    path([[240, h * 0.28], [330, h * 0.26], [320, h * 0.44], [260, h * 0.45], [240, h * 0.28]]),
    path(arc(560, h * 0.75, 270, h * 0.58, Math.PI * 1.15, Math.PI * 1.92), { width: 4 }),
    path(arc(560, h * 0.78, 250, h * 0.54, Math.PI * 1.15, Math.PI * 1.9), { width: 2 }),
    path([[680, h * 0.62], [830, h * 0.62], [820, h * 0.86], [690, h * 0.86], [680, h * 0.62]]),
    line(640, h * 0.9, 860, h * 0.9, { width: 4 }),
    { ...path([[830, h * 0.62], [900, h * 0.6], [940, h * 0.7], [880, h * 0.88], [830, h * 0.86]]), hatch: true },
  ],
  'drink': (h) => [line(0, h * 0.68, 1000, h * 0.68), ...bust(330, h * 0.98, 1.1), ...bust(680, h * 0.98, 1.0), rect(430, h * 0.6, 30, 60, { width: 2 }), rect(560, h * 0.62, 30, 60, { width: 2 })],
  'bus': (h) => [
    ellipse(150, h * 0.18, 55, 55, { width: 2 }),
    ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return line(150 + Math.cos(a) * 75, h * 0.18 + Math.sin(a) * 75, 150 + Math.cos(a) * 100, h * 0.18 + Math.sin(a) * 100, { width: 2 }); }),
    line(0, h * 0.78, 1000, h * 0.78), line(0, h * 0.85, 1000, h * 0.85, { width: 1.5 }),
    ...figure(380, h * 0.78, 180),
    line(220, h * 0.5, 300, h * 0.5, { width: 2 }), line(200, h * 0.6, 290, h * 0.6, { width: 2 }), line(230, h * 0.7, 300, h * 0.7, { width: 2 }),
    rect(560, h * 0.34, 440, h * 0.42), rect(610, h * 0.42, 90, h * 0.14), rect(730, h * 0.42, 90, h * 0.14), rect(850, h * 0.42, 90, h * 0.14),
    ellipse(660, h * 0.8, 30, 30), ellipse(920, h * 0.8, 30, 30),
  ],
  'endcard': (h) => [
    line(0, h * 0.72, 1000, h * 0.72), { ...rect(0, h * 0.72, 1000, h * 0.28, { width: 1 }), hatch: true, layer: 'tone' },
    path([[400, h * 0.22], [580, h * 0.22], [620, h * 0.12], [620, h * 0.66], [580, h * 0.76], [400, h * 0.76], [400, h * 0.22]]),
    line(580, h * 0.22, 580, h * 0.76), line(450, h * 0.55, 530, h * 0.55, { width: 2 }),
    path([[680, h * 0.4], [980, 0]], { width: 1.5, opacity: 0.6 }), path([[680, h * 0.5], [1000, h * 0.12]], { width: 1.5, opacity: 0.6 }),
  ],
  'empty': () => [],
};

export function preset(name: string, aspect: number): Stroke[] {
  const h = 1000 / aspect;
  return (PRESETS[name] ?? PRESETS.empty)(h).map((st) => ({ ...st, id: uid('st') }));
}

/** Stand-in shapes the frame editor can drop onto the canvas, centred at (cx, cy). */
export const STAND_INS: Record<string, (cx: number, cy: number) => Stroke[]> = {
  Stand: (cx, cy) => figure(cx, cy + 90, 180),
  Walk: (cx, cy) => [...figure(cx, cy + 90, 180), arrow([[cx + 30, cy + 70], [cx + 140, cy + 70]], MOVE_BLUE)],
  Sit: (cx, cy) => [...figure(cx, cy + 40, 130), line(cx - 50, cy + 40, cx + 50, cy + 40), line(cx - 40, cy + 40, cx - 40, cy + 90), line(cx + 40, cy + 40, cx + 40, cy + 90)],
  Lean: (cx, cy) => figure(cx, cy + 90, 170).map((st) => ({ ...st, points: st.points.map((p) => ({ ...p, x: p.x + (cy + 90 - p.y) * 0.25 })) })),
  Bust: (cx, cy) => bust(cx, cy + 160, 0.9),
  OTS: (cx, cy) => [{ ...path(arc(cx - 120, cy + 260, 200, 260, Math.PI, Math.PI * 2)), hatch: true }],
  Hands: (cx, cy) => [ellipse(cx - 60, cy, 50, 28), ellipse(cx + 60, cy, 50, 28)],
  Boat: (cx, cy) => ferry(cx - 160, cy + 30, 320),
};

export const COVER_PRESETS = ['pour', 'ferry-wide', 'two-shot', 'bus', 'note', 'kitchen'];

/** Floor-plan pieces for drawing a set from above, centred at (cx, cy). */
export const PLAN_STAMPS: Record<string, (cx: number, cy: number) => Stroke[]> = {
  Door: (cx, cy) => [line(cx - 40, cy, cx + 40, cy, { width: 2 }), path(arc(cx - 40, cy, 80, 80, -Math.PI / 2, 0, 12), { width: 1.5, opacity: 0.7 })],
  Window: (cx, cy) => [line(cx - 50, cy - 5, cx + 50, cy - 5, { width: 2 }), line(cx - 50, cy + 5, cx + 50, cy + 5, { width: 2 })],
  Bed: (cx, cy) => [rect(cx - 50, cy - 70, 100, 140), rect(cx - 40, cy - 62, 80, 26, { width: 2 })],
  Table: (cx, cy) => [rect(cx - 55, cy - 35, 110, 70), ...[-30, 30].flatMap((d) => [ellipse(cx + d, cy - 55, 14, 14, { width: 2 }), ellipse(cx + d, cy + 55, 14, 14, { width: 2 })])],
  Sofa: (cx, cy) => [rect(cx - 80, cy - 30, 160, 60), line(cx - 80, cy - 10, cx + 80, cy - 10, { width: 2 }), rect(cx - 80, cy - 30, 20, 60, { width: 2 }), rect(cx + 60, cy - 30, 20, 60, { width: 2 })],
  Stairs: (cx, cy) => [rect(cx - 40, cy - 80, 80, 160), ...Array.from({ length: 7 }, (_, i) => line(cx - 40, cy - 80 + (i + 1) * 20, cx + 40, cy - 80 + (i + 1) * 20, { width: 1.5 }))],
  Kitchen: (cx, cy) => [rect(cx - 90, cy - 25, 180, 50), ellipse(cx - 45, cy, 16, 16, { width: 2 }), ellipse(cx + 5, cy, 16, 16, { width: 2 }), rect(cx + 40, cy - 15, 40, 30, { width: 2 })],
  Tree: (cx, cy) => [ellipse(cx, cy, 50, 50, { width: 2, opacity: 0.8 }), ellipse(cx, cy, 8, 8, { width: 2 })],
  Car: (cx, cy) => [rect(cx - 45, cy - 90, 90, 180), rect(cx - 35, cy - 50, 70, 40, { width: 2 }), rect(cx - 35, cy + 30, 70, 30, { width: 2 })],
  Camera: (cx, cy) => [path([[cx, cy], [cx + 90, cy - 45], [cx + 90, cy + 45], [cx, cy]], { color: MOVE_RED, layer: 'camera', width: 2.5 }), rect(cx - 30, cy - 18, 30, 36, { color: MOVE_RED, layer: 'camera', width: 2.5 })],
  Actor: (cx, cy) => [ellipse(cx, cy, 22, 22, { color: MOVE_BLUE, layer: 'figures', width: 3 }), line(cx, cy, cx + 30, cy, { color: MOVE_BLUE, layer: 'figures', width: 3 })],
};
