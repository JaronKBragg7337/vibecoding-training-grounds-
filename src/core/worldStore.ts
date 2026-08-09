import { dispatchCollisionBehaviors, performAction, tickBehaviors, tickEntityPhysics } from './behaviorRuntime';
import { tickPhysicalComputation } from './computationRuntime';
import { COLOR_WORDS, ENTITY_CATALOG, createEntity, entityHalfHeight } from './entityCatalog';
import { createId } from './id';
import type {
  BehaviorProgram,
  Diagnostic,
  ParsedIntent,
  PlayerState,
  PromptRecord,
  PropertyValue,
  RuntimeTrace,
  SerializedWorld,
  TransformData,
  Vec3Data,
  WorldEntity,
  WorldInstruction,
  WorldRelationship,
  WorldSettings,
  WorldSnapshot,
} from './model';
import { cloneTransform, vec3 } from './model';
import { createSeedWorld } from './seedWorld';

type Listener = () => void;

export interface AppliedIntentResult {
  promptId: string;
  entityIds: string[];
  behaviorIds: string[];
  diagnostics: Diagnostic[];
}

const deepClone = <T,>(value: T): T => structuredClone(value);

export class WorldStore {
  readonly entities = new Map<string, WorldEntity>();
  readonly relationships = new Map<string, WorldRelationship>();
  readonly behaviors = new Map<string, BehaviorProgram>();
  readonly prompts = new Map<string, PromptRecord>();

  private player: PlayerState = { position: vec3(0, 1.65, 6), yaw: Math.PI, pitch: 0 };
  private learning: SerializedWorld['learning'] = { encountered: [], demonstrated: [] };
  private settings: WorldSettings = { snapEnabled: true, snapSize: 0.5, quality: 'auto', showDiagnostics: true };
  private diagnostics: Diagnostic[] = [];
  private traces: RuntimeTrace[] = [];
  private listeners = new Set<Listener>();
  private revision = 0;
  private selectedEntityId?: string;
  private lastCreatedEntityId?: string;
  private saveState: WorldSnapshot['saveState'] = 'loading';
  private snapshot!: WorldSnapshot;
  private lastPublishAt = 0;
  private persistListener?: () => void;
  private lastPersistRequestAt = 0;

  constructor(world: SerializedWorld = createSeedWorld()) {
    this.replaceWorld(world, false);
    this.saveState = 'saved';
    this.rebuildSnapshot();
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): WorldSnapshot => this.snapshot;

  setPersistListener(listener: () => void): void {
    this.persistListener = listener;
  }

  getPlayerState(): PlayerState {
    return this.player;
  }

  getSelectedEntity(): WorldEntity | undefined {
    return this.selectedEntityId ? this.entities.get(this.selectedEntityId) : undefined;
  }

  getEntity(id: string): WorldEntity | undefined {
    return this.entities.get(id);
  }

  getBehavior(id: string): BehaviorProgram | undefined {
    return this.behaviors.get(id);
  }

  setSaveState(state: WorldSnapshot['saveState']): void {
    this.saveState = state;
    this.publish(true);
  }

  selectEntity(id?: string): void {
    this.selectedEntityId = id && this.entities.has(id) ? id : undefined;
    if (id) {
      const entity = this.entities.get(id);
      if (entity) this.encounter(entity.learning.concepts);
    }
    this.publish(true);
  }

  setPlayerPose(position: Vec3Data, yaw: number, pitch: number): void {
    const moved =
      Math.abs(this.player.position.x - position.x) > 0.001 ||
      Math.abs(this.player.position.y - position.y) > 0.001 ||
      Math.abs(this.player.position.z - position.z) > 0.001;
    const looked = Math.abs(this.player.yaw - yaw) > 0.0005 || Math.abs(this.player.pitch - pitch) > 0.0005;

    if (!moved && !looked) return;

    this.player.position.x = position.x;
    this.player.position.y = position.y;
    this.player.position.z = position.z;
    this.player.yaw = yaw;
    this.player.pitch = pitch;
    const now = performance.now();
    if (now - this.lastPersistRequestAt > 1500) this.markPersistentDirty();
  }

  setSettings(patch: Partial<WorldSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.markPersistentDirty();
    this.publish(true);
  }

