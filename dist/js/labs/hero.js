import { TAU } from '../math.js';
import { $, listen } from '../plot.js';

const PRESETS = {
  mix: [1.0, 0.0, 0.55, 0.0, 0.25, 0.0],
  square: [1.0, 0.0, 1 / 3, 0.0, 1 / 5, 0.0],
  saw: [1.0, -0.5, 1 / 3, -0.25, 0.2, -1 / 6]
};

export function initHero() {
  const sliderIds = ['heroH1', 'heroH2', 'heroH3', 'heroH4', 'heroH5', 'heroH6'];

  function render() {
    const amps = sliderIds.map((id) => +$(id).value);
    sliderIds.forEach((id, i) => {
      $(`${id}Val`).value = amps[i].toFixed(2);
    });

    const c = $('heroPlot');
    const g = c.getContext('2d');
    const W = c.width;
    const H = c.height;

    g.fillStyle = '#102d25';
    g.fillRect(0, 0, W, H);

    g.strokeStyle = '#24473b';
    g.lineWidth = 1;
    for (let x = 20; x < W; x += 30) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    for (let y = 16; y < H; y += 30) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }

    // Left panel: time-domain synthesized waveform
    const leftX0 = 24;
    const leftW = 352;
    const midY = 225;
    const maxAmp = amps.reduce((s, a) => s + Math.abs(a), 0) || 1;
    const scaleY = 128 / Math.max(1.2, maxAmp);

    g.strokeStyle = '#335c4e';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(leftX0, midY);
    g.lineTo(leftX0 + leftW, midY);
    g.stroke();

    // Faint individual components
    amps.forEach((a, idx) => {
      if (Math.abs(a) < 0.02) return;
      const k = idx + 1;
      g.strokeStyle = 'rgba(143, 244, 209, 0.22)';
      g.lineWidth = 1.3;
      g.beginPath();
      for (let i = 0; i <= leftW; i += 2) {
        const t = i / leftW;
        const y = midY - a * scaleY * Math.sin(TAU * k * t);
        if (i === 0) g.moveTo(leftX0 + i, y);
        else g.lineTo(leftX0 + i, y);
      }
      g.stroke();
    });

    // Combined waveform
    g.strokeStyle = '#8ff4d1';
    g.lineWidth = 3.5;
    g.beginPath();
    for (let i = 0; i <= leftW; i += 2) {
      const t = i / leftW;
      let val = 0;
      for (let k = 0; k < amps.length; k++) {
        val += amps[k] * Math.sin(TAU * (k + 1) * t);
      }
      const y = midY - val * scaleY;
      if (i === 0) g.moveTo(leftX0 + i, y);
      else g.lineTo(leftX0 + i, y);
    }
    g.stroke();

    // Center arrow
    g.fillStyle = '#a8caba';
    g.font = '24px ui-monospace, monospace';
    g.textAlign = 'center';
    g.fillText('⇄', 402, 232);

    // Right panel: frequency-domain bars
    const specX0 = 442;
    const baseY = 345;
    const barStep = 48;
    const barMaxH = 225;

    g.strokeStyle = '#335c4e';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(specX0 - 14, baseY);
    g.lineTo(W - 22, baseY);
    g.stroke();

    amps.forEach((a, idx) => {
      const mag = Math.abs(a);
      const bh = mag * barMaxH;
      const x = specX0 + idx * barStep + 14;
      const isNeg = a < 0;
      const color = isNeg ? '#e8ac6e' : '#8ff4d1';

      g.fillStyle = color;
      g.fillRect(x - 3, baseY - bh, 6, bh);
      g.beginPath();
      g.arc(x, baseY - bh, 6, 0, TAU);
      g.fill();

      g.fillStyle = '#b9dac9';
      g.font = '13px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillText(`${idx + 1}f₀`, x, baseY + 24);
      if (mag >= 0.05) {
        g.fillStyle = color;
        g.fillText(a.toFixed(2), x, baseY - bh - 12);
      }
    });
  }

  document.querySelectorAll('[data-hero-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const vals = PRESETS[btn.dataset.heroPreset];
      if (!vals) return;
      sliderIds.forEach((id, i) => {
        $(id).value = vals[i];
      });
      render();
    });
  });

  listen(sliderIds, render);
  render();
}
