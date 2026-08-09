import { createEntity } from './entityCatalog';
import type { BehaviorProgram, SerializedWorld, WorldRelationship } from './model';
import { vec3 } from './model';

function relation(
  id: string,
  kind: WorldRelationship['kind'],
  subjectId: string,
  objectId: string,
  note: string,
  maintained = false,
): WorldRelationship {
  return { id, kind, subjectId, objectId, note, maintained };
}

function signalLink(
  id: string,
  subjectId: string,
  objectId: string,
  fromPort: string,
  toPort: string,
  note: string,
): WorldRelationship {
  return {
    id,
    kind: 'signal-link',
    subjectId,
    objectId,
    fromPort,
    toPort,
    note,
    maintained: true,
    signalValue: false,
    previousSignalValue: false,
    lastSignalChangeAt: 0,
  };
}

function behavior(program: BehaviorProgram): BehaviorProgram {
  return program;
}

export function createSeedWorld(): SerializedWorld {
  const entities = [
    createEntity('robot', {
      id: 'robot-01',
      name: 'Rivet',
      position: vec3(-2.5, 0.9, -1.2),
      tags: ['starter', 'friendly'],
    }),
    createEntity('monster', {
      id: 'monster-01',
      name: 'Mossback',
      position: vec3(10.5, 0.78, -7),
      tags: ['starter', 'threat'],
    }),
    createEntity('ball', {
      id: 'ball-01',
      name: 'Ember ball',
      position: vec3(1.2, 0.5, -1.8),
      tags: ['starter', 'physics'],
      state: { velocityY: 4.8, grounded: false },
    }),
    createEntity('cube', {
      id: 'cube-01',
      name: 'Teaching cube',
      position: vec3(3.1, 0.5, -0.2),
      tags: ['starter'],
    }),
    createEntity('table', {
      id: 'table-01',
      name: 'Assembly table',
      position: vec3(-5.2, 0.55, -4),
      tags: ['starter', 'surface'],
    }),
    createEntity('lamp', {
      id: 'lamp-01',
      name: 'Workshop lamp',
      position: vec3(-5.2, 1.82, -4),
      tags: ['starter'],
      properties: { intensity: 2.8, range: 7 },
    }),
    createEntity('lamp', {
      id: 'lamp-02',
      name: 'Gate lamp',
      position: vec3(6.4, 1.15, 1.2),
      tags: ['starter', 'sensor-controlled'],
      state: { isOn: false },
    }),
    createEntity('pressure-plate', {
      id: 'plate-01',
      name: 'Gate pressure plate',
      position: vec3(6.4, 0.06, 3.2),
      tags: ['starter', 'sensor'],
    }),
    createEntity('signal-sensor', {
      id: 'sensor-01',
      name: 'Gate area sensor',
      position: vec3(4.9, 0.35, 3.2),
      tags: ['starter', 'physical-computation'],
      properties: { radius: 1.4, senses: 'player' },
    }),
    createEntity('logic-node', {
      id: 'logic-01',
      name: 'Gate condition',
      position: vec3(5.45, 0.4, 1.95),
      tags: ['starter', 'physical-computation'],
      properties: { operator: 'BUFFER', inputCount: 1 },
    }),
    createEntity('door', {
      id: 'door-01',
      name: 'Workshop door',
      position: vec3(-7.1, 1.35, -7.35),
      tags: ['starter'],
    }),
    createEntity('switch', {
      id: 'switch-01',
      name: 'Door switch',
      position: vec3(-5.85, 1.25, -7.15),
      tags: ['starter'],
    }),
    createEntity('target-dummy', {
      id: 'dummy-01',
      name: 'Patch',
      position: vec3(7.8, 1.05, -3.7),
      tags: ['starter'],
    }),
    createEntity('vehicle', {
      id: 'vehicle-01',
      name: 'Spark rover',
      position: vec3(-8.8, 0.58, 4.7),
      tags: ['starter'],
    }),
    createEntity('tree', {
      id: 'tree-01',
      name: 'North pine',
      position: vec3(10, 2.6, 4),
      tags: ['starter', 'world-tree'],
    }),
    createEntity('tree', {
      id: 'tree-02',
      name: 'West pine',
      position: vec3(-12, 2.6, -2),
      tags: ['starter', 'world-tree'],
      properties: { health: 22 },
    }),
    createEntity('tree', {
      id: 'tree-03',
      name: 'Creek pine',
      position: vec3(12.5, 2.6, -11),
      tags: ['starter', 'world-tree'],
      properties: { health: 72 },
    }),
  ];

  const relationships = [
    relation('rel-lamp-table', 'on-top-of', 'lamp-01', 'table-01', 'The workshop lamp was placed on the assembly table.'),
    relation('rel-plate-sensor', 'connected-to', 'plate-01', 'sensor-01', 'The plate marks the area watched by the sensor.', true),
    signalLink('signal-sensor-logic', 'sensor-01', 'logic-01', 'output', 'inputA', 'Live sensor output enters the condition node.'),
    signalLink('signal-logic-lamp', 'logic-01', 'lamp-02', 'output', 'signal', 'The evaluated condition drives the gate lamp.'),
    relation('rel-switch-door', 'connected-to', 'switch-01', 'door-01', 'The switch toggles the workshop door.', true),
  ];

  const behaviors = [
    behavior({
      id: 'behavior-ball-bounce',
      name: 'Keep bouncing',
      subjectId: 'ball-01',
      trigger: 'tick',
      whenTrue: [{ action: 'bounce', subjectRef: 'ball-01', amount: 0.78 }],
      whenFalse: [],
      enabled: true,
      generatedCode: 'ball.on("collision", (hit) => {\n  if (hit.object === world.ground) {\n    ball.bounce(0.78);\n  }\n});',
      plainLanguage: 'Whenever the ball collides with the ground, bounce with 78% of its previous energy.',
      concepts: ['event', 'collision', 'if', 'state', 'velocity'],
      runtimeState: {},
    }),
    behavior({
      id: 'behavior-gate-lamp',
      name: 'Pressure plate light',
      subjectId: 'lamp-02',
      trigger: 'tick',
      condition: {
        type: 'distance',
        subjectRef: 'sensor-01',
        targetRef: 'player',
        operator: '<',
        value: 1.4,
      },
      whenTrue: [{ action: 'turnOn', subjectRef: 'lamp-02' }],
      whenFalse: [{ action: 'turnOff', subjectRef: 'lamp-02' }],
      enabled: true,
      generatedCode: 'if (areaSensor.contains(player)) {\n  gateLamp.turnOn();\n} else {\n  gateLamp.turnOff();\n}',
      plainLanguage: 'Turn the gate lamp on while the player is inside the sensor field.',
      concepts: ['if', 'else', 'boolean', 'signal', 'binary'],
      runtimeState: {},
      physical: {
        nodeIds: ['sensor-01', 'logic-01', 'lamp-02'],
        linkIds: ['signal-sensor-logic', 'signal-logic-lamp'],
        executionMode: 'signal-graph',
        summary: 'AREA SENSOR → BUFFER CONDITION → GATE LAMP',
      },
    }),
  ];

  for (const entity of entities) {
    entity.relationshipIds = relationships
      .filter((item) => item.subjectId === entity.id || item.objectId === entity.id)
      .map((item) => item.id);
    entity.behaviorIds = behaviors.filter((item) => item.subjectId === entity.id).map((item) => item.id);
  }

  return {
    schemaVersion: 1,
    savedAt: Date.now(),
    entities,
    relationships,
    behaviors,
    prompts: [],
    player: {
      position: vec3(0, 1.65, 6.5),
      yaw: Math.PI,
      pitch: -0.08,
    },
    learning: {
      encountered: ['object', 'method', 'property', 'event'],
      demonstrated: [],
    },
    settings: {
      snapEnabled: true,
      snapSize: 0.5,
      quality: 'auto',
      showDiagnostics: true,
    },
  };
}
