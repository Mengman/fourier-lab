import { TAU, clamp } from './math.js';

export const COLORS = {
  ink: '#12604f',
  aqua: '#8ff4d1',
  violet: '#8464ae',
  orange: '#c26632',
  muted: '#4d625a',
  dark: '#112b25',
  paper: '#f6f9f3',
  grid: '#d9e5d9'
};

export const $ = (id) => document.getElementById(id);

export function listen(ids, fn, event = 'input') {
  ids.forEach((id) => $(id).addEventListener(event, fn));
}

export function canvasPos(canvas, evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((evt.clientX - rect.left) / rect.width) * canvas.width,
    y: ((evt.clientY - rect.top) / rect.height) * canvas.height
  };
}

export function plot(
  id,
  bounds,
  curves = [],
  {
    xTicks = [],
    yTicks = [],
    bars = [],
    dots = [],
    fills = [],
    marker = null,
    zeroLine = false,
    dark = false,
    padding = { l: 54, r: 20, t: 16, b: 36 }
  } = {}
) {
  const c = typeof id === 'string' ? $(id) : id;
  const ctx = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  const [xMin, xMax, yMin, yMax] = bounds;
  const l = padding.l;
  const r = w - padding.r;
  const t = padding.t;
  const b = h - padding.b;
  const px = (x) => l + ((x - xMin) / (xMax - xMin)) * (r - l);
  const py = (y) => b - ((y - yMin) / (yMax - yMin)) * (b - t);

  ctx.fillStyle = dark ? '#112d26' : COLORS.paper;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = dark ? '#35574b' : COLORS.grid;
  ctx.lineWidth = 1;
  ctx.fillStyle = dark ? '#b5d6c5' : '#486056';
  ctx.font = '14px ui-monospace, SFMono-Regular, Consolas, monospace';

  for (const x of xTicks) {
    const xv = px(x);
    ctx.beginPath();
    ctx.moveTo(xv, t);
    ctx.lineTo(xv, b);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillText(String(x), xv, b + 22);
  }
  for (const y of yTicks) {
    const yv = py(y);
    ctx.beginPath();
    ctx.moveTo(l, yv);
    ctx.lineTo(r, yv);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(String(y), l - 7, yv + 5);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(l - 4, t - 4, r - l + 8, b - t + 8);
  ctx.clip();

  if (zeroLine && yMin < 0 && yMax > 0) {
    ctx.strokeStyle = dark ? '#4d7a69' : '#b7c7b9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(l, py(0));
    ctx.lineTo(r, py(0));
    ctx.stroke();
  }

  for (const { points, posColor = 'rgba(18, 96, 79, 0.25)', negColor = 'rgba(194, 102, 50, 0.25)' } of fills) {
    if (points.length < 2) continue;
    const y0 = py(0);
    for (let i = 1; i < points.length; i++) {
      const [x0, v0] = points[i - 1];
      const [x1, v1] = points[i];
      if ((v0 >= 0 && v1 >= 0) || (v0 <= 0 && v1 <= 0)) {
        const mid = (v0 + v1) * 0.5;
        ctx.fillStyle = mid >= 0 ? posColor : negColor;
        ctx.beginPath();
        ctx.moveTo(px(x0), y0);
        ctx.lineTo(px(x0), py(v0));
        ctx.lineTo(px(x1), py(v1));
        ctx.lineTo(px(x1), y0);
        ctx.closePath();
        ctx.fill();
      } else {
        const frac = Math.abs(v0) / (Math.abs(v0) + Math.abs(v1));
        const xm = x0 + (x1 - x0) * frac;
        ctx.fillStyle = v0 >= 0 ? posColor : negColor;
        ctx.beginPath();
        ctx.moveTo(px(x0), y0);
        ctx.lineTo(px(x0), py(v0));
        ctx.lineTo(px(xm), y0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = v1 >= 0 ? posColor : negColor;
        ctx.beginPath();
        ctx.moveTo(px(xm), y0);
        ctx.lineTo(px(x1), py(v1));
        ctx.lineTo(px(x1), y0);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  for (const [points, color, width = 2.5, dashed = false] of curves) {
    if (!points.length) continue;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dashed) ctx.setLineDash([6, 5]);
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
    ctx.stroke();
    if (dashed) ctx.setLineDash([]);
  }

  for (const [x, y, color, radius = 4] of bars) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px(x), py(Math.max(yMin, 0)));
    ctx.lineTo(px(x), py(y));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px(x), py(y), radius, 0, TAU);
    ctx.fill();
  }

  for (const [x, y, color, radius = 4.5] of dots) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px(x), py(y), radius, 0, TAU);
    ctx.fill();
  }

  if (marker) {
    const [mx, my, label] = marker;
    ctx.strokeStyle = ctx.fillStyle = COLORS.orange;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(px(mx), t);
    ctx.lineTo(px(mx), b);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px(mx), py(my), 5.5, 0, TAU);
    ctx.fill();
    if (label) {
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = mx > (xMin + xMax) * 0.7 ? 'right' : 'left';
      const tx = px(mx) + (mx > (xMin + xMax) * 0.7 ? -9 : 9);
      ctx.fillText(label, tx, clamp(py(my) - 8, t + 14, b - 10));
    }
  }

  ctx.restore();
  return { px, py, l, r, t, b };
}
