import * as THREE from 'three';
import { MaterialLibrary, markShadows } from './materials';

export interface EnvironmentHandle {
  root: THREE.Group;
  sun: THREE.DirectionalLight;
  update: (elapsed: number) => void;
  dispose: () => void;
}

function noise(index: number, salt: number): number {
  const value = Math.sin(index * 91.13 + salt * 47.77) * 23587.131;
  return value - Math.floor(value);
}

function box(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const result = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  result.position.set(...position);
  result.rotation.set(...rotation);
  return result;
}

function addBeam(
  root: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): void {
  const direction = end.clone().sub(start);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 10), material);
  beam.position.copy(start).add(end).multiplyScalar(0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  root.add(beam);
}

function createSkyDome(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#6faba3') },
      horizonColor: { value: new THREE.Color('#d8c69b') },
      bottomColor: { value: new THREE.Color('#253c36') },
      offset: { value: 0.05 },
      exponent: { value: 0.72 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        vec3 color = h > 0.0
          ? mix(horizonColor, topColor, pow(max(h, 0.0), exponent))
          : mix(horizonColor, bottomColor, min(abs(h) * 3.0, 1.0));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(120, 32, 18), material);
}

function createWorkshop(): THREE.Group {
  const root = new THREE.Group();
  const steel = MaterialLibrary.get('dark-metal');
  const beam = MaterialLibrary.get('brushed-steel');
  const wood = MaterialLibrary.get('wood-dark');
  const roof = MaterialLibrary.paint('#3b5557');
  const concrete = MaterialLibrary.get('concrete');

  root.add(box(9.2, 0.18, 5.4, concrete, [-7.1, 0.08, -7.4]));
  for (const x of [-11.3, -7.1, -2.9]) {
    for (const z of [-9.75, -5.05]) {
      root.add(box(0.22, 3.6, 0.22, steel, [x, 1.8, z]));
      root.add(box(0.42, 0.09, 0.42, beam, [x, 0.16, z]));
    }
  }
  for (const z of [-9.75, -5.05]) {
    root.add(box(8.7, 0.2, 0.18, steel, [-7.1, 3.5, z]));
    addBeam(root, new THREE.Vector3(-11.2, 3.45, z), new THREE.Vector3(-7.1, 4.4, z), 0.08, beam);
    addBeam(root, new THREE.Vector3(-7.1, 4.4, z), new THREE.Vector3(-3, 3.45, z), 0.08, beam);
  }
  const leftRoof = box(4.7, 0.14, 5.2, roof, [-9.2, 3.92, -7.4], [0, 0, -0.22]);
  const rightRoof = box(4.7, 0.14, 5.2, roof, [-5, 3.92, -7.4], [0, 0, 0.22]);
  root.add(leftRoof, rightRoof);
  for (let index = 0; index < 7; index += 1) {
    root.add(box(0.07, 0.05, 5.26, beam, [-11.05 + index * 1.32, 4.05 - Math.abs(index - 3) * 0.21, -7.4], [0, 0, index < 3 ? -0.22 : 0.22]));
  }
  root.add(box(8.3, 1.2, 0.16, wood, [-7.1, 0.76, -9.62]));
  for (let index = 0; index < 11; index += 1) root.add(box(0.06, 1.1, 0.04, beam, [-11 + index * 0.78, 0.78, -9.52]));
  root.add(box(2.1, 1.05, 0.7, wood, [-9.4, 0.62, -8.7]));
  root.add(box(0.76, 1.5, 0.6, steel, [-4.1, 0.85, -8.85]));
  for (let index = 0; index < 4; index += 1) root.add(box(0.58, 0.06, 0.48, beam, [-4.1, 0.34 + index * 0.34, -8.52]));
  markShadows(root);
  return root;
}

function createPath(): THREE.Group {
  const root = new THREE.Group();
  const concrete = MaterialLibrary.get('concrete');
  const steel = MaterialLibrary.get('dark-metal');
  for (let index = 0; index < 15; index += 1) {
    const z = 6 - index * 0.82;
    const x = Math.sin(index * 0.45) * 0.32;
    const paver = box(1.05, 0.08, 0.68, concrete, [x, 0.05, z], [0, Math.sin(index * 0.38) * 0.06, 0]);
    paver.receiveShadow = true;
    root.add(paver);
  }
  for (let index = 0; index < 10; index += 1) {
    const x = 1.2 + index * 0.72;
    const paver = box(0.62, 0.075, 0.92, concrete, [x, 0.045, 1.35 + Math.sin(index * 0.42) * 0.18]);
    root.add(paver);
  }
  for (let index = 0; index < 6; index += 1) {
    root.add(box(0.06, 0.1, 0.6, steel, [-0.35 + index * 0.14, 0.1, -0.3]));
  }
  return root;
}

function createGrassInstances(): THREE.InstancedMesh {
  const geometry = new THREE.ConeGeometry(0.045, 0.38, 4);
  geometry.translate(0, 0.19, 0);
  const material = MaterialLibrary.get('leaf') as THREE.Material;
  const count = 520;
  const instances = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  for (let index = 0; index < count; index += 1) {
    const angle = noise(index, 1) * Math.PI * 2;
    const radius = 8 + noise(index, 2) * 27;
    position.set(Math.cos(angle) * radius, 0.03, Math.sin(angle) * radius);
    if (position.x < -2.5 && position.x > -12 && position.z < -4.5 && position.z > -10.5) position.x -= 3;
    quaternion.setFromEuler(new THREE.Euler((noise(index, 3) - 0.5) * 0.18, noise(index, 4) * Math.PI, (noise(index, 5) - 0.5) * 0.16));
    const scalar = 0.55 + noise(index, 6) * 0.9;
    scale.set(scalar, scalar, scalar);
    matrix.compose(position, quaternion, scale);
    instances.setMatrixAt(index, matrix);
  }
  instances.castShadow = true;
  instances.receiveShadow = true;
  instances.frustumCulled = true;
  return instances;
}

