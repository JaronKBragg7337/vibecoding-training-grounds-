import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import type { TransformData, WorldEntity } from '../core/model';
import type { WorldStore } from '../core/worldStore';
import { createEntityVisual, syncEntityTransform, type EntityVisual } from './entityVisuals';
import { createEnvironment, type EnvironmentHandle } from './environment';
import { InputController, type FloatingJoystickState } from './InputController';
import { SignalLinkVisuals } from './SignalLinkVisuals';

export type ManipulationMode = 'select' | 'translate' | 'rotate' | 'scale';

export interface WorldPerformance {
  fps: number;
  drawCalls: number;
  triangles: number;
  quality: string;
}

export interface ThreeWorldOptions {
  onJoystick: (state: FloatingJoystickState) => void;
  onReady?: () => void;
  onPerformance?: (performance: WorldPerformance) => void;
}

export class ThreeWorld {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;

  private visuals = new Map<string, EntityVisual>();
  private environment: EnvironmentHandle;
  private input: InputController;
  private signals: SignalLinkVisuals;
  private transformControls: TransformControls;
  private transformHelper: THREE.Object3D;
  private manipulationMode: ManipulationMode = 'select';
  private manipulating = false;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private timer = new THREE.Timer();
  private elapsed = 0;
  private yaw: number;
  private pitch: number;
  private playerPosition: THREE.Vector3;
  private selectionBox = new THREE.Box3();
  private selectionHelper: THREE.Box3Helper;
  private distanceLine: THREE.Line<THREE.BufferGeometry, THREE.LineDashedMaterial>;
  private unsubscribe: () => void;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private lastPerformanceAt = 0;
  private frameCount = 0;
  private lastSelectedId?: string;

