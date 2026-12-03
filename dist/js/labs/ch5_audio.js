import { TAU, clamp, db, fft, hannWindow } from '../math.js';
import { $, COLORS, listen, plot } from '../plot.js';

const MAX_HZ = 4000;

export function vowelDemo() {
  const rate = 16000;
  const duration = 3.6;
  const vowels = [
    [800, 1200],
    [290, 2250],
    [340, 820]
  ];
  const data = Float32Array.from({ length: rate * duration }, (_, i) => {
    const t = i / rate;
    const block = Math.floor(t / 1.2);
    const local = t % 1.2;
    if (local > 0.92) return 0;
    const [f1, f2] = vowels[block];
    const f0 = 142;
    let s = 0;
    for (let k = 1; k < 25; k++) {
      const f = k * f0;
      const gain = (0.08 + Math.exp(-Math.pow((f - f1) / 150, 2)) + 0.65 * Math.exp(-Math.pow((f - f2) / 180, 2))) / Math.sqrt(k);
      s += gain * Math.sin(TAU * f * t);
    }
    return 0.36 * s * Math.min(1, local / 0.06, (0.92 - local) / 0.12);
  });
  return { data, rate };
}

export function applyFrequencyFilter(samples, rate, type, centerHz, widthHz) {
  if (type === 'none') return samples;
  let n = 1;
  while (n < samples.length) n *= 2;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(samples);
  fft(re, im);
  for (let k = 0; k < n; k++) {
    const f = (Math.min(k, n - k) * rate) / n;
    let keep = true;
    if (type === 'notch') keep = Math.abs(f - centerHz) > widthHz;
    else if (type === 'lowpass') keep = f <= centerHz;
    else if (type === 'highpass') keep = f >= centerHz;
    if (!keep) {
      re[k] = 0;
      im[k] = 0;
    }
  }
  fft(re, im, true);
  return Float32Array.from(re.subarray(0, samples.length));
}

