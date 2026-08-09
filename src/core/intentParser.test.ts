import { createEntity } from './entityCatalog';
import { parseIntent } from './intentParser';
import { vec3 } from './model';

describe('deterministic intent parser', () => {
  it('creates a colored world object through structured intent', () => {
    const intent = parseIntent('Make me a red ball.');
    expect(intent.instructions).toContainEqual({
      type: 'create-entity',
      kind: 'ball',
      count: 1,
      color: 'red',
    });
    expect(intent.generatedCode).toContain('world.create("ball"');
    expect(intent.concepts).toContain('instantiation');
  });

  it('translates a follow/flee desire into a conditional behavior', () => {
    const robot = createEntity('robot', { id: 'robot-test', name: 'Rivet' });
    const intent = parseIntent(
      'Follow me, but if a monster gets within 25 meters, run away from it.',
      { selectedEntity: robot },
    );
    const instruction = intent.instructions.find((item) => item.type === 'add-behavior');
    expect(instruction?.type).toBe('add-behavior');
    if (instruction?.type !== 'add-behavior') return;
    expect(instruction.behavior.condition).toMatchObject({ type: 'distance', value: 25, operator: '<' });
    expect(instruction.behavior.whenTrue[0]?.action).toBe('flee');
    expect(instruction.behavior.whenFalse[0]?.action).toBe('follow');
    expect(intent.generatedCode).toContain('< 25');
  });

  it('creates the physical sensor-to-logic-to-lamp vertical slice', () => {
    const lamp = createEntity('lamp', { id: 'lamp-test', name: 'Signal lamp' });
    const intent = parseIntent('Make this lamp turn on when I walk over here.', {
      selectedEntity: lamp,
      playerPosition: vec3(3, 1.65, 4),
    });
    expect(intent.instructions).toContainEqual(expect.objectContaining({
      type: 'create-signal-circuit',
      receiverRef: 'lamp-test',
      operator: 'BUFFER',
      turnOnWhenActive: true,
    }));
    expect(intent.concepts).toEqual(expect.arrayContaining(['signal', 'binary', 'logic gate']));
  });

  it('understands a follow-up pronoun without creating a second object', () => {
    const ball = createEntity('ball', { id: 'ball-test', name: 'Red ball' });
    const intent = parseIntent('Make it bounce.', { selectedEntity: ball });
    expect(intent.instructions.some((item) => item.type === 'create-entity')).toBe(false);
    expect(intent.instructions.some((item) => item.type === 'add-behavior')).toBe(true);
  });
});
