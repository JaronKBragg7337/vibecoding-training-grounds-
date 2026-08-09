import { ENTITY_CATALOG, entityHalfHeight } from './entityCatalog';
import { createId } from './id';
import type {
  BehaviorAction,
  BehaviorCondition,
  BehaviorProgram,
  Diagnostic,
  RuntimeTrace,
  Vec3Data,
  WorldEntity,
} from './model';
import { clamp, distanceBetween } from './model';

export interface BehaviorRuntimeContext {
  entities: Map<string, WorldEntity>;
  behaviors: Map<string, BehaviorProgram>;
  playerPosition: Vec3Data;
  now: number;
  trace: (trace: RuntimeTrace) => void;
  diagnose: (diagnostic: Diagnostic) => void;
}

interface ResolvedTarget {
  id: string;
  name: string;
  position: Vec3Data;
  entity?: WorldEntity;
}

function resolveTarget(ref: string, context: BehaviorRuntimeContext): ResolvedTarget | undefined {
  if (ref === 'player' || ref === 'me') {
    return { id: 'player', name: 'player', position: context.playerPosition };
  }

  const direct = context.entities.get(ref);
  if (direct) return { id: direct.id, name: direct.name, position: direct.transform.position, entity: direct };

  const normalized = ref.toLowerCase();
  const found = [...context.entities.values()].find(
    (entity) =>
      entity.name.toLowerCase() === normalized ||
      entity.kind === normalized ||
      entity.tags.some((tag) => tag.toLowerCase() === normalized),
  );
  return found
    ? { id: found.id, name: found.name, position: found.transform.position, entity: found }
    : undefined;
}

function compare(left: number | string | boolean, operator: BehaviorCondition['operator'], right: number | string | boolean): boolean {
  switch (operator) {
    case '<':
      return Number(left) < Number(right);
    case '<=':
      return Number(left) <= Number(right);
    case '>':
      return Number(left) > Number(right);
    case '>=':
      return Number(left) >= Number(right);
    case '===':
      return left === right;
    case '!==':
      return left !== right;
  }
}

export function evaluateCondition(
  condition: BehaviorCondition,
  context: BehaviorRuntimeContext,
): { result: boolean; detail: string } | undefined {
  const subject = resolveTarget(condition.subjectRef, context);
  const target = condition.type === 'distance' ? resolveTarget(condition.targetRef, context) : undefined;

  if (!subject || (condition.type === 'distance' && !target)) return undefined;

  if (condition.type === 'distance' && target) {
    const distance = distanceBetween(subject.position, target.position);
    return {
      result: compare(distance, condition.operator, condition.value),
      detail: `${subject.name}.distanceTo(${target.name}) = ${distance.toFixed(2)} ${condition.operator} ${condition.value}`,
    };
  }

  if (condition.type !== 'property') return undefined;
  const value = subject.entity?.properties[condition.property] ?? subject.entity?.state[condition.property];
  if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') return undefined;
  return {
    result: compare(value, condition.operator, condition.value),
    detail: `${subject.name}.${condition.property} = ${String(value)} ${condition.operator} ${String(condition.value)}`,
  };
}

function missingReferenceDiagnostic(
  action: BehaviorAction,
  behaviorId: string | undefined,
  missingRef: string,
  context: BehaviorRuntimeContext,
): void {
  const existing = [...context.entities.values()].map((entity) => entity.name).slice(0, 5).join(', ');
  context.diagnose({
    id: createId('diagnostic'),
    severity: 'error',
    title: `${missingRef} is undefined`,
    technical: `${action.subjectRef}.${action.action}() could not resolve the reference “${missingRef}”.`,
    translation: `This behavior expects something called “${missingRef}”, but the world cannot currently find it.`,
    behaviorId,
    expected: `An entity or player reference named ${missingRef}`,
    actual: existing ? `Nearby world references include ${existing}` : 'No matching reference exists',
    fixes: [`Assign a real object: target = world.findNearest("${missingRef}")`, 'Select an object and rebuild the behavior using that selection.'],
    concepts: ['reference', 'undefined', 'debugging', 'object'],
    createdAt: context.now,
  });
}

