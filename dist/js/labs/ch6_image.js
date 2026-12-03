import { TAU, clamp, fft2 } from '../math.js';
import { $, canvasPos, listen } from '../plot.js';

export const IMAGE_SIDE = 128;

export function makeImage(pattern, side = IMAGE_SIDE) {
  return Float64Array.from({ length: side * side }, (_, i) => {
    const x = (i % side) / side;
    const y = Math.floor(i / side) / side;
    if (pattern === 'stripes') {
      return clamp(128 + 62 * Math.cos(TAU * 4 * x) + 42 * Math.cos(TAU * (18 * x + 10 * y)), 0, 255);
    }
    if (pattern === 'edges') {
      return (
        40 +
        145 * (x > 0.16 && x < 0.46 && y > 0.18 && y < 0.65) +
        185 * (Math.hypot(x - 0.68, y - 0.61) < 0.19)
      );
    }
    if (pattern === 'checker') {
      const cx = Math.floor(x * 8);
      const cy = Math.floor(y * 8);
      return (cx + cy) % 2 === 0 ? 215 : 42;
    }
    // scene: mountains + moon + periodic grid noise
    const far = 0.56 - 0.17 * Math.sin(TAU * (x - 0.04)) - 0.08 * Math.cos(TAU * 3 * x);
    const near = 0.74 - 0.1 * Math.cos(TAU * (x + 0.1)) + 0.045 * Math.cos(TAU * 4 * x);
    const moon = Math.hypot(x - 0.73, y - 0.26) < 0.091;
    const landscape = y > near ? 49 + 21 * (1 - y) : y > far ? 97 + 33 * (1 - y) : 158 + 51 * (1 - y) + 30 * moon;
    return clamp(landscape + 24 * Math.cos(TAU * 22 * x) + 16 * Math.cos(TAU * 22 * y), 0, 255);
  });
}

function drawPixels(id, side, colorFn) {
  const ctx = $(id).getContext('2d');
  const frame = ctx.createImageData(side, side);
  for (let i = 0; i < side * side; i++) {
    const [r, g, b] = colorFn(i);
    frame.data.set([clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255), 255], i * 4);
  }
  ctx.putImageData(frame, 0, 0);
}

