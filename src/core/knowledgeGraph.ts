import type { BehaviorProgram, WorldEntity } from './model';

export interface KnowledgeConcept {
  id: string;
  term: string;
  category: string;
  programmingMeaning: string;
  normalMeaning: string;
  worldExample: string;
  structure: string;
  connectsTo: string[];
  demonstration?: string;
}

const concept = (value: KnowledgeConcept): KnowledgeConcept => value;

export const KNOWLEDGE_GRAPH: Record<string, KnowledgeConcept> = Object.fromEntries(
  [
    concept({
      id: 'if', term: 'if', category: 'Control flow',
      programmingMeaning: 'A conditional statement that runs a block only when its condition evaluates to true.',
      normalMeaning: '“If this thing is true, do this.”',
      worldExample: 'If the player enters the sensor field, turn the gate lamp on.',
      structure: 'if (condition) {\n  action;\n}',
      connectsTo: ['else', 'comparison', 'boolean', 'event', 'state', 'logic-gate'],
      demonstration: 'Watch the gate logic node switch between 0 and 1 as you cross the sensor boundary.',
    }),
    concept({
      id: 'else', term: 'else', category: 'Control flow',
      programmingMeaning: 'The alternate block paired with if, used when the condition is false.',
      normalMeaning: '“Otherwise, do this instead.”',
      worldExample: 'If the monster is near, Rivet flees; else, Rivet follows the player.',
      structure: 'if (condition) {\n  firstAction;\n} else {\n  alternateAction;\n}',
      connectsTo: ['if', 'boolean', 'condition', 'state'],
    }),
    concept({
      id: 'variable', term: 'variable', category: 'Data',
      programmingMeaning: 'A named binding that stores or refers to a value.',
      normalMeaning: 'A labeled container or name for something the program needs to remember.',
      worldExample: 'speed stores the number controlling how fast Rivet moves.',
      structure: 'let speed = 5;',
      connectsTo: ['value', 'number', 'string', 'boolean', 'object', 'memory', 'state'],
      demonstration: 'Change an entity property and watch its live value card update.',
    }),
    concept({
      id: 'const', term: 'const', category: 'Data',
      programmingMeaning: 'Creates a binding that cannot later be reassigned to a different value.',
      normalMeaning: 'Give something a stable name that will keep pointing at the same thing.',
      worldExample: 'const robot = world.find("Rivet") keeps the robot reference stable.',
      structure: 'const robot = world.find("Rivet");',
      connectsTo: ['variable', 'reference', 'object', 'scope'],
    }),
    concept({
      id: 'boolean', term: 'boolean', category: 'Data',
      programmingMeaning: 'A value with exactly two states: true or false.',
      normalMeaning: 'A yes/no, on/off, present/absent answer.',
      worldExample: 'areaSensor.output is true while the player is inside its field.',
      structure: 'const isInside = true;',
      connectsTo: ['if', 'comparison', 'binary', 'signal', 'logic-gate', 'state'],
      demonstration: 'Select the area sensor and walk across its turquoise field.',
    }),
    concept({
      id: 'number', term: 'number', category: 'Data',
      programmingMeaning: 'A numeric value used for quantities, measurements, counters, and calculations.',
      normalMeaning: 'An amount such as 2 meters, 10 health, or 1.5 seconds.',
      worldExample: 'The sensor radius is 1.4 meters.',
      structure: 'let radius = 1.4;',
      connectsTo: ['variable', 'comparison', 'binary', 'vector3', 'operator'],
    }),
    concept({
      id: 'array', term: 'array', category: 'Collections',
      programmingMeaning: 'An ordered collection whose items are accessed by zero-based index.',
      normalMeaning: 'A row of slots containing several values.',
      worldExample: 'world.trees is an array-like collection of registered tree entities.',
      structure: 'const inventory = ["wood", "stone", "iron"];',
      connectsTo: ['loop', 'index', 'collection', 'object', 'length'],
      demonstration: 'Group several balls, then inspect the group’s members property.',
    }),
    concept({
      id: 'loop', term: 'for', category: 'Control flow',
      programmingMeaning: 'Repeats an operation across values or while a condition remains true.',
      normalMeaning: 'Do the same thing for each item in a group.',
      worldExample: 'Look at every lamp and turn it on one after another.',
      structure: 'for (const lamp of lamps) {\n  lamp.turnOn();\n}',
      connectsTo: ['array', 'collection', 'variable', 'iteration', 'function'],
    }),
    concept({
      id: 'function', term: 'function', category: 'Behavior',
      programmingMeaning: 'A reusable block of behavior that can receive parameters and return a value.',
      normalMeaning: 'A named set of instructions you can ask the world to perform.',
      worldExample: 'follow(target) calculates a direction and moves an entity toward the target.',
      structure: 'function follow(target) {\n  // behavior\n}',
      connectsTo: ['parameter', 'argument', 'return', 'scope', 'event', 'callback', 'method'],
    }),
    concept({
      id: 'method', term: 'method', category: 'Behavior',
      programmingMeaning: 'A function belonging to an object.',
      normalMeaning: 'Something a particular thing knows how to do.',
      worldExample: 'robot.wave() calls the wave capability belonging to the robot.',
      structure: 'object.method(argument);',
      connectsTo: ['function', 'object', 'capability', 'argument', 'this'],
    }),
    concept({
      id: 'event', term: 'event', category: 'Behavior',
      programmingMeaning: 'A named occurrence that other code can listen for and react to.',
      normalMeaning: '“When this happens, do something.”',
      worldExample: 'When a ball collides with the ground, make it grow.',
      structure: 'ball.on("collision", (hit) => {\n  ball.grow();\n});',
      connectsTo: ['callback', 'function', 'state', 'collision', 'signal'],
    }),
    concept({
      id: 'comparison', term: '<', category: 'Operators',
      programmingMeaning: 'Compares two values and produces a boolean result.',
      normalMeaning: 'Ask whether the left value is smaller than the right value.',
      worldExample: 'monster.distanceTo(robot) < 10 asks whether the monster is within 10 meters.',
      structure: 'leftValue < rightValue',
      connectsTo: ['boolean', 'if', 'number', 'operator', 'distanceTo'],
    }),
    concept({
      id: 'object', term: 'object', category: 'Data',
      programmingMeaning: 'A value that groups identity, properties, state, and behavior.',
      normalMeaning: 'A thing with information about itself and actions it can perform.',
      worldExample: 'Rivet is a world object with a transform, energy, targets, and robot methods.',
      structure: 'const robot = { position, energy, follow() {} };',
      connectsTo: ['property', 'method', 'class', 'reference', 'state', 'entity'],
    }),
    concept({
      id: 'reference', term: 'reference', category: 'Data',
      programmingMeaning: 'A value that identifies or points to another object.',
      normalMeaning: 'A reliable way for one world thing to know which other thing you mean.',
      worldExample: 'robot.target = player stores a reference to the player.',
      structure: 'robot.target = player;',
      connectsTo: ['object', 'variable', 'undefined', 'relationship', 'memory'],
    }),
    concept({
      id: 'undefined', term: 'undefined', category: 'Debugging',
      programmingMeaning: 'The JavaScript value used when no value has been assigned or found.',
      normalMeaning: 'The program expected something here, but nothing is currently connected or assigned.',
      worldExample: 'robot.target is undefined when the robot has no target reference.',
      structure: 'if (robot.target === undefined) { /* repair */ }',
      connectsTo: ['reference', 'debugging', 'variable', 'null', 'condition'],
    }),
    concept({
      id: 'vector3', term: 'Vector3', category: 'Three.js',
      programmingMeaning: 'Three numeric components—x, y, and z—used for 3D positions, directions, velocities, and scales.',
      normalMeaning: 'Three measurements that locate or point through a 3D world.',
      worldExample: 'Rivet’s position is a Vector3; subtracting it from the player position gives a direction.',
      structure: 'const direction = target.position.clone().sub(robot.position).normalize();',
      connectsTo: ['position', 'direction', 'velocity', 'normalize', 'distanceTo', 'number'],
      demonstration: 'Select a distance behavior to reveal its measurement line in the world.',
    }),
    concept({
      id: 'distanceTo', term: 'distanceTo()', category: 'Three.js',
      programmingMeaning: 'A Vector3 method that calculates straight-line distance to another vector.',
      normalMeaning: 'Measure how far apart two things are.',
      worldExample: 'monster.position.distanceTo(robot.position) controls Rivet’s threat response.',
      structure: 'a.position.distanceTo(b.position)',
      connectsTo: ['vector3', 'number', 'comparison', 'if', 'position'],
    }),
    concept({
      id: 'state', term: 'state', category: 'Systems',
      programmingMeaning: 'The current remembered values that determine how a system behaves now.',
      normalMeaning: 'What the world knows right now: on, moving, hungry, selected, or following.',
      worldExample: 'lamp.state.isOn is the same live value shown by the lamp and its signal receiver.',
      structure: 'lamp.state.isOn = true;',
      connectsTo: ['variable', 'memory', 'boolean', 'event', 'serialization'],
    }),
    concept({
      id: 'signal', term: 'signal', category: 'Physical computation',
      programmingMeaning: 'A typed value propagated along a relationship from an output port to an input port.',
      normalMeaning: 'Information traveling from one constructed world component to another.',
      worldExample: 'The area sensor sends 0 or 1 through an illuminated link to the gate condition.',
      structure: 'sensor.output → logic.inputA',
      connectsTo: ['boolean', 'binary', 'logic-gate', 'event', 'relationship', 'state'],
      demonstration: 'Walk onto the gate plate and watch the two signal links illuminate in sequence.',
    }),
    concept({
      id: 'logic-gate', term: 'logic gate', category: 'Physical computation',
      programmingMeaning: 'An operation that transforms boolean inputs into a boolean output.',
      normalMeaning: 'A machine that answers a yes/no question using incoming yes/no values.',
      worldExample: 'The BUFFER condition passes the sensor value through; NOT would invert it.',
      structure: 'output = operator(inputA, inputB)',
      connectsTo: ['boolean', 'signal', 'binary', 'if', 'comparison', 'memory'],
    }),
    concept({
      id: 'binary', term: 'binary', category: 'Representation',
      programmingMeaning: 'A base-two representation using digits 0 and 1.',
      normalMeaning: 'A way to encode values using only two symbols or physical states.',
      worldExample: 'false becomes 0, true becomes 1, and the number 10 becomes 00001010.',
      structure: 'true ↔ 1\nfalse ↔ 0',
      connectsTo: ['boolean', 'bit', 'byte', 'encoding', 'number', 'signal', 'memory'],
    }),
    concept({
      id: 'memory', term: 'memory', category: 'Physical computation',
      programmingMeaning: 'Storage that retains a value after the input that produced it is gone.',
      normalMeaning: 'A component that remembers.',
      worldExample: 'A memory node can keep its output at 1 even after a momentary trigger returns to 0.',
      structure: 'register.write(value);\nconst remembered = register.read();',
      connectsTo: ['state', 'variable', 'register', 'binary', 'signal', 'serialization'],
    }),
  ].map((item) => [item.id, item]),
);