  constructor(
    private canvas: HTMLCanvasElement,
    private store: WorldStore,
    private options: ThreeWorldOptions,
  ) {
    const rect = canvas.getBoundingClientRect();
    this.camera = new THREE.PerspectiveCamera(66, Math.max(1, rect.width) / Math.max(1, rect.height), 0.06, 180);
    const player = store.getPlayerState();
    this.yaw = player.yaw;
    this.pitch = player.pitch;
    this.playerPosition = new THREE.Vector3(player.position.x, player.position.y, player.position.z);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !this.isLowPowerDevice(),
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height), false);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.scene.fog = new THREE.FogExp2('#789a88', 0.012);
    this.timer.connect(document);

    this.environment = createEnvironment(this.scene);
    this.signals = new SignalLinkVisuals(this.scene);

    this.selectionHelper = new THREE.Box3Helper(this.selectionBox, new THREE.Color('#83f5df'));
    this.selectionHelper.visible = false;
    this.selectionHelper.renderOrder = 5;
    this.scene.add(this.selectionHelper);

    const distanceMaterial = new THREE.LineDashedMaterial({
      color: '#f5c66a', dashSize: 0.25, gapSize: 0.12, transparent: true, opacity: 0.9, depthTest: false,
    });
    this.distanceLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), distanceMaterial);
    this.distanceLine.visible = false;
    this.distanceLine.renderOrder = 6;
    this.scene.add(this.distanceLine);

    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setSpace('world');
    this.transformControls.setSize(0.82);
    this.transformHelper = this.transformControls.getHelper();
    this.transformHelper.visible = false;
    this.scene.add(this.transformHelper);
    this.transformControls.addEventListener('dragging-changed', this.onDraggingChanged as never);
    this.transformControls.addEventListener('objectChange', this.onTransformObjectChange as never);
    this.transformControls.addEventListener('mouseUp', this.onTransformCommit as never);

    this.input = new InputController(canvas, {
      onSelect: this.selectAt,
      onJoystick: options.onJoystick,
      onInteract: this.interact,
      isManipulating: () => this.manipulating,
    });

    this.syncEntities();
    this.unsubscribe = store.subscribe(this.onStoreChange);
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.setAnimationLoop(this.animate);
    options.onReady?.();
  }

  setManipulationMode(mode: ManipulationMode): void {
    this.manipulationMode = mode;
    this.syncTransformAttachment();
  }

  getManipulationMode(): ManipulationMode {
    return this.manipulationMode;
  }

  focusSelected(): void {
    const entity = this.store.getSelectedEntity();
    if (!entity) return;
    const dx = entity.transform.position.x - this.playerPosition.x;
    const dy = entity.transform.position.y - this.playerPosition.y;
    const dz = entity.transform.position.z - this.playerPosition.z;
    const horizontal = Math.hypot(dx, dz);
    this.yaw = Math.atan2(dx, dz);
    this.pitch = Math.max(-1.15, Math.min(1.15, Math.atan2(dy, horizontal)));
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.unsubscribe();
    this.resizeObserver.disconnect();
    this.input.dispose();
    this.signals.dispose();
    this.environment.dispose();
    this.transformControls.removeEventListener('dragging-changed', this.onDraggingChanged as never);
    this.transformControls.removeEventListener('objectChange', this.onTransformObjectChange as never);
    this.transformControls.removeEventListener('mouseUp', this.onTransformCommit as never);
    this.transformControls.dispose();
    this.scene.remove(this.transformHelper, this.selectionHelper, this.distanceLine);
    this.selectionHelper.geometry.dispose();
    if (Array.isArray(this.selectionHelper.material)) this.selectionHelper.material.forEach((material) => material.dispose());
    else this.selectionHelper.material.dispose();
    this.distanceLine.geometry.dispose();
    this.distanceLine.material.dispose();
    for (const visual of this.visuals.values()) {
      this.scene.remove(visual.root);
      visual.dispose();
    }
    this.visuals.clear();
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.timer.dispose();
    this.renderer.dispose();
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.timer.update();
    const delta = Math.max(0, Math.min(this.timer.getDelta(), 0.05));
    this.elapsed += delta;
    this.updatePlayer(delta);
    this.store.tick(delta, Date.now());
    this.syncVisualState();
    this.environment.update(this.elapsed);
    this.signals.sync(this.store.relationships.values(), this.store.entities, this.elapsed);
    this.updateSelectionVisuals();
    this.renderer.render(this.scene, this.camera);
    this.reportPerformance(delta);
  };

  private updatePlayer(delta: number): void {
    if (!this.manipulating) {
      const look = this.input.consumeLookDelta();
      const sensitivity = 0.0035;
      this.yaw -= look.x * sensitivity;
      this.pitch = Math.max(-1.3, Math.min(1.25, this.pitch - look.y * sensitivity));
      const movement = this.input.getMovement();
      const speed = (movement.sprint ? 7.2 : 4.2) * delta;
      const forwardX = Math.sin(this.yaw);
      const forwardZ = Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      this.playerPosition.x += (forwardX * movement.y + rightX * movement.x) * speed;
      this.playerPosition.z += (forwardZ * movement.y + rightZ * movement.x) * speed;
      this.playerPosition.x = Math.max(-42, Math.min(42, this.playerPosition.x));
      this.playerPosition.z = Math.max(-42, Math.min(42, this.playerPosition.z));
      this.playerPosition.y = 1.65;
      const moving = Math.hypot(movement.x, movement.y) > 0.05;
      const bob = moving ? Math.sin(this.elapsed * (movement.sprint ? 13 : 9)) * 0.025 : 0;
      this.camera.position.set(this.playerPosition.x, this.playerPosition.y + bob, this.playerPosition.z);
      const cosPitch = Math.cos(this.pitch);
      this.camera.lookAt(
        this.playerPosition.x + Math.sin(this.yaw) * cosPitch,
        this.playerPosition.y + Math.sin(this.pitch),
        this.playerPosition.z + Math.cos(this.yaw) * cosPitch,
      );
      this.store.setPlayerPose(
        { x: this.playerPosition.x, y: this.playerPosition.y, z: this.playerPosition.z },
        this.yaw,
        this.pitch,
      );
    }
  }

  private syncEntities(): void {
    const active = new Set<string>();
    for (const entity of this.store.entities.values()) {
      active.add(entity.id);
      if (!this.visuals.has(entity.id)) {
        const visual = createEntityVisual(entity);
        this.visuals.set(entity.id, visual);
        this.scene.add(visual.root);
      }
    }
    for (const [id, visual] of this.visuals) {
      if (active.has(id)) continue;
      this.scene.remove(visual.root);
      visual.dispose();
      this.visuals.delete(id);
    }
  }

  private syncVisualState(): void {
    for (const [id, visual] of this.visuals) {
      const entity = this.store.entities.get(id);
      if (!entity) continue;
      if (!(this.manipulating && this.store.getSnapshot().selectedEntityId === id)) syncEntityTransform(visual.root, entity);
      visual.update(entity, this.elapsed);
    }
  }

  private onStoreChange = (): void => {
    this.syncEntities();
    const snapshot = this.store.getSnapshot();
    if (snapshot.selectedEntityId !== this.lastSelectedId) {
      this.lastSelectedId = snapshot.selectedEntityId;
      this.syncTransformAttachment();
    }
    this.transformControls.setTranslationSnap(snapshot.settings.snapEnabled ? snapshot.settings.snapSize : null);
    this.transformControls.setRotationSnap(snapshot.settings.snapEnabled ? THREE.MathUtils.degToRad(15) : null);
    this.transformControls.setScaleSnap(snapshot.settings.snapEnabled ? 0.1 : null);
  };

  private syncTransformAttachment(): void {
    this.transformControls.detach();
    this.transformHelper.visible = false;
    if (this.manipulationMode === 'select') return;
    const id = this.store.getSnapshot().selectedEntityId;
    const entity = id ? this.store.entities.get(id) : undefined;
    const visual = id ? this.visuals.get(id) : undefined;
    if (!entity || !visual || entity.locked || entity.kind === 'group') return;
    this.transformControls.setMode(this.manipulationMode);
    this.transformControls.attach(visual.root);
    this.transformHelper.visible = true;
  }

  private selectAt = (clientX: number, clientY: number): void => {
    if (this.manipulating) return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const roots = [...this.visuals.values()].map((visual) => visual.root).filter((root) => root.visible);
    const hits = this.raycaster.intersectObjects(roots, true);
    let entityId: string | undefined;
    for (const hit of hits) {
      let object: THREE.Object3D | null = hit.object;
      while (object && !object.userData.entityId) object = object.parent;
      if (object?.userData.entityId) {
        entityId = String(object.userData.entityId);
        break;
      }
    }
    this.store.selectEntity(entityId);
  };

  private interact = (): void => {
    const id = this.store.getSnapshot().selectedEntityId;
    if (id) this.store.interactEntity(id);
  };

  private updateSelectionVisuals(): void {
    const selected = this.store.getSelectedEntity();
    const visual = selected ? this.visuals.get(selected.id) : undefined;
    this.selectionHelper.visible = Boolean(visual);
    if (visual) {
      this.selectionBox.setFromObject(visual.root, true).expandByScalar(0.045);
      this.selectionHelper.updateMatrixWorld(true);
    }

    let behavior = selected?.behaviorIds.map((id) => this.store.behaviors.get(id)).find((item) => item?.condition?.type === 'distance');
    if (!behavior && selected) {
      behavior = [...this.store.behaviors.values()].find(
        (item) => item.condition?.type === 'distance' &&
          (item.condition.subjectRef === selected.id || item.condition.targetRef === selected.id),
      );
    }
    if (behavior?.condition?.type === 'distance') {
      const a = this.resolvePosition(behavior.condition.subjectRef);
      const b = this.resolvePosition(behavior.condition.targetRef);
      if (a && b) {
        this.distanceLine.visible = true;
        this.distanceLine.geometry.setFromPoints([a, b]);
        this.distanceLine.computeLineDistances();
      } else this.distanceLine.visible = false;
    } else this.distanceLine.visible = false;
  }

  private resolvePosition(ref: string): THREE.Vector3 | undefined {
    if (ref === 'player') return this.playerPosition.clone();
    const entity = this.store.entities.get(ref) ?? [...this.store.entities.values()].find((item) => item.kind === ref || item.name.toLowerCase() === ref.toLowerCase());
    return entity ? new THREE.Vector3(entity.transform.position.x, entity.transform.position.y, entity.transform.position.z) : undefined;
  }

  private onDraggingChanged = (event: { value?: boolean }): void => {
    this.manipulating = Boolean(event.value);
    this.input.setEnabled(!this.manipulating);
  };

  private onTransformObjectChange = (): void => {
    const object = this.transformControls.object;
    const id = this.store.getSnapshot().selectedEntityId;
    if (!object || !id) return;
    this.store.previewTransform(id, this.objectTransform(object));
  };

  private onTransformCommit = (): void => {
    const object = this.transformControls.object;
    const id = this.store.getSnapshot().selectedEntityId;
    if (!object || !id) return;
    this.store.updateTransform(id, this.objectTransform(object), `Moved with ${this.manipulationMode} controls`);
  };

  private objectTransform(object: THREE.Object3D): TransformData {
    return {
      position: { x: object.position.x, y: object.position.y, z: object.position.z },
      rotation: { x: object.rotation.x, y: object.rotation.y, z: object.rotation.z },
      scale: { x: object.scale.x, y: object.scale.y, z: object.scale.z },
    };
  }

  private resize = (): void => {
    const rect = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.camera.aspect = rect.width / rect.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(rect.width, rect.height, false);
  };

  private pixelRatio(): number {
    const quality = this.store.getSnapshot().settings.quality;
    if (quality === 'low') return Math.min(window.devicePixelRatio, 1.15);
    if (quality === 'high') return Math.min(window.devicePixelRatio, 2);
    return Math.min(window.devicePixelRatio, this.isLowPowerDevice() ? 1.25 : 1.75);
  }

  private isLowPowerDevice(): boolean {
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    return matchMedia('(pointer: coarse)').matches || (memory !== undefined && memory <= 4);
  }

  private reportPerformance(delta: number): void {
    this.frameCount += 1;
    this.lastPerformanceAt += delta;
    if (this.lastPerformanceAt < 1) return;
    this.options.onPerformance?.({
      fps: Math.round(this.frameCount / this.lastPerformanceAt),
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      quality: this.store.getSnapshot().settings.quality,
    });
    this.lastPerformanceAt = 0;
    this.frameCount = 0;
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    console.warn('WebGL context lost. The browser will attempt to restore it.');
  };
}
