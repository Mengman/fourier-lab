import { TAU, clamp } from '../math.js';
import { $, COLORS, canvasPos, listen, plot } from '../plot.js';

function oddTriangle(x, p) {
  let u = ((x % 2) + 2) % 2;
  let sign = 1;
  if (u > 1) {
    u = 2 - u;
    sign = -1;
  }
  const val = u <= p ? u / p : (1 - u) / (1 - p);
  return sign * val;
}

function triangleHarmonics(p, count) {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    const denom = n * n * Math.PI * Math.PI * p * (1 - p);
    return (2 * Math.sin(n * Math.PI * p)) / denom;
  });
}

export function initCh1() {
  // ---- Inline Explainer 1: D'Alembert traveling waves vs Bernoulli standing waves ----
  let playingDual = false;
  let rafDual = null;
  let lastDualTs = 0;
  let dualTime = +$('expWaveTime').value;

  function drawDual() {
    const t = dualTime;
    $('expWaveTime').value = t.toFixed(3);
    $('expWaveTimeVal').value = `t = ${t.toFixed(2)}`;
    const p = 0.34;
    const nPts = 180;
    const xs = Array.from({ length: nPts + 1 }, (_, i) => i / nPts);

    // D'Alembert: 0.5*f(x - 2t) + 0.5*f(x + 2t)
    const c = 2;
    const rightWave = xs.map((x) => [x, 0.5 * oddTriangle(x - c * t, p)]);
    const leftWave = xs.map((x) => [x, 0.5 * oddTriangle(x + c * t, p)]);
    const dalembertSum = xs.map((x, i) => [x, rightWave[i][1] + leftWave[i][1]]);

    plot(
      'expWaveDualLeft',
      [0, 1, -1.15, 1.15],
      [
        [rightWave, 'rgba(132, 100, 174, 0.65)', 2, true],
        [leftWave, 'rgba(194, 102, 50, 0.65)', 2, true],
        [dalembertSum, COLORS.ink, 3]
      ],
      { xTicks: [0, 0.5, 1], yTicks: [-1, 0, 1], zeroLine: true, padding: { l: 44, r: 16, t: 14, b: 32 } }
    );

    // Bernoulli: sum of standing modes n = 1..15
    const coeffs = triangleHarmonics(p, 15);
    const mode1 = xs.map((x) => [x, coeffs[0] * Math.sin(Math.PI * x) * Math.cos(Math.PI * c * t)]);
    const mode2 = xs.map((x) => [x, coeffs[1] * Math.sin(2 * Math.PI * x) * Math.cos(2 * Math.PI * c * t)]);
    const mode3 = xs.map((x) => [x, coeffs[2] * Math.sin(3 * Math.PI * x) * Math.cos(3 * Math.PI * c * t)]);
    const bernoulliSum = xs.map((x) => {
      let s = 0;
      for (let k = 0; k < coeffs.length; k++) {
        const n = k + 1;
        s += coeffs[k] * Math.sin(n * Math.PI * x) * Math.cos(n * Math.PI * c * t);
      }
      return [x, s];
    });

    plot(
      'expWaveDualRight',
      [0, 1, -1.15, 1.15],
      [
        [mode1, 'rgba(132, 100, 174, 0.5)', 1.8, true],
        [mode2, 'rgba(194, 102, 50, 0.5)', 1.8, true],
        [mode3, 'rgba(77, 98, 90, 0.45)', 1.6, true],
        [bernoulliSum, COLORS.ink, 3]
      ],
      { xTicks: [0, 0.5, 1], yTicks: [-1, 0, 1], zeroLine: true, padding: { l: 44, r: 16, t: 14, b: 32 } }
    );
  }

  function stepDual(ts) {
    if (!playingDual) return;
    if (!lastDualTs) lastDualTs = ts;
    const dt = Math.min(0.05, (ts - lastDualTs) / 1000);
    lastDualTs = ts;
    dualTime = (dualTime + dt * 0.35) % 1;
    $('expWaveTime').value = dualTime.toFixed(3);
    drawDual();
    rafDual = requestAnimationFrame(stepDual);
  }

  $('expWavePlay').addEventListener('click', () => {
    playingDual = !playingDual;
    $('expWavePlay').textContent = playingDual ? '⏸ 暂停动画' : '▶ 播放波动动画';
    if (playingDual) {
      lastDualTs = 0;
      rafDual = requestAnimationFrame(stepDual);
    } else if (rafDual) {
      cancelAnimationFrame(rafDual);
    }
  });
  $('expWaveTime').addEventListener('input', () => {
    dualTime = +$('expWaveTime').value;
    drawDual();
  });
  drawDual();

  // ---- Lab 1: Plucked String & Harmonic Synthesizer ----
  const sliderIds = ['strH1', 'strH2', 'strH3', 'strH4', 'strH5', 'strH6', 'strH7', 'strH8'];
  let harmonicSigns = [1, 1, 1, 1, 1, 1, 1, 1];
  let stringAnimating = true;
  let phaseT = 0;
  let lastStringTs = 0;
  let audioCtx = null;
  let activeOsc = null;
  let activeGain = null;

  function getAmpsSigned() {
    return sliderIds.map((id, i) => +$(id).value * harmonicSigns[i]);
  }

  function applyPluck(p) {
    const coeffs = triangleHarmonics(p, 8);
    const maxAbs = Math.max(...coeffs.map(Math.abs), 1e-6);
    coeffs.forEach((c, i) => {
      harmonicSigns[i] = c >= 0 ? 1 : -1;
      $(sliderIds[i]).value = clamp(Math.abs(c) / maxAbs, 0, 1).toFixed(2);
    });
    $('stringPluckPos').value = p.toFixed(2);
    updateAudioWave();
    renderStringLab();
  }

  const STR_PRESETS = {
    pluck: () => applyPluck(+$('stringPluckPos').value),
    pure: () => {
      harmonicSigns = [1, 1, 1, 1, 1, 1, 1, 1];
      [1, 0, 0, 0, 0, 0, 0, 0].forEach((v, i) => ($(sliderIds[i]).value = v));
    },
    square: () => {
      harmonicSigns = [1, 1, 1, 1, 1, 1, 1, 1];
      [1, 0, 0.33, 0, 0.2, 0, 0.14, 0].forEach((v, i) => ($(sliderIds[i]).value = v));
    },
    saw: () => {
      harmonicSigns = [1, -1, 1, -1, 1, -1, 1, -1];
      [1, 0.5, 0.33, 0.25, 0.2, 0.17, 0.14, 0.12].forEach((v, i) => ($(sliderIds[i]).value = v));
    },
    triangle: () => {
      harmonicSigns = [1, 1, -1, 1, 1, 1, -1, 1];
      [1, 0, 0.11, 0, 0.04, 0, 0.02, 0].forEach((v, i) => ($(sliderIds[i]).value = v));
    }
  };

  function updateAudioWave() {
    if (!audioCtx || !activeOsc) return;
    const amps = getAmpsSigned();
    const real = new Float32Array(amps.length + 1);
    const imag = new Float32Array(amps.length + 1);
    amps.forEach((a, i) => {
      imag[i + 1] = a;
    });
    const wave = audioCtx.createPeriodicWave(real, imag);
    activeOsc.setPeriodicWave(wave);
    activeOsc.frequency.setTargetAtTime(+$('stringFreq').value, audioCtx.currentTime, 0.02);
  }

  function stopTone() {
    if (!audioCtx || !activeOsc || !activeGain) return;
    const now = audioCtx.currentTime;
    activeGain.gain.cancelScheduledValues(now);
    activeGain.gain.setValueAtTime(activeGain.gain.value, now);
    activeGain.gain.linearRampToValueAtTime(0.0001, now + 0.03);
    const oscToStop = activeOsc;
    setTimeout(() => {
      try {
        oscToStop.stop();
        oscToStop.disconnect();
      } catch {}
    }, 45);
    activeOsc = null;
    activeGain = null;
    $('stringPlay').textContent = '▶ 试听当前音色';
  }

  async function toggleTone() {
    if (activeOsc) {
      stopTone();
      return;
    }
    try {
      audioCtx ??= new AudioContext();
      await audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const amps = getAmpsSigned();
      const real = new Float32Array(amps.length + 1);
      const imag = new Float32Array(amps.length + 1);
      amps.forEach((a, i) => {
        imag[i + 1] = a;
      });
      osc.setPeriodicWave(audioCtx.createPeriodicWave(real, imag));
      osc.frequency.value = +$('stringFreq').value;
      gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0.18, audioCtx.currentTime + 0.025);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start();
      activeOsc = osc;
      activeGain = gain;
      $('stringPlay').textContent = '■ 停止发声';
    } catch {
      $('stringNote').textContent = '浏览器禁止或不支持 Web Audio 发声，波形和频谱仍可正常交互。';
    }
  }

  function renderStringLab() {
    const amps = getAmpsSigned();
    sliderIds.forEach((id, i) => {
      $(`${id}Val`).value = (+$(id).value).toFixed(2);
    });
    const p = +$('stringPluckPos').value;
    $('stringPluckPosVal').value = `${Math.round(p * 100)}% 处`;
    const f0 = +$('stringFreq').value;
    $('stringFreqVal').value = `${f0} Hz`;

    const xs = Array.from({ length: 161 }, (_, i) => i / 160);
    const maxSum = amps.reduce((s, a) => s + Math.abs(a), 0) || 1;
    const norm = 0.9 / Math.max(1, maxSum * 0.72);

    const curves = [];
    // Show first 3 harmonics lightly
    const modeColors = ['rgba(132,100,174,0.45)', 'rgba(194,102,50,0.4)', 'rgba(77,98,90,0.35)'];
    for (let k = 0; k < 3; k++) {
      if (Math.abs(amps[k]) < 0.02) continue;
      const n = k + 1;
      const pts = xs.map((x) => [x, amps[k] * norm * Math.sin(n * Math.PI * x) * Math.cos(n * phaseT)]);
      curves.push([pts, modeColors[k], 1.7, true]);
    }

    const totalPts = xs.map((x) => {
      let y = 0;
      for (let k = 0; k < amps.length; k++) {
        const n = k + 1;
        y += amps[k] * norm * Math.sin(n * Math.PI * x) * Math.cos(n * phaseT);
      }
      return [x, y];
    });
    curves.push([totalPts, COLORS.ink, 3.2]);

    plot('stringCanvas', [0, 1, -1.2, 1.2], curves, {
      xTicks: [0, 0.25, 0.5, 0.75, 1],
      yTicks: [-1, 0, 1],
      zeroLine: true,
      dots: [[p, 0, COLORS.orange, 4]]
    });

    const bars = amps.map((a, i) => [i + 1, Math.abs(a), a < 0 ? COLORS.orange : COLORS.ink, 5]);
    plot('stringSpec', [0.5, 8.5, 0, 1.15], [], {
      xTicks: [1, 2, 3, 4, 5, 6, 7, 8],
      yTicks: [0, 0.5, 1],
      bars
    });

    const activeCount = amps.filter((a) => Math.abs(a) > 0.05).length;
    $('stringNote').textContent = `当前基频 ${f0} Hz，共激活 ${activeCount} 阶谐波（点击左图琴弦任意位置可直接拨弦）。偶次谐波越强，声音越明亮；奇次谐波主导时更空灵。`;
  }

  function tickString(ts) {
    if (stringAnimating) {
      if (!lastStringTs) lastStringTs = ts;
      const dt = Math.min(0.05, (ts - lastStringTs) / 1000);
      lastStringTs = ts;
      phaseT += dt * 4.2;
      renderStringLab();
    }
    requestAnimationFrame(tickString);
  }

  let draggingString = false;
  const sc = $('stringCanvas');
  function pluckFromEvent(evt) {
    const pos = canvasPos(sc, evt);
    const p = clamp((pos.x - 54) / (sc.width - 74), 0.08, 0.92);
    applyPluck(p);
  }
  sc.addEventListener('pointerdown', (e) => {
    draggingString = true;
    sc.setPointerCapture(e.pointerId);
    pluckFromEvent(e);
  });
  sc.addEventListener('pointermove', (e) => {
    if (draggingString) pluckFromEvent(e);
  });
  sc.addEventListener('pointerup', () => {
    draggingString = false;
  });

  $('stringPluckPos').addEventListener('input', () => applyPluck(+$('stringPluckPos').value));
  listen(sliderIds, () => {
    updateAudioWave();
    renderStringLab();
  });
  $('stringFreq').addEventListener('input', () => {
    updateAudioWave();
    renderStringLab();
  });
  document.querySelectorAll('[data-str-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fn = STR_PRESETS[btn.dataset.strPreset];
      if (fn) {
        fn();
        updateAudioWave();
        renderStringLab();
      }
    });
  });
  $('stringPlay').addEventListener('click', toggleTone);

  applyPluck(0.28);
  requestAnimationFrame(tickString);
}