  updateTransform(entityId: string, transform: TransformData, semanticNote = 'Moved directly in the world'): void {
    const entity = this.entities.get(entityId);
    if (!entity || entity.locked) return;
    entity.transform = cloneTransform(transform);
    entity.debug.lastAction = semanticNote;
    entity.debug.updatedAt = Date.now();
    this.markPersistentDirty();
    this.publish(true);
  }

  previewTransform(entityId: string, transform: TransformData): void {
    const entity = this.entities.get(entityId);
    if (!entity || entity.locked) return;
    entity.transform = cloneTransform(transform);
    entity.debug.lastAction = 'Direct manipulation in progress';
    entity.debug.updatedAt = Date.now();
  }

  updateEntityProperty(entityId: string, property: string, value: PropertyValue): void {
    const entity = this.entities.get(entityId);
    if (!entity) return;
    entity.properties[property] = value;
    entity.debug.lastAction = `${property} = ${String(value)}`;
    entity.debug.updatedAt = Date.now();
    this.markPersistentDirty();
    this.publish(true);
  }

  updateBehavior(behaviorId: string, patch: Partial<BehaviorProgram>): void {
    const behavior = this.behaviors.get(behaviorId);
    if (!behavior) return;
    Object.assign(behavior, deepClone(patch));
    this.encounter(behavior.concepts);
    this.markPersistentDirty();
    this.publish(true);
  }

  duplicateEntity(entityId: string): WorldEntity | undefined {
    const original = this.entities.get(entityId);
    if (!original) return undefined;
    const clone = deepClone(original);
    clone.id = createId(original.kind);
    clone.name = this.uniqueName(`${original.name} copy`);
    clone.transform.position.x += 1.5;
    clone.transform.position.z += 0.5;
    clone.relationshipIds = [];
    clone.behaviorIds = [];
    clone.createdByPromptId = undefined;
    clone.debug = { lastAction: `Duplicated from ${original.name}`, updatedAt: Date.now() };
    this.entities.set(clone.id, clone);
    this.lastCreatedEntityId = clone.id;
    this.selectedEntityId = clone.id;
    this.markPersistentDirty();
    this.publish(true);
    return clone;
  }

  deleteEntity(entityId: string): boolean {
    const entity = this.entities.get(entityId);
    if (!entity || entity.locked) return false;
    this.entities.delete(entityId);
    for (const [id, relationship] of this.relationships) {
      if (relationship.subjectId === entityId || relationship.objectId === entityId || relationship.objectIds?.includes(entityId)) {
        this.relationships.delete(id);
      }
    }
    for (const [id, behavior] of this.behaviors) {
      if (behavior.subjectId === entityId || behavior.physical?.nodeIds.includes(entityId)) this.behaviors.delete(id);
    }
    for (const other of this.entities.values()) {
      other.relationshipIds = other.relationshipIds.filter((id) => this.relationships.has(id));
      other.behaviorIds = other.behaviorIds.filter((id) => this.behaviors.has(id));
    }
    if (this.selectedEntityId === entityId) this.selectedEntityId = undefined;
    this.trace({
      id: createId('trace'),
      time: Date.now(),
      kind: 'system',
      message: `Deleted ${entity.name}`,
      detail: 'Connected relationships and owned behaviors were removed with it.',
    });
    this.markPersistentDirty();
    this.publish(true);
    return true;
  }

  applyIntent(intent: ParsedIntent): AppliedIntentResult {
    const promptId = intent.id || createId('prompt');
    const entityIds: string[] = [];
    const behaviorIds: string[] = [];
    const diagnosticsBefore = this.diagnostics.length;

    for (const instruction of intent.instructions) {
      this.applyInstruction(instruction, promptId, entityIds, behaviorIds);
    }

    const prompt: PromptRecord = {
      id: promptId,
      text: intent.raw,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      subjectId: entityIds[0] ?? this.selectedEntityId,
      entityIds,
      behaviorIds,
      interpretation: deepClone(intent.interpretation),
      generatedCode: intent.generatedCode,
      explanation: intent.explanation,
      concepts: [...intent.concepts],
      status: intent.unresolved.length > 0 || intent.instructions.length === 0 ? 'needs-attention' : 'applied',
    };
    this.prompts.set(prompt.id, prompt);

    if (intent.instructions.length === 0) {
      this.diagnose({
        id: createId('diagnostic'),
        severity: 'warning',
        title: 'Intent needs a clearer world action',
        technical: `The deterministic translator produced no validated instructions for: ${intent.raw}`,
        translation: 'I understood some of the words, but not enough to safely change the world.',
        expected: 'An object, action, relationship, or condition supported by the current world vocabulary',
        actual: intent.unresolved.join(', ') || intent.raw,
        fixes: ['Try “Make me a red ball.”', 'Select Rivet and try “Follow me, but flee from the monster within 10 meters.”'],
        concepts: ['intent', 'validation', 'debugging'],
        createdAt: Date.now(),
      });
    }

    this.encounter(intent.concepts);
    this.markPersistentDirty();
    this.publish(true);
    return {
      promptId,
      entityIds,
      behaviorIds,
      diagnostics: this.diagnostics.slice(diagnosticsBefore),
    };
  }

