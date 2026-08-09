import type { RuntimeTrace, Vec3Data, WorldEntity, WorldRelationship } from './model';
import { createId } from './id';

export interface ComputationContext {
  entities: Map<string, WorldEntity>;
  relationships: Map<string, WorldRelationship>;
  playerPosition: Vec3Data;
  now: number;
  trace: (trace: RuntimeTrace) => void;
}

const horizontalDistance = (a: Vec3Data, b: Vec3Data): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

function setState(entity: WorldEntity, key: string, value: boolean | number | string | string[]): boolean {
  if (entity.state[key] === value) return false;
  entity.state[key] = value;
  entity.debug.updatedAt = Date.now();
  return true;
}

function sourcePortValue(entity: WorldEntity, port: string): boolean | number {
  const value = entity.state[port];
  return typeof value === 'number' || typeof value === 'boolean' ? value : false;
}

function writeTargetPort(entity: WorldEntity, port: string, value: boolean | number): void {
  entity.state[port] = value;
  entity.debug.updatedAt = Date.now();
}

function updateLink(
  link: WorldRelationship,
  value: boolean | number,
  context: ComputationContext,
): void {
  const changed = link.signalValue !== value;
  if (changed) {
    link.previousSignalValue = link.signalValue ?? false;
    link.signalValue = value;
    link.lastSignalChangeAt = context.now;
    context.trace({
      id: createId('trace'),
      time: context.now,
      entityId: link.subjectId,
      kind: 'event',
      message: `Signal ${link.previousSignalValue ? 1 : 0} → ${value ? 1 : 0}`,
      detail: link.note,
    });
  }
}

function evaluateOperator(operator: string, inputA: boolean, inputB: boolean): boolean {
  switch (operator.toUpperCase()) {
    case 'NOT':
      return !inputA;
    case 'AND':
      return inputA && inputB;
    case 'OR':
      return inputA || inputB;
    case 'XOR':
      return inputA !== inputB;
    case 'BUFFER':
    default:
      return inputA;
  }
}

export function tickPhysicalComputation(context: ComputationContext): void {
  // Inputs are sampled from the same authoritative player/entity transforms used by rendering.
  for (const entity of context.entities.values()) {
    if (entity.kind === 'signal-sensor') {
      const radius = Number(entity.properties.radius ?? 2.4);
      const output = horizontalDistance(entity.transform.position, context.playerPosition) <= radius;
      const previous = Boolean(entity.state.output);
      entity.state.previousOutput = previous;
      if (setState(entity, 'output', output)) {
        entity.state.occupants = output ? ['player'] : [];
        context.trace({
          id: createId('trace'),
          time: context.now,
          entityId: entity.id,
          kind: 'event',
          message: output ? `${entity.name} detected the player` : `${entity.name} cleared`,
          detail: `Boolean output is now ${output} (${output ? 1 : 0}).`,
        });
      }
    }

    if (entity.kind === 'pressure-plate') {
      const radius = Number(entity.properties.triggerRadius ?? 1.1);
      const pressed = horizontalDistance(entity.transform.position, context.playerPosition) <= radius;
      setState(entity, 'pressed', pressed);
      setState(entity, 'output', pressed);
    }
  }

  const links = [...context.relationships.values()].filter(
    (relationship) => relationship.kind === 'signal-link' && relationship.objectId,
  );

  // A few semantic passes support short chains without materializing low-level switches.
  for (let pass = 0; pass < 3; pass += 1) {
    for (const link of links) {
      const source = context.entities.get(link.subjectId);
      const target = link.objectId ? context.entities.get(link.objectId) : undefined;
      if (!source || !target) continue;
      const value = sourcePortValue(source, link.fromPort ?? 'output');
      updateLink(link, value, context);
      writeTargetPort(target, link.toPort ?? 'inputA', value);
    }

    for (const entity of context.entities.values()) {
      if (entity.kind === 'logic-node') {
        const inputA = Boolean(entity.state.inputA);
        const inputB = Boolean(entity.state.inputB);
        const output = evaluateOperator(String(entity.properties.operator ?? 'BUFFER'), inputA, inputB);
        const inputSignature = `${inputA ? 1 : 0}${inputB ? 1 : 0}`;
        if (entity.state.inputSignature !== inputSignature || entity.state.output !== output) {
          entity.state.inputSignature = inputSignature;
          entity.state.evaluationCount = Number(entity.state.evaluationCount ?? 0) + 1;
          setState(entity, 'output', output);
          entity.debug.lastAction = `${String(entity.properties.operator ?? 'BUFFER')}(${inputA ? 1 : 0}${Number(entity.properties.inputCount ?? 1) > 1 ? `, ${inputB ? 1 : 0}` : ''}) = ${output ? 1 : 0}`;
        }
      }

      if (entity.kind === 'memory-node') {
        const writeEnabled = Boolean(entity.state.writeEnabled);
        if (writeEnabled) entity.state.value = entity.state.input ?? false;
        entity.state.output = entity.state.value ?? false;
      }

      if (entity.kind === 'lamp' && 'signal' in entity.state) {
        const on = Boolean(entity.state.signal);
        if (setState(entity, 'isOn', on)) {
          entity.debug.lastAction = on ? 'turnOn() from signal input' : 'turnOff() from signal input';
        }
      }
    }
  }
}

export function readSignalChain(
  nodeIds: string[],
  linkIds: string[],
  entities: Map<string, WorldEntity>,
  relationships: Map<string, WorldRelationship>,
): Array<{ id: string; label: string; value: boolean | number; kind: 'node' | 'link' }> {
  const result: Array<{ id: string; label: string; value: boolean | number; kind: 'node' | 'link' }> = [];
  for (const nodeId of nodeIds) {
    const entity = entities.get(nodeId);
    if (!entity) continue;
    result.push({
      id: entity.id,
      label: entity.name,
      value: Boolean(entity.state.output ?? entity.state.isOn ?? entity.state.signal),
      kind: 'node',
    });
  }
  for (const linkId of linkIds) {
    const link = relationships.get(linkId);
    if (!link) continue;
    result.push({ id: link.id, label: link.note, value: link.signalValue ?? false, kind: 'link' });
  }
  return result;
}
