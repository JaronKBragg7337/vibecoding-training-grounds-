import { createEntity } from './entityCatalog';
import type { BehaviorProgram } from './model';
import { compileBehaviorCode, compileCodeToIntent } from './safeCodeCompiler';

describe('safe JavaScript-shaped compiler', () => {
  it('rejects browser authority while preserving real programming semantics', () => {
    const result = compileCodeToIntent('fetch("https://example.com").then(eval);');
    expect(result.value).toBeUndefined();
    expect(result.errors[0]).toMatch(/authority/);
  });

  it('compiles a real position mutation into an approved action', () => {
    const cube = createEntity('cube', { id: 'cube-test', name: 'Teaching cube' });
    const result = compileCodeToIntent('cube.position.x += 5;', { selectedEntity: cube });
    expect(result.errors).toHaveLength(0);
    expect(result.value?.instructions[0]).toEqual({
      type: 'perform-action',
      action: { action: 'moveBy', subjectRef: 'cube-test', axis: 'x', amount: 5 },
    });
  });

  it('round-trips a changed distance threshold back into behavior IR', () => {
    const robot = createEntity('robot', { id: 'robot-01', name: 'Rivet' });
    const monster = createEntity('monster', { id: 'monster-01', name: 'Mossback' });
    const entities = new Map([[robot.id, robot], [monster.id, monster]]);
    const behavior: BehaviorProgram = {
      id: 'behavior-test', name: 'Threat response', subjectId: robot.id, trigger: 'tick', enabled: true,
      condition: { type: 'distance', subjectRef: monster.id, targetRef: robot.id, operator: '<', value: 10 },
      whenTrue: [{ action: 'flee', subjectRef: robot.id, targetRef: monster.id }],
      whenFalse: [{ action: 'follow', subjectRef: robot.id, targetRef: 'player' }],
      generatedCode: '', plainLanguage: '', concepts: ['if'], runtimeState: {},
    };
    const code = 'if (mossback.distanceTo(rivet) < 25) {\n  rivet.fleeFrom(mossback);\n} else {\n  rivet.follow(player);\n}';
    const result = compileBehaviorCode(code, behavior, entities);
    expect(result.errors).toHaveLength(0);
    expect(result.value?.condition).toMatchObject({ type: 'distance', value: 25 });
    expect(result.value?.plainLanguage).toContain('25 meters');
  });

  it('round-trips a physical sensor radius without evaluating the code', () => {
    const sensor = createEntity('signal-sensor', { id: 'sensor-01', name: 'Area sensor' });
    const logic = createEntity('logic-node', { id: 'logic-01', name: 'Presence condition' });
    const lamp = createEntity('lamp', { id: 'lamp-01', name: 'Workshop lamp' });
    const entities = new Map([[sensor.id, sensor], [logic.id, logic], [lamp.id, lamp]]);
    const behavior: BehaviorProgram = {
      id: 'behavior-physical', name: 'Presence circuit', subjectId: lamp.id, trigger: 'tick', enabled: true,
      condition: { type: 'distance', subjectRef: 'player', targetRef: sensor.id, operator: '<', value: 2.5 },
      whenTrue: [{ action: 'turnOn', subjectRef: lamp.id }],
      whenFalse: [{ action: 'turnOff', subjectRef: lamp.id }],
      generatedCode: '', plainLanguage: '', concepts: ['signal'], runtimeState: {},
      physical: { nodeIds: [sensor.id, logic.id, lamp.id], linkIds: [], executionMode: 'signal-graph', summary: 'test' },
    };
    const code = 'if (areaSensor.contains(player, 6)) {\n  workshopLamp.turnOn();\n} else {\n  workshopLamp.turnOff();\n}';
    const result = compileBehaviorCode(code, behavior, entities);
    expect(result.errors).toHaveLength(0);
    expect(result.value?.condition).toMatchObject({ type: 'distance', value: 6 });
    expect(result.value?.plainLanguage).toContain('within 6 meters');
  });
});
