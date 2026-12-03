import { clamp } from '../math.js';
import { $, COLORS, canvasPos, listen, plot } from '../plot.js';

function thermalColor(v) {
  const t = clamp(v, 0, 1);
  // Deep cool slate-blue -> warm amber -> hot coral-orange
  const r = Math.round(35 + 205 * Math.pow(t, 0.85));
  const g = Math.round(78 + 95 * Math.sin(t * Math.PI) - 20 * t);
  const b = Math.round(145 * (1 - t) + 36);
  return `rgb(${r},${g},${b})`;
}

function drawThermalRod(ctx, x0, y0, width, height, sampleFn) {
  const steps = Math.max(64, Math.floor(width / 2));
  const dx = width / steps;
  for (let i = 0; i < steps; i++) {
    const x = (i + 0.5) / steps;
    ctx.fillStyle = thermalColor(sampleFn(x));
    ctx.fillRect(x0 + i * dx, y0, dx + 1, height);
  }
  ctx.strokeStyle = '#365248';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x0, y0, width, height);
}

export function initCh2() {
  // ---- Inline Explainer 2: Thermal Rod & Curvature ----
  function renderHeatExplainer() {
    const mode = $('expHeatMode').value;
    const t = +$('expHeatT').value;
    $('expHeatTVal').value = `t = ${t.toFixed(3)}`;

    const c = $('expHeatBar');
    const ctx = c.getContext('2d');
    const W = c.width;
    const H = c.height;

    const evalTemp = (x) => {
      if (mode === 'sine') {
        return Math.sin(Math.PI * x) * Math.exp(-Math.PI * Math.PI * t);
      }
      let sum = 0;
      for (let n = 1; n <= 45; n += 2) {
        const a = n * Math.PI;
        const b = (2 * (Math.cos(a / 3) - Math.cos((2 * a) / 3))) / a;
        sum += b * Math.sin(a * x) * Math.exp(-a * a * t);
      }
      return clamp(sum, -0.08, 1.12);
    };

    const pts = Array.from({ length: 241 }, (_, i) => {
      const x = i / 240;
      return [x, evalTemp(x)];
    });

    const geom = plot(
      c,
      [0, 1, -0.1, 1.25],
      [[pts, COLORS.orange, 3]],
      { xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.5, 1], padding: { l: 50, r: 22, t: 54, b: 34 } }
    );

    drawThermalRod(ctx, geom.l, 14, geom.r - geom.l, 26, evalTemp);
    ctx.fillStyle = '#334d44';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('铁棒热力视图（橙红 = 高温，蓝灰 = 低温）', geom.l, 11);

    // Draw heat-flow arrows to illustrate curvature intuition
    ctx.strokeStyle = COLORS.ink;
    ctx.fillStyle = COLORS.ink;
    ctx.lineWidth = 2;
    const drawArrow = (x, y, dx, dy) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
      const ang = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx - 7 * Math.cos(ang - 0.5), y + dy - 7 * Math.sin(ang - 0.5));
      ctx.lineTo(x + dx - 7 * Math.cos(ang + 0.5), y + dy - 7 * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
    };

    if (mode === 'sine') {
      const peakY = geom.py(evalTemp(0.5));
      drawArrow(geom.px(0.5), peakY + 6, 0, 22);
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('各处弯曲率恰好与高度成正比 → 整体等比例缩矮', geom.px(0.5), Math.min(geom.b - 10, peakY + 42));
    } else {
      const y13 = geom.py(evalTemp(1 / 3));
      const y23 = geom.py(evalTemp(2 / 3));
      drawArrow(geom.px(0.35), y13, -24, 0);
      drawArrow(geom.px(0.65), y23, 24, 0);
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('拐角曲率极大，热量迅速向两侧散开', geom.px(0.5), geom.py(1.06));
    }
  }
  listen(['expHeatMode', 'expHeatT'], renderHeatExplainer);
  renderHeatExplainer();

  // ---- Lab 2A: Heat Conduction with Presets & Freehand Drawing ----
  const GRID_N = 256;
  const MAX_MODES = 60;
  let initialProfile = new Float64Array(GRID_N);
  let modeCoeffs = new Float64Array(MAX_MODES);

  function buildPreset(kind) {
    for (let i = 0; i < GRID_N; i++) {
      const x = i / (GRID_N - 1);
      if (kind === 'step') {
        initialProfile[i] = x >= 1 / 3 && x <= 2 / 3 ? 1 : 0;
      } else if (kind === 'tri') {
        initialProfile[i] = x < 0.5 ? 2 * x : 2 * (1 - x);
      } else if (kind === 'double') {
        const g1 = Math.exp(-Math.pow((x - 0.28) / 0.06, 2));
        const g2 = 0.85 * Math.exp(-Math.pow((x - 0.72) / 0.08, 2));
        initialProfile[i] = g1 + g2;
      }
    }
    initialProfile[0] = 0;
    initialProfile[GRID_N - 1] = 0;
    computeFourierSineCoeffs();
  }

  function computeFourierSineCoeffs() {
    const dx = 1 / (GRID_N - 1);
    for (let m = 0; m < MAX_MODES; m++) {
      const n = m + 1;
      let sum = 0;
      for (let i = 1; i < GRID_N - 1; i++) {
        const x = i * dx;
        sum += initialProfile[i] * Math.sin(n * Math.PI * x);
      }
      modeCoeffs[m] = 2 * sum * dx;
    }
  }

  function evalReconstructed(x, terms, time) {
    let val = 0;
    for (let m = 0; m < terms; m++) {
      const n = m + 1;
      const a = n * Math.PI;
      val += modeCoeffs[m] * Math.sin(a * x) * Math.exp(-a * a * time);
    }
    return val;
  }

  function renderHeatLab() {
    const terms = +$('heatTerms').value;
    const time = +$('heatTime').value;
    $('heatTermsVal').value = `${terms} 项`;
    $('heatTimeVal').value = time.toFixed(3);

    const targetPts = Array.from({ length: GRID_N }, (_, i) => [i / (GRID_N - 1), initialProfile[i]]);
    const reconPts = Array.from({ length: 241 }, (_, i) => {
      const x = i / 240;
      return [x, evalReconstructed(x, terms, time)];
    });

    const hpCanvas = $('heatPlot');
    const geom = plot(
      hpCanvas,
      [0, 1, -0.15, 1.2],
      [
        [targetPts, '#8c9990', 2, true],
        [reconPts, COLORS.ink, 3]
      ],
      { xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.5, 1], zeroLine: true, padding: { l: 50, r: 20, t: 44, b: 34 } }
    );
    drawThermalRod(hpCanvas.getContext('2d'), geom.l, 12, geom.r - geom.l, 22, (x) =>
      evalReconstructed(x, terms, time)
    );

    const c1 = modeCoeffs[0] * Math.exp(-Math.PI * Math.PI * time);
    const c3 = terms >= 3 ? modeCoeffs[2] * Math.exp(-9 * Math.PI * Math.PI * time) : 0;
    const c5 = terms >= 5 ? modeCoeffs[4] * Math.exp(-25 * Math.PI * Math.PI * time) : 0;

    const m1Pts = Array.from({ length: 181 }, (_, i) => [i / 180, c1 * Math.sin(Math.PI * (i / 180))]);
    const m3Pts = Array.from({ length: 181 }, (_, i) => [i / 180, c3 * Math.sin(3 * Math.PI * (i / 180))]);
    const m5Pts = Array.from({ length: 181 }, (_, i) => [i / 180, c5 * Math.sin(5 * Math.PI * (i / 180))]);

    plot(
      'heatModes',
      [0, 1, -0.8, 1.1],
      [
        [m5Pts, COLORS.orange, 2, true],
        [m3Pts, COLORS.violet, 2.3],
        [m1Pts, COLORS.ink, 2.8]
      ],
      { xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [-0.5, 0, 0.5, 1], zeroLine: true, padding: { l: 50, r: 20, t: 24, b: 34 } }
    );

    $('heatNote').textContent =
      `第 1 项系数 ${c1.toFixed(3)} · 第 3 项系数 ${terms >= 3 ? c3.toFixed(3) : '未加入'} · 第 5 项系数 ${terms >= 5 ? c5.toFixed(3) : '未加入'}。也可以直接在左图上按住鼠标手绘任意初始温度！`;
  }

  let drawingHeat = false;
  let lastDrawIdx = -1;
  const hp = $('heatPlot');
  function paintHeatAt(evt) {
    const pos = canvasPos(hp, evt);
    const l = 50;
    const r = hp.width - 20;
    const t = 44;
    const b = hp.height - 34;
    const nx = clamp((pos.x - l) / (r - l), 0, 1);
    const ny = clamp(1.2 - ((pos.y - t) / (b - t)) * 1.35, 0, 1.05);
    const idx = Math.round(nx * (GRID_N - 1));
    if ($('heatPreset').value !== 'draw') $('heatPreset').value = 'draw';
    if (lastDrawIdx >= 0 && Math.abs(idx - lastDrawIdx) > 1) {
      const a = Math.min(lastDrawIdx, idx);
      const z = Math.max(lastDrawIdx, idx);
      const va = initialProfile[lastDrawIdx];
      for (let i = a; i <= z; i++) {
        const frac = (i - lastDrawIdx) / (idx - lastDrawIdx);
        initialProfile[i] = va + (ny - va) * frac;
      }
    } else {
      initialProfile[idx] = ny;
    }
    initialProfile[0] = 0;
    initialProfile[GRID_N - 1] = 0;
    lastDrawIdx = idx;
    computeFourierSineCoeffs();
    renderHeatLab();
  }
  hp.addEventListener('pointerdown', (e) => {
    drawingHeat = true;
    lastDrawIdx = -1;
    hp.setPointerCapture(e.pointerId);
    paintHeatAt(e);
  });
  hp.addEventListener('pointermove', (e) => {
    if (drawingHeat) paintHeatAt(e);
  });
  hp.addEventListener('pointerup', () => {
    drawingHeat = false;
    lastDrawIdx = -1;
  });

  $('heatPreset').addEventListener('change', () => {
    const val = $('heatPreset').value;
    if (val !== 'draw') buildPreset(val);
    renderHeatLab();
  });
  listen(['heatTerms', 'heatTime'], renderHeatLab);
  buildPreset('step');
  renderHeatLab();

  // ---- Lab 2B: Orthogonality Area Cancellation ----
  function renderOrtho() {
    const fSig = +$('orthoSigFreq').value;
    const fRef = +$('orthoRefFreq').value;
    $('orthoSigFreqVal').value = `${fSig} Hz`;
    $('orthoRefFreqVal').value = `${fRef} Hz`;

    const N = 240;
    const sigPts = [];
    const refPts = [];
    const prodPts = [];
    let posArea = 0;
    let negArea = 0;

    for (let i = 0; i <= N; i++) {
      const x = i / N;
      const s = Math.cos(2 * Math.PI * fSig * x);
      const r = Math.cos(2 * Math.PI * fRef * x);
      const p = s * r;
      sigPts.push([x, s]);
      refPts.push([x, r]);
      prodPts.push([x, p]);
      if (i < N) {
        if (p >= 0) posArea += p / N;
        else negArea += p / N;
      }
    }

    const net = posArea + negArea;
    plot(
      'orthoWave',
      [0, 1, -1.2, 1.2],
      [
        [refPts, COLORS.violet, 2.2, true],
        [sigPts, COLORS.ink, 2.8]
      ],
      { xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [-1, 0, 1], zeroLine: true }
    );

    plot(
      'orthoProd',
      [0, 1, -1.2, 1.2],
      [[prodPts, COLORS.dark, 2]],
      {
        xTicks: [0, 0.25, 0.5, 0.75, 1],
        yTicks: [-1, 0, 1],
        zeroLine: true,
        fills: [{ points: prodPts, posColor: 'rgba(18, 96, 79, 0.35)', negColor: 'rgba(194, 102, 50, 0.35)' }]
      }
    );

    const matched = Math.abs(fSig - fRef) < 0.01;
    $('orthoNote').textContent = `正面积 +${posArea.toFixed(3)} · 负面积 ${negArea.toFixed(3)} · 净积分 ${net.toFixed(3)}${
      matched ? '（命中同频！全部面积为正，净积分达到 0.500）' : Math.abs(net) < 0.02 ? '（红绿面积几乎完全抵消！）' : ''
    }`;
  }
  listen(['orthoSigFreq', 'orthoRefFreq'], renderOrtho);
  renderOrtho();
}
