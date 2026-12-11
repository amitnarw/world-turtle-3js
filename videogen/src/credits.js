// Credit typography overlay (drawn on a 2D canvas above the WebGL picture)
import { smooth, clamp, lerp } from './util.js';

// [in, out, [[text, kind]...]]  kind: r = role line, n = name line
export const CREDITS = [
  [12.18, 15.2, [['ANDREW HOWARD', 'n']]],
  [15.2, 18.2, [['ANNA FRIEL', 'n']]],
  [18.2, 21.2, [['JOHNNY WHITWORTH', 'n']]],
  [21.2, 24.2, [['TOMAS ARANA', 'n']]],
  [24.2, 27.2, [['ROBERT BURKE', 'n'], ['PATRICIA KALEMBER', 'n'], ['DARREN GOLDSTEIN', 'n']]],
  [27.2, 30.25, [['NED EISENBERG', 'n'], ['T.V. CARPIO', 'n'], ['RICHARD BEKINS', 'n']]],
  [30.25, 33.5, [['MUSIC SUPERVISORS', 'r'], ['HAPPY WALTERS', 'n'], ['SEASON KENT', 'n']]],
  [33.5, 36.55, [['MUSIC BY', 'r'], ['PAUL LEONARD-MORGAN', 'n']]],
  [36.55, 39.6, [['CASTING BY', 'r'], ['DOUGLAS AIBEL', 'n']]],
  [39.6, 42.55, [['COSTUME DESIGNER', 'r'], ['JENNY GERING', 'n']]],
  [42.55, 45.55, [['EDITORS', 'r'], ['NAOMI GERAGHTY', 'n'], ['TRACY ADAMS', 'n']]],
  [45.55, 48.5, [['PRODUCTION DESIGNER', 'r'], ['PATRIZIA VON BRANDENSTEIN', 'n']]],
  [48.5, 51.85, [['DIRECTOR OF PHOTOGRAPHY', 'r'], ['JO WILLEMS, S.B.C.', 'n']]],
  [51.85, 54.5, [['LINE PRODUCER', 'r'], ['PATTY LONG', 'n']]],
  [54.5, 57.85, [['CO-PRODUCER', 'r'], ['KENNETH HALSBAND', 'n']]],
  [57.85, 60.85, [['EXECUTIVE PRODUCER', 'r'], ['TUCKER TOOLEY', 'n']]],
  [60.85, 63.85, [['EXECUTIVE PRODUCERS', 'r'], ['BRADLEY COOPER', 'n'], ['JASON FELTS', 'n']]],
  [63.85, 66.85, [['PRODUCED BY', 'r'], ['LESLIE DIXON', 'n'], ['SCOTT KROOPF', 'n'], ['RYAN KAVANAUGH', 'n']]],
  [66.85, 69.85, [['BASED UPON "THE DARK FIELDS" BY', 'r'], ['ALAN GLYNN', 'n']]],
  [69.85, 72.85, [['SCREENPLAY BY', 'r'], ['LESLIE DIXON', 'n']]],
];

const FONT = 'RC';
let NAME = 64, ROLE = 40;

export function initCredits(ctx) {
  // calibrate so that "ANDREW HOWARD" spans ~472 px like the source
  ctx.font = `700 100px ${FONT}`;
  ctx.letterSpacing = '2px';
  const w = ctx.measureText('ANDREW HOWARD').width;
  NAME = 100 * 472 / w;
  ROLE = NAME * 0.64;
}

const CX = 640, AY = 472;          // scale anchor
const PIC = { x: 38, y: 96, w: 1204, h: 496 };

function drawLine(ctx, text, x, y, size, weight, spacing, alpha) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.letterSpacing = `${spacing}px`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = alpha;
  // soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = size * 0.12; ctx.shadowOffsetY = size * 0.03;
  ctx.fillStyle = 'rgba(40,30,18,0.9)';
  ctx.fillText(text, x, y + size * 0.035);
  ctx.restore();
  // shallow extrusion
  ctx.fillStyle = '#6b5a3e';
  ctx.fillText(text, x, y + size * 0.02);
  // face with vertical gradient
  const cap = size * 0.71;
  const g = ctx.createLinearGradient(0, y - cap, 0, y);
  g.addColorStop(0, '#f3ead5'); g.addColorStop(0.55, '#e2d7bc'); g.addColorStop(1, '#c9b995');
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
}

function drawCredit(ctx, lines, s, alpha) {
  // compute block height bottom-up (bottom baseline at AY+48 when s=1)
  const nameCap = NAME * 0.71, roleCap = ROLE * 0.71;
  const pitch = nameCap * 1.22;
  let y = AY + 50 * s;
  const ys = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    ys[i] = y;
    const prev = lines[i - 1];
    if (!prev) break;
    if (prev[1] === 'r') y -= (nameCap + 0.3 * nameCap) * s;
    else y -= pitch * s;
  }
  lines.forEach(([text, kind], i) => {
    if (kind === 'r') drawLine(ctx, text, CX, ys[i], ROLE * s, 700, 1.2 * s, alpha);
    else drawLine(ctx, text, CX, ys[i], NAME * s, 700, 2 * s, alpha);
  });
}

export function drawCredits(ctx, t) {
  ctx.clearRect(0, 0, 1280, 720);
  ctx.save();
  ctx.beginPath(); ctx.rect(PIC.x, PIC.y, PIC.w, PIC.h); ctx.clip();
  for (const [a, b, lines] of CREDITS) {
    if (t < a - 0.2 || t > b + 0.2) continue;
    const alpha = smooth(a - 0.12, a + 0.12, t) * (1 - smooth(b - 0.12, b + 0.12, t));
    if (alpha <= 0.001) continue;
    const u = clamp((t - a) / (b - a), -0.1, 1.1);
    const s = lerp(0.95, 1.08, u);
    drawCredit(ctx, lines, s, alpha);
  }
  // final card: DIRECTED BY  NEIL BURGER (dark, regular weight)
  const fa = smooth(73.75, 74.1, t) * (1 - smooth(77.0, 77.55, t));
  if (fa > 0.001) {
    ctx.globalAlpha = fa;
    ctx.fillStyle = '#17160f';
    ctx.textBaseline = 'alphabetic';
    const s = lerp(0.985, 1.02, clamp((t - 73.8) / 3.8));
    const nSize = 80 * s, rSize = 43 * s;
    ctx.font = `400 ${nSize}px ${FONT}`; ctx.letterSpacing = `${5 * s}px`;
    const wn = ctx.measureText('NEIL BURGER').width;
    ctx.font = `400 ${rSize}px ${FONT}`; ctx.letterSpacing = `${3.2 * s}px`;
    const wr = ctx.measureText('DIRECTED BY').width;
    const gap = 16 * s;
    const total = wr + gap + wn;
    const x0 = 652 - total / 2, by = 377 + (s - 1) * 30;
    ctx.textAlign = 'left';
    ctx.fillText('DIRECTED BY', x0, by);
    ctx.font = `400 ${nSize}px ${FONT}`; ctx.letterSpacing = `${5 * s}px`;
    ctx.fillText('NEIL BURGER', x0 + wr + gap, by);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
