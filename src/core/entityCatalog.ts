import { createId } from './id';
import type { EntityKind, PropertyValue, Vec3Data, WorldEntity } from './model';
import { identityTransform, vec3 } from './model';

export interface EntityDefinition {
  label: string;
  plural: string;
  description: string;
  capabilities: string[];
  concepts: string[];
  defaultProperties: Record<string, PropertyValue>;
  defaultState: Record<string, PropertyValue>;
  size: Vec3Data;
}

export const ENTITY_CATALOG: Record<EntityKind, EntityDefinition> = {
  robot: {
    label: 'Robot',
    plural: 'robots',
    description: 'A workshop rover with perception, locomotion, and expressive gestures.',
    capabilities: ['moveForward', 'follow', 'fleeFrom', 'wave', 'sees', 'distanceTo', 'on'],
    concepts: ['object', 'method', 'event', 'condition', 'Vector3', 'state'],
    defaultProperties: { color: '#e6a94b', speed: 2.4, visionRange: 18, mass: 34 },
    defaultState: { mode: 'idle', target: null, energy: 100, waving: false },
    size: vec3(1.25, 1.8, 1),
  },
  ball: {
    label: 'Ball',
    plural: 'balls',
    description: 'A physics-ready rubber ball that can bounce, collide, grow, and shrink.',
    capabilities: ['bounce', 'grow', 'shrink', 'chase', 'distanceTo', 'onCollision'],
    concepts: ['event', 'collision', 'state mutation', 'scale', 'velocity'],
    defaultProperties: { color: '#ef665b', radius: 0.48, bounciness: 0.78, mass: 1.2 },
    defaultState: { velocityY: 0, grounded: true, collisionCount: 0 },
    size: vec3(0.96, 0.96, 0.96),
  },
  cube: {
    label: 'Cube',
    plural: 'cubes',
    description: 'A solid teaching block with an exposed transform and programmable motion.',
    capabilities: ['moveForward', 'moveBy', 'spin', 'bounce', 'distanceTo'],
    concepts: ['object', 'property', 'position', 'rotation', 'Vector3'],
    defaultProperties: { color: '#65c9c2', size: 1, mass: 2 },
    defaultState: { velocityY: 0, grounded: true },
    size: vec3(1, 1, 1),
  },
  lamp: {
    label: 'Lamp',
    plural: 'lamps',
    description: 'An industrial standing lamp with a real point light and switchable state.',
    capabilities: ['turnOn', 'turnOff', 'toggle', 'onInteract'],
    concepts: ['boolean', 'state', 'event', 'method', 'light'],
    defaultProperties: { color: '#f7c85d', intensity: 3.4, range: 9 },
    defaultState: { isOn: true },
    size: vec3(0.75, 2.3, 0.75),
  },
  door: {
    label: 'Door',
    plural: 'doors',
    description: 'A framed sliding door with lock state, open amount, and interaction events.',
    capabilities: ['open', 'close', 'lock', 'unlock', 'onInteract'],
    concepts: ['state', 'boolean', 'method', 'event', 'property'],
    defaultProperties: { color: '#315467', material: 'painted steel', locked: false },
    defaultState: { openAmount: 0, isMoving: false },
    size: vec3(1.7, 2.7, 0.25),
  },
  monster: {
    label: 'Monster',
    plural: 'monsters',
    description: 'A curious mossback creature that acts as a spatial threat for behavior experiments.',
    capabilities: ['wander', 'chase', 'roar', 'distanceTo', 'on'],
    concepts: ['agent', 'target', 'distance', 'state', 'event'],
    defaultProperties: { color: '#5d8652', speed: 1.15, threatRadius: 10 },
    defaultState: { mode: 'wander', target: null, wanderPhase: 0 },
    size: vec3(1.45, 1.55, 1.7),
  },
  table: {
    label: 'Table',
    plural: 'tables',
    description: 'A braced timber worktable with a semantic top surface for relational placement.',
    capabilities: ['support', 'attach', 'align'],
    concepts: ['object', 'relationship', 'parent', 'transform'],
    defaultProperties: { material: 'oiled wood', surfaceHeight: 1.05, color: '#8a5f38' },
    defaultState: {},
    size: vec3(2.4, 1.1, 1.2),
  },
  tree: {
    label: 'Tree',
    plural: 'trees',
    description: 'A living pine registered in the world with health and regrowth behavior.',
    capabilities: ['regrow', 'sway', 'distanceTo'],
    concepts: ['collection', 'loop', 'property', 'condition', 'method'],
    defaultProperties: { species: 'training-ground pine', health: 100, color: '#42664c' },
    defaultState: { growth: 1 },
    size: vec3(2.4, 5.2, 2.4),
  },
  'target-dummy': {
    label: 'Target dummy',
    plural: 'target dummies',
    description: 'A repairable practice target that records impacts and damage.',
    capabilities: ['takeDamage', 'repair', 'onHit'],
    concepts: ['event', 'parameter', 'number', 'state'],
    defaultProperties: { health: 100, material: 'canvas and timber' },
    defaultState: { hits: 0 },
    size: vec3(1.15, 2.1, 0.7),
  },
  switch: {
    label: 'Switch',
    plural: 'switches',
    description: 'A physical toggle that can connect its event to another entity.',
    capabilities: ['toggle', 'connect', 'onInteract'],
    concepts: ['boolean', 'event', 'relationship', 'callback'],
    defaultProperties: { color: '#d85f51' },
    defaultState: { isOn: false },
    size: vec3(0.45, 0.7, 0.25),
  },
  'pressure-plate': {
    label: 'Pressure plate',
    plural: 'pressure plates',
    description: 'A floor sensor that emits an event when the player or an object stands on it.',
    capabilities: ['sense', 'connect', 'onEnter', 'onLeave'],
    concepts: ['event', 'boolean', 'collision', 'callback'],
    defaultProperties: { triggerRadius: 1.1 },
    defaultState: { pressed: false },
    size: vec3(1.5, 0.12, 1.5),
  },
  'signal-sensor': {
    label: 'Area sensor',
    plural: 'area sensors',
    description: 'A field sensor whose real boolean output becomes 1 while a matching entity is inside its range.',
    capabilities: ['senseArea', 'emitSignal', 'connect', 'onEnter', 'onLeave'],
    concepts: ['sensor', 'boolean', 'signal', 'event', 'binary'],
    defaultProperties: { radius: 2.4, senses: 'player', color: '#68d8c4' },
    defaultState: { output: false, previousOutput: false, occupants: [] },
    size: vec3(0.9, 0.7, 0.9),
  },
  'logic-node': {
    label: 'Logic node',
    plural: 'logic nodes',
    description: 'A rugged signal processor that evaluates BUFFER, NOT, AND, OR, or XOR using live world values.',
    capabilities: ['evaluate', 'connectInput', 'connectOutput', 'inspectSignal'],
    concepts: ['logic gate', 'boolean', 'signal', 'condition', 'binary'],
    defaultProperties: { operator: 'BUFFER', color: '#d99b52', inputCount: 1 },
    defaultState: { inputA: false, inputB: false, output: false, evaluationCount: 0 },
    size: vec3(1.15, 0.8, 1.15),
  },
  'memory-node': {
    label: 'Memory node',
    plural: 'memory nodes',
    description: 'A physical register that retains a boolean or numeric value until a real write changes it.',
    capabilities: ['read', 'write', 'reset', 'connectInput', 'connectOutput'],
    concepts: ['memory', 'register', 'state', 'value', 'binary'],
    defaultProperties: { valueType: 'boolean', color: '#7b79c9' },
    defaultState: { input: false, value: false, writeEnabled: true, output: false },
    size: vec3(1.1, 0.95, 1.1),
  },
  vehicle: {
    label: 'Rover',
    plural: 'rovers',
    description: 'A compact electric rover with steering, velocity, and passenger attachment points.',
    capabilities: ['drive', 'steer', 'stop', 'attach', 'distanceTo'],
    concepts: ['velocity', 'Vector3', 'component', 'input', 'state'],
    defaultProperties: { color: '#d89545', speed: 5, maxPassengers: 1 },
    defaultState: { velocity: vec3(), steering: 0, occupied: false },
    size: vec3(2.2, 1.15, 3.1),
  },
  house: {
    label: 'House',
    plural: 'houses',
    description: 'A procedural small dwelling with resident and settlement relationships.',
    capabilities: ['house', 'attach', 'registerResident'],
    concepts: ['object', 'component', 'relationship', 'collection'],
    defaultProperties: { capacity: 3, material: 'timber and plaster', color: '#c9b38a' },
    defaultState: { occupants: [] },
    size: vec3(5, 3.8, 4),
  },
  farm: {
    label: 'Farm',
    plural: 'farms',
    description: 'A productive plot with workers, food output, and settlement resource state.',
    capabilities: ['produceFood', 'assignWorker', 'harvest'],
    concepts: ['resource', 'function', 'state', 'condition', 'simulation'],
    defaultProperties: { capacity: 4, productionPerWorker: 2 },
    defaultState: { workers: [], foodStored: 12 },
    size: vec3(8, 0.3, 6),
  },
  resident: {
    label: 'Resident',
    plural: 'residents',
    description: 'A simple simulated person with needs, a job reference, and inspectable decisions.',
    capabilities: ['walkTo', 'work', 'eat', 'assignJob', 'distanceTo'],
    concepts: ['agent', 'reference', 'state', 'condition', 'simulation'],
    defaultProperties: { speed: 1.6, hungerRate: 0.04 },
    defaultState: { hunger: 0, job: null, mode: 'idle' },
    size: vec3(0.65, 1.75, 0.65),
  },
  group: {
    label: 'Group',
    plural: 'groups',
    description: 'A named collection of entities that can be iterated over or manipulated together.',
    capabilities: ['add', 'remove', 'forEach', 'moveBy'],
    concepts: ['array', 'collection', 'loop', 'reference'],
    defaultProperties: { members: [] },
    defaultState: {},
    size: vec3(1, 1, 1),
  },
};