export function getConcept(idOrTerm: string): KnowledgeConcept | undefined {
  const normalized = idOrTerm.toLowerCase().replace(/\(\)$/, '');
  return KNOWLEDGE_GRAPH[normalized] ?? Object.values(KNOWLEDGE_GRAPH).find((item) => item.term.toLowerCase().replace(/\(\)$/, '') === normalized);
}

export function conceptsUsedByWorld(
  conceptId: string,
  entities: Iterable<WorldEntity>,
  behaviors: Iterable<BehaviorProgram>,
): { entities: WorldEntity[]; behaviors: BehaviorProgram[] } {
  const normalized = conceptId.toLowerCase();
  return {
    entities: [...entities].filter((entity) =>
      [...entity.learning.concepts, ...entity.tags].some((item) => item.toLowerCase() === normalized),
    ),
    behaviors: [...behaviors].filter((behavior) =>
      behavior.concepts.some((item) => item.toLowerCase() === normalized),
    ),
  };
}

export interface CodeToken {
  text: string;
  conceptId?: string;
}

export function tokenizeExplainableCode(code: string): CodeToken[] {
  const terms: Array<[RegExp, string]> = [
    [/^if$/, 'if'], [/^else$/, 'else'], [/^const$/, 'const'], [/^let$/, 'variable'], [/^for$/, 'loop'],
    [/^true$|^false$/, 'boolean'], [/^distanceTo$/, 'distanceTo'], [/^Vector3$/, 'vector3'], [/^undefined$/, 'undefined'],
    [/^<$/, 'comparison'], [/^function$/, 'function'],
  ];
  return (code.match(/\s+|[a-zA-Z_$][\w$]*|\d+(?:\.\d+)?|===|!==|<=|>=|=>|[<>{}()[\].,;:+*=\-/]/g) ?? [code])
    .map((text) => ({ text, conceptId: terms.find(([pattern]) => pattern.test(text))?.[1] }));
}