  replayPrompt(promptId: string, parser: (text: string) => ParsedIntent): AppliedIntentResult | undefined {
    const prompt = this.prompts.get(promptId);
    if (!prompt) return undefined;
    return this.applyIntent(parser(prompt.text));
  }

  performApprovedAction(action: Parameters<typeof performAction>[0]): boolean {
    const result = performAction(action, this.runtimeContext(), 0, undefined, true);
    if (result) {
      this.markPersistentDirty();
      this.publish(true);
    }
    return result;
  }

  interactEntity(entityId: string): boolean {
    const entity = this.entities.get(entityId);
    if (!entity) return false;
    let changed = false;
    if (entity.kind === 'lamp') {
      changed = this.performApprovedAction({ action: entity.state.isOn ? 'turnOff' : 'turnOn', subjectRef: entity.id });
    } else if (entity.kind === 'door') {
      changed = this.performApprovedAction({ action: Number(entity.state.openAmount ?? 0) > 0.5 ? 'close' : 'open', subjectRef: entity.id });
    } else if (entity.kind === 'robot') {
      changed = this.performApprovedAction({ action: 'wave', subjectRef: entity.id });
    } else if (entity.kind === 'switch') {
      const isOn = !Boolean(entity.state.isOn);
      entity.state.isOn = isOn;
      const connection = [...this.relationships.values()].find(
        (relationship) => relationship.kind === 'connected-to' && relationship.subjectId === entity.id && relationship.objectId,
      );
      const target = connection?.objectId ? this.entities.get(connection.objectId) : undefined;
      if (target?.kind === 'door') {
        performAction({ action: isOn ? 'open' : 'close', subjectRef: target.id }, this.runtimeContext(), 0, undefined, true);
      } else if (target?.kind === 'lamp') {
        performAction({ action: isOn ? 'turnOn' : 'turnOff', subjectRef: target.id }, this.runtimeContext(), 0, undefined, true);
      }
      changed = true;
      this.markPersistentDirty();
      this.publish(true);
    }
    return changed;
  }

  tick(delta: number, now: number): void {
    const context = this.runtimeContext(now);
    tickPhysicalComputation({
      entities: this.entities,
      relationships: this.relationships,
      playerPosition: this.player.position,
      now,
      trace: this.trace,
    });
    tickBehaviors(context, delta);
    const collisions = tickEntityPhysics(context, delta);
    if (collisions.length) dispatchCollisionBehaviors(collisions, context);

    if (now - this.lastPublishAt > 120) this.publish();
  }

  reset(): void {
    this.replaceWorld(createSeedWorld());
    this.selectedEntityId = undefined;
    this.diagnostics = [];
    this.traces = [];
    this.markPersistentDirty();
    this.publish(true);
  }

  hydrate(world: SerializedWorld): void {
    this.replaceWorld(world);
    this.saveState = 'saved';
    this.publish(true);
  }

  serialize(): SerializedWorld {
    return deepClone({
      schemaVersion: 1 as const,
      savedAt: Date.now(),
      entities: [...this.entities.values()],
      relationships: [...this.relationships.values()],
      behaviors: [...this.behaviors.values()],
      prompts: [...this.prompts.values()],
      player: this.player,
      learning: this.learning,
      settings: this.settings,
    });
  }

