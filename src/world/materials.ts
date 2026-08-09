import * as THREE from 'three';

type MaterialKey =
  | 'paint-teal'
  | 'paint-orange'
  | 'paint-red'
  | 'paint-cream'
  | 'dark-metal'
  | 'brushed-steel'
  | 'copper'
  | 'rubber'
  | 'wood'
  | 'wood-dark'
  | 'canvas'
  | 'concrete'
  | 'grass'
  | 'bark'
  | 'leaf'
  | 'leaf-light'
  | 'glass'
  | 'sensor-glass'
  | 'emissive-cyan'
  | 'emissive-amber'
  | 'emissive-red';

const materials = new Map<string, THREE.Material>();
const textures = new Map<string, THREE.CanvasTexture>();

function seededNoise(x: number, y: number, seed: number): number {
  const value = Math.sin(x * 12.9898 + y * 78.233 + seed * 39.425) * 43758.5453;
  return value - Math.floor(value);
}

function canvasTexture(
  key: string,
  size: number,
  paint: (context: CanvasRenderingContext2D, size: number) => void,
  repeat: [number, number] = [1, 1],
  colorSpace = true,
): THREE.CanvasTexture {
  const existing = textures.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas textures are unavailable.');
  paint(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 8;
  texture.colorSpace = colorSpace ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  textures.set(key, texture);
  return texture;
}

function noiseTexture(key: string, base: string, contrast = 16, repeat: [number, number] = [3, 3]): THREE.CanvasTexture {
  return canvasTexture(key, 256, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    const image = context.getImageData(0, 0, size, size);
    const data = image.data;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const index = (y * size + x) * 4;
        const noise = (seededNoise(x, y, 11) - 0.5) * contrast;
        data[index] = Math.max(0, Math.min(255, (data[index] ?? 0) + noise));
        data[index + 1] = Math.max(0, Math.min(255, (data[index + 1] ?? 0) + noise));
        data[index + 2] = Math.max(0, Math.min(255, (data[index + 2] ?? 0) + noise));
      }
    }
    context.putImageData(image, 0, 0);
    context.globalAlpha = 0.16;
    context.strokeStyle = '#ffffff';
    for (let index = 0; index < 26; index += 1) {
      const x = seededNoise(index, 1, 7) * size;
      const y = seededNoise(index, 2, 7) * size;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + seededNoise(index, 4, 3) * 18, y + seededNoise(index, 5, 4) * 3);
      context.stroke();
    }
  }, repeat);
}