function moveToward(entity: WorldEntity, target: Vec3Data, speed: number, delta: number, away = false): void {
  let dx = target.x - entity.transform.position.x;
  let dz = target.z - entity.transform.position.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.001) return;
  dx /= length;
  dz /= length;
  if (away) {
    dx *= -1;
    dz *= -1;
  }
  entity.transform.position.x += dx * speed * delta;
  entity.transform.position.z += dz * speed * delta;
  entity.transform.rotation.y = Math.atan2(dx, dz);
}

export function performAction(
  action: BehaviorAction,
  context: BehaviorRuntimeContext,
  delta: number,
  behaviorId?: string,
  instant = false,
): boolean {
  const subject = resolveTarget(action.subjectRef, context)?.entity;
  if (!subject) {
    missingReferenceDiagnostic(action, behaviorId, action.subjectRef, context);
    return false;
  }

  const target = action.targetRef ? resolveTarget(action.targetRef, context) : undefined;
  if (action.targetRef && !target) {
    missingReferenceDiagnostic(action, behaviorId, action.targetRef, context);
    subject.debug.lastError = `${action.targetRef} is undefined`;
    return false;
  }

  const amount = action.amount ?? 1;
  switch (action.action) {
    case 'follow':
      if (target) moveToward(subject, target.position, Number(subject.properties.speed ?? 2), delta);
      subject.state.mode = 'following';
      subject.state.target = target?.id ?? null;
      break;
    case 'flee':
      if (target) moveToward(subject, target.position, Number(subject.properties.speed ?? 2) * 1.35, delta, true);
      subject.state.mode = 'fleeing';
      subject.state.target = target?.id ?? null;
      break;
    case 'moveForward': {
      const step = instant ? amount : amount * delta;
      subject.transform.position.x += Math.sin(subject.transform.rotation.y) * step;
      subject.transform.position.z += Math.cos(subject.transform.rotation.y) * step;
      break;
    }
    case 'moveBy': {
      const axis = action.axis ?? 'x';
      subject.transform.position[axis] += instant ? amount : amount * delta;
      break;
    }
    case 'bounce':
      subject.state.bouncing = true;
      subject.properties.bounciness = clamp(amount, 0.1, 1.15);
      if (instant && Boolean(subject.state.grounded)) {
        subject.state.velocityY = Math.max(4, amount * 6);
        subject.state.grounded = false;
      }
      break;
    case 'grow': {
      const factor = instant ? amount : 1 + (amount - 1) * delta;
      subject.transform.scale.x *= factor;
      subject.transform.scale.y *= factor;
      subject.transform.scale.z *= factor;
      break;
    }
    case 'shrink': {
      const factor = instant ? amount : 1 - (1 - amount) * delta;
      subject.transform.scale.x *= factor;
      subject.transform.scale.y *= factor;
      subject.transform.scale.z *= factor;
      break;
    }
    case 'spin':
      subject.transform.rotation[action.axis ?? 'y'] += instant ? amount : amount * delta;
      break;
    case 'wave':
      subject.state.waving = true;
      subject.state.waveUntil = context.now + 1600;
      break;
    case 'turnOn':
      subject.state.isOn = true;
      break;
    case 'turnOff':
      subject.state.isOn = false;
      break;
    case 'open':
      if (subject.properties.locked === true) return false;
      subject.state.openTarget = 1;
      break;
    case 'close':
      subject.state.openTarget = 0;
      break;
    case 'regrow':
      subject.properties.health = clamp(Number(subject.properties.health ?? 0) + amount, 0, 100);
      subject.state.growth = Math.max(Number(subject.state.growth ?? 1), 0.35);
      break;
    case 'idle':
      subject.state.mode = 'idle';
      subject.state.target = null;
      break;
    case 'orbit':
      if (target) {
        const angle = Number(subject.state.orbitAngle ?? 0) + delta * amount;
        const radius = Number(subject.properties.orbitRadius ?? 3);
        subject.state.orbitAngle = angle;
        subject.transform.position.x = target.position.x + Math.cos(angle) * radius;
        subject.transform.position.z = target.position.z + Math.sin(angle) * radius;
      }
      break;
  }

  subject.debug.lastAction = `${action.action}(${action.targetRef ?? action.amount ?? ''})`;
  subject.debug.updatedAt = context.now;
  return true;
}

