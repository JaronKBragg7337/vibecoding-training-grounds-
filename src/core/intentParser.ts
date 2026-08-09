import { COLOR_WORDS, ENTITY_ALIASES } from './entityCatalog';
import { createId } from './id';
import type {
  AddBehaviorInstruction,
  EntityKind,
  ParsedIntent,
  Vec3Data,
  WorldEntity,
  WorldInstruction,
} from './model';

export interface IntentContext {
  selectedEntity?: WorldEntity;
  playerPosition?: Vec3Data;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  dozen: 12,
};

const PLURAL_ALIASES: Record<string, EntityKind> = {
  robots: 'robot',
  balls: 'ball',
  spheres: 'ball',
  cubes: 'cube',
  boxes: 'cube',
  lamps: 'lamp',
  lights: 'lamp',
  doors: 'door',
  monsters: 'monster',
  creatures: 'monster',
  tables: 'table',
  trees: 'tree',
  dummies: 'target-dummy',
  switches: 'switch',
  sensors: 'signal-sensor',
  gates: 'logic-node',
  houses: 'house',
  farms: 'farm',
  residents: 'resident',
};

const relationPhrases = [
  ['on top of', 'on-top-of'],
  ['on this', 'on-top-of'],
  ['beside', 'beside'],
  ['next to', 'beside'],
  ['underneath', 'underneath'],
  ['under', 'underneath'],
  ['attached to', 'attached-to'],
  ['inside', 'inside'],
  ['facing', 'facing'],
  ['centered on', 'centered-on'],
  ['aligned with', 'aligned-with'],
] as const;

function findEntityKinds(normalized: string): EntityKind[] {
  const found: EntityKind[] = [];
  const words = normalized.match(/[a-z-]+/g) ?? [];
  for (const word of words) {
    const kind = ENTITY_ALIASES[word] ?? PLURAL_ALIASES[word];
    if (kind && !found.includes(kind)) found.push(kind);
  }
  return found;
}

function parseCount(normalized: string): number {
  const digit = normalized.match(/\b(\d{1,2})\b/);
  if (digit) return Math.max(1, Math.min(24, Number(digit[1])));
  for (const [word, value] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(normalized)) return value;
  }
  return 1;
}

function parseDistance(normalized: string, fallback = 10): number {
  const match = normalized.match(/(?:within|inside|closer than|less than|under|radius(?: of)?)\s+(\d+(?:\.\d+)?)\s*(?:meters?|m)?/);
  return match ? Number(match[1]) : fallback;
}

function parseColor(normalized: string): string | undefined {
  return Object.keys(COLOR_WORDS).find((color) => new RegExp(`\\b${color}\\b`).test(normalized));
}

function subjectReference(context: IntentContext, hintedKind?: EntityKind): string {
  if (context.selectedEntity) return context.selectedEntity.id;
  return hintedKind ?? 'selected';
}

function codeIdentifier(entity: WorldEntity | undefined, fallback: string): string {
  if (!entity) return fallback;
  const words = entity.name.replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/);
  return words
    .map((word, index) => (index === 0 ? word.toLowerCase() : `${word[0]?.toUpperCase() ?? ''}${word.slice(1).toLowerCase()}`))
    .join('');
}

function behaviorInstruction(
  subjectRef: string,
  behavior: AddBehaviorInstruction['behavior'],
): AddBehaviorInstruction {
  return { type: 'add-behavior', subjectRef, behavior };
}