export interface CreateEntityOptions {
  id?: string;
  name?: string;
  position?: Vec3Data;
  color?: string;
  createdByPromptId?: string;
  locked?: boolean;
  properties?: Record<string, PropertyValue>;
  state?: Record<string, PropertyValue>;
  tags?: string[];
}

export function createEntity(kind: EntityKind, options: CreateEntityOptions = {}): WorldEntity {
  const definition = ENTITY_CATALOG[kind];
  const properties = { ...definition.defaultProperties, ...options.properties };
  if (options.color) properties.color = options.color;

  return {
    id: options.id ?? createId(kind),
    name: options.name ?? definition.label,
    kind,
    tags: [...new Set([kind, ...definition.concepts.map((concept) => concept.toLowerCase()), ...(options.tags ?? [])])],
    transform: identityTransform(options.position ? { ...options.position } : vec3()),
    properties,
    state: { ...definition.defaultState, ...options.state },
    capabilities: [...definition.capabilities],
    relationshipIds: [],
    behaviorIds: [],
    description: definition.description,
    learning: {
      concepts: [...definition.concepts],
      examples: definition.capabilities.slice(0, 3).map((capability) => `${kind}.${capability}()`),
    },
    debug: {},
    createdByPromptId: options.createdByPromptId,
    locked: options.locked,
  };
}

