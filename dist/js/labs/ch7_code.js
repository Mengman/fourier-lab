import { TAU, fft2 } from '../math.js';
import { $, COLORS, plot } from '../plot.js';
import { IMAGE_SIDE, makeImage } from './ch6_image.js';
import { applyFrequencyFilter } from './ch5_audio.js';

export function initCh7({ getExampleAudio }) {
  const testSignal32 = Float64Array.from(
    { length: 32 },
    (_, n) => Math.cos((TAU * 3 * n) / 32) + 0.6 * Math.cos((TAU * 7 * n) / 32)
  );

  const tasks = [
    {
      title: '挑战 01 · 手写一维 DFT 核心循环',
      text: '补全循环中的乘加计算，求出第 k 个频点的未归一化幅度 |X[k]|。通过测试后，下方画布会用你的函数实时绘出混合信号的频谱！',
      starter:
        'function dftBin(samples, k) {\n  const N = samples.length;\n  let re = 0, im = 0;\n  for (let n = 0; n < N; n++) {\n    // TODO: 累加 samples[n] 与 cos/sin 的乘积\n    \n  }\n  return Math.hypot(re, im);\n}',
      hint: '角频率 angle = (2 * Math.PI * k * n) / N。实部累加 samples[n] * Math.cos(angle)，虚部累减 samples[n] * Math.sin(angle)。',
      solution:
        'function dftBin(samples, k) {\n  const N = samples.length;\n  let re = 0, im = 0;\n  for (let n = 0; n < N; n++) {\n    const angle = (2 * Math.PI * k * n) / N;\n    re += samples[n] * Math.cos(angle);\n    im -= samples[n] * Math.sin(angle);\n  }\n  return Math.hypot(re, im);\n}',
      cases: [
        [[1, 1, 1, 1], 0],
        [[1, 0, -1, 0], 1],
        [[0, 1, 0, -1], 1],
        [[3, 2, 1, 2], 1],
        [[3, 2, 1, 2], 2]
      ],
      expected: [4, 2, 2, 2, 0],
      fn: 'dftBin'
    },
    {
      title: '挑战 02 · 编写图像频域去网格掩膜',
      text: '实现 imageMask(u, v)：(u, v) 是以频谱中心为原点的坐标。把距离 (±22, 0) 或 (0, ±22) 不超过 2 的频点返回 0（消除周期网格），其余返回 1。通过后直接对风景图去噪！',
      starter:
        'function imageMask(u, v) {\n  const peaks = [[22, 0], [-22, 0], [0, 22], [0, -22]];\n  // TODO: 若 (u, v) 到任意一个 peak 的距离 <= 2，返回 0\n  return 1;\n}',
      hint: '遍历 peaks 中的每个 [pu, pv]，用 Math.hypot(u - pu, v - pv) <= 2 判断是否命中。',
      solution:
        'function imageMask(u, v) {\n  const peaks = [[22, 0], [-22, 0], [0, 22], [0, -22]];\n  for (const [pu, pv] of peaks) {\n    if (Math.hypot(u - pu, v - pv) <= 2) return 0;\n  }\n  return 1;\n}',
      cases: [
        [22, 0],
        [-22, 0],
        [0, 21],
        [0, -23],
        [0, 0],
        [10, 10]
      ],
      expected: [0, 0, 0, 0, 1, 1],
      fn: 'imageMask'
    },
    {
      title: '挑战 03 · 编写音频对称陷波滤波器',
      text: '实现 notchGain(freq, center, width)：若带符号频率 freq 靠近 +center 或 −center（距离不超过 width）返回 0，否则返回 1。通过后可直接试听你代码降噪后的语音！',
      starter:
        'function notchGain(freq, center, width) {\n  // TODO: 对称处理正负频率，落入 [center - width, center + width] 返回 0\n  return 1;\n}',
      hint: '先取 Math.abs(freq)，再比较 Math.abs(Math.abs(freq) - center) <= width。',
      solution:
        'function notchGain(freq, center, width) {\n  return Math.abs(Math.abs(freq) - center) <= width ? 0 : 1;\n}',
      cases: [
        [1000, 1000, 20],
        [-1015, 1000, 20],
        [980, 1000, 20],
        [-975, 1000, 20],
        [300, 1000, 20],
        [440, 440, 5]
      ],
      expected: [0, 0, 0, 1, 1, 0],
      fn: 'notchGain'
    }
  ];

  let currentTask = 0;
  let runId = 0;
  let audioCtx = null;
  let codeFilteredBuffer = null;
  const drafts = tasks.map((t) => t.starter);
  const results = tasks.map(() => '准备就绪。补完函数后点击「运行测试并预览效果」。');

  function clearPreview(msg) {
    const c = $('codeCanvas');
    const g = c.getContext('2d');
    g.fillStyle = COLORS.paper;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = COLORS.muted;
    g.font = '14px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(msg, c.width / 2, c.height / 2);
    $('codePlayAudio').hidden = true;
  }

  function setTask(index) {
    currentTask = index;
    const task = tasks[index];
    $('taskTitle').textContent = task.title;
    $('taskText').textContent = task.text;
    $('editor').value = drafts[index];
    $('hint').textContent = task.hint;
    $('solution').textContent = task.solution;
    $('testOut').textContent = results[index];
    $('answer').open = false;
    $('codePreviewCaption').textContent = '实时效果预览区（通过测试后渲染你的算法输出）';
    clearPreview('运行并通过当前题目测试后，这里会展示你的算法实际处理结果');
    document.querySelectorAll('[data-task]').forEach((el) => {
      el.setAttribute('aria-pressed', String(+el.dataset.task === index));
    });
  }

  function evaluateInWorker(code, fnName, callArgsList) {
    const script = `self.onmessage = ({ data }) => {
      try {
        const fn = new Function(data.code + "\\nreturn " + data.fn)();
        postMessage({ values: data.cases.map((args) => fn(...args)) });
      } catch (err) {
        postMessage({ error: String(err) });
      }
    };`;
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
      let worker;
      let timer;
      const finish = (cb, val) => {
        clearTimeout(timer);
        worker?.terminate();
        URL.revokeObjectURL(url);
        cb(val);
      };
      try {
        worker = new Worker(url);
        timer = setTimeout(() => finish(reject, new Error('运行超过 1.5 秒，请检查循环条件。')), 1500);
        worker.onmessage = ({ data }) =>
          data.error ? finish(reject, new Error(data.error)) : finish(resolve, data.values);
        worker.onerror = () => finish(reject, new Error('浏览器无法启动练习沙盒。'));
        worker.postMessage({ code, fn: fnName, cases: callArgsList });
      } catch (err) {
        finish(reject, err);
      }
    });
  }

  async function renderLiveOutcome(index, code) {
    if (index === 0) {
      const sampleArr = Array.from(testSignal32);
      const binCases = Array.from({ length: 16 }, (_, k) => [sampleArr, k]);
      const mags = await evaluateInWorker(code, 'dftBin', binCases);
      const bars = mags.map((m, k) => [k, (2 * m) / 32, COLORS.ink, 4.5]);
      plot('codeCanvas', [0, 15, 0, 1.2], [], {
        xTicks: [0, 3, 7, 11, 15],
        yTicks: [0, 0.5, 1],
        bars
      });
      $('codePreviewCaption').textContent = '你的 dftBin() 计算出的 32 点混合信号（3 Hz + 0.6×7 Hz）频谱：';
    } else if (index === 1) {
      const half = IMAGE_SIDE / 2;
      const coords = [];
      for (let y = -half; y < half; y++) {
        for (let x = -half; x < half; x++) coords.push([x, y]);
      }
      const maskVals = await evaluateInWorker(code, 'imageMask', coords);
      const orig = makeImage('scene', IMAGE_SIDE);
      const re = orig.slice();
      const im = new Float64Array(re.length);
      fft2(re, im, IMAGE_SIDE);

      let idx = 0;
      for (let y = -half; y < half; y++) {
        for (let x = -half; x < half; x++) {
          const keep = maskVals[idx++] ? 1 : 0;
          const k = ((y + IMAGE_SIDE) % IMAGE_SIDE) * IMAGE_SIDE + ((x + IMAGE_SIDE) % IMAGE_SIDE);
          re[k] *= keep;
          im[k] *= keep;
        }
      }
      fft2(re, im, IMAGE_SIDE, true);

      const c = $('codeCanvas');
      const g = c.getContext('2d');
      g.fillStyle = COLORS.paper;
      g.fillRect(0, 0, c.width, c.height);

      const drawSmall = (arr, ox, label) => {
        const tmp = document.createElement('canvas');
        tmp.width = IMAGE_SIDE;
        tmp.height = IMAGE_SIDE;
        const tg = tmp.getContext('2d');
        const img = tg.createImageData(IMAGE_SIDE, IMAGE_SIDE);
        for (let i = 0; i < arr.length; i++) {
          const v = Math.max(0, Math.min(255, arr[i]));
          img.data.set([v, v, v, 255], i * 4);
        }
        tg.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = false;
        g.drawImage(tmp, ox, 16, 172, 172);
        g.fillStyle = COLORS.dark;
        g.font = 'bold 13px system-ui, sans-serif';
        g.textAlign = 'center';
        g.fillText(label, ox + 86, 206);
      };
      drawSmall(orig, 95, '滤波前（带网格干扰）');
      drawSmall(re, 373, '你的 imageMask() 逆变换结果');
      $('codePreviewCaption').textContent = '图像实战对比：网格亮点已被你的掩膜函数精准抹除！';
    } else if (index === 2) {
      const ex = getExampleAudio();
      const noisy = Float32Array.from(ex.data, (s, i) => s + 0.18 * Math.sin((TAU * 1000 * i) / ex.rate));
      // Use user's notchGain at 1000 Hz +/- 22 Hz
      const probeFreqs = [];
      for (let f = 0; f <= 2000; f += 25) probeFreqs.push([f, 1000, 22]);
      const gains = await evaluateInWorker(code, 'notchGain', probeFreqs);
      const curve = gains.map((val, i) => [i * 25, val]);
      plot('codeCanvas', [0, 2000, -0.1, 1.2], [[curve, COLORS.ink, 3]], {
        xTicks: [0, 500, 1000, 1500, 2000],
        yTicks: [0, 0.5, 1],
        zeroLine: true
      });
      codeFilteredBuffer = {
        data: applyFrequencyFilter(noisy, ex.rate, 'notch', 1000, 22),
        rate: ex.rate
      };
      $('codePreviewCaption').textContent = '你的 notchGain() 频率响应曲线（1000 Hz 附近已归零），可点击下方按钮试听降噪语音：';
      $('codePlayAudio').hidden = false;
    }
  }

  $('run').addEventListener('click', async () => {
    const id = ++runId;
    const index = currentTask;
    const task = tasks[index];
    const code = $('editor').value;
    $('run').disabled = true;
    $('testOut').textContent = '正在沙盒中运行测试…';

    let resultText;
    let allPassed = false;
    try {
      const values = await evaluateInWorker(code, task.fn, task.cases);
      let passed = 0;
      const lines = task.cases.map((args, i) => {
        const got = values[i];
        const want = task.expected[i];
        const ok = typeof got === 'number' && Math.abs(got - want) < 1e-6;
        passed += Number(ok);
        const argStr = args.map((a) => (Array.isArray(a) ? `[${a.join(',')}]` : String(a))).join(', ');
        return `${ok ? '✓' : '✗'} ${task.fn}(${argStr}) → ${Number.isFinite(got) ? got.toFixed(3) : String(got)}${
          ok ? '' : `（预期 ${want}）`
        }`;
      });
      allPassed = passed === lines.length;
      resultText = `${passed}/${lines.length} 通过\n${lines.join('\n')}`;
    } catch (err) {
      resultText = `运行错误 · ${err.message}`;
    }

    if (id === runId) {
      results[index] = resultText;
      if (currentTask === index) {
        $('testOut').textContent = resultText;
        if (allPassed) {
          await renderLiveOutcome(index, code);
        } else {
          clearPreview('还有测试用例未通过，修改后再运行即可看到效果');
        }
      }
    }
    $('run').disabled = false;
  });

  $('reset').addEventListener('click', () => {
    runId++;
    drafts[currentTask] = tasks[currentTask].starter;
    results[currentTask] = '已重置。补完函数后点击运行测试。';
    setTask(currentTask);
  });

  $('codePlayAudio').addEventListener('click', async () => {
    if (!codeFilteredBuffer) return;
    try {
      audioCtx ??= new AudioContext();
      await audioCtx.resume();
      const { data, rate } = codeFilteredBuffer;
      const buf = audioCtx.createBuffer(1, data.length, rate);
      buf.copyToChannel(data, 0);
      const src = audioCtx.createBufferSource();
      const gain = audioCtx.createGain();
      src.buffer = buf;
      gain.gain.value = 0.55;
      src.connect(gain).connect(audioCtx.destination);
      src.start();
    } catch {}
  });

  $('editor').addEventListener('input', () => {
    drafts[currentTask] = $('editor').value;
  });
  document.querySelectorAll('[data-task]').forEach((el) => {
    el.addEventListener('click', () => setTask(+el.dataset.task));
  });

  setTask(0);
}