export function parseIntent(raw: string, context: IntentContext = {}): ParsedIntent {
  const normalized = raw.trim().toLowerCase().replace(/[!?]+/g, '').replace(/\s+/g, ' ');
  const instructions: WorldInstruction[] = [];
  const interpretation: ParsedIntent['interpretation'] = [];
  const codeParts: string[] = [];
  const explanationParts: string[] = [];
  const concepts = new Set<string>();
  const unresolved: string[] = [];
  const kinds = findEntityKinds(normalized);
  const primaryKind = kinds[0];
  const selectedRef = subjectReference(context, primaryKind);
  const selectedCode = codeIdentifier(context.selectedEntity, primaryKind ?? 'object');

  const wantsSignalCircuit =
    /(when|whenever|if).*(walk|enter|stand|step|inside|over here)/.test(normalized) &&
    /(turn|switch|light).*(on|off)/.test(normalized);

  if (wantsSignalCircuit || /(connect|wire).*(sensor|detector).*(lamp|light)/.test(normalized)) {
    const lampRef = context.selectedEntity?.kind === 'lamp' ? context.selectedEntity.id : 'lamp';
    const radius = parseDistance(normalized, 2.4);
    const inverse = /turn (?:the )?(?:lamp|light|it) off when|unless|outside/.test(normalized);
    instructions.push({
      type: 'create-signal-circuit',
      receiverRef: lampRef,
      sensorPosition: context.playerPosition ? { ...context.playerPosition, y: 0.35 } : undefined,
      operator: inverse ? 'NOT' : 'BUFFER',
      radius,
      turnOnWhenActive: !inverse,
    });
    interpretation.push(
      { label: 'SENSOR', value: `player within ${radius} meters` },
      { label: 'SIGNAL', value: 'false = 0, true = 1' },
      { label: 'LOGIC', value: inverse ? 'NOT' : 'BUFFER / condition' },
      { label: 'RECEIVER', value: context.selectedEntity?.name ?? 'nearest lamp' },
    );
    codeParts.push(`if (areaSensor.contains(player, ${radius})) {\n  ${codeIdentifier(context.selectedEntity, 'lamp')}.${inverse ? 'turnOff' : 'turnOn'}();\n} else {\n  ${codeIdentifier(context.selectedEntity, 'lamp')}.${inverse ? 'turnOn' : 'turnOff'}();\n}`);
    explanationParts.push(`${inverse ? 'Turn the lamp off' : 'Turn the lamp on'} while the player is inside a real sensor field. The same boolean drives the physical signal links.`);
    ['event', 'if', 'boolean', 'signal', 'binary', 'logic gate', 'relationship'].forEach((concept) => concepts.add(concept));
  }

  const explicitCreation =
    (/^(?:make me|make (?:a|an|\d+|one|two|three|four|five)|create|spawn|build|give me|place (?:a|an)|put (?:a|an))\b/.test(normalized) ||
      /^(?:place|put)\b/.test(normalized) && Boolean(primaryKind)) &&
    !/^(?:make|let)\s+(?:this|it|the selected)\b/.test(normalized) &&
    !wantsSignalCircuit;
  const compoundCreation = /\b(make|create|spawn|build)\b.*\b(that|which|with)\b/.test(normalized);

  if ((explicitCreation || compoundCreation) && primaryKind) {
    const count = parseCount(normalized);
    const color = parseColor(normalized);
    instructions.push({ type: 'create-entity', kind: primaryKind, count, color });
    interpretation.push(
      { label: 'CREATE', value: `${count} × ${primaryKind}` },
      ...(color ? [{ label: 'MATERIAL COLOR', value: color }] : []),
    );
    const variable = primaryKind.replaceAll('-', '');
    codeParts.push(count === 1
      ? `const ${variable} = world.create("${primaryKind}", {${color ? ` color: "${color}" ` : ''}});`
      : `const ${variable}s = world.createMany("${primaryKind}", ${count}${color ? `, { color: "${color}" }` : ''});`);
    explanationParts.push(`Create ${count === 1 ? 'one' : count} ${color ? `${color} ` : ''}${primaryKind}${count > 1 ? ' objects' : ''} and register ${count > 1 ? 'them' : 'it'} in the world.`);
    ['object', 'instantiation', ...(count > 1 ? ['array', 'collection'] : [])].forEach((concept) => concepts.add(concept));
  }

  if (/\b(make|let|have)\b.*\b(follow|come with|chase me)\b|\bfollow me\b/.test(normalized)) {
    const threatKind = kinds.includes('monster') ? 'monster' : /monster|threat|creature/.test(normalized) ? 'monster' : undefined;
    const hasThreatBranch = Boolean(threatKind && /flee|run away|escape|avoid/.test(normalized));
    const distance = parseDistance(normalized, 10);
    const subjectRef = context.selectedEntity?.id ?? (primaryKind === 'monster' ? 'robot' : primaryKind ?? 'robot');
    const subjectName = codeIdentifier(context.selectedEntity, subjectRef);
    if (hasThreatBranch) {
      instructions.push(behaviorInstruction(subjectRef, {
        name: 'Follow unless threatened',
        trigger: 'tick',
        condition: { type: 'distance', subjectRef: 'monster', targetRef: subjectRef, operator: '<', value: distance },
        whenTrue: [{ action: 'flee', subjectRef, targetRef: 'monster' }],
        whenFalse: [{ action: 'follow', subjectRef, targetRef: 'player' }],
        enabled: true,
        generatedCode: `if (monster.distanceTo(${subjectName}) < ${distance}) {\n  ${subjectName}.fleeFrom(monster);\n} else {\n  ${subjectName}.follow(player);\n}`,
        plainLanguage: `Follow the player by default, but flee from the monster while it is closer than ${distance} meters.`,
        concepts: ['if', 'else', 'comparison', 'distanceTo', 'reference', 'state', 'function'],
      }));
      interpretation.push(
        { label: 'TARGET', value: 'player' },
        { label: 'THREAT', value: 'monster' },
        { label: 'DISTANCE CONDITION', value: `< ${distance} meters` },
        { label: 'TRUE ACTION', value: 'flee' },
        { label: 'DEFAULT ACTION', value: 'follow' },
      );
      codeParts.push(`if (monster.distanceTo(${subjectName}) < ${distance}) {\n  ${subjectName}.fleeFrom(monster);\n} else {\n  ${subjectName}.follow(player);\n}`);
      explanationParts.push(`Measure the distance between the monster and ${subjectName}. Flee while that comparison is true; otherwise follow the player.`);
      ['if', 'else', 'comparison', 'distanceTo', 'reference', 'Vector3', 'state'].forEach((concept) => concepts.add(concept));
    } else {
      instructions.push(behaviorInstruction(subjectRef, {
        name: 'Follow player',
        trigger: 'tick',
        whenTrue: [{ action: 'follow', subjectRef, targetRef: 'player' }],
        whenFalse: [],
        enabled: true,
        generatedCode: `${subjectName}.follow(player);`,
        plainLanguage: `Move ${subjectName} toward the player every world update.`,
        concepts: ['method', 'reference', 'Vector3', 'delta time'],
      }));
      interpretation.push({ label: 'SUBJECT', value: context.selectedEntity?.name ?? subjectRef }, { label: 'ACTION', value: 'follow player continuously' });
      codeParts.push(`${subjectName}.follow(player);`);
      explanationParts.push(`Tell ${subjectName} to continuously move toward the player.`);
      ['method', 'reference', 'Vector3', 'delta time'].forEach((concept) => concepts.add(concept));
    }
  }

  if (/\bbounce\b/.test(normalized) && !wantsSignalCircuit) {
    const subjectRef = explicitCreation ? 'it' : selectedRef;
    instructions.push(behaviorInstruction(subjectRef, {
      name: 'Bounce with gravity',
      trigger: 'tick',
      whenTrue: [{ action: 'bounce', subjectRef, amount: 0.78 }],
      whenFalse: [],
      enabled: true,
      generatedCode: `${selectedCode}.on("collision", (hit) => {\n  if (hit.object === world.ground) {\n    ${selectedCode}.bounce();\n  }\n});`,
      plainLanguage: `When ${selectedCode} collides with the ground, reverse its vertical velocity with some energy loss.`,
      concepts: ['event', 'collision', 'velocity', 'gravity', 'state'],
    }));
    interpretation.push({ label: 'BEHAVIOR', value: 'bounce on ground collision' });
    codeParts.push(`${selectedCode}.bounce();`);
    explanationParts.push(`Give ${selectedCode} vertical velocity and update it with gravity; ground collisions reverse that velocity.`);
    ['event', 'collision', 'velocity', 'gravity', 'state'].forEach((concept) => concepts.add(concept));
  }

  if (/every time.*(hit|touch|collide).*(ground|floor).*(bigger|grow)/.test(normalized)) {
    const subjectRef = selectedRef;
    instructions.push(behaviorInstruction(subjectRef, {
      name: 'Grow on ground collision',
      trigger: 'collision',
      whenTrue: [{ action: 'grow', subjectRef, amount: 1.08 }],
      whenFalse: [],
      enabled: true,
      generatedCode: `${selectedCode}.on("collision", (hit) => {\n  if (hit.object === world.ground) ${selectedCode}.scale.multiplyScalar(1.08);\n});`,
      plainLanguage: `Every ground collision makes ${selectedCode} eight percent larger.`,
      concepts: ['event', 'collision', 'scale', 'state mutation'],
    }));
    interpretation.push({ label: 'EVENT', value: 'ground collision' }, { label: 'STATE CHANGE', value: 'scale × 1.08' });
    codeParts.push(`${selectedCode}.scale.multiplyScalar(1.08);`);
    explanationParts.push(`Listen for collision events and multiply the object's scale by 1.08.`);
    ['event', 'collision', 'scale', 'state mutation'].forEach((concept) => concepts.add(concept));
  }

  const moveMatch = normalized.match(/\bmove(?: forward)?(?: by)?\s*(\d+(?:\.\d+)?)?/);
  if (moveMatch && !/movement|remove/.test(normalized) && !/follow/.test(normalized)) {
    const amount = Number(moveMatch[1] ?? 2);
    instructions.push({ type: 'perform-action', action: { action: 'moveForward', subjectRef: selectedRef, amount } });
    interpretation.push({ label: 'ACTION', value: `move forward ${amount} meters` });
    codeParts.push(`${selectedCode}.moveForward(${amount});`);
    explanationParts.push(`Call the selected object's moveForward method with ${amount} as its distance argument.`);
    ['method', 'argument', 'number', 'position', 'Vector3'].forEach((concept) => concepts.add(concept));
  }

  const simpleActions = [
    { pattern: /\bwave\b/, action: 'wave', code: 'wave', concept: 'method' },
    { pattern: /\b(spin|rotate continuously)\b/, action: 'spin', code: 'spin', concept: 'rotation' },
    { pattern: /\bturn (?:it|this|the lamp|the light)?\s*on\b/, action: 'turnOn', code: 'turnOn', concept: 'boolean' },
    { pattern: /\bturn (?:it|this|the lamp|the light)?\s*off\b/, action: 'turnOff', code: 'turnOff', concept: 'boolean' },
    { pattern: /\bopen(?: it| this| the door)?\b/, action: 'open', code: 'open', concept: 'state' },
    { pattern: /\bclose(?: it| this| the door)?\b/, action: 'close', code: 'close', concept: 'state' },
  ] as const;
  for (const item of simpleActions) {
    if (!item.pattern.test(normalized) || wantsSignalCircuit) continue;
    if (item.action === 'spin') {
      instructions.push(behaviorInstruction(selectedRef, {
        name: 'Spin continuously',
        trigger: 'tick',
        whenTrue: [{ action: 'spin', subjectRef: selectedRef, amount: 1.3, axis: 'y' }],
        whenFalse: [],
        enabled: true,
        generatedCode: `world.onUpdate((deltaTime) => {\n  ${selectedCode}.rotation.y += 1.3 * deltaTime;\n});`,
        plainLanguage: `Increase ${selectedCode}'s Y rotation every frame, scaled by elapsed time.`,
        concepts: ['rotation', 'render loop', 'delta time', 'property'],
      }));
    } else {
      instructions.push({ type: 'perform-action', action: { action: item.action, subjectRef: selectedRef } });
    }
    interpretation.push({ label: 'ACTION', value: item.code });
    codeParts.push(`${selectedCode}.${item.code}();`);
    explanationParts.push(`Call the ${item.code} method belonging to ${selectedCode}.`);
    concepts.add(item.concept);
    concepts.add('method');
  }

  if (/\b(make|create)\s+(\d+|one|two|three|four|five)?\s*more\b/.test(normalized)) {
    const count = parseCount(normalized);
    instructions.push({ type: 'duplicate', subjectRef: selectedRef, count });
    interpretation.push({ label: 'DUPLICATE', value: `${count} more` });
    codeParts.push(`world.clone(${selectedCode}, ${count});`);
    explanationParts.push(`Create ${count} new instances by cloning the selected object.`);
    ['instantiation', 'clone', 'collection'].forEach((concept) => concepts.add(concept));
  }

  const groupMatch = normalized.match(/group(?: them| all| these| the \w+)?(?: into| as)?(?: a group)?(?: called| named)\s+([a-z][a-z0-9_-]*)/);
  if (groupMatch) {
    const memberKind = primaryKind ?? context.selectedEntity?.kind;
    instructions.push({ type: 'group', subjectRefs: memberKind ? [memberKind] : [selectedRef], name: groupMatch[1] ?? 'group' });
    interpretation.push({ label: 'COLLECTION', value: groupMatch[1] ?? 'group' });
    codeParts.push(`const ${groupMatch[1] ?? 'group'} = world.group(world.${memberKind ? `${memberKind}s` : 'selection'});`);
    explanationParts.push('Create a named collection that references the matching world objects.');
    ['collection', 'array', 'reference'].forEach((concept) => concepts.add(concept));
  }

  for (const [phrase, kind] of relationPhrases) {
    if (!normalized.includes(phrase)) continue;
    const subjectKind = explicitCreation ? primaryKind : context.selectedEntity?.kind ?? primaryKind;
    const objectKind = kinds.find((candidate) => candidate !== subjectKind) ?? (context.selectedEntity?.kind === 'table' ? 'table' : undefined);
    if (subjectKind && (objectKind || context.selectedEntity)) {
      instructions.push({
        type: 'add-relationship',
        kind,
        subjectRef: explicitCreation ? 'it' : subjectReference(context, subjectKind),
        objectRef: explicitCreation && context.selectedEntity ? context.selectedEntity.id : objectKind ?? 'selected',
      });
      interpretation.push({ label: 'RELATIONSHIP', value: kind.replaceAll('-', ' ') });
      codeParts.push(`world.place(${subjectKind}, "${kind}", ${objectKind ?? 'selectedObject'});`);
      explanationParts.push(`Resolve “${kind.replaceAll('-', ' ')}” into a transform while retaining the semantic relationship.`);
      ['relationship', 'transform', 'spatial reasoning'].forEach((concept) => concepts.add(concept));
    }
    break;
  }

  if (instructions.length === 0) unresolved.push('No supported object/action/condition combination was found');

  return {
    id: createId('prompt'),
    raw,
    normalized,
    instructions,
    interpretation,
    generatedCode: [...new Set(codeParts)].join('\n\n'),
    explanation: explanationParts.join(' '),
    concepts: [...concepts],
    confidence: instructions.length === 0 ? 0.2 : Math.min(0.98, 0.62 + instructions.length * 0.09),
    unresolved,
  };
}

export const INTENT_EXAMPLES = [
  'Make me a red ball.',
  'Make it bounce.',
  'Every time it hits the ground, make it slightly bigger.',
  'Make this cube move 2 meters.',
  'Follow me, but if a monster gets within 10 meters, run away from it.',
  'Make this lamp turn on when I walk over here.',
  'Put a lamp on this table.',
  'Make three more.',
];
