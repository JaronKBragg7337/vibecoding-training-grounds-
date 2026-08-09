import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ENTITY_CATALOG } from '../core/entityCatalog';
import type { WorldEntity } from '../core/model';
import { MaterialLibrary, createLabelTexture, markShadows } from './materials';

export interface EntityVisual {
  root: THREE.Group;
  update: (entity: WorldEntity, elapsed: number) => void;
  dispose: () => void;
}

const geometryCache = new Map<string, THREE.BufferGeometry>();

function cachedGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = geometryCache.get(key);
  if (existing) return existing as T;
  const geometry = factory();
  geometryCache.set(key, geometry);
  return geometry;
}

function roundedGeometry(width: number, height: number, depth: number, radius = 0.08, segments = 3): THREE.BufferGeometry {
  return cachedGeometry(`rounded-${width}-${height}-${depth}-${radius}-${segments}`, () =>
    new RoundedBoxGeometry(width, height, depth, segments, radius),
  );
}

function boxGeometry(width: number, height: number, depth: number): THREE.BufferGeometry {
  return cachedGeometry(`box-${width}-${height}-${depth}`, () => new THREE.BoxGeometry(width, height, depth));
}

function cylinderGeometry(top: number, bottom: number, height: number, segments = 16): THREE.BufferGeometry {
  return cachedGeometry(`cylinder-${top}-${bottom}-${height}-${segments}`, () => new THREE.CylinderGeometry(top, bottom, height, segments));
}

function sphereGeometry(radius: number, width = 24, height = 14): THREE.BufferGeometry {
  return cachedGeometry(`sphere-${radius}-${width}-${height}`, () => new THREE.SphereGeometry(radius, width, height));
}

function torusGeometry(radius: number, tube: number, radial = 10, tubular = 28): THREE.BufferGeometry {
  return cachedGeometry(`torus-${radius}-${tube}-${radial}-${tubular}`, () => new THREE.TorusGeometry(radius, tube, radial, tubular));
}

function coneGeometry(radius: number, height: number, segments = 18): THREE.BufferGeometry {
  return cachedGeometry(`cone-${radius}-${height}-${segments}`, () => new THREE.ConeGeometry(radius, height, segments));
}

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number] = [0, 0, 0],
  rotation: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(...position);
  result.rotation.set(...rotation);
  return result;
}

function addTube(
  parent: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
  segments = 10,
): THREE.Mesh {
  const delta = end.clone().sub(start);
  const length = delta.length();
  const result = mesh(cylinderGeometry(radius, radius, length, segments), material);
  result.position.copy(start).add(end).multiplyScalar(0.5);
  result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  parent.add(result);
  return result;
}

function addBolt(parent: THREE.Object3D, position: [number, number, number], rotation: [number, number, number] = [Math.PI / 2, 0, 0], scale = 1): void {
  const bolt = mesh(cylinderGeometry(0.035 * scale, 0.035 * scale, 0.025 * scale, 8), MaterialLibrary.get('brushed-steel'), position, rotation);
  parent.add(bolt);
  const slot = mesh(boxGeometry(0.045 * scale, 0.008 * scale, 0.008 * scale), MaterialLibrary.get('dark-metal'), [position[0], position[1], position[2] + 0.014 * scale]);
  slot.rotation.set(...rotation);
  parent.add(slot);
}

function addLabel(parent: THREE.Object3D, text: string, position: [number, number, number], size: [number, number], rotation: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({ map: createLabelTexture(text), transparent: true, toneMapped: false });
  const label = mesh(boxGeometry(size[0], size[1], 0.012), material, position, rotation);
  label.userData.uniqueMaterial = true;
  parent.add(label);
  return label;
}

function blankVisual(entity: WorldEntity): EntityVisual {
  const root = new THREE.Group();
  root.userData.entityId = entity.id;
  return { root, update: () => undefined, dispose: () => disposeUnique(root) };
}

function disposeUnique(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh && object.userData.uniqueMaterial) {
      const material = object.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
    }
  });
}

function robotVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const paint = MaterialLibrary.paint(String(entity.properties.color ?? '#d89a43'));
  const dark = MaterialLibrary.get('dark-metal');
  const steel = MaterialLibrary.get('brushed-steel');
  const rubber = MaterialLibrary.get('rubber');
  const eyeMaterial = (MaterialLibrary.get('emissive-cyan') as THREE.MeshStandardMaterial).clone();
  eyeMaterial.toneMapped = false;

  const chassis = new THREE.Group();
  root.add(chassis);
  chassis.add(mesh(roundedGeometry(0.92, 0.62, 0.68, 0.14, 4), paint, [0, 0.18, 0]));
  chassis.add(mesh(roundedGeometry(0.78, 0.12, 0.7, 0.04), dark, [0, -0.13, 0]));
  chassis.add(mesh(boxGeometry(0.62, 0.06, 0.03), steel, [0, 0.12, 0.355]));
  for (const x of [-0.34, 0.34]) for (const y of [0.03, 0.24]) addBolt(chassis, [x, y, 0.375], [Math.PI / 2, 0, 0], 0.9);

  const headPivot = new THREE.Group();
  headPivot.position.y = 0.66;
  root.add(headPivot);
  headPivot.add(mesh(roundedGeometry(0.68, 0.42, 0.55, 0.12, 4), paint));
  headPivot.add(mesh(roundedGeometry(0.54, 0.15, 0.03, 0.025, 3), dark, [0, 0.02, 0.29]));
  headPivot.add(mesh(roundedGeometry(0.36, 0.055, 0.025, 0.02, 3), eyeMaterial, [0, 0.035, 0.31]));
  headPivot.add(mesh(cylinderGeometry(0.07, 0.09, 0.12, 12), dark, [0, 0.27, 0]));
  const antenna = addTube(headPivot, new THREE.Vector3(0, 0.31, 0), new THREE.Vector3(0.12, 0.57, 0.03), 0.022, steel, 8);
  antenna.castShadow = true;
  headPivot.add(mesh(sphereGeometry(0.055, 12, 8), eyeMaterial, [0.12, 0.58, 0.03]));
  for (const x of [-0.27, 0.27]) addBolt(headPivot, [x, -0.12, 0.295], [Math.PI / 2, 0, 0], 0.7);

  const armPivots: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.57, 0.36, 0);
    root.add(pivot);
    pivot.add(mesh(cylinderGeometry(0.16, 0.16, 0.16, 16), dark, [0, 0, 0], [0, 0, Math.PI / 2]));
    pivot.add(mesh(roundedGeometry(0.18, 0.48, 0.2, 0.06, 3), paint, [side * 0.015, -0.27, 0]));
    pivot.add(mesh(sphereGeometry(0.105, 16, 10), steel, [0, -0.55, 0]));
    const forearm = mesh(roundedGeometry(0.16, 0.34, 0.17, 0.05, 3), dark, [0, -0.76, 0.04], [-0.12, 0, 0]);
    pivot.add(forearm);
    const palm = mesh(roundedGeometry(0.2, 0.13, 0.16, 0.04, 3), steel, [0, -0.96, 0.08]);
    pivot.add(palm);
    for (const finger of [-0.065, 0.065]) {
      addTube(pivot, new THREE.Vector3(finger, -1, 0.1), new THREE.Vector3(finger, -1.11, 0.17), 0.018, dark, 7);
    }
    armPivots.push(pivot);
  }

  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.27, -0.19, 0);
    root.add(hip);
    hip.add(mesh(sphereGeometry(0.13, 16, 10), steel));
    hip.add(mesh(roundedGeometry(0.19, 0.36, 0.22, 0.05, 3), dark, [0, -0.25, 0.01]));
    hip.add(mesh(sphereGeometry(0.105, 14, 9), steel, [0, -0.48, 0]));
    hip.add(mesh(roundedGeometry(0.22, 0.28, 0.24, 0.05, 3), paint, [0, -0.65, 0.04]));
    hip.add(mesh(roundedGeometry(0.34, 0.13, 0.46, 0.05, 3), rubber, [0, -0.87, 0.09]));
    hip.add(mesh(boxGeometry(0.29, 0.018, 0.03), steel, [0, -0.93, 0.32]));
  }

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, 0.47, -0.34),
    new THREE.Vector3(-0.42, 0.36, -0.47),
    new THREE.Vector3(-0.28, 0.05, -0.38),
  ]);
  root.add(mesh(new THREE.TubeGeometry(cableCurve, 16, 0.018, 6, false), MaterialLibrary.get('copper')));
  addLabel(root, 'RVT-01', [0, 0.18, 0.365], [0.35, 0.12]);
  markShadows(root);

  return {
    root,
    update: (next, elapsed) => {
      const moving = next.state.mode === 'following' || next.state.mode === 'fleeing';
      const gait = moving ? Math.sin(elapsed * 8) * 0.16 : 0;
      chassis.position.y = moving ? Math.abs(Math.sin(elapsed * 8)) * 0.025 : Math.sin(elapsed * 1.4) * 0.008;
      headPivot.rotation.y = Math.sin(elapsed * 0.7) * 0.08;
      armPivots[0]!.rotation.x = next.state.waving ? -0.9 + Math.sin(elapsed * 10) * 0.35 : gait;
      armPivots[0]!.rotation.z = next.state.waving ? 0.7 : 0;
      armPivots[1]!.rotation.x = -gait;
      eyeMaterial.emissiveIntensity = next.debug.lastError ? 0.4 + Math.sin(elapsed * 9) * 0.3 : 3 + Math.sin(elapsed * 2.4) * 0.25;
      eyeMaterial.color.set(next.debug.lastError ? '#ff6659' : '#63f1df');
      eyeMaterial.emissive.set(next.debug.lastError ? '#ff3328' : '#63f1df');
    },
    dispose: () => { eyeMaterial.dispose(); disposeUnique(root); },
  };
}

function ballVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const rubber = MaterialLibrary.get('rubber', String(entity.properties.color ?? '#ef665b'));
  const shell = mesh(sphereGeometry(0.47, 36, 22), rubber);
  root.add(shell);
  const seamMaterial = MaterialLibrary.get('dark-metal');
  const seamA = mesh(torusGeometry(0.455, 0.012, 8, 40), seamMaterial, [0, 0, 0], [Math.PI / 2, 0, 0]);
  const seamB = mesh(torusGeometry(0.455, 0.012, 8, 40), seamMaterial, [0, 0, 0], [0, Math.PI / 2, 0]);
  root.add(seamA, seamB);
  root.add(mesh(cylinderGeometry(0.035, 0.045, 0.045, 10), MaterialLibrary.get('brushed-steel'), [0, 0.47, 0]));
  root.add(mesh(torusGeometry(0.09, 0.012, 8, 24), MaterialLibrary.get('paint-cream'), [0, 0, 0.457]));
  markShadows(root);
  return {
    root,
    update: (next) => {
      shell.rotation.x += Number(next.state.velocityY ?? 0) * 0.0008;
    },
    dispose: () => disposeUnique(root),
  };
}

function cubeVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const paint = MaterialLibrary.paint(String(entity.properties.color ?? '#55b8ae'));
  root.add(mesh(roundedGeometry(0.92, 0.92, 0.92, 0.1, 4), paint));
  const dark = MaterialLibrary.get('dark-metal');
  for (const x of [-0.42, 0.42]) for (const y of [-0.42, 0.42]) {
    for (const z of [-0.42, 0.42]) root.add(mesh(sphereGeometry(0.075, 12, 8), dark, [x, y, z]));
  }
  const steel = MaterialLibrary.get('brushed-steel');
  for (const x of [-0.28, 0.28]) for (const y of [-0.28, 0.28]) addBolt(root, [x, y, 0.468], [Math.PI / 2, 0, 0], 0.8);
  root.add(mesh(roundedGeometry(0.5, 0.18, 0.025, 0.03, 3), dark, [0, 0.12, 0.47]));
  addLabel(root, 'XYZ', [0, 0.12, 0.486], [0.3, 0.1]);
  addTube(root, new THREE.Vector3(-0.28, -0.2, 0.48), new THREE.Vector3(0.22, -0.2, 0.48), 0.014, steel, 8);
  markShadows(root);
  return { ...visual, update: () => undefined };
}

function lampVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const paint = MaterialLibrary.paint(String(entity.properties.color ?? '#d7a74e'));
  const dark = MaterialLibrary.get('dark-metal');
  const steel = MaterialLibrary.get('brushed-steel');
  const bulbMaterial = (MaterialLibrary.get('emissive-amber') as THREE.MeshStandardMaterial).clone();
  const baseY = -1.06;
  root.add(mesh(cylinderGeometry(0.32, 0.38, 0.12, 24), dark, [0, baseY, 0]));
  root.add(mesh(cylinderGeometry(0.26, 0.31, 0.07, 24), paint, [0, baseY + 0.09, 0]));
  root.add(mesh(cylinderGeometry(0.055, 0.065, 1.62, 14), steel, [0, -0.2, 0]));
  root.add(mesh(cylinderGeometry(0.1, 0.1, 0.13, 16), dark, [0, 0.63, 0]));
  const head = new THREE.Group();
  head.position.y = 0.76;
  head.rotation.z = -0.14;
  root.add(head);
  head.add(mesh(cylinderGeometry(0.25, 0.11, 0.34, 24), paint, [0, 0.14, 0]));
  head.add(mesh(torusGeometry(0.245, 0.025, 8, 30), dark, [0, -0.03, 0], [Math.PI / 2, 0, 0]));
  const bulb = mesh(sphereGeometry(0.12, 20, 12), bulbMaterial, [0, -0.08, 0]);
  head.add(bulb);
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2;
    addTube(head, new THREE.Vector3(Math.cos(angle) * 0.18, -0.02, Math.sin(angle) * 0.18), new THREE.Vector3(Math.cos(angle) * 0.11, -0.2, Math.sin(angle) * 0.11), 0.009, steel, 7);
  }
  const light = new THREE.PointLight('#ffd37a', Number(entity.properties.intensity ?? 3), Number(entity.properties.range ?? 8), 1.6);
  light.position.set(0, 0.64, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  root.add(light);
  root.add(mesh(boxGeometry(0.1, 0.035, 0.16), MaterialLibrary.get('paint-red'), [0.22, baseY + 0.12, 0]));
  addBolt(root, [0, baseY + 0.12, 0.33], [Math.PI / 2, 0, 0], 0.7);
  markShadows(root);
  return {
    root,
    update: (next, elapsed) => {
      const isOn = Boolean(next.state.isOn);
      const target = isOn ? Number(next.properties.intensity ?? 3) : 0;
      light.intensity += (target - light.intensity) * 0.16;
      bulbMaterial.emissiveIntensity = isOn ? 3.6 + Math.sin(elapsed * 5.1) * 0.06 : 0.03;
      bulbMaterial.color.set(isOn ? '#ffcb6c' : '#5f5b50');
      bulbMaterial.emissive.set(isOn ? '#ffb642' : '#000000');
    },
    dispose: () => { bulbMaterial.dispose(); disposeUnique(root); },
  };
}

function doorVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const paint = MaterialLibrary.paint(String(entity.properties.color ?? '#365b68'));
  const dark = MaterialLibrary.get('dark-metal');
  const steel = MaterialLibrary.get('brushed-steel');
  const frame = new THREE.Group();
  root.add(frame);
  frame.add(mesh(boxGeometry(0.16, 2.8, 0.28), dark, [-0.84, 0, 0]));
  frame.add(mesh(boxGeometry(0.16, 2.8, 0.28), dark, [0.84, 0, 0]));
  frame.add(mesh(boxGeometry(1.84, 0.16, 0.28), dark, [0, 1.32, 0]));
  frame.add(mesh(boxGeometry(1.84, 0.1, 0.38), steel, [0, -1.35, 0]));
  const panel = new THREE.Group();
  root.add(panel);
  panel.add(mesh(roundedGeometry(1.45, 2.5, 0.16, 0.04, 3), paint));
  panel.add(mesh(roundedGeometry(1.07, 0.78, 0.035, 0.035, 3), dark, [0, 0.55, 0.1]));
  panel.add(mesh(roundedGeometry(0.91, 0.62, 0.025, 0.025, 3), MaterialLibrary.get('glass'), [0, 0.55, 0.13]));
  panel.add(mesh(boxGeometry(1.12, 0.06, 0.035), steel, [0, -0.16, 0.105]));
  panel.add(mesh(boxGeometry(1.12, 0.06, 0.035), steel, [0, -0.65, 0.105]));
  panel.add(mesh(roundedGeometry(0.09, 0.4, 0.1, 0.03, 3), steel, [0.55, -0.05, 0.16]));
  for (const x of [-0.62, 0.62]) for (const y of [-1.08, 1.08]) addBolt(panel, [x, y, 0.105], [Math.PI / 2, 0, 0], 0.8);
  addLabel(panel, 'BAY 01', [0, -0.98, 0.105], [0.45, 0.15]);
  markShadows(root);
  return {
    root,
    update: (next) => {
      panel.position.x = Number(next.state.openAmount ?? 0) * 1.42;
    },
    dispose: () => disposeUnique(root),
  };
}

function monsterVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const body = new THREE.Group();
  root.add(body);
  const moss = MaterialLibrary.get('leaf');
  const mossLight = MaterialLibrary.get('leaf-light');
  const bark = MaterialLibrary.get('bark');
  const dark = MaterialLibrary.get('dark-metal');
  const eye = (MaterialLibrary.get('emissive-amber') as THREE.MeshStandardMaterial).clone();
  const torso = mesh(sphereGeometry(0.65, 28, 18), moss, [0, 0.05, 0]);
  torso.scale.set(1, 0.92, 1.22);
  body.add(torso);
  const head = mesh(sphereGeometry(0.43, 24, 16), mossLight, [0, 0.45, 0.48]);
  head.scale.set(1.1, 0.86, 1);
  body.add(head);
  for (const side of [-1, 1]) {
    body.add(mesh(sphereGeometry(0.065, 14, 10), eye, [side * 0.18, 0.52, 0.84]));
    const horn = mesh(coneGeometry(0.12, 0.44, 14), bark, [side * 0.34, 0.82, 0.48], [0, 0, side * -0.43]);
    body.add(horn);
    const leg = new THREE.Group();
    leg.position.set(side * 0.39, -0.43, side * 0.06);
    body.add(leg);
    leg.add(mesh(cylinderGeometry(0.13, 0.1, 0.58, 12), bark, [0, -0.16, 0], [0.12, 0, side * 0.08]));
    leg.add(mesh(roundedGeometry(0.3, 0.13, 0.46, 0.06, 3), dark, [0, -0.47, 0.12]));
    for (const toe of [-0.09, 0, 0.09]) addTube(leg, new THREE.Vector3(toe, -0.51, 0.25), new THREE.Vector3(toe, -0.52, 0.43), 0.025, bark, 7);
  }
  for (let index = 0; index < 7; index += 1) {
    const angle = -0.9 + (index / 6) * 1.8;
    const plate = mesh(coneGeometry(0.12, 0.34, 8), mossLight, [Math.sin(angle) * 0.45, 0.3 - Math.abs(angle) * 0.15, -0.62 - Math.cos(angle) * 0.12], [Math.PI / 2.7, 0, -angle]);
    body.add(plate);
  }
  markShadows(root);
  return {
    root,
    update: (_next, elapsed) => {
      body.scale.y = 1 + Math.sin(elapsed * 1.8) * 0.025;
      head.rotation.y = Math.sin(elapsed * 0.55) * 0.16;
      eye.emissiveIntensity = 2.7 + Math.sin(elapsed * 4) * 0.35;
    },
    dispose: () => { eye.dispose(); disposeUnique(root); },
  };
}

function tableVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const wood = MaterialLibrary.get('wood');
  const darkWood = MaterialLibrary.get('wood-dark');
  const steel = MaterialLibrary.get('dark-metal');
  root.add(mesh(roundedGeometry(2.38, 0.18, 1.18, 0.055, 3), wood, [0, 0.43, 0]));
  for (const z of [-0.37, 0.37]) root.add(mesh(boxGeometry(2.18, 0.07, 0.035), darkWood, [0, 0.52, z]));
  for (const x of [-0.93, 0.93]) for (const z of [-0.42, 0.42]) {
    root.add(mesh(roundedGeometry(0.18, 0.93, 0.18, 0.035, 3), darkWood, [x, -0.08, z]));
    root.add(mesh(boxGeometry(0.29, 0.06, 0.29), steel, [x, -0.53, z]));
  }
  for (const z of [-0.43, 0.43]) {
    addTube(root, new THREE.Vector3(-0.92, -0.32, z), new THREE.Vector3(0.92, 0.31, z), 0.035, steel, 9);
    addTube(root, new THREE.Vector3(0.92, -0.32, z), new THREE.Vector3(-0.92, 0.31, z), 0.035, steel, 9);
  }
  for (const x of [-1.03, 1.03]) for (const z of [-0.48, 0.48]) addBolt(root, [x, 0.53, z], [0, 0, 0], 0.9);
  markShadows(root);
  return { ...visual, update: () => undefined };
}

function treeVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const trunk = new THREE.Group();
  root.add(trunk);
  trunk.add(mesh(cylinderGeometry(0.19, 0.38, 3.15, 14), MaterialLibrary.get('bark'), [0, -0.65, 0]));
  for (let index = 0; index < 9; index += 1) {
    const angle = (index / 9) * Math.PI * 2;
    addTube(trunk, new THREE.Vector3(Math.cos(angle) * 0.1, -1.95, Math.sin(angle) * 0.1), new THREE.Vector3(Math.cos(angle) * (0.65 + (index % 3) * 0.14), -2.3, Math.sin(angle) * (0.65 + (index % 3) * 0.14)), 0.055, MaterialLibrary.get('bark'), 8);
  }
  const canopy = new THREE.Group();
  root.add(canopy);
  const layers = [
    { y: -0.2, radius: 1.2, height: 1.65 },
    { y: 0.65, radius: 0.94, height: 1.55 },
    { y: 1.35, radius: 0.62, height: 1.35 },
    { y: 1.95, radius: 0.35, height: 0.9 },
  ];
  layers.forEach((layer, index) => {
    const foliage = mesh(coneGeometry(layer.radius, layer.height, 18), index % 2 ? MaterialLibrary.get('leaf-light') : MaterialLibrary.get('leaf'), [0, layer.y, 0]);
    foliage.rotation.y = index * 0.71;
    canopy.add(foliage);
    for (let branch = 0; branch < 6; branch += 1) {
      const angle = (branch / 6) * Math.PI * 2 + index * 0.3;
      addTube(canopy, new THREE.Vector3(0, layer.y - 0.35, 0), new THREE.Vector3(Math.cos(angle) * layer.radius * 0.82, layer.y - 0.52, Math.sin(angle) * layer.radius * 0.82), 0.035, MaterialLibrary.get('bark'), 7);
    }
  });
  markShadows(root);
  return {
    root,
    update: (next, elapsed) => {
      const growth = Number(next.state.growth ?? 1);
      canopy.scale.setScalar(growth);
      canopy.rotation.z = Math.sin(elapsed * 0.52 + root.position.x) * 0.012;
    },
    dispose: () => disposeUnique(root),
  };
}

function dummyVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const wood = MaterialLibrary.get('wood-dark');
  const canvas = MaterialLibrary.get('canvas');
  const red = MaterialLibrary.get('paint-red');
  root.add(mesh(cylinderGeometry(0.42, 0.55, 0.16, 20), MaterialLibrary.get('dark-metal'), [0, -0.97, 0]));
  root.add(mesh(cylinderGeometry(0.07, 0.09, 1.65, 12), wood, [0, -0.18, 0]));
  root.add(mesh(roundedGeometry(0.75, 0.8, 0.28, 0.14, 4), canvas, [0, 0.35, 0]));
  root.add(mesh(cylinderGeometry(0.24, 0.24, 0.32, 18), canvas, [0, 0.93, 0]));
  addTube(root, new THREE.Vector3(-0.1, 0.55, 0), new THREE.Vector3(-0.52, 0.12, 0), 0.09, wood, 10);
  addTube(root, new THREE.Vector3(0.1, 0.55, 0), new THREE.Vector3(0.52, 0.12, 0), 0.09, wood, 10);
  for (const radius of [0.23, 0.15, 0.07]) root.add(mesh(torusGeometry(radius, 0.018, 7, 28), red, [0, 0.37, 0.155]));
  for (let index = -3; index <= 3; index += 1) {
    const stitch = mesh(boxGeometry(0.035, 0.009, 0.012), MaterialLibrary.get('dark-metal'), [index * 0.09, 0.72, 0.16]);
    stitch.rotation.z = index % 2 ? 0.3 : -0.3;
    root.add(stitch);
  }
  markShadows(root);
  return { ...visual, update: (_next, elapsed) => { root.rotation.z = Math.sin(elapsed * 1.2) * 0.008; } };
}

function switchVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  root.add(mesh(roundedGeometry(0.43, 0.66, 0.22, 0.05, 3), MaterialLibrary.get('dark-metal')));
  root.add(mesh(roundedGeometry(0.34, 0.55, 0.025, 0.03, 3), MaterialLibrary.get('paint-cream'), [0, 0, 0.13]));
  const pivot = new THREE.Group();
  pivot.position.z = 0.17;
  root.add(pivot);
  pivot.add(mesh(cylinderGeometry(0.055, 0.055, 0.31, 12), MaterialLibrary.get('brushed-steel'), [0, 0.09, 0], [Math.PI / 2, 0, 0]));
  pivot.add(mesh(roundedGeometry(0.16, 0.16, 0.12, 0.04, 3), MaterialLibrary.get('paint-red'), [0, 0.28, 0]));
  for (const x of [-0.14, 0.14]) for (const y of [-0.23, 0.23]) addBolt(root, [x, y, 0.15], [Math.PI / 2, 0, 0], 0.65);
  markShadows(root);
  return { root, update: (next) => { pivot.rotation.x = Boolean(next.state.isOn) ? -0.55 : 0.55; }, dispose: () => disposeUnique(root) };
}

function pressurePlateVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  root.add(mesh(roundedGeometry(1.5, 0.1, 1.5, 0.08, 3), MaterialLibrary.get('dark-metal')));
  const plate = mesh(roundedGeometry(1.24, 0.08, 1.24, 0.06, 3), MaterialLibrary.get('paint-orange'), [0, 0.08, 0]);
  root.add(plate);
  for (let index = -2; index <= 2; index += 1) root.add(mesh(boxGeometry(0.05, 0.015, 1.05), MaterialLibrary.get('brushed-steel'), [index * 0.2, 0.128, 0]));
  for (const x of [-0.62, 0.62]) for (const z of [-0.62, 0.62]) addBolt(root, [x, 0.13, z], [0, 0, 0], 0.8);
  markShadows(root);
  return { root, update: (next) => { plate.position.y = Boolean(next.state.pressed) ? 0.035 : 0.08; }, dispose: () => disposeUnique(root) };
}

function signalSensorVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const dark = MaterialLibrary.get('dark-metal');
  const steel = MaterialLibrary.get('brushed-steel');
  const lensMaterial = (MaterialLibrary.get('sensor-glass') as THREE.MeshPhysicalMaterial).clone();
  root.add(mesh(cylinderGeometry(0.38, 0.46, 0.18, 8), dark, [0, -0.25, 0]));
  root.add(mesh(cylinderGeometry(0.3, 0.36, 0.22, 8), MaterialLibrary.get('paint-teal'), [0, -0.08, 0]));
  root.add(mesh(cylinderGeometry(0.16, 0.2, 0.24, 16), steel, [0, 0.13, 0]));
  const lens = mesh(sphereGeometry(0.18, 24, 14), lensMaterial, [0, 0.29, 0]);
  lens.scale.y = 0.75;
  root.add(lens);
  for (let index = 0; index < 4; index += 1) {
    const angle = index * Math.PI / 2;
    const fin = mesh(roundedGeometry(0.12, 0.2, 0.34, 0.035, 3), MaterialLibrary.get('copper'), [Math.sin(angle) * 0.34, -0.06, Math.cos(angle) * 0.34], [0, angle, 0]);
    root.add(fin);
    root.add(mesh(cylinderGeometry(0.035, 0.045, 0.1, 10), lensMaterial, [Math.sin(angle) * 0.36, 0.08, Math.cos(angle) * 0.36]));
  }
  const fieldMaterial = new THREE.MeshBasicMaterial({ color: '#5aead5', transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const field = mesh(cylinderGeometry(1, 1, 0.035, 64), fieldMaterial, [0, -0.31, 0]);
  field.userData.uniqueMaterial = true;
  root.add(field);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: '#5aead5', transparent: true, opacity: 0.36, depthWrite: false, toneMapped: false });
  const ring = mesh(torusGeometry(1, 0.015, 7, 64), ringMaterial, [0, -0.28, 0], [Math.PI / 2, 0, 0]);
  ring.userData.uniqueMaterial = true;
  root.add(ring);
  addLabel(root, 'SENSE', [0, -0.07, 0.375], [0.26, 0.09]);
  markShadows(root);
  return {
    root,
    update: (next, elapsed) => {
      const active = Boolean(next.state.output);
      const radius = Number(next.properties.radius ?? 2.4);
      field.scale.set(radius, 1, radius);
      ring.scale.set(radius, radius, radius);
      fieldMaterial.opacity = active ? 0.13 + Math.sin(elapsed * 5) * 0.015 : 0.035;
      ringMaterial.opacity = active ? 0.88 : 0.28;
      lensMaterial.emissiveIntensity = active ? 5 : 0.6;
      lens.scale.setScalar(1 + (active ? Math.sin(elapsed * 7) * 0.04 : 0));
    },
    dispose: () => { lensMaterial.dispose(); fieldMaterial.dispose(); ringMaterial.dispose(); disposeUnique(root); },
  };
}

function logicNodeVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const dark = MaterialLibrary.get('dark-metal');
  const paint = MaterialLibrary.get('paint-orange');
  const copper = MaterialLibrary.get('copper');
  const coreMaterial = (MaterialLibrary.get('emissive-amber') as THREE.MeshStandardMaterial).clone();
  root.add(mesh(cylinderGeometry(0.54, 0.58, 0.22, 8), dark, [0, -0.28, 0]));
  root.add(mesh(roundedGeometry(0.88, 0.35, 0.78, 0.1, 4), paint, [0, -0.04, 0]));
  root.add(mesh(roundedGeometry(0.66, 0.07, 0.56, 0.04, 3), dark, [0, 0.17, 0]));
  const core = mesh(cylinderGeometry(0.2, 0.2, 0.19, 12), coreMaterial, [0, 0.29, 0]);
  root.add(core);
  root.add(mesh(torusGeometry(0.26, 0.028, 8, 32), copper, [0, 0.22, 0], [Math.PI / 2, 0, 0]));
  for (const side of [-1, 1]) {
    root.add(mesh(cylinderGeometry(0.11, 0.11, 0.16, 14), dark, [side * 0.5, -0.04, 0], [0, 0, Math.PI / 2]));
    root.add(mesh(cylinderGeometry(0.065, 0.065, 0.18, 12), side < 0 ? MaterialLibrary.get('emissive-cyan') : coreMaterial, [side * 0.59, -0.04, 0], [0, 0, Math.PI / 2]));
  }
  for (let index = -2; index <= 2; index += 1) root.add(mesh(boxGeometry(0.04, 0.22, 0.65), copper, [index * 0.13, -0.08, -0.43]));
  for (const x of [-0.36, 0.36]) for (const z of [-0.28, 0.28]) addBolt(root, [x, 0.2, z], [0, 0, 0], 0.65);
  addLabel(root, String(entity.properties.operator ?? 'BUFFER'), [0, -0.03, 0.405], [0.46, 0.14]);
  markShadows(root);
  return {
    root,
    update: (next, elapsed) => {
      const active = Boolean(next.state.output);
      coreMaterial.emissiveIntensity = active ? 4.5 + Math.sin(elapsed * 8) * 0.4 : 0.22;
      coreMaterial.color.set(active ? '#ffbe5c' : '#4d4436');
      coreMaterial.emissive.set(active ? '#ff9f32' : '#120d08');
      core.rotation.y = elapsed * (active ? 1.8 : 0.25);
    },
    dispose: () => { coreMaterial.dispose(); disposeUnique(root); },
  };
}

function memoryNodeVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const coreMaterial = (MaterialLibrary.get('emissive-cyan') as THREE.MeshStandardMaterial).clone();
  root.add(mesh(roundedGeometry(0.95, 0.68, 0.95, 0.12, 4), MaterialLibrary.paint('#615fa4')));
  root.add(mesh(roundedGeometry(0.72, 0.08, 0.72, 0.05, 3), MaterialLibrary.get('dark-metal'), [0, 0.38, 0]));
  const core = mesh(cylinderGeometry(0.26, 0.26, 0.28, 20), coreMaterial, [0, 0.5, 0]);
  root.add(core);
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    root.add(mesh(boxGeometry(0.08, 0.05, 0.25), MaterialLibrary.get('copper'), [Math.sin(angle) * 0.45, -0.25, Math.cos(angle) * 0.45], [0, angle, 0]));
  }
  addLabel(root, 'MEMORY', [0, 0, 0.49], [0.48, 0.15]);
  markShadows(root);
  return {
    root,
    update: (next, elapsed) => {
      const active = Boolean(next.state.output);
      coreMaterial.emissiveIntensity = active ? 4 + Math.sin(elapsed * 3) * 0.18 : 0.18;
      core.rotation.y = elapsed * 0.2;
    },
    dispose: () => { coreMaterial.dispose(); disposeUnique(root); },
  };
}

function vehicleVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  const paint = MaterialLibrary.paint(String(entity.properties.color ?? '#d89545'));
  const dark = MaterialLibrary.get('dark-metal');
  const steel = MaterialLibrary.get('brushed-steel');
  const rubber = MaterialLibrary.get('rubber');
  root.add(mesh(roundedGeometry(1.85, 0.38, 2.65, 0.18, 4), paint, [0, -0.16, 0]));
  root.add(mesh(roundedGeometry(1.42, 0.3, 1.1, 0.12, 4), dark, [0, 0.16, 0.28]));
  root.add(mesh(roundedGeometry(0.88, 0.62, 0.78, 0.15, 4), MaterialLibrary.get('canvas'), [0, 0.48, 0.35], [-0.12, 0, 0]));
  root.add(mesh(cylinderGeometry(0.31, 0.31, 0.08, 22), dark, [0, 0.54, -0.45], [Math.PI / 2, 0, 0]));
  root.add(mesh(torusGeometry(0.29, 0.035, 8, 28), steel, [0, 0.54, -0.5]));
  for (const x of [-0.98, 0.98]) for (const z of [-0.78, 0.78]) {
    const wheel = mesh(cylinderGeometry(0.34, 0.34, 0.28, 22), rubber, [x, -0.28, z], [0, 0, Math.PI / 2]);
    root.add(wheel);
    root.add(mesh(cylinderGeometry(0.13, 0.13, 0.3, 16), steel, [x, -0.28, z], [0, 0, Math.PI / 2]));
  }
  for (const x of [-0.54, 0.54]) {
    root.add(mesh(roundedGeometry(0.27, 0.16, 0.08, 0.04, 3), MaterialLibrary.get('emissive-amber'), [x, -0.04, -1.35]));
  }
  root.add(mesh(boxGeometry(1.55, 0.08, 0.12), steel, [0, -0.35, -1.42]));
  addLabel(root, 'SPARK', [0, 0.02, -1.352], [0.5, 0.15], [0, Math.PI, 0]);
  markShadows(root);
  return { ...visual, update: () => undefined };
}

