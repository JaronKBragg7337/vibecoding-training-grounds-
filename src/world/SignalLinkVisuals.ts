import * as THREE from 'three';
import { ENTITY_CATALOG } from '../core/entityCatalog';
import type { WorldEntity, WorldRelationship } from '../core/model';

interface LinkRecord {
  group: THREE.Group;
  tube: THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial>;
  pulse: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  curve: THREE.CatmullRomCurve3;
  start: THREE.Vector3;
  end: THREE.Vector3;
  phase: number;
}

export class SignalLinkVisuals {
  readonly root = new THREE.Group();
  private records = new Map<string, LinkRecord>();

  constructor(private scene: THREE.Scene) {
    this.root.name = 'Physical Signal Links';
    scene.add(this.root);
  }

  sync(
    relationships: Iterable<WorldRelationship>,
    entities: Map<string, WorldEntity>,
    elapsed: number,
  ): void {
    const activeIds = new Set<string>();
    for (const relationship of relationships) {
      if (relationship.kind !== 'signal-link' || !relationship.objectId) continue;
      const source = entities.get(relationship.subjectId);
      const target = entities.get(relationship.objectId);
      if (!source || !target) continue;
      activeIds.add(relationship.id);
      let record = this.records.get(relationship.id);
      const start = this.portPosition(source, true);
      const end = this.portPosition(target, false);
      if (!record) {
        record = this.create(relationship.id, start, end);
        this.records.set(relationship.id, record);
      } else if (record.start.distanceToSquared(start) > 0.0001 || record.end.distanceToSquared(end) > 0.0001) {
        this.rebuild(record, start, end);
      }

      const active = Boolean(relationship.signalValue);
      record.tube.material.color.set(active ? '#58f3d8' : '#223a36');
      record.tube.material.emissive.set(active ? '#3ff5d1' : '#071410');
      record.tube.material.emissiveIntensity = active ? 4.2 : 0.35;
      record.tube.material.roughness = active ? 0.22 : 0.64;
      record.pulse.visible = active;
      if (active) {
        const progress = (elapsed * 1.45 + record.phase) % 1;
        record.pulse.position.copy(record.curve.getPointAt(progress));
        record.pulse.material.opacity = 0.72 + Math.sin(progress * Math.PI) * 0.28;
        record.pulse.scale.setScalar(0.75 + Math.sin(progress * Math.PI) * 0.5);
      }
    }

    for (const [id, record] of this.records) {
      if (activeIds.has(id)) continue;
      this.disposeRecord(record);
      this.records.delete(id);
    }
  }

  dispose(): void {
    for (const record of this.records.values()) this.disposeRecord(record);
    this.records.clear();
    this.scene.remove(this.root);
  }

  private portPosition(entity: WorldEntity, output: boolean): THREE.Vector3 {
    const size = ENTITY_CATALOG[entity.kind].size;
    const local = new THREE.Vector3(output ? size.x * 0.47 : -size.x * 0.47, size.y * 0.06, 0);
    local.multiply(new THREE.Vector3(entity.transform.scale.x, entity.transform.scale.y, entity.transform.scale.z));
    local.applyEuler(new THREE.Euler(entity.transform.rotation.x, entity.transform.rotation.y, entity.transform.rotation.z));
    return local.add(new THREE.Vector3(entity.transform.position.x, entity.transform.position.y, entity.transform.position.z));
  }

  private makeCurve(start: THREE.Vector3, end: THREE.Vector3): THREE.CatmullRomCurve3 {
    const distance = start.distanceTo(end);
    const midpoint = start.clone().lerp(end, 0.5);
    midpoint.y = Math.max(0.18, Math.min(start.y, end.y) - Math.min(0.28, distance * 0.07));
    const first = start.clone().lerp(midpoint, 0.42);
    const second = midpoint.clone().lerp(end, 0.58);
    first.y -= Math.min(0.18, distance * 0.035);
    second.y -= Math.min(0.18, distance * 0.035);
    return new THREE.CatmullRomCurve3([start.clone(), first, midpoint, second, end.clone()]);
  }

  private create(id: string, start: THREE.Vector3, end: THREE.Vector3): LinkRecord {
    const group = new THREE.Group();
    group.name = `Signal link ${id}`;
    const curve = this.makeCurve(start, end);
    const material = new THREE.MeshStandardMaterial({
      color: '#223a36', emissive: '#071410', emissiveIntensity: 0.35, roughness: 0.64, metalness: 0.42,
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.035, 8, false), material);
    tube.castShadow = true;
    tube.receiveShadow = true;
    group.add(tube);
    const pulseMaterial = new THREE.MeshBasicMaterial({ color: '#c5fff5', transparent: true, opacity: 1, toneMapped: false });
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 9), pulseMaterial);
    pulse.visible = false;
    group.add(pulse);
    this.root.add(group);
    return { group, tube, pulse, curve, start: start.clone(), end: end.clone(), phase: Math.random() };
  }

  private rebuild(record: LinkRecord, start: THREE.Vector3, end: THREE.Vector3): void {
    record.start.copy(start);
    record.end.copy(end);
    record.curve = this.makeCurve(start, end);
    record.tube.geometry.dispose();
    record.tube.geometry = new THREE.TubeGeometry(record.curve, 28, 0.035, 8, false);
  }

  private disposeRecord(record: LinkRecord): void {
    this.root.remove(record.group);
    record.tube.geometry.dispose();
    record.tube.material.dispose();
    record.pulse.geometry.dispose();
    record.pulse.material.dispose();
  }
}
