import type { BehaviorAction, BehaviorProgram, WorldEntity, WorldRelationship } from './model';

export interface VisualLogicNode {
  id: string;
  kind: 'trigger' | 'condition' | 'action' | 'physical' | 'value';
  label: string;
  detail: string;
  value?: boolean | number | string;
  entityId?: string;
}

export interface VisualLogicEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  value?: boolean | number;
}

export interface VisualLogicGraph {
  nodes: VisualLogicNode[];
  edges: VisualLogicEdge[];
}

export interface AbstractionLayer {
  level: number;
  id: 'experience' | 'intent' | 'code' | 'operations' | 'physical' | 'binary' | 'storage';
  title: string;
  summary: string;
  detail: string;
}

const actionMethod = (action: BehaviorAction): string => {
  switch (action.action) {
    case 'flee':
      return `fleeFrom(${action.targetRef ?? 'target'})`;
    case 'follow':
      return `follow(${action.targetRef ?? 'target'})`;
    case 'moveBy':
      return `position.${action.axis ?? 'x'} += ${action.amount ?? 1}`;
    default:
      return `${action.action}(${action.targetRef ?? action.amount ?? ''})`;
  }
};

const refName = (ref: string, entities: Map<string, WorldEntity>): string =>
  entities.get(ref)?.name ?? ref;

const codeName = (ref: string, entities: Map<string, WorldEntity>): string => {
  const label = refName(ref, entities);
  const words = label.replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/);
  return words
    .map((word, index) => (index === 0 ? word.toLowerCase() : `${word[0]?.toUpperCase() ?? ''}${word.slice(1).toLowerCase()}`))
    .join('');
};

function actionCode(action: BehaviorAction, entities: Map<string, WorldEntity>): string {
  const subject = codeName(action.subjectRef, entities);
  const target = action.targetRef ? codeName(action.targetRef, entities) : undefined;
  switch (action.action) {
    case 'flee':
      return `${subject}.fleeFrom(${target ?? 'target'});`;
    case 'follow':
      return `${subject}.follow(${target ?? 'target'});`;
    case 'moveBy':
      return `${subject}.position.${action.axis ?? 'x'} += ${action.amount ?? 1};`;
    case 'grow':
      return `${subject}.scale.multiplyScalar(${action.amount ?? 1.08});`;
    case 'shrink':
      return `${subject}.scale.multiplyScalar(${action.amount ?? 0.92});`;
    default:
      return `${subject}.${action.action}(${action.amount ?? ''});`;
  }
}

export function behaviorToCode(behavior: BehaviorProgram, entities: Map<string, WorldEntity>): string {
  const trueCode = behavior.whenTrue.map((action) => `  ${actionCode(action, entities)}`).join('\n');
  const falseCode = behavior.whenFalse.map((action) => `  ${actionCode(action, entities)}`).join('\n');

  if (behavior.physical && behavior.condition?.type === 'distance') {
    const sensor = entities.get(behavior.physical.nodeIds[0] ?? '');
    return `if (${codeName(sensor?.id ?? 'areaSensor', entities)}.contains(player, ${behavior.condition.value})) {\n${trueCode}\n}${falseCode ? ` else {\n${falseCode}\n}` : ''}`;
  }

  if (behavior.condition?.type === 'distance') {
    const left = codeName(behavior.condition.subjectRef, entities);
    const right = codeName(behavior.condition.targetRef, entities);
    return `if (${left}.distanceTo(${right}) ${behavior.condition.operator} ${behavior.condition.value}) {\n${trueCode}\n}${falseCode ? ` else {\n${falseCode}\n}` : ''}`;
  }

  if (behavior.condition?.type === 'property') {
    const subject = codeName(behavior.condition.subjectRef, entities);
    const right = typeof behavior.condition.value === 'string' ? `"${behavior.condition.value}"` : String(behavior.condition.value);
    return `if (${subject}.${behavior.condition.property} ${behavior.condition.operator} ${right}) {\n${trueCode}\n}${falseCode ? ` else {\n${falseCode}\n}` : ''}`;
  }

  if (behavior.trigger === 'collision') {
    const subject = codeName(behavior.subjectId, entities);
    return `${subject}.on("collision", (hit) => {\n  if (hit.object === world.ground) {\n${behavior.whenTrue.map((action) => `    ${actionCode(action, entities)}`).join('\n')}\n  }\n});`;
  }

  return behavior.whenTrue.map((action) => actionCode(action, entities)).join('\n');
}

