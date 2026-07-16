const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / Math.max(edge1 - edge0, 0.0001), 0, 1);
  return t * t * (3 - 2 * t);
}

function colorDistance(data, offset, color) {
  const dr = data[offset] - color[0];
  const dg = data[offset + 1] - color[1];
  const db = data[offset + 2] - color[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function estimateBackground(imageData) {
  const { data, width, height } = imageData;
  const insetX = Math.max(1, Math.floor(width * 0.025));
  const insetY = Math.max(1, Math.floor(height * 0.025));
  const points = [
    [insetX, insetY],
    [width - insetX - 1, insetY],
    [insetX, height - insetY - 1],
    [width - insetX - 1, height - insetY - 1],
  ];
  const channels = [[], [], []];
  for (const [x, y] of points) {
    const offset = (y * width + x) * 4;
    channels[0].push(data[offset]);
    channels[1].push(data[offset + 1]);
    channels[2].push(data[offset + 2]);
  }
  return channels.map((values) => {
    values.sort((a, b) => a - b);
    return Math.round((values[1] + values[2]) / 2);
  });
}

export function createForegroundMask(imageData, options = {}) {
  const { data, width, height } = imageData;
  const tolerance = clamp(Number(options.tolerance ?? 58), 1, 255);
  const mode = options.mode ?? 'auto';
  const background = options.background ?? estimateBackground(imageData);
  const pixelCount = width * height;
  const mask = new Uint8ClampedArray(pixelCount);
  let transparentPixels = 0;

  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if (data[pixel * 4 + 3] < 250) transparentPixels += 1;
  }
  const meaningfulAlpha = transparentPixels / pixelCount > 0.005;

  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    const offset = pixel * 4;
    const sourceAlpha = data[offset + 3] / 255;
    if (mode === 'alpha' || (mode === 'auto' && meaningfulAlpha)) {
      mask[pixel] = Math.round(sourceAlpha * 255);
      continue;
    }
    const distance = colorDistance(data, offset, background);
    const foreground = smoothstep(tolerance * 0.68, tolerance * 1.25, distance);
    mask[pixel] = Math.round(foreground * sourceAlpha * 255);
  }

  return { mask, background, usedAlpha: mode === 'alpha' || (mode === 'auto' && meaningfulAlpha) };
}

function perpendicularDistance(point, lineStart, lineEnd) {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  if (dx === 0 && dy === 0) return Math.hypot(point.x - lineStart.x, point.y - lineStart.y);
  const numerator = Math.abs(dy * point.x - dx * point.y + lineEnd.x * lineStart.y - lineEnd.y * lineStart.x);
  return numerator / Math.hypot(dx, dy);
}

export function simplifyPolyline(points, epsilon = 2) {
  if (points.length <= 2) return points.slice();
  let furthestIndex = 0;
  let furthestDistance = 0;
  for (let index = 1; index < points.length - 1; index += 1) {
    const distance = perpendicularDistance(points[index], points[0], points.at(-1));
    if (distance > furthestDistance) {
      furthestDistance = distance;
      furthestIndex = index;
    }
  }
  if (furthestDistance <= epsilon) return [points[0], points.at(-1)];
  const left = simplifyPolyline(points.slice(0, furthestIndex + 1), epsilon);
  const right = simplifyPolyline(points.slice(furthestIndex), epsilon);
  return [...left.slice(0, -1), ...right];
}

export function extractSilhouette(mask, width, height, options = {}) {
  const alphaThreshold = clamp(Number(options.alphaThreshold ?? 96), 1, 254);
  const rowStep = clamp(Math.round(Number(options.rowStep ?? Math.max(1, height / 240))), 1, 24);
  const left = [];
  const right = [];
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let foregroundPixels = 0;

  for (let y = 0; y < height; y += 1) {
    let rowMin = width;
    let rowMax = -1;
    for (let x = 0; x < width; x += 1) {
      if (mask[y * width + x] >= alphaThreshold) {
        rowMin = Math.min(rowMin, x);
        rowMax = Math.max(rowMax, x);
        foregroundPixels += 1;
      }
    }
    if (rowMax >= rowMin) {
      minX = Math.min(minX, rowMin);
      maxX = Math.max(maxX, rowMax);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      if ((y - minY) % rowStep === 0 || y === maxY) {
        left.push({ x: rowMin, y });
        right.push({ x: rowMax, y });
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    throw new Error('No foreground was found. Try a cut-out PNG or lower the background tolerance.');
  }

  const epsilon = Math.max(0.5, Number(options.simplify ?? Math.max(width, height) / 320));
  const leftSimple = simplifyPolyline(left, epsilon);
  const rightSimple = simplifyPolyline(right.reverse(), epsilon);
  const contour = [...leftSimple, ...rightSimple];
  return {
    contour,
    bounds: { minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1 },
    foregroundPixels,
    coverage: foregroundPixels / (width * height),
  };
}

export function contourToWorld(contour, bounds, heightMetres) {
  const scale = heightMetres / bounds.height;
  const centreX = (bounds.minX + bounds.maxX) / 2;
  return contour.map((point) => ({
    x: (point.x - centreX) * scale,
    y: (bounds.maxY - point.y) * scale,
  }));
}

export function applyMaskToImage(imageData, mask) {
  const output = new ImageData(new Uint8ClampedArray(imageData.data), imageData.width, imageData.height);
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    output.data[pixel * 4 + 3] = Math.min(output.data[pixel * 4 + 3], mask[pixel]);
  }
  return output;
}