  private replaceWorld(world: SerializedWorld, requestPersistence = false): void {
    this.entities.clear();
    this.relationships.clear();
    this.behaviors.clear();
    this.prompts.clear();
    for (const entity of deepClone(world.entities)) this.entities.set(entity.id, entity);
    for (const relationship of deepClone(world.relationships)) this.relationships.set(relationship.id, relationship);
    for (const behavior of deepClone(world.behaviors)) this.behaviors.set(behavior.id, behavior);
    for (const prompt of deepClone(world.prompts)) this.prompts.set(prompt.id, prompt);
    this.player = deepClone(world.player);
    this.learning = deepClone(world.learning);
    this.settings = deepClone(world.settings);
    if (requestPersistence) this.markPersistentDirty();
  }

  private applyInstruction(
    instruction: WorldInstruction,
    promptId: string,
    entityIds: string[],
    behaviorIds: string[],
  ): void {
    switch (instruction.type) {
      case 'create-entity': {
        const count = Math.max(1, Math.min(24, instruction.count ?? 1));
        for (let index = 0; index < count; index += 1) {
          const definition = ENTITY_CATALOG[instruction.kind];
          const base = instruction.position ?? this.creationPoint();
          const entity = createEntity(instruction.kind, {
            name: this.uniqueName(instruction.name ?? definition.label),
            color: instruction.color ? COLOR_WORDS[instruction.color] ?? instruction.color : undefined,
            position: {
              x: base.x + (index % 4) * 1.5,
              y: definition.size.y / 2,
              z: base.z + Math.floor(index / 4) * 1.5,
            },
            createdByPromptId: promptId,
          });
          this.entities.set(entity.id, entity);
          entityIds.push(entity.id);
          this.lastCreatedEntityId = entity.id;
          this.selectedEntityId = entity.id;
        }
        break;
      }
      case 'perform-action': {
        const action = { ...instruction.action, subjectRef: this.normalizeRef(instruction.action.subjectRef) };
        if (performAction(action, this.runtimeContext(), 0, undefined, true)) {
          const subject = this.resolveEntity(action.subjectRef);
          if (subject && !entityIds.includes(subject.id)) entityIds.push(subject.id);
        }
        break;
      }
      case 'add-behavior': {
        const subject = this.resolveEntity(instruction.subjectRef);
        if (!subject) {
          this.referenceDiagnostic(instruction.subjectRef);
          break;
        }
        const program: BehaviorProgram = {
          ...deepClone(instruction.behavior),
          id: createId('behavior'),
          subjectId: subject.id,
          sourcePromptId: promptId,
          runtimeState: {},
          whenTrue: instruction.behavior.whenTrue.map((action) => ({
            ...action,
            subjectRef: action.subjectRef === 'selected' || action.subjectRef === 'it' ? subject.id : action.subjectRef,
          })),
          whenFalse: instruction.behavior.whenFalse.map((action) => ({
            ...action,
            subjectRef: action.subjectRef === 'selected' || action.subjectRef === 'it' ? subject.id : action.subjectRef,
          })),
        };
        if (program.condition?.type === 'distance') {
          program.condition.subjectRef = this.normalizeRef(program.condition.subjectRef);
          program.condition.targetRef = this.normalizeRef(program.condition.targetRef);
        } else if (program.condition?.type === 'property') {
          program.condition.subjectRef = this.normalizeRef(program.condition.subjectRef);
        }
        this.behaviors.set(program.id, program);
        subject.behaviorIds.push(program.id);
        behaviorIds.push(program.id);
        if (!entityIds.includes(subject.id)) entityIds.push(subject.id);
        break;
      }
      case 'set-property': {
        const subject = this.resolveEntity(instruction.subjectRef);
        if (!subject) this.referenceDiagnostic(instruction.subjectRef);
        else {
          subject.properties[instruction.property] = instruction.value;
          if (!entityIds.includes(subject.id)) entityIds.push(subject.id);
        }
        break;
      }
      case 'add-relationship': {
        const subject = this.resolveEntity(instruction.subjectRef);
        const object = this.resolveEntity(instruction.objectRef);
        if (!subject || !object) {
          this.referenceDiagnostic(!subject ? instruction.subjectRef : instruction.objectRef);
          break;
        }
        const relationship: WorldRelationship = {
          id: createId('relationship'),
          kind: instruction.kind,
          subjectId: subject.id,
          objectId: object.id,
          note: `${subject.name} is ${instruction.kind.replaceAll('-', ' ')} ${object.name}.`,
          maintained: instruction.kind === 'attached-to' || instruction.kind === 'following',
        };
        this.relationships.set(relationship.id, relationship);
        subject.relationshipIds.push(relationship.id);
        object.relationshipIds.push(relationship.id);
        this.resolvePlacement(relationship, subject, object);
        entityIds.push(...[subject.id, object.id].filter((id) => !entityIds.includes(id)));
        break;
      }
      case 'duplicate': {
        const subject = this.resolveEntity(instruction.subjectRef);
        if (!subject) this.referenceDiagnostic(instruction.subjectRef);
        else {
          for (let index = 0; index < instruction.count; index += 1) {
            const clone = this.duplicateEntity(subject.id);
            if (clone) entityIds.push(clone.id);
          }
        }
        break;
      }
      case 'group': {
        const members = instruction.subjectRefs.flatMap((ref) => this.resolveEntities(ref));
        const group = createEntity('group', {
          name: this.uniqueName(instruction.name),
          position: vec3(),
          properties: { members: members.map((member) => member.id) },
          createdByPromptId: promptId,
        });
        this.entities.set(group.id, group);
        entityIds.push(group.id);
        for (const member of members) {
          const relationship: WorldRelationship = {
            id: createId('relationship'),
            kind: 'part-of',
            subjectId: member.id,
            objectId: group.id,
            note: `${member.name} is part of ${group.name}.`,
            maintained: true,
          };
          this.relationships.set(relationship.id, relationship);
          member.relationshipIds.push(relationship.id);
          group.relationshipIds.push(relationship.id);
        }
        break;
      }
      case 'create-signal-circuit':
        this.createSignalCircuit(instruction, promptId, entityIds, behaviorIds);
        break;
    }
  }