function traceConditionTransition(
  behavior: BehaviorProgram,
  result: boolean,
  detail: string,
  context: BehaviorRuntimeContext,
): void {
  const previous = behavior.runtimeState.lastCondition;
  if (previous === result) return;
  behavior.runtimeState.lastCondition = result;
  context.trace({
    id: createId('trace'),
    time: context.now,
    entityId: behavior.subjectId,
    behaviorId: behavior.id,
    kind: 'condition',
    message: `${behavior.name}: ${result ? 'TRUE (1)' : 'FALSE (0)'}`,
    detail,
  });
}

export function tickBehaviors(context: BehaviorRuntimeContext, delta: number): void {
  for (const behavior of context.behaviors.values()) {
    if (!behavior.enabled || behavior.trigger !== 'tick') continue;

    if (behavior.physical?.executionMode === 'signal-graph') {
      const outputNode = context.entities.get(behavior.physical.nodeIds.at(-1) ?? '');
      const result = Boolean(outputNode?.state.isOn ?? outputNode?.state.output);
      traceConditionTransition(behavior, result, `Physical signal graph output = ${result ? 1 : 0}`, context);
      continue;
    }

    const evaluation = behavior.condition ? evaluateCondition(behavior.condition, context) : { result: true, detail: 'Always' };
    if (!evaluation) {
      const missing = behavior.condition?.type === 'distance' ? behavior.condition.targetRef : behavior.condition?.subjectRef;
      if (missing) {
        missingReferenceDiagnostic(
          behavior.whenTrue[0] ?? { action: 'idle', subjectRef: behavior.subjectId },
          behavior.id,
          missing,
          context,
        );
      }
      continue;
    }

    traceConditionTransition(behavior, evaluation.result, evaluation.detail, context);
    const actions = evaluation.result ? behavior.whenTrue : behavior.whenFalse;
    for (const action of actions) performAction(action, context, delta, behavior.id);
  }
}

export function tickEntityPhysics(context: BehaviorRuntimeContext, delta: number): string[] {
  const collisions: string[] = [];
  for (const entity of context.entities.values()) {
    if (Boolean(entity.state.bouncing) || Number(entity.state.velocityY ?? 0) !== 0) {
      let velocity = Number(entity.state.velocityY ?? 0) - 9.81 * delta;
      entity.transform.position.y += velocity * delta;
      const floor = entityHalfHeight(entity);
      if (entity.transform.position.y <= floor) {
        entity.transform.position.y = floor;
        const bounciness = Number(entity.properties.bounciness ?? 0.7);
        velocity = Math.max(4.2, Math.abs(velocity) * bounciness);
        entity.state.collisionCount = Number(entity.state.collisionCount ?? 0) + 1;
        collisions.push(entity.id);
      }
      entity.state.velocityY = velocity;
      entity.state.grounded = false;
    }

    if (entity.kind === 'door') {
      const current = Number(entity.state.openAmount ?? 0);
      const target = Number(entity.state.openTarget ?? current);
      if (Math.abs(current - target) > 0.001) {
        entity.state.openAmount = current + Math.sign(target - current) * Math.min(Math.abs(target - current), delta * 1.5);
      }
    }

    if (entity.state.waveUntil && Number(entity.state.waveUntil) < context.now) entity.state.waving = false;

    if (entity.kind === 'monster' && entity.state.mode === 'wander') {
      const phase = Number(entity.state.wanderPhase ?? 0) + delta * 0.28;
      entity.state.wanderPhase = phase;
      entity.transform.rotation.y = Math.sin(phase) * 0.55 + Math.PI;
    }
  }
  return collisions;
}

export function dispatchCollisionBehaviors(
  entityIds: string[],
  context: BehaviorRuntimeContext,
): void {
  for (const entityId of entityIds) {
    for (const behavior of context.behaviors.values()) {
      if (!behavior.enabled || behavior.trigger !== 'collision' || behavior.subjectId !== entityId) continue;
      for (const action of behavior.whenTrue) performAction(action, context, 0, behavior.id, true);
    }
  }
}

export function capabilityDescription(entity: WorldEntity, capability: string): string {
  const definition = ENTITY_CATALOG[entity.kind];
  return definition.capabilities.includes(capability)
    ? `${entity.name} supports ${capability} through its approved ${entity.kind} capability surface.`
    : `${entity.name} does not expose ${capability}. Available capabilities: ${definition.capabilities.join(', ')}.`;
}
