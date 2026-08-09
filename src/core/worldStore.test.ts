import { parseIntent } from './intentParser';
import { MemoryWorldPersistence } from './persistence';
import { WorldStore } from './worldStore';

describe('unified world store', () => {
  it('applies prompt, behavior, physical computation, and persistence to one model', async () => {
    const store = new WorldStore();
    store.selectEntity('lamp-02');
    const intent = parseIntent('Make this lamp turn on when I walk over here.', {
      selectedEntity: store.getEntity('lamp-02'),
      playerPosition: { x: 2, y: 1.65, z: 2 },
    });
    const applied = store.applyIntent(intent);
    expect(applied.entityIds).toHaveLength(3);
    expect(applied.behaviorIds).toHaveLength(1);

    const behavior = store.getBehavior(applied.behaviorIds[0]!);
    expect(behavior?.physical?.nodeIds).toHaveLength(3);
    expect(behavior?.generatedCode).toContain('.contains(player, 2.4)');

    const persistence = new MemoryWorldPersistence();
    await persistence.save(store.serialize());
    const loaded = await persistence.load();
    expect(loaded?.entities.some((entity) => entity.id === behavior?.physical?.nodeIds[0])).toBe(true);
    expect(loaded?.relationships.filter((relationship) => behavior?.physical?.linkIds.includes(relationship.id))).toHaveLength(2);
  });

  it('moves a robot according to the same conditional IR shown as code', () => {
    const store = new WorldStore();
    store.selectEntity('robot-01');
    const robot = store.getEntity('robot-01')!;
    const monster = store.getEntity('monster-01')!;
    const intent = parseIntent('Follow me, but if a monster gets within 10 meters, run away from it.', { selectedEntity: robot });
    store.applyIntent(intent);

    monster.transform.position.x = robot.transform.position.x + 2;
    monster.transform.position.z = robot.transform.position.z;
    const before = robot.transform.position.x;
    store.tick(0.1, 1000);
    expect(robot.state.mode).toBe('fleeing');
    expect(robot.transform.position.x).toBeLessThan(before);
  });

  it('serializes direct manipulation transforms', () => {
    const store = new WorldStore();
    const robot = store.getEntity('robot-01')!;
    store.updateTransform(robot.id, {
      position: { x: 9, y: 1.25, z: -4 },
      rotation: { x: 0, y: 1.2, z: 0 },
      scale: { x: 1.1, y: 1.1, z: 1.1 },
    });
    const saved = store.serialize();
    expect(saved.entities.find((entity) => entity.id === robot.id)?.transform.position).toEqual({ x: 9, y: 1.25, z: -4 });
  });
});