  private createSignalCircuit(
    instruction: Extract<WorldInstruction, { type: 'create-signal-circuit' }>,
    promptId: string,
    entityIds: string[],
    behaviorIds: string[],
  ): void {
    const receiver = this.resolveEntity(instruction.receiverRef);
    if (!receiver) {
      this.referenceDiagnostic(instruction.receiverRef);
      return;
    }
    if (!receiver.capabilities.includes('turnOn')) {
      this.diagnose({
        id: createId('diagnostic'),
        severity: 'error',
        title: `${receiver.name} cannot receive a light signal`,
        technical: `${receiver.kind} does not expose turnOn()/turnOff().`,
        translation: `The selected ${receiver.kind} is not something this first signal circuit knows how to switch on and off.`,
        entityId: receiver.id,
        expected: 'A receiver with turnOn and turnOff capabilities, such as a lamp',
        actual: receiver.capabilities.join(', '),
        fixes: ['Select a lamp and try the prompt again.', 'Create a lamp: “Make me a lamp.”'],
        concepts: ['capability', 'type', 'validation'],
        createdAt: Date.now(),
      });
      return;
    }

    const sensorPosition = instruction.sensorPosition ?? {
      x: this.player.position.x,
      y: ENTITY_CATALOG['signal-sensor'].size.y / 2,
      z: this.player.position.z - 0.8,
    };
    const sensor = createEntity('signal-sensor', {
      name: this.uniqueName('Area sensor'),
      position: { ...sensorPosition, y: ENTITY_CATALOG['signal-sensor'].size.y / 2 },
      createdByPromptId: promptId,
      properties: { radius: instruction.radius, senses: 'player' },
    });
    const logic = createEntity('logic-node', {
      name: this.uniqueName(instruction.operator === 'NOT' ? 'NOT condition' : 'Presence condition'),
      position: {
        x: (sensor.transform.position.x + receiver.transform.position.x) / 2,
        y: ENTITY_CATALOG['logic-node'].size.y / 2,
        z: (sensor.transform.position.z + receiver.transform.position.z) / 2,
      },
      createdByPromptId: promptId,
      properties: { operator: instruction.operator, inputCount: 1 },
    });
    receiver.state.signal = false;
    this.entities.set(sensor.id, sensor);
    this.entities.set(logic.id, logic);

    const firstLink: WorldRelationship = {
      id: createId('signal'),
      kind: 'signal-link',
      subjectId: sensor.id,
      objectId: logic.id,
      fromPort: 'output',
      toPort: 'inputA',
      note: `${sensor.name} sends its live boolean to ${logic.name}.`,
      maintained: true,
      signalValue: false,
      previousSignalValue: false,
      lastSignalChangeAt: 0,
    };
    const secondLink: WorldRelationship = {
      id: createId('signal'),
      kind: 'signal-link',
      subjectId: logic.id,
      objectId: receiver.id,
      fromPort: 'output',
      toPort: 'signal',
      note: `${logic.name} drives ${receiver.name}.`,
      maintained: true,
      signalValue: false,
      previousSignalValue: false,
      lastSignalChangeAt: 0,
    };
    this.relationships.set(firstLink.id, firstLink);
    this.relationships.set(secondLink.id, secondLink);
    sensor.relationshipIds.push(firstLink.id);
    logic.relationshipIds.push(firstLink.id, secondLink.id);
    receiver.relationshipIds.push(secondLink.id);

    const behavior: BehaviorProgram = {
      id: createId('behavior'),
      name: `${receiver.name} presence circuit`,
      subjectId: receiver.id,
      trigger: 'tick',
      condition: {
        type: 'distance',
        subjectRef: sensor.id,
        targetRef: 'player',
        operator: '<',
        value: instruction.radius,
      },
      whenTrue: [
        { action: instruction.turnOnWhenActive ? 'turnOn' : 'turnOff', subjectRef: receiver.id },
      ],
      whenFalse: [
        { action: instruction.turnOnWhenActive ? 'turnOff' : 'turnOn', subjectRef: receiver.id },
      ],
      enabled: true,
      sourcePromptId: promptId,
      generatedCode: `if (areaSensor.contains(player, ${instruction.radius})) {\n  ${this.codeName(receiver.name)}.${instruction.turnOnWhenActive ? 'turnOn' : 'turnOff'}();\n} else {\n  ${this.codeName(receiver.name)}.${instruction.turnOnWhenActive ? 'turnOff' : 'turnOn'}();\n}`,
      plainLanguage: `${instruction.turnOnWhenActive ? 'Turn on' : 'Turn off'} ${receiver.name} while the player is within ${instruction.radius} meters of the sensor.`,
      concepts: ['event', 'if', 'boolean', 'signal', 'binary', 'logic gate'],
      runtimeState: {},
      physical: {
        nodeIds: [sensor.id, logic.id, receiver.id],
        linkIds: [firstLink.id, secondLink.id],
        executionMode: 'signal-graph',
        summary: `${sensor.name.toUpperCase()} → ${instruction.operator} → ${receiver.name.toUpperCase()}`,
      },
    };
    this.behaviors.set(behavior.id, behavior);
    receiver.behaviorIds.push(behavior.id);
    entityIds.push(sensor.id, logic.id, receiver.id);
    behaviorIds.push(behavior.id);
    this.lastCreatedEntityId = logic.id;
    this.selectedEntityId = logic.id;
  }