export function initCh5() {
  // ---- Inline Explainer 5: Sliding Hann Window & Time-Frequency Tradeoff ----
  function renderWindowExplainer() {
    const winW = +$('expWinWidth').value;
    const winPos = +$('expWinPos').value;
    $('expWinWidthVal').value = `${Math.round(winW * 1000)} ms`;
    $('expWinPosVal').value = `${winPos.toFixed(2)} s`;

    const sigPts = [];
    const envPts = [];
    const prodPts = [];
    for (let i = 0; i <= 320; i++) {
      const t = i / 320;
      // Chirp + transient burst
      const s = 0.75 * Math.sin(TAU * (4 + 20 * t) * t) * (0.4 + 0.6 * Math.exp(-Math.pow((t - 0.5) / 0.35, 2)));
      const u = (t - winPos) / winW + 0.5;
      const w = u >= 0 && u <= 1 ? 0.5 * (1 - Math.cos(TAU * u)) : 0;
      sigPts.push([t, s]);
      envPts.push([t, w]);
      prodPts.push([t, s * w]);
    }

    plot(
      'expWindowWave',
      [0, 1, -1.15, 1.15],
      [
        [sigPts, 'rgba(77, 98, 90, 0.38)', 1.8],
        [envPts, COLORS.orange, 2.2, true],
        [prodPts, COLORS.ink, 2.8]
      ],
      { xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [-1, 0, 1], zeroLine: true, padding: { l: 44, r: 16, t: 14, b: 32 } }
    );

    // Heisenberg time-frequency tile: area dt * df = constant
    const tc = $('expWindowTile');
    const g = tc.getContext('2d');
    const W = tc.width;
    const H = tc.height;
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, W, H);

    const l = 52;
    const r = W - 20;
    const t = 22;
    const b = H - 36;
    g.strokeStyle = '#c4d4c6';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(l, t);
    g.lineTo(l, b);
    g.lineTo(r, b);
    g.stroke();

    g.fillStyle = COLORS.muted;
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('时间不确定度 Δt（窗越宽越宽）', (l + r) / 2, H - 10);
    g.save();
    g.translate(16, (t + b) / 2);
    g.rotate(-Math.PI / 2);
    g.fillText('频率不确定度 Δf', 0, 0);
    g.restore();

    // Normalized box dimensions: area constant ~ 0.11 of plot area
    const boxW = clamp(winW / 0.65, 0.14, 0.88) * (r - l);
    const area = 0.22 * (r - l) * (b - t);
    const boxH = clamp(area / boxW, 24, (b - t) * 0.85);
    const cx = l + (r - l) * 0.5;
    const cy = t + (b - t) * 0.5;

    g.fillStyle = 'rgba(18, 96, 79, 0.22)';
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 2.5;
    g.fillRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
    g.strokeRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);

    g.fillStyle = COLORS.dark;
    g.font = 'bold 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('Δt · Δf ≥ 常数', cx, cy + 4);
  }
  listen(['expWinWidth', 'expWinPos'], renderWindowExplainer);
  renderWindowExplainer();

  // ---- Lab 5: Interactive STFT Spectrogram & Audio Filter Workshop ----
  let audioContext = null;
  let playing = null;
  let example = null;
  let uploaded = null;
  let recorded = null;
  let activeAudio = null;
  let frames = [];
  let heatmap = null;
  let audioRevision = 0;

  function getAudioCtx() {
    audioContext ??= new AudioContext();
    return audioContext;
  }

  function stopAudio() {
    if (!playing) return;
    try {
      playing.stop();
    } catch {}
    playing = null;
    $('play').textContent = '▶ 播放当前音频';
  }

  function decode(bytes) {
    return new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes);
  }

  function mono(buffer) {
    const rate = buffer.sampleRate;
    const data = new Float32Array(Math.min(buffer.length, rate * 8));
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const channel = buffer.getChannelData(ch);
      for (let i = 0; i < data.length; i++) data[i] += channel[i] / buffer.numberOfChannels;
    }
    return { data, rate };
  }

  function computeFilteredAudio() {
    const mode = $('audioMode').value;
    let base = null;
    let label = '';

    if (mode === 'upload' && uploaded) {
      base = uploaded;
      label = '本地音频';
    } else if (mode === 'mic' && recorded) {
      base = recorded;
      label = '麦克风录音';
    } else if (example) {
      if (mode === 'noisy') {
        const { data, rate } = example;
        base = {
          data: Float32Array.from(data, (s, i) => s + 0.18 * Math.sin(TAU * 1000 * (i / rate))),
          rate
        };
        label = example.synthetic ? '合成元音 + 1 kHz 啸叫' : '示例语音 + 1 kHz 啸叫';
      } else {
        base = example;
        label = example.synthetic ? '合成元音「啊、衣、乌」' : '普通话示例「啊、衣、乌，傅立叶变换」';
      }
    }

    if (!base) {
      activeAudio = null;
      return;
    }

    const filterType = $('audioFilterType').value;
    const centerHz = +$('audioFilterFreq').value;
    const widthHz = +$('audioFilterWidth').value;

    $('audioFilterFreq').disabled = filterType === 'none';
    $('audioFilterWidth').disabled = filterType !== 'notch';
    $('audioFilterFreqVal').value = filterType === 'none' ? '—' : `${centerHz} Hz`;
    $('audioFilterWidthVal').value = filterType !== 'notch' ? '—' : `±${widthHz} Hz`;

    const filteredData = applyFrequencyFilter(base.data, base.rate, filterType, centerHz, widthHz);
    activeAudio = { data: filteredData, rate: base.rate };

    const filterLabels = {
      none: '未滤波',
      notch: `陷波 ${centerHz} ± ${widthHz} Hz`,
      lowpass: `低通 ≤ ${centerHz} Hz`,
      highpass: `高通 ≥ ${centerHz} Hz`
    };
    $('audioStatus').textContent = `${label} · ${filterLabels[filterType]}`;
  }

  function renderSpectrogram() {
    if (!activeAudio) return;
    const { data, rate } = activeAudio;
    const n = 2 ** +$('window').value;
    const duration = data.length / rate;
    const max = Math.min(MAX_HZ, rate / 2);
    const size = Math.min(470, Math.max(2, Math.ceil(data.length / (n / 4))));
    const weights = hannWindow(n);
    const weightSum = weights.reduce((a, b) => a + b, 0);
    const r = new Float64Array(n);
    const im = new Float64Array(n);

    frames = Array.from({ length: size }, (_, col) => {
      const start = Math.round((col / (size - 1)) * (data.length - 1)) - n / 2;
      for (let i = 0; i < n; i++) r[i] = (data[start + i] ?? 0) * weights[i];
      im.fill(0);
      fft(r, im);
      return Float64Array.from({ length: n / 2 + 1 }, (_, k) =>
        db((Math.hypot(r[k], im[k]) * (k === 0 || k === n / 2 ? 1 : 2)) / weightSum)
      );
    });

    const c = $('spectrogram');
    const g = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const top = 12;
    const left = 65;
    const bottom = h - 37;
    const right = w - 20;
    const grid = g.createImageData(right - left, bottom - top);

    for (let y = 0; y < grid.height; y++) {
      const k = Math.round(((1 - y / (grid.height - 1)) * max * n) / rate);
      for (let x = 0; x < grid.width; x++) {
        const a = clamp((frames[Math.round((x / (grid.width - 1)) * (size - 1))][k] + 65) / 55, 0, 1);
        const i = (y * grid.width + x) * 4;
        grid.data[i] = 12 + 240 * a * a;
        grid.data[i + 1] = 34 + 207 * a;
        grid.data[i + 2] = 33 + 113 * a;
        grid.data[i + 3] = 255;
      }
    }

    g.fillStyle = '#f6f9f3';
    g.fillRect(0, 0, w, h);
    g.putImageData(grid, left, top);

    // Highlight filtered band faintly
    const fType = $('audioFilterType').value;
    const fCenter = +$('audioFilterFreq').value;
    const fWidth = +$('audioFilterWidth').value;
    const fy = (hz) => bottom - ((bottom - top) * clamp(hz, 0, max)) / max;
    if (fType !== 'none') {
      g.fillStyle = 'rgba(194, 102, 50, 0.22)';
      if (fType === 'notch') {
        const yTop = fy(fCenter + fWidth);
        const yBot = fy(fCenter - fWidth);
        g.fillRect(left, yTop, right - left, Math.max(2, yBot - yTop));
      } else if (fType === 'lowpass') {
        g.fillRect(left, top, right - left, fy(fCenter) - top);
      } else if (fType === 'highpass') {
        g.fillRect(left, fy(fCenter), right - left, bottom - fy(fCenter));
      }
    }

    g.fillStyle = '#486056';
    g.font = '16px ui-monospace, monospace';
    g.textAlign = 'right';
    for (let f = 0; f <= max; f += 1000) g.fillText(f, left - 7, bottom - ((bottom - top) * f) / max + 5);
    g.textAlign = 'center';
    for (let i = 0; i <= 4; i++) g.fillText(((duration * i) / 4).toFixed(2), left + ((right - left) * i) / 4, bottom + 23);

    heatmap = g.getImageData(0, 0, w, h);
    $('windowVal').value = `${n} 点 · ${((n / rate) * 1000).toFixed(0)} ms · Δf ${(rate / n).toFixed(1)} Hz`;
    drawFrame();
  }

  function drawFrame() {
    if (!activeAudio || !heatmap) return;
    const at = +$('frame').value / 1000;
    const { data, rate } = activeAudio;
    const c = $('spectrogram');
    const g = c.getContext('2d');
    g.putImageData(heatmap, 0, 0);
    const x = 65 + (c.width - 85) * at;
    g.strokeStyle = '#ffbb81';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, 12);
    g.lineTo(x, c.height - 37);
    g.stroke();

    $('frameVal').value = `${((at * data.length) / rate).toFixed(2)} s`;
    const spectrum = frames[Math.round(at * (frames.length - 1))];
    const n = (spectrum.length - 1) * 2;
    const max = Math.min(MAX_HZ, rate / 2);
    const points = Array.from(spectrum, (v, k) => [(k * rate) / n, v]).filter(([f]) => f <= max);
    plot('slice', [0, max, -80, 0], [[points, COLORS.ink, 2.4]], {
      xTicks: [0, 1000, 2000, 3000, 4000].filter((f) => f <= max),
      yTicks: [-80, -60, -40, -20, 0]
    });
  }

  function updateAllAudio() {
    stopAudio();
    computeFilteredAudio();
    $('play').disabled = !activeAudio;
    renderSpectrogram();
  }

  async function loadExample() {
    try {
      const res = await fetch('speech.wav');
      if (!res.ok) throw new Error('Missing example');
      example = mono(await decode(await res.arrayBuffer()));
      if (example.data.length < 8000) throw new Error('Empty example');
    } catch {
      example = { ...vowelDemo(), synthetic: true };
      $('audioMode').options[0].textContent = '合成元音 · 啊、衣、乌';
    }
    updateAllAudio();
  }

  $('audioFile').addEventListener('change', async () => {
    const file = $('audioFile').files[0];
    const revision = ++audioRevision;
    if (!file) return;
    try {
      const decoded = mono(await decode(await file.arrayBuffer()));
      if (revision !== audioRevision) return;
      if (!decoded.data.length) throw new Error('Empty file');
      uploaded = decoded;
      $('audioMode').options[2].disabled = false;
      $('audioMode').value = 'upload';
      updateAllAudio();
    } catch {
      if (revision === audioRevision) $('audioStatus').textContent = '无法读取该音频，请尝试 WAV 或 MP3 文件。';
    }
  });

  $('audioMic').addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      $('audioStatus').textContent = '当前浏览器或安全上下文不支持麦克风录音，可使用示例或本地文件。';
      return;
    }
    const btn = $('audioMic');
    btn.disabled = true;
    btn.textContent = '● 录音中 (3s)…';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        try {
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          recorded = mono(await decode(await blob.arrayBuffer()));
          $('audioMode').options[3].disabled = false;
          $('audioMode').value = 'mic';
          updateAllAudio();
        } catch {
          $('audioStatus').textContent = '录音解码失败，请重试或上传本地音频。';
        } finally {
          btn.disabled = false;
          btn.textContent = '🎙 录制 3 秒';
        }
      };
      rec.start();
      setTimeout(() => {
        if (rec.state === 'recording') rec.stop();
      }, 3000);
    } catch {
      $('audioStatus').textContent = '未能获取麦克风权限，可继续使用内置示例或本地音频。';
      btn.disabled = false;
      btn.textContent = '🎙 录制 3 秒';
    }
  });

  $('play').addEventListener('click', async () => {
    if (playing) {
      stopAudio();
      return;
    }
    try {
      const context = getAudioCtx();
      await context.resume();
      if (playing || !activeAudio) return;
      const { data, rate } = activeAudio;
      const buffer = context.createBuffer(1, data.length, rate);
      buffer.copyToChannel(data, 0);
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = 0.58;
      source.connect(gain).connect(context.destination);
      source.onended = () => {
        if (playing === source) {
          playing = null;
          $('play').textContent = '▶ 播放当前音频';
        }
      };
      source.start();
      playing = source;
      $('play').textContent = '■ 停止';
    } catch {
      $('audioStatus').textContent = '浏览器无法播放音频，语谱图仍可交互。';
    }
  });

  $('spectrogram').addEventListener('click', (event) => {
    const box = $('spectrogram').getBoundingClientRect();
    const w = $('spectrogram').width;
    const ratio = (((event.clientX - box.left) / box.width) * w - 65) / (w - 85);
    $('frame').value = Math.round(clamp(ratio, 0, 1) * 1000);
    drawFrame();
  });

  listen(['audioMode', 'audioFilterType', 'audioFilterFreq', 'audioFilterWidth'], updateAllAudio);
  $('window').addEventListener('input', renderSpectrogram);
  $('frame').addEventListener('input', drawFrame);

  $('play').disabled = true;
  loadExample();

  return {
    getExampleAudio: () => example || vowelDemo()
  };
}
