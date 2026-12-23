import * as THREE from 'three';

export interface ScreenCanvasParams {
  movieTitle: string;
  theatreName: string;
  screenName: string;
  format: string;
  accentHex: string;
  accent2Hex: string;
  elapsed: number;
}

/**
 * Procedural dark woven cinema carpet texture (SRGB albedo).
 */
export function createCarpetTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1220';
  ctx.fillRect(0, 0, size, size);

  // Subtle woven diamond cinema motif
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y + 4);
      ctx.lineTo(x + step - 4, y + step / 2);
      ctx.lineTo(x + step / 2, y + step - 4);
      ctx.lineTo(x + 4, y + step / 2);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Fine pile grain
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const alpha = Math.random() * 0.08;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Procedural acoustic vertical slatted wall texture (SRGB albedo).
 */
export function createAcousticWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 256;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090C16';
  ctx.fillRect(0, 0, width, height);

  const slatW = 16;
  for (let x = 0; x < width; x += slatW) {
    const grad = ctx.createLinearGradient(x, 0, x + slatW, 0);
    grad.addColorStop(0, '#070A12');
    grad.addColorStop(0.2, '#141B2D');
    grad.addColorStop(0.55, '#192238');
    grad.addColorStop(0.85, '#0F1524');
    grad.addColorStop(1, '#060810');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, slatW - 2, height);
  }

  // Horizontal acoustic seam lines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(0, 126, width, 3);
  ctx.fillRect(0, 253, width, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

/**
 * Procedural velvet fabric micro-grain roughness map (linear space).
 */
export function createVelvetBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 105 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Procedural projector light beam gradient (soft additive falloff from booth to screen).
 */
export function createBeamGradientTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.10)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Crisp floor row letter texture ('A'–'H') for aisle riser steps.
 */
export function createRowLabelTexture(label: string, accentHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Dark rounded pill badge
  ctx.fillStyle = 'rgba(7, 12, 24, 0.92)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(14, 14, size - 28, size - 28, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F0F7FF';
  ctx.font = '700 66px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, size / 2, size / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Draws the animated projection content onto the cinema screen canvas.
 */
export function drawCinemaScreenCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: ScreenCanvasParams
): void {
  const { movieTitle, theatreName, screenName, format, accentHex, accent2Hex, elapsed } = params;

  // Deep theatrical sky-indigo backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#070E1F');
  bg.addColorStop(0.5, '#0D1A33');
  bg.addColorStop(1, '#080D1B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Drifting anamorphic cinema light washes
  const waveX1 = width * (0.28 + Math.sin(elapsed * 0.45) * 0.14);
  const waveY1 = height * (0.48 + Math.cos(elapsed * 0.35) * 0.12);
  const glow1 = ctx.createRadialGradient(waveX1, waveY1, 10, waveX1, waveY1, width * 0.45);
  glow1.addColorStop(0, `${accentHex}66`);
  glow1.addColorStop(0.45, `${accentHex}1F`);
  glow1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, width, height);

  const waveX2 = width * (0.72 + Math.cos(elapsed * 0.38) * 0.12);
  const waveY2 = height * (0.52 + Math.sin(elapsed * 0.5) * 0.1);
  const glow2 = ctx.createRadialGradient(waveX2, waveY2, 10, waveX2, waveY2, width * 0.4);
  glow2.addColorStop(0, `${accent2Hex}44`);
  glow2.addColorStop(0.5, `${accent2Hex}14`);
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, width, height);

  // Subtle anamorphic lens flare streak
  const streakY = height * 0.5;
  const streak = ctx.createLinearGradient(0, streakY, width, streakY);
  streak.addColorStop(0, 'rgba(255,255,255,0)');
  streak.addColorStop(0.5, `${accentHex}40`);
  streak.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, streakY - 2, width, 4);

  // Cinema letterbox bars
  const barH = Math.round(height * 0.08);
  ctx.fillStyle = 'rgba(2, 4, 10, 0.85)';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);

  // Top format micro-label
  ctx.fillStyle = accent2Hex;
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${format.toUpperCase()}  ·  ${screenName.toUpperCase()}`, width / 2, height * 0.25);

  // Main Movie Title
  ctx.fillStyle = '#F8FBFF';
  const safeTitle = movieTitle.length > 26 ? `${movieTitle.slice(0, 25)}…` : movieTitle;
  const fontSize = safeTitle.length > 18 ? 48 : 60;
  ctx.font = `700 ${fontSize}px "Playfair Display", Georgia, serif`;
  ctx.shadowColor = `${accentHex}88`;
  ctx.shadowBlur = 24;
  ctx.fillText(safeTitle, width / 2, height * 0.5);
  ctx.shadowBlur = 0;

  // Subtitle
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`${theatreName}  ·  Preview Your Sightline`, width / 2, height * 0.71);

  // Subtle corner framing marks
  ctx.strokeStyle = `${accentHex}88`;
  ctx.lineWidth = 3;
  const m = 28;
  const len = 28;
  // TL
  ctx.beginPath();
  ctx.moveTo(m, m + barH);
  ctx.lineTo(m + len, m + barH);
  ctx.moveTo(m, m + barH);
  ctx.lineTo(m, m + barH + len);
  // TR
  ctx.moveTo(width - m, m + barH);
  ctx.lineTo(width - m - len, m + barH);
  ctx.moveTo(width - m, m + barH);
  ctx.lineTo(width - m, m + barH + len);
  // BL
  ctx.moveTo(m, height - m - barH);
  ctx.lineTo(m + len, height - m - barH);
  ctx.moveTo(m, height - m - barH);
  ctx.lineTo(m, height - m - barH - len);
  // BR
  ctx.moveTo(width - m, height - m - barH);
  ctx.lineTo(width - m - len, height - m - barH);
  ctx.moveTo(width - m, height - m - barH);
  ctx.lineTo(width - m, height - m - barH - len);
  ctx.stroke();

  // Gentle scanline vignette
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = barH; y < height - barH; y += 6) {
    ctx.fillRect(0, y, width, 1);
  }
}

/**
 * Generates crisp seat label sprites for selected/hovered seat callouts.
 */
export function createSeatNumberTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 48);
  ctx.fillStyle = 'rgba(240, 247, 255, 0.92)';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 32, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
