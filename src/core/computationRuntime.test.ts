import { tickPhysicalComputation } from './computationRuntime';
import { createSeedWorld } from './seedWorld';

describe('physical computation runtime', () => {
  it('propagates actual boolean state from a sensor through logic to a lamp', () => {
    const world = createSeedWorld();
    const entities = new Map(world.entities.map((entity) => [entity.id, entity]));
    const relationships = new Map(world.relationships.map((relationship) => [relationship.id, relationship]));
    const sensor = entities.get('sensor-01')!;
    const lamp = entities.get('lamp-02')!;
    const trace = vi.fn();

    tickPhysicalComputation({
      entities,
      relationships,
      playerPosition: { ...sensor.transform.position },
      now: 1000,
      trace,
    });

    expect(sensor.state.output).toBe(true);
    expect(entities.get('logic-01')?.state.output).toBe(true);
    expect(relationships.get('signal-sensor-logic')?.signalValue).toBe(true);
    expect(relationships.get('signal-logic-lamp')?.signalValue).toBe(true);
    expect(lamp.state.isOn).toBe(true);

    tickPhysicalComputation({
      entities,
      relationships,
      playerPosition: { x: -30, y: 1.65, z: -30 },
      now: 2000,
      trace,
    });
    expect(sensor.state.output).toBe(false);
    expect(lamp.state.isOn).toBe(false);
  });

  it('supports real NOT semantics without low-level switch explosion', () => {
    const world = createSeedWorld();
    const entities = new Map(world.entities.map((entity) => [entity.id, entity]));
    const relationships = new Map(world.relationships.map((relationship) => [relationship.id, relationship]));
    const sensor = entities.get('sensor-01')!;
    entities.get('logic-01')!.properties.operator = 'NOT';

    tickPhysicalComputation({
      entities,
      relationships,
      playerPosition: { ...sensor.transform.position },
      now: 1000,
      trace: vi.fn(),
    });
    expect(sensor.state.output).toBe(true);
    expect(entities.get('logic-01')?.state.output).toBe(false);
    expect(entities.get('lamp-02')?.state.isOn).toBe(false);
  });
});
