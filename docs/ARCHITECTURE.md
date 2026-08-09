# Architecture

## Design objective

Every supported representation should answer the same question about the same living world state:

```text
Natural language ↔ structured intent ↔ JavaScript-shaped code ↔ visual logic
                                      ↕
                               world behavior
                                      ↕
                             physical computation
                                      ↕
                              binary / stored state
```

The project therefore separates semantic state from rendering while keeping explicit links between them.

## Layers

### 1. Serializable world model

`src/core/model.ts` defines plain-data structures:

- `WorldEntity`: identity, kind, tags, transform, properties, capabilities, relationships, state, behavior IDs, descriptions, learning metadata, and debug metadata.
- `WorldRelationship`: semantic relationships and optional live signal ports/state.
- `BehaviorProgram`: trigger, condition, true/false action branches, generated code, explanation, concepts, runtime state, and optional physical representation.
- `ParsedIntent` / `WorldInstruction`: provider-independent structured intent and validated mutations.
- `SerializedWorld`: the persistence boundary.

No Three.js class crosses this boundary. Vectors and transforms are serialized as `{ x, y, z }` data.

### 2. Authoritative store

`WorldStore` owns maps for entities, relationships, behaviors, and prompts plus player/settings/learning/debug state. It provides scoped mutation methods and publishes immutable snapshots to React subscribers.

The store is also the convergence point:

| Representation | Reads from | Writes through |
| --- | --- | --- |
| Prompt | selected entity + parser context | `applyIntent()` |
| Code | behavior/entity IR | safe compiler → intent/behavior update |
| Visual logic | behavior + live relationships | behavior/property update |
| Direct 3D manipulation | entity transform | `updateTransform()` |
| Physical computation | entity/link state | computation tick |
| Debug view | diagnostics + traces | runtime/store diagnostic hooks |
| Persistence | serialized store | hydrate/replace world |

### 3. Translation adapters

`intentParser.ts` is a deterministic fallback adapter. It recognizes a deliberately coherent subset and produces inspectable instructions, interpretation labels, generated code, concepts, confidence, and unresolved items.

An external model can later implement the same translator interface:

```text
player text → provider adapter → ParsedIntent → validation → WorldStore
```

Provider output must still pass schema and capability validation. No model should mutate Three.js or application internals directly.

`safeCodeCompiler.ts` performs the reverse route for supported JavaScript-shaped code. It recognizes entity method calls, property mutations, branches, distance checks, and physical sensor checks. It rejects browser/network/storage/dynamic-evaluation authority.

This is a reversible compiler subset, not a fake programming language and not a general JavaScript sandbox.

### 4. Semantic runtimes

`behaviorRuntime.ts` executes approved capabilities such as follow, flee, move, bounce, grow, shrink, turn on/off, open/close, wave, orbit, and spin. Conditions use authoritative world data and produce runtime traces or contextual diagnostics.

`computationRuntime.ts` evaluates physical computation independently from its meshes:

1. Sensors sample the player/entity model.
2. Signal links copy actual boolean/number state.
3. Logic nodes evaluate `BUFFER`, `NOT`, `AND`, `OR`, or `XOR`.
4. Memory nodes retain their input when enabled.
5. Receivers map the resulting signal to real entity state.
6. State transitions generate trace records.

Multiple propagation passes allow a short graph to settle within one world tick. The browser does not create one mesh for every unobserved boolean.

### 5. Representations

`representations.ts` is projection code. It creates:

- readable JavaScript-shaped source;
- plain-language explanations;
- visual nodes/edges whose values come from live state;
- the seven-level abstraction ladder used by “Inside.”

The current ladder is:

1. Experience
2. Structured intent
3. Code
4. Operations/math
5. Physical computation
6. Signals/binary
7. Stored world state

High-level semantic nodes may expose lower-level explanations without materializing millions of simulated switches. This is the central performance bridge for future matrix, neuron, layer, state-machine, and simulation nodes.

### 6. Three.js projection

`ThreeWorld` owns the renderer, scene, camera, render loop, selection raycaster, `TransformControls`, and model-to-visual synchronization.

- `environment.ts` builds the starting place and reused/instanced environmental detail.
- `entityVisuals.ts` builds entity-specific primary, secondary, and tertiary forms.
- `materials.ts` creates cached procedural PBR materials and detail textures.
- `SignalLinkVisuals.ts` builds connection tubes and pulses. It reads `WorldRelationship.signalValue`; it does not compute a parallel signal.

Runtime entities can exist without visuals. Visuals are created lazily for registered world entities and disposed when entities disappear.

### 7. Unified input

`InputController` normalizes keyboard, mouse, pen, and touch into movement/look/select/interact state.

Touch pointers receive one role for their lifetime:

- left 46% → movement session and floating joystick;
- right side → look session;
- manipulation mode → `TransformControls`, while world input is suppressed.

The joystick is React UI driven by the same movement vector consumed by `ThreeWorld.updatePlayer()`. It is `opacity: 0` until a left touch begins and fades after release.

### 8. Persistence

`persistence.ts` defines `WorldPersistenceAdapter`. The default browser implementation stores validated `SerializedWorld` records in IndexedDB. `MemoryWorldPersistence` makes deterministic tests possible. JSON export/import uses the same validation boundary.

Persisted data includes objects, transforms, prompts, relationships, behaviors/code, physical graph metadata, properties, player pose, settings, and learning progress. Runtime-only Three.js resources are reconstructed.

The interface is ready for a future authenticated/cloud adapter without changing world logic.

## Runtime sequence

Each rendered frame:

1. Consume normalized look and movement.
2. Update the authoritative player pose.
3. Tick physical computation.
4. Tick behaviors and lightweight physics/events.
5. Publish a throttled snapshot to UI subscribers.
6. Synchronize entity visuals, links, selection, and distance diagnostics.
7. Render the scene and report performance.

Persistent changes schedule a debounced autosave. Player pose is marked dirty only when it actually changes and at a limited cadence.

## Performance strategy

- Shared geometries, materials, and procedural textures.
- Instanced environmental grass/rock details.
- One semantic computation graph regardless of whether its lower layers are visible.
- Lazy entity and signal visualization.
- Frustum culling through Three.js defaults.
- Adaptive device pixel ratio and selectable quality.
- Capped frame delta after tab suspension.
- Bounded traces/diagnostics.

Future large systems should add semantic-node LOD before adding low-level meshes. A city simulation should execute resource/job rules as data and only materialize the inspected portion of its computation.

## Extension seams

- Add entity types in `entityCatalog.ts`, then a visual builder in `entityVisuals.ts`.
- Add approved actions/conditions to the model and `behaviorRuntime.ts`, then add reversible projections/compiler support.
- Add physical primitives to `computationRuntime.ts`; keep their visualization optional.
- Add an AI provider behind the parsed-intent boundary, never behind direct world authority.
- Add a cloud persistence adapter behind `WorldPersistenceAdapter`.
- Instantiate a traversable machine interior from `VisualLogicGraph`/physical graph data without moving computation authority into that scene.