  private resolvePlacement(relationship: WorldRelationship, subject: WorldEntity, object: WorldEntity): void {
    const subjectHeight = entityHalfHeight(subject);
    const objectHeight = entityHalfHeight(object);
    if (relationship.kind === 'on-top-of') {
      subject.transform.position.x = object.transform.position.x;
      subject.transform.position.z = object.transform.position.z;
      subject.transform.position.y = object.transform.position.y + objectHeight + subjectHeight;
    } else if (relationship.kind === 'beside') {
      subject.transform.position.x = object.transform.position.x + ENTITY_CATALOG[object.kind].size.x / 2 + ENTITY_CATALOG[subject.kind].size.x / 2 + 0.35;
      subject.transform.position.z = object.transform.position.z;
    } else if (relationship.kind === 'underneath') {
      subject.transform.position.x = object.transform.position.x;
      subject.transform.position.z = object.transform.position.z;
      subject.transform.position.y = Math.max(subjectHeight, object.transform.position.y - objectHeight - subjectHeight);
    } else if (relationship.kind === 'facing') {
      const dx = object.transform.position.x - subject.transform.position.x;
      const dz = object.transform.position.z - subject.transform.position.z;
      subject.transform.rotation.y = Math.atan2(dx, dz);
    } else if (relationship.kind === 'centered-on' || relationship.kind === 'aligned-with') {
      subject.transform.position.x = object.transform.position.x;
      subject.transform.position.z = object.transform.position.z;
    }
  }

