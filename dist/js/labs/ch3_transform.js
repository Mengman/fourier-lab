import { TAU, project } from '../math.js';
import { $, COLORS, listen, plot } from '../plot.js';

export function initCh3() {
  // ---- Inline Explainer 3A: Euler Formula Unit Circle & Projections ----
  let playingEuler = false;
  let rafEuler = null;
  let lastEulerTs = 0;
  let eulerDeg = +$('expEulerDeg').value;

  function renderEuler() {
    const deg = eulerDeg;
    const rad = (deg * Math.PI) / 180;
    $('expEulerDegVal').value = `${Math.round(deg)}° (${(rad / Math.PI).toFixed(2)}π)`;

    const cc = $('expEulerCircle');
    const g = cc.getContext('2d');
    const W = cc.width;
    const H = cc.height;
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2;
    const R = Math.min(W, H) * 0.36;

    // Axes
    g.strokeStyle = '#c4d4c6';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(20, cy);
    g.lineTo(W - 20, cy);
    g.moveTo(cx, 20);
    g.lineTo(cx, H - 20);
    g.stroke();

    // Unit circle
    g.strokeStyle = '#8fa899';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    g.stroke();

    const vx = cx + R * Math.cos(rad);
    const vy = cy - R * Math.sin(rad);

    // Projections
    g.setLineDash([4, 4]);
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(vx, vy);
    g.lineTo(vx, cy);
    g.stroke();

    g.strokeStyle = COLORS.violet;
    g.beginPath();
    g.moveTo(vx, vy);
    g.lineTo(cx, vy);
    g.stroke();
    g.setLineDash([]);

    // Thick projections on axes
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(vx, cy);
    g.stroke();

    g.strokeStyle = COLORS.violet;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx, vy);
    g.stroke();

    // Rotating vector
    g.strokeStyle = COLORS.orange;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(vx, vy);
    g.stroke();

    g.fillStyle = COLORS.orange;
    g.beginPath();
    g.arc(vx, vy, 6, 0, TAU);
    g.fill();

    // Labels
    g.font = 'bold 12px ui-monospace, monospace';
    g.fillStyle = COLORS.ink;
    g.textAlign = 'left';
    g.fillText(`Re: cos = ${Math.cos(rad).toFixed(2)}`, 12, 22);
    g.fillStyle = COLORS.violet;
    g.fillText(`Im: sin = ${Math.sin(rad).toFixed(2)}`, 12, 40);

    // Synchronized cos / sin wave plot
    const cosPts = [];
    const sinPts = [];
    for (let d = 0; d <= 360; d += 4) {
      const a = (d * Math.PI) / 180;
      cosPts.push([d, Math.cos(a)]);
      sinPts.push([d, Math.sin(a)]);
    }
    plot(
      'expEulerWave',
      [0, 360, -1.25, 1.25],
      [
        [cosPts, COLORS.ink, 2.6],
        [sinPts, COLORS.violet, 2.4]
      ],
      {
        xTicks: [0, 90, 180, 270, 360],
        yTicks: [-1, 0, 1],
        zeroLine: true,
        dots: [
          [deg, Math.cos(rad), COLORS.ink, 5],
          [deg, Math.sin(rad), COLORS.violet, 5]
        ],
        marker: [deg, Math.cos(rad)]
      }
    );
  }

  function stepEuler(ts) {
    if (!playingEuler) return;
    if (!lastEulerTs) lastEulerTs = ts;
    const dt = Math.min(0.05, (ts - lastEulerTs) / 1000);
    lastEulerTs = ts;
    eulerDeg = (eulerDeg + dt * 75) % 360;
    $('expEulerDeg').value = Math.round(eulerDeg);
    renderEuler();
    rafEuler = requestAnimationFrame(stepEuler);
  }

  $('expEulerPlay').addEventListener('click', () => {
    playingEuler = !playingEuler;
    $('expEulerPlay').textContent = playingEuler ? '⏸ 暂停旋转' : '▶ 自动旋转';
    if (playingEuler) {
      lastEulerTs = 0;
      rafEuler = requestAnimationFrame(stepEuler);
    } else if (rafEuler) {
      cancelAnimationFrame(rafEuler);
    }
  });
  $('expEulerDeg').addEventListener('input', () => {
    eulerDeg = +$('expEulerDeg').value;
    renderEuler();
  });
  renderEuler();

  // ---- Inline Explainer 3B: Period T -> Infinity (Series -> Transform) ----
  function renderPeriodTransition() {
    const T = +$('expPeriodT').value;
    $('expPeriodTVal').value = `周期 T = ${T.toFixed(1)} s（谱线间距 ${(1 / T).toFixed(2)} Hz）`;

    const pulseWidth = 0.45;
    const wavePts = [];
    for (let i = 0; i <= 360; i++) {
      const t = -6 + (12 * i) / 360;
      let mod = ((t + T / 2) % T + T) % T - T / 2;
      const y = Math.abs(mod) <= pulseWidth / 2 ? 1 : 0;
      wavePts.push([t, y]);
    }
    plot('expPeriodWave', [-6, 6, -0.15, 1.25], [[wavePts, COLORS.ink, 2.5]], {
      xTicks: [-6, -3, 0, 3, 6],
      yTicks: [0, 0.5, 1],
      zeroLine: true
    });

    const sinc = (f) => {
      const x = Math.PI * f * pulseWidth;
      return Math.abs(x) < 1e-6 ? pulseWidth : pulseWidth * (Math.sin(x) / x);
    };

    const envPts = [];
    for (let i = 0; i <= 240; i++) {
      const f = -5 + (10 * i) / 240;
      envPts.push([f, sinc(f)]);
    }

    const bars = [];
    const maxK = Math.floor(5 * T);
    for (let k = -maxK; k <= maxK; k++) {
      const fk = k / T;
      bars.push([fk, sinc(fk), COLORS.orange, 3.2]);
    }

    plot('expPeriodSpec', [-5, 5, -0.15, 0.55], [[envPts, 'rgba(18, 96, 79, 0.4)', 2, true]], {
      xTicks: [-4, -2, 0, 2, 4],
      yTicks: [0, 0.25, 0.5],
      zeroLine: true,
      bars
    });
  }
  $('expPeriodT').addEventListener('input', renderPeriodTransition);
  renderPeriodTransition();

  // ---- Lab 3: Complex Winding Machine & Probe ----
  function renderWinding() {
    const f = +$('windingProbe').value;
    const mix = +$('windingMix').value;
    const deg = +$('windingPhase').value;
    const phi = (deg * Math.PI) / 180;

    $('windingProbeVal').value = `${f.toFixed(2)} Hz`;
    $('windingMixVal').value = mix.toFixed(2);
    $('windingPhaseVal').value = `${deg}°`;

    const N = 128;
    const xFn = (t) => Math.cos(TAU * 3 * t + phi) + mix * Math.cos(TAU * 7 * t);
    const samples = Float64Array.from({ length: N }, (_, i) => xFn(i / N));

    const wavePts = [];
    const refPts = [];
    for (let i = 0; i <= 256; i++) {
      const t = i / 256;
      wavePts.push([t, xFn(t)]);
      refPts.push([t, Math.cos(TAU * f * t)]);
    }
    plot(
      'windingWave',
      [0, 1, -2.15, 2.15],
      [
        [refPts, 'rgba(132, 100, 174, 0.55)', 1.8, true],
        [wavePts, COLORS.ink, 2.6]
      ],
      { xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [-2, -1, 0, 1, 2], zeroLine: true, padding: { l: 44, r: 16, t: 16, b: 34 } }
    );

    // Complex winding plane
    const pc = $('windingPlane');
    const g = pc.getContext('2d');
    const W = pc.width;
    const H = pc.height;
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, W, H);

    const cx = W / 2;
    const cy = H / 2;
    const scale = Math.min(W, H) * 0.21;

    // Crosshairs & reference circle
    g.strokeStyle = '#d3e0d3';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(16, cy);
    g.lineTo(W - 16, cy);
    g.moveTo(cx, 16);
    g.lineTo(cx, H - 16);
    g.stroke();

    g.strokeStyle = '#d7e2d7';
    g.setLineDash([4, 4]);
    g.beginPath();
    g.arc(cx, cy, scale, 0, TAU);
    g.stroke();
    g.setLineDash([]);

    // Wound path x(t) * e^{-i 2 pi f t}
    const M = 360;
    let sumRe = 0;
    let sumIm = 0;
    g.strokeStyle = 'rgba(18, 96, 79, 0.52)';
    g.lineWidth = 1.8;
    g.beginPath();
    for (let i = 0; i <= M; i++) {
      const t = i / M;
      const val = xFn(t);
      const angle = -TAU * f * t;
      const rx = val * Math.cos(angle);
      const iy = val * Math.sin(angle);
      if (i < M) {
        sumRe += rx / M;
        sumIm += iy / M;
      }
      const px = cx + rx * scale;
      const py = cy - iy * scale;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();

    // Center of mass vector
    const cmX = cx + sumRe * scale;
    const cmY = cy - sumIm * scale;
    g.strokeStyle = COLORS.orange;
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cmX, cmY);
    g.stroke();

    g.fillStyle = COLORS.orange;
    g.beginPath();
    g.arc(cmX, cmY, 6, 0, TAU);
    g.fill();

    // Origin dot
    g.fillStyle = COLORS.dark;
    g.beginPath();
    g.arc(cx, cy, 3.5, 0, TAU);
    g.fill();

    const [reRaw, imRaw] = project(samples, f, N);
    const scaleSpec = (hz) => (hz === 0 ? 1 : 2) / N;
    const mag = (hz) => Math.hypot(...project(samples, hz, N)) * scaleSpec(hz);

    const bars = Array.from({ length: 13 }, (_, hz) => [hz, mag(hz), COLORS.ink, 4]);
    plot('windingSpec', [0, 12, 0, 1.25], [], {
      xTicks: [0, 2, 4, 6, 8, 10, 12],
      yTicks: [0, 0.5, 1],
      bars,
      marker: [f, mag(f), `${mag(f).toFixed(2)}`],
      padding: { l: 44, r: 16, t: 16, b: 34 }
    });

    const reNorm = (reRaw * scaleSpec(f)).toFixed(2);
    const imNorm = (imRaw * scaleSpec(f)).toFixed(2);
    $('windingNote').textContent = `当前探针 ${f.toFixed(2)} Hz：复质心向量 (${sumRe.toFixed(2)}, ${sumIm.toFixed(
      2
    )})，单边谱幅度 ${mag(f).toFixed(2)}（余弦投影 ${reNorm}，负正弦投影 ${imNorm}）。转动初相位，质心绕原点旋转而长度保持不变。`;
  }

  listen(['windingProbe', 'windingMix', 'windingPhase'], renderWinding);
  renderWinding();
}