function simpleStructureVisual(entity: WorldEntity): EntityVisual {
  const visual = blankVisual(entity);
  const { root } = visual;
  if (entity.kind === 'house') {
    root.add(mesh(roundedGeometry(4.7, 2.7, 3.7, 0.12, 3), MaterialLibrary.get('paint-cream'), [0, -0.45, 0]));
    const roof = mesh(new THREE.ConeGeometry(3.35, 1.55, 4), MaterialLibrary.get('paint-red'), [0, 1.5, 0], [0, Math.PI / 4, 0]);
    roof.scale.z = 0.82;
    root.add(roof);
    root.add(mesh(roundedGeometry(0.95, 2.05, 0.18, 0.06, 3), MaterialLibrary.get('wood-dark'), [0, -0.75, 1.94]));
    for (const x of [-1.35, 1.35]) root.add(mesh(roundedGeometry(0.85, 0.9, 0.08, 0.05, 3), MaterialLibrary.get('glass'), [x, 0.05, 1.9]));
  } else if (entity.kind === 'farm') {
    root.add(mesh(roundedGeometry(8, 0.18, 6, 0.15, 3), MaterialLibrary.get('wood-dark')));
    for (let row = -2; row <= 2; row += 1) {
      root.add(mesh(boxGeometry(7.4, 0.16, 0.55), MaterialLibrary.get('grass'), [0, 0.2, row * 0.95]));
      for (let plant = -6; plant <= 6; plant += 1) root.add(mesh(coneGeometry(0.12, 0.38, 7), MaterialLibrary.get('leaf-light'), [plant * 0.52, 0.43, row * 0.95]));
    }
  } else if (entity.kind === 'resident') {
    root.add(mesh(cylinderGeometry(0.2, 0.25, 0.82, 16), MaterialLibrary.paint('#557da1'), [0, -0.18, 0]));
    root.add(mesh(sphereGeometry(0.22, 18, 12), MaterialLibrary.get('canvas'), [0, 0.42, 0]));
    root.add(mesh(roundedGeometry(0.52, 0.08, 0.28, 0.03, 3), MaterialLibrary.get('wood-dark'), [0, 0.62, 0]));
  }
  markShadows(root);
  return { ...visual, update: (_next, elapsed) => { if (entity.kind === 'resident') root.position.y += Math.sin(elapsed * 2) * 0.0002; } };
}

export function createEntityVisual(entity: WorldEntity): EntityVisual {
  let visual: EntityVisual;
  switch (entity.kind) {
    case 'robot': visual = robotVisual(entity); break;
    case 'ball': visual = ballVisual(entity); break;
    case 'cube': visual = cubeVisual(entity); break;
    case 'lamp': visual = lampVisual(entity); break;
    case 'door': visual = doorVisual(entity); break;
    case 'monster': visual = monsterVisual(entity); break;
    case 'table': visual = tableVisual(entity); break;
    case 'tree': visual = treeVisual(entity); break;
    case 'target-dummy': visual = dummyVisual(entity); break;
    case 'switch': visual = switchVisual(entity); break;
    case 'pressure-plate': visual = pressurePlateVisual(entity); break;
    case 'signal-sensor': visual = signalSensorVisual(entity); break;
    case 'logic-node': visual = logicNodeVisual(entity); break;
    case 'memory-node': visual = memoryNodeVisual(entity); break;
    case 'vehicle': visual = vehicleVisual(entity); break;
    case 'house':
    case 'farm':
    case 'resident': visual = simpleStructureVisual(entity); break;
    case 'group': visual = blankVisual(entity); break;
  }
  visual.root.name = entity.name;
  visual.root.userData.entityId = entity.id;
  visual.root.position.set(entity.transform.position.x, entity.transform.position.y, entity.transform.position.z);
  visual.root.rotation.set(entity.transform.rotation.x, entity.transform.rotation.y, entity.transform.rotation.z);
  visual.root.scale.set(entity.transform.scale.x, entity.transform.scale.y, entity.transform.scale.z);
  return visual;
}

export function syncEntityTransform(root: THREE.Object3D, entity: WorldEntity): void {
  root.position.set(entity.transform.position.x, entity.transform.position.y, entity.transform.position.z);
  root.rotation.set(entity.transform.rotation.x, entity.transform.rotation.y, entity.transform.rotation.z);
  root.scale.set(entity.transform.scale.x, entity.transform.scale.y, entity.transform.scale.z);
}

export function disposeEntityGeometryCache(): void {
  for (const geometry of geometryCache.values()) geometry.dispose();
  geometryCache.clear();
}

export function getEntityVisualBounds(entity: WorldEntity): THREE.Vector3 {
  const size = ENTITY_CATALOG[entity.kind].size;
  return new THREE.Vector3(size.x, size.y, size.z);
}