export function behaviorToPlainLanguage(behavior: BehaviorProgram, entities: Map<string, WorldEntity>): string {
  const subject = refName(behavior.subjectId, entities);
  const trueActions = behavior.whenTrue.map((action) => `${action.action}${action.targetRef ? ` ${refName(action.targetRef, entities)}` : ''}`).join(', ');
  const falseActions = behavior.whenFalse.map((action) => `${action.action}${action.targetRef ? ` ${refName(action.targetRef, entities)}` : ''}`).join(', ');
  if (behavior.physical) {
    const radius = behavior.condition?.type === 'distance' ? ` within ${behavior.condition.value} meters` : '';
    return `${subject} is driven by a live physical signal chain. When the player is${radius}, its area sensor outputs 1, the logic node evaluates that signal, and the receiver ${trueActions}. When the sensor outputs 0${falseActions ? `, the receiver ${falseActions}` : ''}.`;
  }
  if (behavior.condition?.type === 'distance') {
    return `Measure the distance between ${refName(behavior.condition.subjectRef, entities)} and ${refName(behavior.condition.targetRef, entities)}. If it is ${behavior.condition.operator} ${behavior.condition.value} meters, ${trueActions}.${falseActions ? ` Otherwise, ${falseActions}.` : ''}`;
  }
  if (behavior.condition?.type === 'property') {
    return `Read ${refName(behavior.condition.subjectRef, entities)}.${behavior.condition.property}. If it is ${behavior.condition.operator} ${String(behavior.condition.value)}, ${trueActions}.${falseActions ? ` Otherwise, ${falseActions}.` : ''}`;
  }
  if (behavior.trigger === 'collision') return `Whenever ${subject} collides with the ground, ${trueActions}.`;
  return `On every world update, tell ${subject} to ${trueActions}.`;
}

export function behaviorToVisualGraph(
  behavior: BehaviorProgram,
  entities: Map<string, WorldEntity>,
  relationships: Map<string, WorldRelationship>,
): VisualLogicGraph {
  const nodes: VisualLogicNode[] = [];
  const edges: VisualLogicEdge[] = [];

  if (behavior.physical) {
    for (const entityId of behavior.physical.nodeIds) {
      const entity = entities.get(entityId);
      if (!entity) continue;
      const value = Boolean(entity.state.output ?? entity.state.isOn ?? entity.state.signal);
      nodes.push({
        id: entity.id,
        kind: 'physical',
        label: entity.name,
        detail: entity.kind === 'logic-node' ? String(entity.debug.lastAction ?? entity.properties.operator) : entity.description,
        value,
        entityId: entity.id,
      });
    }
    for (const linkId of behavior.physical.linkIds) {
      const link = relationships.get(linkId);
      if (!link?.objectId) continue;
      edges.push({
        id: link.id,
        from: link.subjectId,
        to: link.objectId,
        label: `${link.signalValue ? 1 : 0}`,
        value: link.signalValue ?? false,
      });
    }
    return { nodes, edges };
  }

  const triggerId = `${behavior.id}-trigger`;
  nodes.push({ id: triggerId, kind: 'trigger', label: behavior.trigger.toUpperCase(), detail: `Runs on ${behavior.trigger}` });
  let originId = triggerId;
  if (behavior.condition) {
    const conditionId = `${behavior.id}-condition`;
    const result = Boolean(behavior.runtimeState.lastCondition);
    const detail = behavior.condition.type === 'distance'
      ? `distance ${behavior.condition.operator} ${behavior.condition.value}m`
      : `${behavior.condition.property} ${behavior.condition.operator} ${String(behavior.condition.value)}`;
    nodes.push({ id: conditionId, kind: 'condition', label: 'IF', detail, value: result });
    edges.push({ id: `${triggerId}-${conditionId}`, from: triggerId, to: conditionId, label: 'evaluate' });
    originId = conditionId;
  }
  behavior.whenTrue.forEach((action, index) => {
    const id = `${behavior.id}-true-${index}`;
    nodes.push({ id, kind: 'action', label: action.action.toUpperCase(), detail: actionMethod(action), entityId: behavior.subjectId });
    edges.push({ id: `${originId}-${id}`, from: originId, to: id, label: behavior.condition ? 'true · 1' : 'next', value: true });
  });
  behavior.whenFalse.forEach((action, index) => {
    const id = `${behavior.id}-false-${index}`;
    nodes.push({ id, kind: 'action', label: action.action.toUpperCase(), detail: actionMethod(action), entityId: behavior.subjectId });
    edges.push({ id: `${originId}-${id}`, from: originId, to: id, label: 'false · 0', value: false });
  });
  return { nodes, edges };
}