  private resolveEntity(ref: string): WorldEntity | undefined {
    const normalized = this.normalizeRef(ref);
    const direct = this.entities.get(normalized);
    if (direct) return direct;
    const lower = normalized.toLowerCase();
    return [...this.entities.values()].find(
      (entity) =>
        entity.name.toLowerCase() === lower ||
        entity.kind === lower ||
        entity.tags.some((tag) => tag.toLowerCase() === lower),
    );
  }

  private resolveEntities(ref: string): WorldEntity[] {
    const normalized = this.normalizeRef(ref);
    const direct = this.entities.get(normalized);
    if (direct) return [direct];
    const lower = normalized.toLowerCase().replace(/s$/, '');
    const matches = [...this.entities.values()].filter(
      (entity) =>
        entity.kind === lower ||
        entity.name.toLowerCase() === normalized.toLowerCase() ||
        entity.tags.some((tag) => tag.toLowerCase() === normalized.toLowerCase()),
    );
    return matches.length ? matches : [];
  }

  private normalizeRef(ref: string): string {
    if (['selected', 'this', 'it', 'this object'].includes(ref.toLowerCase())) {
      return this.selectedEntityId ?? this.lastCreatedEntityId ?? ref;
    }
    return ref;
  }

  private creationPoint(): Vec3Data {
    return {
      x: this.player.position.x + Math.sin(this.player.yaw) * 3,
      y: 0,
      z: this.player.position.z + Math.cos(this.player.yaw) * 3,
    };
  }

  private uniqueName(base: string): string {
    const names = new Set([...this.entities.values()].map((entity) => entity.name.toLowerCase()));
    if (!names.has(base.toLowerCase())) return base;
    let index = 2;
    while (names.has(`${base} ${index}`.toLowerCase())) index += 1;
    return `${base} ${index}`;
  }

  private codeName(name: string): string {
    const parts = name.replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/);
    return parts
      .map((part, index) => (index === 0 ? part.toLowerCase() : `${part[0]?.toUpperCase() ?? ''}${part.slice(1).toLowerCase()}`))
      .join('');
  }

  private referenceDiagnostic(ref: string): void {
    this.diagnose({
      id: createId('diagnostic'),
      severity: 'error',
      title: `${ref} is undefined`,
      technical: `The structured instruction could not resolve the world reference “${ref}”.`,
      translation: `You referred to “${ref}”, but there is no matching selected object, name, type, or tag in the world.`,
      expected: `A world entity matching ${ref}`,
      actual: 'No matching entity',
      fixes: ['Select the intended object, then use “this” or “it”.', `Create the missing object first.`],
      concepts: ['reference', 'undefined', 'debugging'],
      createdAt: Date.now(),
    });
  }

  private runtimeContext(now = Date.now()) {
    return {
      entities: this.entities,
      behaviors: this.behaviors,
      playerPosition: this.player.position,
      now,
      trace: this.trace,
      diagnose: this.diagnose,
    };
  }

  private trace = (trace: RuntimeTrace): void => {
    this.traces.unshift(trace);
    if (this.traces.length > 80) this.traces.length = 80;
  };

  private diagnose = (diagnostic: Diagnostic): void => {
    const duplicate = this.diagnostics.find(
      (item) => item.title === diagnostic.title && item.behaviorId === diagnostic.behaviorId && diagnostic.createdAt - item.createdAt < 2500,
    );
    if (duplicate) return;
    this.diagnostics.unshift(diagnostic);
    if (this.diagnostics.length > 30) this.diagnostics.length = 30;
  };

  private encounter(concepts: string[]): void {
    this.learning.encountered = [...new Set([...this.learning.encountered, ...concepts])];
  }

  private markPersistentDirty(): void {
    this.lastPersistRequestAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.saveState = 'saving';
    this.persistListener?.();
  }

  private publish(force = false): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - this.lastPublishAt < 100) return;
    this.lastPublishAt = now;
    this.revision += 1;
    this.rebuildSnapshot();
    for (const listener of this.listeners) listener();
  }

  private rebuildSnapshot(): void {
    const serialized = this.serialize();
    this.snapshot = {
      ...serialized,
      revision: this.revision,
      selectedEntityId: this.selectedEntityId,
      diagnostics: deepClone(this.diagnostics),
      traces: deepClone(this.traces),
      saveState: this.saveState,
    };
  }
}

export const worldStore = new WorldStore();