export function initCh6() {
  // ---- Inline Explainer 6: Click 2D Frequency (u, v) -> See 2D Wave ----
  let selU = 3;
  let selV = 2;
  const gridRadius = 12;

  function render2dExplainer() {
    const gc = $('exp2dGrid');
    const ctx = gc.getContext('2d');
    const W = gc.width;
    const H = gc.height;
    ctx.fillStyle = '#112d26';
    ctx.fillRect(0, 0, W, H);

    const step = W / (gridRadius * 2 + 1);
    ctx.strokeStyle = '#264b3f';
    ctx.lineWidth = 1;
    for (let k = -gridRadius; k <= gridRadius; k++) {
      const p = (k + gridRadius + 0.5) * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, H);
      ctx.moveTo(0, p);
      ctx.lineTo(W, p);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#538270';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.stroke();

    const toPx = (u, v) => [(u + gridRadius + 0.5) * step, (v + gridRadius + 0.5) * step];
    const [px1, py1] = toPx(selU, selV);
    const [px2, py2] = toPx(-selU, -selV);

    // Line through origin showing wave normal direction
    ctx.strokeStyle = 'rgba(143, 244, 209, 0.45)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px2, py2);
    ctx.lineTo(px1, py1);
    ctx.stroke();
    ctx.setLineDash([]);

    // Conjugate pair dots
    ctx.fillStyle = '#8ff4d1';
    ctx.beginPath();
    ctx.arc(px2, py2, 5, 0, TAU);
    ctx.fill();

    ctx.fillStyle = '#e8ac6e';
    ctx.beginPath();
    ctx.arc(px1, py1, 6.5, 0, TAU);
    ctx.fill();

    // Render 2D spatial cosine wave on exp2dWave
    const wc = $('exp2dWave');
    const wg = wc.getContext('2d');
    const WW = wc.width;
    const WH = wc.height;
    const img = wg.createImageData(WW, WH);
    for (let y = 0; y < WH; y++) {
      for (let x = 0; x < WW; x++) {
        const val = 128 + 115 * Math.cos(TAU * ((selU * x) / WW + (selV * y) / WH));
        const idx = (y * WW + x) * 4;
        img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = val;
        img.data[idx + 3] = 255;
      }
    }
    wg.putImageData(img, 0, 0);

    const freq = Math.hypot(selU, selV).toFixed(1);
    $('exp2dNote').textContent = `当前频点 (u = ${selU}, v = ${selV})：全图横向重复 ${Math.abs(selU)} 轮、纵向重复 ${Math.abs(
      selV
    )} 轮，合空间频率 ${freq} 轮/图。注意条纹方向始终垂直于原点到频点的连线。`;
  }

  let picking2d = false;
  const eg = $('exp2dGrid');
  function pick2d(evt) {
    const pos = canvasPos(eg, evt);
    const step = eg.width / (gridRadius * 2 + 1);
    selU = clamp(Math.round(pos.x / step - 0.5 - gridRadius), -gridRadius, gridRadius);
    selV = clamp(Math.round(pos.y / step - 0.5 - gridRadius), -gridRadius, gridRadius);
    render2dExplainer();
  }
  eg.addEventListener('pointerdown', (e) => {
    picking2d = true;
    eg.setPointerCapture(e.pointerId);
    pick2d(e);
  });
  eg.addEventListener('pointermove', (e) => {
    if (picking2d) pick2d(e);
  });
  eg.addEventListener('pointerup', () => {
    picking2d = false;
  });
  render2dExplainer();

  // ---- Lab 6A: Interactive 2D Spectrum Brush & Image Filter Workshop ----
  let imageCache = null;
  let uploadedImage = null;
  // Brush mask: 1 = keep, 0 = erased (indexed by centered (x+half, y+half))
  const brushMask = new Uint8Array(IMAGE_SIDE * IMAGE_SIDE).fill(1);

  function resetBrush() {
    brushMask.fill(1);
  }

  function ensureSourceImage(pattern) {
    if (imageCache && imageCache.pattern === pattern && (pattern !== 'upload' || imageCache.src === uploadedImage)) {
      return;
    }
    const original = pattern === 'upload' && uploadedImage ? uploadedImage : makeImage(pattern);
    const re = original.slice();
    const im = new Float64Array(re.length);
    fft2(re, im, IMAGE_SIDE);
    imageCache = { pattern, src: uploadedImage, original, re, im };
    drawPixels('original', IMAGE_SIDE, (i) => {
      const v = original[i];
      return [v, v, v];
    });
  }

  function renderImageLab() {
    const pattern = $('pattern').value;
    const mask = $('mask').value;
    const radius = +$('radius').value;
    const brushR = +$('brushSize').value;

    ensureSourceImage(pattern);
    const { original, re, im } = imageCache;
    const cutR = re.slice();
    const cutI = im.slice();
    const half = IMAGE_SIDE / 2;

    const keep = (x, y) => {
      if (mask === 'low') return Math.hypot(x, y) <= radius;
      if (mask === 'high') return Math.hypot(x, y) > radius;
      if (mask === 'notch') {
        return [
          [22, 0],
          [-22, 0],
          [0, 22],
          [0, -22]
        ].every(([u, v]) => Math.hypot(x - u, y - v) > 1.5);
      }
      if (mask === 'brush') {
        return brushMask[(y + half) * IMAGE_SIDE + (x + half)] === 1;
      }
      return true;
    };

    drawPixels('imageSpectrum', IMAGE_SIDE, (i) => {
      const x = (i % IMAGE_SIDE) - half;
      const y = Math.floor(i / IMAGE_SIDE) - half;
      const k = ((y + IMAGE_SIDE) % IMAGE_SIDE) * IMAGE_SIDE + ((x + IMAGE_SIDE) % IMAGE_SIDE);
      const mag = Math.log1p(Math.hypot(re[k], im[k]) / 16);
      const v = 14 + 240 * Math.min(1, mag / 10);
      if (keep(x, y)) return [v * 0.58, v, v * 0.86];
      cutR[k] = cutI[k] = 0;
      return [v * 0.65, v * 0.25, v * 0.2];
    });

    fft2(cutR, cutI, IMAGE_SIDE, true);
    drawPixels('recon', IMAGE_SIDE, (i) => {
      const v = cutR[i] + (mask === 'high' ? 128 : 0);
      return [v, v, v];
    });

    $('radius').disabled = !['low', 'high'].includes(mask);
    $('radiusVal').value = $('radius').disabled ? '—' : `${radius} 轮/图`;
    $('brushSize').disabled = mask !== 'brush';
    $('brushSizeVal').value = mask !== 'brush' ? '—' : `${brushR} px`;
    $('brushReset').disabled = mask !== 'brush';

    const rms = Math.sqrt(cutR.reduce((s, val, i) => s + (val - original[i]) ** 2, 0) / cutR.length);
    $('imageLabel').textContent = mask === 'high' ? '以中灰为零' : `均方根误差 ${rms.toFixed(2)}`;
    $('imageNote').textContent = {
      low: '调小截止半径：外围高频被抹掉（暗红），细网格消失、轮廓变柔和。',
      high: '调大截止半径：中心直流和低频被去掉，平坦区域变成中灰，只保留锐利边缘。',
      notch: '在「山峦与周期网格」下效果最明显：只精准挖掉 (±22,0) 和 (0,±22) 四个亮点，山脊细节完整保留。',
      brush: '直接在中间频谱图上按住鼠标涂抹！会自动对称擦除正负共轭亮点，右侧重建图实时更新。',
      all: '保留完整复数频谱，逆变换几乎零误差还原输入图像。'
    }[mask];
  }

  let brushing = false;
  const specCanvas = $('imageSpectrum');
  function eraseSpectrumAt(evt) {
    if ($('mask').value !== 'brush') {
      $('mask').value = 'brush';
    }
    const pos = canvasPos(specCanvas, evt);
    const half = IMAGE_SIDE / 2;
    const cx = Math.round(pos.x) - half;
    const cy = Math.round(pos.y) - half;
    const r = +$('brushSize').value;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        const ux = cx + dx;
        const vy = cy + dy;
        for (const [px, py] of [
          [ux, vy],
          [-ux, -vy]
        ]) {
          if (px >= -half && px < half && py >= -half && py < half) {
            brushMask[(py + half) * IMAGE_SIDE + (px + half)] = 0;
          }
        }
      }
    }
    renderImageLab();
  }

  specCanvas.addEventListener('pointerdown', (e) => {
    brushing = true;
    specCanvas.setPointerCapture(e.pointerId);
    eraseSpectrumAt(e);
  });
  specCanvas.addEventListener('pointermove', (e) => {
    if (brushing) eraseSpectrumAt(e);
  });
  specCanvas.addEventListener('pointerup', () => {
    brushing = false;
  });

  $('brushReset').addEventListener('click', () => {
    resetBrush();
    renderImageLab();
  });

  $('imageFile').addEventListener('change', () => {
    const file = $('imageFile').files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = IMAGE_SIDE;
      off.height = IMAGE_SIDE;
      const ctx = off.getContext('2d');
      const minDim = Math.min(img.width, img.height);
      const sx = (img.width - minDim) / 2;
      const sy = (img.height - minDim) / 2;
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, IMAGE_SIDE, IMAGE_SIDE);
      const raw = ctx.getImageData(0, 0, IMAGE_SIDE, IMAGE_SIDE).data;
      uploadedImage = Float64Array.from({ length: IMAGE_SIDE * IMAGE_SIDE }, (_, i) => {
        const j = i * 4;
        return 0.299 * raw[j] + 0.587 * raw[j + 1] + 0.114 * raw[j + 2];
      });
      URL.revokeObjectURL(url);
      $('pattern').options[3].disabled = false;
      $('pattern').value = 'upload';
      imageCache = null;
      resetBrush();
      renderImageLab();
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      $('imageNote').textContent = '图片读取失败，请尝试 PNG 或 JPEG 文件。';
    };
    img.src = url;
  });

  listen(['pattern', 'mask', 'radius', 'brushSize'], renderImageLab);
  renderImageLab();

  // ---- Lab 6B: Magnitude vs Phase Swap Experiment ----
  function renderSwap() {
    const typeA = $('swapChoiceA').value;
    const typeB = $('swapChoiceB').value;
    const imgA = makeImage(typeA);
    const imgB = makeImage(typeB);

    drawPixels('swapA', IMAGE_SIDE, (i) => [imgA[i], imgA[i], imgA[i]]);
    drawPixels('swapB', IMAGE_SIDE, (i) => [imgB[i], imgB[i], imgB[i]]);

    const reA = imgA.slice();
    const imA = new Float64Array(reA.length);
    const reB = imgB.slice();
    const imB = new Float64Array(reB.length);
    fft2(reA, imA, IMAGE_SIDE);
    fft2(reB, imB, IMAGE_SIDE);

    const N2 = IMAGE_SIDE * IMAGE_SIDE;
    const reAB = new Float64Array(N2);
    const imAB = new Float64Array(N2);
    const reBA = new Float64Array(N2);
    const imBA = new Float64Array(N2);

    for (let i = 0; i < N2; i++) {
      const magA = Math.hypot(reA[i], imA[i]);
      const phA = Math.atan2(imA[i], reA[i]);
      const magB = Math.hypot(reB[i], imB[i]);
      const phB = Math.atan2(imB[i], reB[i]);

      // Mag A + Phase B
      reAB[i] = magA * Math.cos(phB);
      imAB[i] = magA * Math.sin(phB);
      // Mag B + Phase A
      reBA[i] = magB * Math.cos(phA);
      imBA[i] = magB * Math.sin(phA);
    }

    fft2(reAB, imAB, IMAGE_SIDE, true);
    fft2(reBA, imBA, IMAGE_SIDE, true);

    drawPixels('swapAB', IMAGE_SIDE, (i) => [reAB[i], reAB[i], reAB[i]]);
    drawPixels('swapBA', IMAGE_SIDE, (i) => [reBA[i], reBA[i], reBA[i]]);
  }
  listen(['swapChoiceA', 'swapChoiceB'], renderSwap);
  renderSwap();
}