const numberToBinary = (value: number): string => {
  const rounded = Math.max(0, Math.round(value));
  return rounded.toString(2).padStart(Math.max(8, Math.ceil(Math.log2(Math.max(rounded, 1) + 1) / 8) * 8), '0');
};

export function behaviorToAbstractionLayers(
  behavior: BehaviorProgram,
  entities: Map<string, WorldEntity>,
  relationships: Map<string, WorldRelationship>,
): AbstractionLayer[] {
  const subject = entities.get(behavior.subjectId);
  const plain = behaviorToPlainLanguage(behavior, entities);
  const code = behaviorToCode(behavior, entities);
  const graph = behaviorToVisualGraph(behavior, entities, relationships);
  const conditionValue = behavior.condition?.type === 'distance' ? behavior.condition.value : undefined;
  const liveBoolean = Boolean(behavior.runtimeState.lastCondition ?? subject?.state.isOn ?? subject?.state.output);
  return [
    {
      level: 1,
      id: 'experience',
      title: 'What happens',
      summary: behavior.name,
      detail: plain,
    },
    {
      level: 2,
      id: 'intent',
      title: 'World intent',
      summary: `${subject?.name ?? behavior.subjectId} · ${behavior.trigger} · ${behavior.condition ? 'conditional' : 'action'}`,
      detail: JSON.stringify({ subject: behavior.subjectId, trigger: behavior.trigger, condition: behavior.condition, true: behavior.whenTrue, false: behavior.whenFalse }, null, 2),
    },
    {
      level: 3,
      id: 'code',
      title: 'JavaScript',
      summary: 'Real JavaScript-shaped capability calls',
      detail: code,
    },
    {
      level: 4,
      id: 'operations',
      title: 'Operations',
      summary: behavior.condition?.type === 'distance' ? 'Vector subtraction → length → comparison' : 'State read → operation → state write',
      detail: behavior.condition?.type === 'distance'
        ? `direction = A - B\ndistance = √(x² + y² + z²)\nresult = distance ${behavior.condition.operator} ${behavior.condition.value}`
        : 'Read inputs, evaluate the operation, then apply the approved world capability.',
    },
    {
      level: 5,
      id: 'physical',
      title: 'Physical computation',
      summary: behavior.physical?.summary ?? `${graph.nodes.length} semantic nodes · ${graph.edges.length} links`,
      detail: graph.nodes.map((node) => `${node.label} = ${String(node.value ?? node.detail)}`).join('\n'),
    },
    {
      level: 6,
      id: 'binary',
      title: 'Signals & binary',
      summary: `${liveBoolean ? 'TRUE' : 'FALSE'} = ${liveBoolean ? 1 : 0}`,
      detail: conditionValue === undefined
        ? `${liveBoolean ? 1 : 0}`
        : `condition result: ${liveBoolean ? 1 : 0}\nthreshold ${conditionValue}: ${numberToBinary(conditionValue)}`,
    },
    {
      level: 7,
      id: 'storage',
      title: 'Stored world state',
      summary: 'Serializable behavior and live entity state',
      detail: JSON.stringify({ behavior, entityState: subject?.state }, null, 2),
    },
  ];
}