function roughnessTexture(key: string, average: number, variation: number, repeat: [number, number] = [3, 3]): THREE.CanvasTexture {
  return canvasTexture(key, 128, (context, size) => {
    const image = context.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const index = (y * size + x) * 4;
        const value = Math.round(255 * Math.max(0, Math.min(1, average + (seededNoise(x, y, 23) - 0.5) * variation)));
        image.data[index] = value;
        image.data[index + 1] = value;
        image.data[index + 2] = value;
        image.data[index + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  }, repeat, false);
}

function woodTexture(dark = false): THREE.CanvasTexture {
  const key = dark ? 'wood-dark-map' : 'wood-map';
  return canvasTexture(key, 512, (context, size) => {
    context.fillStyle = dark ? '#5c3d29' : '#8a5e37';
    context.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin(y * 0.075) * 8 + Math.sin(y * 0.017) * 16;
      const lightness = 30 + Math.round(seededNoise(y, 2, 4) * 14);
      context.strokeStyle = `hsla(29, 45%, ${lightness}%, ${0.18 + seededNoise(y, 3, 2) * 0.24})`;
      context.lineWidth = 0.7 + seededNoise(y, 7, 3) * 1.6;
      context.beginPath();
      context.moveTo(0, y + wave);
      for (let x = 0; x <= size; x += 12) context.lineTo(x, y + Math.sin(x * 0.022 + y * 0.02) * 5 + wave);
      context.stroke();
    }
    context.globalAlpha = 0.3;
    for (let knot = 0; knot < 9; knot += 1) {
      const x = seededNoise(knot, 2, 15) * size;
      const y = seededNoise(knot, 5, 17) * size;
      context.strokeStyle = dark ? '#301e17' : '#4b2b1d';
      context.beginPath();
      context.ellipse(x, y, 5 + seededNoise(knot, 1, 2) * 12, 2 + seededNoise(knot, 4, 9) * 5, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }, [2, 1]);
}

function grassTexture(): THREE.CanvasTexture {
  return canvasTexture('grass-map', 512, (context, size) => {
    context.fillStyle = '#304d3c';
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 7000; index += 1) {
      const x = seededNoise(index, 1, 19) * size;
      const y = seededNoise(index, 2, 19) * size;
      const hue = 104 + seededNoise(index, 3, 19) * 32;
      const light = 22 + seededNoise(index, 4, 19) * 19;
      context.strokeStyle = `hsla(${hue}, 28%, ${light}%, .38)`;
      context.beginPath();
      context.moveTo(x, y + 2);
      context.lineTo(x + seededNoise(index, 5, 19) * 2 - 1, y - seededNoise(index, 6, 19) * 5);
      context.stroke();
    }
  }, [18, 18]);
}

function material(key: MaterialKey, colorOverride?: string): THREE.Material {
  const cacheKey = colorOverride ? `${key}-${colorOverride}` : key;
  const existing = materials.get(cacheKey);
  if (existing) return existing;

  let result: THREE.Material;
  switch (key) {
    case 'paint-teal':
    case 'paint-orange':
    case 'paint-red':
    case 'paint-cream': {
      const colors: Record<string, string> = {
        'paint-teal': '#3f8f8a',
        'paint-orange': '#d68a3f',
        'paint-red': '#b94f47',
        'paint-cream': '#cfd0bd',
      };
      const color = colorOverride ?? colors[key] ?? '#3f8f8a';
      result = new THREE.MeshStandardMaterial({
        color,
        map: noiseTexture(`paint-map-${color}`, color, 10, [2, 2]),
        roughnessMap: roughnessTexture(`paint-rough-${color}`, 0.55, 0.22, [2, 2]),
        roughness: 0.58,
        metalness: 0.38,
      });
      break;
    }
    case 'dark-metal':
      result = new THREE.MeshStandardMaterial({
        color: '#252c2b',
        map: noiseTexture('dark-metal-map', '#252c2b', 12, [4, 4]),
        roughnessMap: roughnessTexture('dark-metal-rough', 0.46, 0.25, [4, 4]),
        roughness: 0.48,
        metalness: 0.82,
      });
      break;
    case 'brushed-steel':
      result = new THREE.MeshStandardMaterial({
        color: '#8e9a96',
        map: noiseTexture('steel-map', '#89948f', 14, [1, 8]),
        roughnessMap: roughnessTexture('steel-rough', 0.38, 0.15, [1, 8]),
        roughness: 0.38,
        metalness: 0.9,
      });
      break;
    case 'copper':
      result = new THREE.MeshStandardMaterial({ color: '#b46e46', roughness: 0.4, metalness: 0.9 });
      break;
    case 'rubber':
      result = new THREE.MeshStandardMaterial({
        color: colorOverride ?? '#232826',
        map: noiseTexture(`rubber-map-${colorOverride ?? 'dark'}`, colorOverride ?? '#232826', 7, [5, 5]),
        roughnessMap: roughnessTexture(`rubber-rough-${colorOverride ?? 'dark'}`, 0.82, 0.12, [5, 5]),
        roughness: 0.86,
        metalness: 0.02,
      });
      break;
    case 'wood':
    case 'wood-dark':
      result = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: woodTexture(key === 'wood-dark'),
        roughnessMap: roughnessTexture(`${key}-rough`, 0.68, 0.22, [2, 1]),
        roughness: 0.72,
        metalness: 0.02,
      });
      break;
    case 'canvas':
      result = new THREE.MeshStandardMaterial({
        color: '#b79f78',
        map: noiseTexture('canvas-map', '#a58e69', 17, [6, 6]),
        roughness: 0.92,
        metalness: 0,
      });
      break;
    case 'concrete':
      result = new THREE.MeshStandardMaterial({
        color: '#747a73',
        map: noiseTexture('concrete-map', '#767b75', 32, [8, 8]),
        roughnessMap: roughnessTexture('concrete-rough', 0.84, 0.22, [8, 8]),
        roughness: 0.92,
        metalness: 0,
      });
      break;
    case 'grass':
      result = new THREE.MeshStandardMaterial({ color: '#ffffff', map: grassTexture(), roughness: 0.94, metalness: 0 });
      break;
    case 'bark':
      result = new THREE.MeshStandardMaterial({
        color: '#4b3426',
        map: noiseTexture('bark-map', '#493225', 28, [5, 2]),
        roughness: 0.95,
      });
      break;
    case 'leaf':
    case 'leaf-light':
      result = new THREE.MeshStandardMaterial({
        color: key === 'leaf' ? '#2f5a45' : '#46745a',
        map: noiseTexture(`${key}-map`, key === 'leaf' ? '#315743' : '#477259', 20, [4, 4]),
        roughness: 0.87,
        side: THREE.DoubleSide,
      });
      break;
    case 'glass':
      result = new THREE.MeshPhysicalMaterial({
        color: '#bfe6df',
        roughness: 0.12,
        metalness: 0,
        transmission: 0.72,
        transparent: true,
        opacity: 0.58,
        thickness: 0.08,
        ior: 1.46,
      });
      break;
    case 'sensor-glass':
      result = new THREE.MeshPhysicalMaterial({
        color: '#62e5d3',
        emissive: '#143f3a',
        emissiveIntensity: 1.2,
        roughness: 0.16,
        transmission: 0.5,
        transparent: true,
        opacity: 0.74,
        thickness: 0.12,
      });
      break;
    case 'emissive-cyan':
    case 'emissive-amber':
    case 'emissive-red': {
      const colors = { 'emissive-cyan': '#63f1df', 'emissive-amber': '#ffbe5c', 'emissive-red': '#ff6659' };
      result = new THREE.MeshStandardMaterial({
        color: colors[key],
        emissive: colors[key],
        emissiveIntensity: 3.8,
        roughness: 0.24,
        metalness: 0.08,
        toneMapped: false,
      });
      break;
    }
  }
  materials.set(cacheKey, result);
  return result;
}

export const MaterialLibrary = {
  get: material,
  paint(color?: string): THREE.Material {
    return material('paint-teal', color);
  },
  dispose(): void {
    for (const value of materials.values()) value.dispose();
    for (const value of textures.values()) value.dispose();
    materials.clear();
    textures.clear();
  },
};

export function createLabelTexture(text: string, color = '#dffbf5', background = '#13211f'): THREE.CanvasTexture {
  const key = `label-${text}-${color}-${background}`;
  return canvasTexture(key, 256, (context, size) => {
    context.fillStyle = background;
    context.fillRect(0, 0, size, size);
    context.strokeStyle = '#48635d';
    context.lineWidth = 8;
    context.strokeRect(4, 4, size - 8, size - 8);
    context.fillStyle = color;
    context.font = '700 35px Manrope, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const words = text.toUpperCase().split(' ');
    words.slice(0, 3).forEach((word, index) => context.fillText(word, size / 2, size / 2 + (index - (words.length - 1) / 2) * 38));
  });
}

export function markShadows(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
}
