// Locate a contiguous light, low-saturation sheet on a small copy of the photo.
// If its outline is ambiguous, keep the original frame.
export function paperBounds({ data, width, height }) {
  const pixels = width * height;
  const mask = new Uint8Array(pixels);
  const queue = new Int32Array(pixels);
  for (let p = 0; p < pixels; p++) {
    const i = p * 4;
    const high = Math.max(data[i], data[i + 1], data[i + 2]);
    const low = Math.min(data[i], data[i + 1], data[i + 2]);
    mask[p] = low > 103 && high - low < high * 0.18;
  }
  const candidates = [];
  for (let p = 0; p < pixels; p++) {
    if (!mask[p]) continue;
    let count = 1,
      left = width,
      top = height,
      right = 0,
      bottom = 0;
    mask[p] = 0;
    queue[0] = p;
    function add(q) {
      if (mask[q]) {
        mask[q] = 0;
        queue[count++] = q;
      }
    }
    for (let n = 0; n < count; n++) {
      const q = queue[n],
        x = q % width,
        y = Math.floor(q / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (x > 0) add(q - 1);
      if (x + 1 < width) add(q + 1);
      if (y > 0) add(q - width);
      if (y + 1 < height) add(q + width);
    }
    const w = right - left + 1,
      h = bottom - top + 1;
    if (
      count > pixels * 0.09 &&
      count > w * h * 0.52 &&
      w >= width * 0.14 &&
      h >= height * 0.22
    ) {
      candidates.push({ left, top, right, bottom, count });
    }
  }
  candidates.sort((a, b) => b.count - a.count);
  const best = candidates[0];
  if (!best || (candidates[1] && candidates[1].count > best.count * 0.5))
    return null;
  const margin = Math.ceil(Math.min(width, height) * 0.018) + 1;
  const x = Math.max(0, best.left - margin),
    y = Math.max(0, best.top - margin);
  const w = Math.min(width, best.right + 1 + margin) - x;
  const h = Math.min(height, best.bottom + 1 + margin) - y;
  return w * h < pixels * 0.9
    ? { x: x / width, y: y / height, w: w / width, h: h / height }
    : null;
}

function canvas(width, height) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

export function locatePaper(image) {
  const w = image.naturalWidth,
    h = image.naturalHeight;
  const scale = Math.min(1, 240 / Math.max(w, h));
  const probe = canvas(w * scale, h * scale);
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, probe.width, probe.height);
  const box = paperBounds(ctx.getImageData(0, 0, probe.width, probe.height));
  return box
    ? { x: box.x * w, y: box.y * h, w: box.w * w, h: box.h * h }
    : { x: 0, y: 0, w, h };
}

export function prepareRegion(image, box) {
  // Normalize local paper brightness before enlarging small print. An integral
  // image keeps the work per pixel constant even across shadows and folds.
  const down = Math.min(1, 2100 / Math.max(box.w, box.h));
  const raw = canvas(box.w * down, box.h * down);
  const ctx = raw.getContext("2d", { willReadFrequently: true });
  const { width: w, height: h } = raw;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(image, box.x, box.y, box.w, box.h, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h),
    rgba = img.data;
  const stride = w + 1,
    sum = new Uint32Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
      row += rgba[i];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }
  const radius = Math.max(9, Math.round(w / 48));
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - radius),
      b = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - radius),
        r = Math.min(w, x + radius + 1);
      const average =
        (sum[b * stride + r] -
          sum[a * stride + r] -
          sum[b * stride + l] +
          sum[a * stride + l]) /
        ((r - l) * (b - a));
      const i = (y * w + x) * 4;
      rgba[i] = rgba[i + 1] = rgba[i + 2] = 248 + 2.8 * (rgba[i] - average);
    }
  }
  ctx.putImageData(img, 0, 0);
  const scale = Math.min(2.6, Math.max(1, 1080 / w), 3500 / Math.max(w, h));
  const output = canvas(w * scale, h * scale);
  const out = output.getContext("2d");
  out.imageSmoothingQuality = "high";
  out.drawImage(raw, 0, 0, output.width, output.height);
  return output;
}