function createRocks(): THREE.InstancedMesh {
  const geometry = new THREE.DodecahedronGeometry(0.55, 0);
  const material = MaterialLibrary.get('concrete') as THREE.Material;
  const instances = new THREE.InstancedMesh(geometry, material, 46);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const position = new THREE.Vector3();
  for (let index = 0; index < 46; index += 1) {
    const angle = noise(index, 8) * Math.PI * 2;
    const radius = 16 + noise(index, 9) * 22;
    position.set(Math.cos(angle) * radius, 0.18, Math.sin(angle) * radius);
    quaternion.setFromEuler(new THREE.Euler(noise(index, 10), noise(index, 11) * Math.PI, noise(index, 12)));
    scale.set(0.45 + noise(index, 13), 0.3 + noise(index, 14) * 0.65, 0.45 + noise(index, 15));
    matrix.compose(position, quaternion, scale);
    instances.setMatrixAt(index, matrix);
  }
  instances.castShadow = true;
  instances.receiveShadow = true;
  return instances;
}

function createWindTurbine(): THREE.Group {
  const root = new THREE.Group();
  root.position.set(15, 0, 10);
  const steel = MaterialLibrary.get('brushed-steel');
  const dark = MaterialLibrary.get('dark-metal');
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 7, 12), steel));
  root.children[0]!.position.y = 3.5;
  const rotor = new THREE.Group();
  rotor.name = 'environment-rotor';
  rotor.position.set(0, 6.6, 0.2);
  root.add(rotor);
  rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.48, 16), dark));
  rotor.children[0]!.rotation.x = Math.PI / 2;
  for (let index = 0; index < 3; index += 1) {
    const blade = box(0.18, 2.4, 0.08, MaterialLibrary.paint('#c8cabb'), [0, 1.25, 0.25]);
    blade.geometry.translate(0, -0.06, 0);
    const pivot = new THREE.Group();
    pivot.rotation.z = index * Math.PI * 2 / 3;
    pivot.add(blade);
    rotor.add(pivot);
  }
  markShadows(root);
  return root;
}

export function createEnvironment(scene: THREE.Scene): EnvironmentHandle {
  const root = new THREE.Group();
  root.name = 'Training Grounds Environment';
  scene.add(root);
  const sky = createSkyDome();
  root.add(sky);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90, 1, 1), MaterialLibrary.get('grass'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.015;
  ground.receiveShadow = true;
  ground.userData.ground = true;
  root.add(ground);

  const centralPad = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.8, 0.12, 64), MaterialLibrary.get('concrete'));
  centralPad.position.set(0, 0.03, -0.8);
  centralPad.receiveShadow = true;
  root.add(centralPad);
  const padRing = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.045, 10, 96), MaterialLibrary.get('copper'));
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(0, 0.11, -0.8);
  root.add(padRing);
  for (let index = 0; index < 24; index += 1) {
    const angle = index * Math.PI * 2 / 24;
    root.add(box(0.28, 0.025, 0.08, MaterialLibrary.get('paint-orange'), [Math.cos(angle) * 6.8, 0.105, -0.8 + Math.sin(angle) * 6.8], [0, -angle, 0]));
  }

  root.add(createWorkshop());
  root.add(createPath());
  root.add(createGrassInstances());
  root.add(createRocks());
  const turbine = createWindTurbine();
  root.add(turbine);

  const creekMaterial = new THREE.MeshPhysicalMaterial({
    color: '#4c8d8c', transparent: true, opacity: 0.72, roughness: 0.18, metalness: 0.05, transmission: 0.2,
  });
  const creek = new THREE.Mesh(new THREE.PlaneGeometry(7, 34, 18, 2), creekMaterial);
  creek.rotation.x = -Math.PI / 2;
  creek.rotation.z = 0.17;
  creek.position.set(23, 0.025, -5);
  root.add(creek);
  for (let index = 0; index < 18; index += 1) {
    const y = -20 + index * 2.25;
    root.add(box(1.8 + noise(index, 21) * 1.8, 0.17, 0.48, MaterialLibrary.get('concrete'), [20.4 + y * 0.17, 0.08, y], [0, noise(index, 22) * 0.4, 0]));
  }

  const hemisphere = new THREE.HemisphereLight('#bfe6dc', '#263427', 1.55);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight('#fff0ca', 3.2);
  sun.position.set(-18, 26, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -28;
  sun.shadow.camera.right = 28;
  sun.shadow.camera.top = 28;
  sun.shadow.camera.bottom = -28;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#6fb6a8', 0.5);
  fill.position.set(14, 8, -18);
  scene.add(fill);

  const rotor = turbine.getObjectByName('environment-rotor');
  return {
    root,
    sun,
    update: (elapsed) => {
      if (rotor) rotor.rotation.z = elapsed * 0.28;
      creekMaterial.opacity = 0.69 + Math.sin(elapsed * 0.45) * 0.025;
    },
    dispose: () => {
      scene.remove(root, hemisphere, sun, fill);
      creekMaterial.dispose();
      root.traverse((object) => {
        if (object instanceof THREE.Mesh && !object.userData.sharedGeometry) object.geometry.dispose();
        if (object instanceof THREE.ShaderMaterial) object.dispose();
      });
    },
  };
}
