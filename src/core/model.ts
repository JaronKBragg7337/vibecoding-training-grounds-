export type EntityKind =
  | 'robot'
  | 'ball'
  | 'cube'
  | 'lamp'
  | 'door'
  | 'monster'
  | 'table'
  | 'tree'
  | 'target-dummy'
  | 'switch'
  | 'pressure-plate'
  | 'signal-sensor'
  | 'logic-node'
  | 'memory-node'
  | 'vehicle'
  | 'house'
  | 'farm'
  | 'resident'
  | 'group';

export type RelationshipKind =
  | 'on-top-of'
  | 'beside'
  | 'underneath'
  | 'attached-to'
  | 'inside'
  | 'facing'
  | 'centered-on'
  | 'aligned-with'
  | 'following'
  | 'orbiting'
  | 'connected-to'
  | 'part-of'
  | 'nearest-to'
  | 'between'
  | 'signal-link';

export interface Vec3Data {
  x: number;
  y: number;
  z: number;
}

export interface TransformData {
  position: Vec3Data;
  rotation: Vec3Data;
  scale: Vec3Data;
}

export type PropertyValue = string | number | boolean | string[] | Vec3Data | null;

export interface LearningMetadata {
  concepts: string[];
  examples: string[];
}

export interface DebugMetadata {
  lastAction?: string;
  lastError?: string;
  updatedAt?: number;
}

export interface WorldEntity {
  id: string;
  name: string;
  kind: EntityKind;
  tags: string[];
  transform: TransformData;
  properties: Record<string, PropertyValue>;
  state: Record<string, PropertyValue>;
  capabilities: string[];
  relationshipIds: string[];
  behaviorIds: string[];
  description: string;
  learning: LearningMetadata;
  debug: DebugMetadata;
  createdByPromptId?: string;
  locked?: boolean;
}

export interface WorldRelationship {
  id: string;
  kind: RelationshipKind;
  subjectId: string;
  objectId?: string;
  objectIds?: string[];
  offset?: Vec3Data;
  note: string;
  maintained: boolean;
  fromPort?: string;
  toPort?: string;
  signalValue?: boolean | number;
  previousSignalValue?: boolean | number;
  lastSignalChangeAt?: number;
}

export type ComparisonOperator = '<' | '<=' | '>' | '>=' | '===' | '!==';

export interface DistanceCondition {
  type: 'distance';
  subjectRef: string;
  targetRef: string;
  operator: ComparisonOperator;
  value: number;
}

export interface PropertyCondition {
  type: 'property';
  subjectRef: string;
  property: string;
  operator: ComparisonOperator;
  value: number | string | boolean;
}

export type BehaviorCondition = DistanceCondition | PropertyCondition;

export type WorldActionName =
  | 'follow'
  | 'flee'
  | 'moveForward'
  | 'moveBy'
  | 'bounce'
  | 'grow'
  | 'shrink'
  | 'spin'
  | 'wave'
  | 'turnOn'
  | 'turnOff'
  | 'open'
  | 'close'
  | 'regrow'
  | 'idle'
  | 'orbit';

export interface BehaviorAction {
  action: WorldActionName;
  subjectRef: string;
  targetRef?: string;
  amount?: number;
  axis?: 'x' | 'y' | 'z';
}

export type BehaviorTrigger = 'tick' | 'collision' | 'interact' | 'hear' | 'proximity';

export interface PhysicalComputationRepresentation {
  nodeIds: string[];
  linkIds: string[];
  executionMode: 'signal-graph';
  summary: string;
}

export interface BehaviorProgram {
  id: string;
  name: string;
  subjectId: string;
  trigger: BehaviorTrigger;
  condition?: BehaviorCondition;
  whenTrue: BehaviorAction[];
  whenFalse: BehaviorAction[];
  enabled: boolean;
  sourcePromptId?: string;
  generatedCode: string;
  plainLanguage: string;
  concepts: string[];
  runtimeState: Record<string, PropertyValue>;
  physical?: PhysicalComputationRepresentation;
}

