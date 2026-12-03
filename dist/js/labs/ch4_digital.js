import { TAU } from '../math.js';
import { $, COLORS, listen, plot } from '../plot.js';

export function initCh4() {
  // ---- Lab 4A: Sampling & Aliasing ----
  function renderAliasing() {
    const fSig = +$('aliasSigFreq').value;
    const fs = +$('aliasSampleRate').value;
    $('aliasSigFreqVal').value = `${fSig.toFixed(1)} Hz`;
    $('aliasSampleRateVal').value = `${fs} Hz（奈奎斯特极限 ${(fs / 2).toFixed(1)} Hz）`;

    // Apparent alias frequency inside [-fs/2, fs/2]
    const k = Math.round(fSig / fs);
    const fAlias = fSig - k * fs; // signed alias frequency

    const truePts = [];
    const aliasPts = [];
    for (let i = 0; i <= 320; i++) {
      const t = i / 320;
      truePts.push([t, Math.cos(TAU * fSig * t)]);
      aliasPts.push([t, Math.cos(TAU * fAlias * t)]);
    }

    const sampleDots = [];
    for (let n = 0; n <= fs; n++) {
      const t = n / fs;
      if (t <= 1 + 1e-6) {
        sampleDots.push([t, Math.cos(TAU * fSig * t), COLORS.orange, 5.5]);
      }
    }

    const aliased = fSig > fs / 2 + 1e-6;
    const curves = [[truePts, 'rgba(132, 100, 174, 0.5)', 2, true]];
    if (aliased) {
      curves.push([aliasPts, COLORS.ink, 3]);
    } else {
      curves.push([truePts, COLORS.ink, 3]);
    }

    plot('aliasPlot', [0, 1, -1.25, 1.25], curves, {
      xTicks: [0, 0.25, 0.5, 0.75, 1],
      yTicks: [-1, 0, 1],
      zeroLine: true,
      dots: sampleDots
    });

    if (!aliased) {
      $('aliasNote').textContent = `采样安全：信号 ${fSig.toFixed(1)} Hz ≤ 奈奎斯特极限 ${(fs / 2).toFixed(
        1
      )} Hz，橙色采样点唯一确定原始波形。`;
    } else {
      $('aliasNote').textContent = `发生混叠（Aliasing）！信号 ${fSig.toFixed(1)} Hz 超过了 ${(fs / 2).toFixed(
        1
      )} Hz，橙色采样点被误认成了一个 ${Math.abs(fAlias).toFixed(1)} Hz 的假低频波（实线绿）。`;
    }
  }
  listen(['aliasSigFreq', 'aliasSampleRate'], renderAliasing);
  renderAliasing();

  // ---- Inline Explainer 4B: 8-point FFT Butterfly & Complexity Comparison ----
  let branchMode = 'all';

  function renderFftFlow() {
    const c = $('expFftFlow');
    const g = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, W, H);

    const xs = [68, 198, 328, 456];
    const bitRev = [0, 4, 2, 6, 1, 5, 3, 7];
    const ys = Array.from({ length: 8 }, (_, i) => 28 + i * 31);

    const activeSet = (idx) => {
      if (branchMode === 'all') return true;
      if (branchMode === 'even') return idx < 4;
      return idx >= 4;
    };

    // Draw butterfly connections for stages 1, 2, 3
    for (let stage = 0; stage < 3; stage++) {
      const span = 1 << stage;
      const step = span * 2;
      const x0 = xs[stage];
      const x1 = xs[stage + 1];
      for (let base = 0; base < 8; base += step) {
        for (let j = 0; j < span; j++) {
          const a = base + j;
          const b = a + span;
          const highlight =
            branchMode === 'all' ||
            (stage < 2 && ((branchMode === 'even' && a < 4 && b < 4) || (branchMode === 'odd' && a >= 4 && b >= 4))) ||
            stage === 2;

          let stroke = 'rgba(77, 98, 90, 0.22)';
          let lw = 1.2;
          if (highlight) {
            if (stage === 2) stroke = COLORS.orange;
            else stroke = a < 4 ? COLORS.ink : COLORS.violet;
            lw = branchMode === 'all' ? 1.8 : 2.5;
          }
          g.strokeStyle = stroke;
          g.lineWidth = lw;
          const pairs = [
            [a, a],
            [a, b],
            [b, a],
            [b, b]
          ];
          for (const [u, v] of pairs) {
            g.beginPath();
            g.moveTo(x0, ys[u]);
            g.lineTo(x1, ys[v]);
            g.stroke();
          }
        }
      }
    }

    // Draw nodes and labels
    g.font = 'bold 11px ui-monospace, monospace';
    for (let stage = 0; stage < 4; stage++) {
      for (let i = 0; i < 8; i++) {
        const showHi =
          stage === 3 ||
          activeSet(i);
        g.fillStyle = !showHi
          ? '#b8c7bb'
          : stage === 3
            ? COLORS.orange
            : i < 4
              ? COLORS.ink
              : COLORS.violet;
        g.beginPath();
        g.arc(xs[stage], ys[i], 4.5, 0, TAU);
        g.fill();
      }
    }

    g.textAlign = 'right';
    for (let i = 0; i < 8; i++) {
      const idx = bitRev[i];
      g.fillStyle = idx % 2 === 0 ? COLORS.ink : COLORS.violet;
      g.fillText(`x[${idx}]`, xs[0] - 10, ys[i] + 4);
    }

    g.textAlign = 'left';
    for (let i = 0; i < 8; i++) {
      g.fillStyle = COLORS.dark;
      g.fillText(`X[${i}]`, xs[3] + 10, ys[i] + 4);
    }

    g.textAlign = 'center';
    g.fillStyle = COLORS.muted;
    g.font = '11px system-ui, sans-serif';
    g.fillText('重排输入', xs[0], 14);
    g.fillText('2点蝶形', (xs[0] + xs[1]) / 2, 14);
    g.fillText('4点合并', (xs[1] + xs[2]) / 2, 14);
    g.fillText('8点合并输出', (xs[2] + xs[3]) / 2, 14);
  }

  function renderCost() {
    const pow = +$('fftSizePow').value;
    const N = 1 << pow;
    const dftOps = N * N;
    const fftOps = Math.round(N * pow);
    const speedup = dftOps / fftOps;
    $('fftSizeVal').value = `N = ${N}`;

    const dftCurve = [];
    const fftCurve = [];
    for (let p = 3; p <= 12; p++) {
      const n = 1 << p;
      dftCurve.push([p, Math.log10(n * n)]);
      fftCurve.push([p, Math.log10(n * p)]);
    }

    plot(
      'fftCostPlot',
      [3, 12, 1, 7.6],
      [
        [dftCurve, COLORS.orange, 2.8],
        [fftCurve, COLORS.ink, 3]
      ],
      {
        xTicks: [3, 6, 9, 12],
        yTicks: [2, 4, 6],
        dots: [
          [pow, Math.log10(dftOps), COLORS.orange, 5.5],
          [pow, Math.log10(fftOps), COLORS.ink, 5.5]
        ],
        padding: { l: 46, r: 16, t: 18, b: 34 }
      }
    );

    $('fftCostNote').textContent = `当 N = ${N} 点（纵轴为 log₁₀ 运算量）时：直接算 DFT 需要 ${dftOps.toLocaleString()} 次乘加，FFT 只需 ${fftOps.toLocaleString()} 次，提速约 ${speedup.toFixed(
      1
    )} 倍。`;
  }

  document.querySelectorAll('[data-fft-branch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      branchMode = btn.dataset.fftBranch;
      document.querySelectorAll('[data-fft-branch]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b === btn));
      });
      renderFftFlow();
    });
  });

  $('fftSizePow').addEventListener('input', renderCost);
  renderFftFlow();
  renderCost();
}