export function entityHalfHeight(entity: WorldEntity): number {
  return (ENTITY_CATALOG[entity.kind].size.y * entity.transform.scale.y) / 2;
}

export function isEntityKind(value: string): value is EntityKind {
  return value in ENTITY_CATALOG;
}

export const COLOR_WORDS: Record<string, string> = {
  red: '#ef665b',
  orange: '#e9984e',
  yellow: '#f1cc62',
  green: '#65a56d',
  blue: '#4f8fce',
  purple: '#8e76c7',
  pink: '#d978a2',
  white: '#e8eee9',
  black: '#202622',
  gray: '#7b8580',
  grey: '#7b8580',
  teal: '#55b8ae',
  wooden: '#8a5f38',
};

export const ENTITY_ALIASES: Record<string, EntityKind> = {
  robot: 'robot',
  roverbot: 'robot',
  ball: 'ball',
  sphere: 'ball',
  cube: 'cube',
  box: 'cube',
  block: 'cube',
  lamp: 'lamp',
  light: 'lamp',
  door: 'door',
  monster: 'monster',
  creature: 'monster',
  table: 'table',
  desk: 'table',
  tree: 'tree',
  dummy: 'target-dummy',
  target: 'target-dummy',
  switch: 'switch',
  plate: 'pressure-plate',
  sensor: 'signal-sensor',
  detector: 'signal-sensor',
  logic: 'logic-node',
  gate: 'logic-node',
  memory: 'memory-node',
  register: 'memory-node',
  car: 'vehicle',
  vehicle: 'vehicle',
  rover: 'vehicle',
  house: 'house',
  home: 'house',
  farm: 'farm',
  resident: 'resident',
  person: 'resident',
  villager: 'resident',
  group: 'group',
};