export interface PromptRecord {
  id: string;
  text: string;
  createdAt: number;
  updatedAt: number;
  subjectId?: string;
  entityIds: string[];
  behaviorIds: string[];
  interpretation: InterpretationItem[];
  generatedCode: string;
  explanation: string;
  concepts: string[];
  status: 'applied' | 'needs-attention' | 'draft';
}

export interface InterpretationItem {
  label: string;
  value: string;
}

export interface Diagnostic {
  id: string;
  severity: 'info' | 'warning' | 'error';
  title: string;
  technical: string;
  translation: string;
  entityId?: string;
  behaviorId?: string;
  expected?: string;
  actual?: string;
  fixes: string[];
  concepts: string[];
  createdAt: number;
}

export interface RuntimeTrace {
  id: string;
  time: number;
  entityId?: string;
  behaviorId?: string;
  kind: 'action' | 'condition' | 'event' | 'save' | 'system';
  message: string;
  detail?: string;
}

export interface PlayerState {
  position: Vec3Data;
  yaw: number;
  pitch: number;
}

export interface LearningProgress {
  encountered: string[];
  demonstrated: string[];
}

export interface WorldSettings {
  snapEnabled: boolean;
  snapSize: number;
  quality: 'auto' | 'low' | 'high';
  showDiagnostics: boolean;
}

export interface SerializedWorld {
  schemaVersion: 1;
  savedAt: number;
  entities: WorldEntity[];
  relationships: WorldRelationship[];
  behaviors: BehaviorProgram[];
  prompts: PromptRecord[];
  player: PlayerState;
  learning: LearningProgress;
  settings: WorldSettings;
}

export interface WorldSnapshot extends SerializedWorld {
  revision: number;
  selectedEntityId?: string;
  diagnostics: Diagnostic[];
  traces: RuntimeTrace[];
  saveState: 'loading' | 'saved' | 'saving' | 'error';
}

export interface CreateEntityInstruction {
  type: 'create-entity';
  kind: EntityKind;
  name?: string;
  color?: string;
  count?: number;
  position?: Vec3Data;
}

export interface AddBehaviorInstruction {
  type: 'add-behavior';
  subjectRef: string;
  behavior: Omit<BehaviorProgram, 'id' | 'subjectId' | 'sourcePromptId' | 'runtimeState'>;
}

export interface PerformActionInstruction {
  type: 'perform-action';
  action: BehaviorAction;
}

export interface SetPropertyInstruction {
  type: 'set-property';
  subjectRef: string;
  property: string;
  value: PropertyValue;
}

export interface AddRelationshipInstruction {
  type: 'add-relationship';
  kind: RelationshipKind;
  subjectRef: string;
  objectRef: string;
}

export interface DuplicateInstruction {
  type: 'duplicate';
  subjectRef: string;
  count: number;
}

export interface GroupInstruction {
  type: 'group';
  subjectRefs: string[];
  name: string;
}

export interface CreateSignalCircuitInstruction {
  type: 'create-signal-circuit';
  receiverRef: string;
  sensorPosition?: Vec3Data;
  operator: 'BUFFER' | 'NOT';
  radius: number;
  turnOnWhenActive: boolean;
}

export type WorldInstruction =
  | CreateEntityInstruction
  | AddBehaviorInstruction
  | PerformActionInstruction
  | SetPropertyInstruction
  | AddRelationshipInstruction
  | DuplicateInstruction
  | GroupInstruction
  | CreateSignalCircuitInstruction;

export interface ParsedIntent {
  id: string;
  raw: string;
  normalized: string;
  instructions: WorldInstruction[];
  interpretation: InterpretationItem[];
  generatedCode: string;
  explanation: string;
  concepts: string[];
  confidence: number;
  unresolved: string[];
}

export const vec3 = (x = 0, y = 0, z = 0): Vec3Data => ({ x, y, z });

export const identityTransform = (position = vec3()): TransformData => ({
  position,
  rotation: vec3(),
  scale: vec3(1, 1, 1),
});

export const cloneTransform = (transform: TransformData): TransformData => ({
  position: { ...transform.position },
  rotation: { ...transform.rotation },
  scale: { ...transform.scale },
});

export const distanceBetween = (a: Vec3Data, b: Vec3Data): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
