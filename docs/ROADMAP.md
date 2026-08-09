# Current limits and roadmap

## Honest limits of Field Build 01

- Natural-language support is deterministic and intentionally finite. It demonstrates a provider-independent translation layer but does not understand arbitrary prose.
- The safe code compiler supports a reversible JavaScript-shaped subset, not arbitrary JavaScript/TypeScript modules.
- Physical computation can execute sensors, signal links, common boolean gates, and memory semantics; the direct construction UI currently creates the sensor → `BUFFER`/`NOT` → lamp slice.
- “Inside the machine” is a seven-level inspectable representation chamber. Logic graph data is spatially addressable, but it is not yet a separately traversable 3D interior.
- Physics is lightweight deterministic world logic rather than a full rigid-body engine.
- Direct transform manipulation persists real transforms, but manually moving an object does not yet infer or rewrite every semantic placement relationship.
- Procedural assets use original generated CanvasTextures and PBR parameters. A production GLTF/texture pipeline, authored UVs, baked AO, and broad LOD catalog are not yet present.
- Persistence is local IndexedDB/JSON. There are no accounts, cloud sync, multiplayer, or conflict resolution.
- The knowledge graph contains a useful first concept network, not the whole JavaScript/TypeScript/Three.js language surface.
- Visual logic is inspectable and partially editable; arbitrary node reconnection is future work.
- The world has performance diagnostics and reuse, but very large cities/simulations have not been load-tested.

## Next high-value vertical slices

### 1. Reversible behavior AST

Replace regex-level code parsing with an AST-backed supported subset. Preserve original formatting/comments where possible, map AST nodes to behavior IR, highlight unsupported authority, and maintain source locations for diagnostics and hover explanations.

Success means changing code, visual connections, or intent updates the same behavior without losing unrelated supported structure.

### 2. In-world computation construction

Let players place sensors, gates, memory, timers, counters, comparators, and receivers; drag ports together; reroute links; and inspect typed signal compatibility. Add touch-friendly linking and unlinking.

Success means the current circuit can be built without a prompt and then fully inspected as intent/code/binary.

### 3. Traversable machine interiors

Instantiate an on-demand spatial interior from the existing behavior/physical graph. Stream only the selected graph/depth, preserve entity IDs, and allow walking between nodes. Returning outside must not duplicate computation.

### 4. Rich value signals

Add typed number/vector/event/collection links, registers, timers, counters, comparators, routers, and state machines. Boolean remains the base case; higher-level semantic nodes retain lower-level explanations.

### 5. Better spatial semantics

Add constraints for on-top-of, inside, facing, aligned-with, attached-to, and between. Direct manipulation should optionally maintain or intentionally break a constraint, with the semantic change visible to code and intent.

### 6. AI translation adapter

Define a strict JSON-schema/provider interface, capability-aware world context, validation/repair pass, deterministic fallback, privacy controls, and prompt provenance. The model must propose structured intent rather than inject code or mutate the renderer.

### 7. Production physics and content pipeline

Add a scoped rigid-body adapter, collision layers, stable serialization, GLTF assets with authored LODs, texture provenance, normal/roughness/AO maps, decals, and consistent texel density. Retain procedural fallbacks.

### 8. Cloud and collaboration

Add account-scoped save adapters, versioned migrations, snapshots, undo/history, shareable worlds, and eventual multiplayer/network authority without changing the core semantic schema.

## Performance gates for expansion

Before scaling to towns or civilizations:

- benchmark 1k/10k semantic entities without rendering every entity;
- add spatial indexing for queries and sensor sampling;
- schedule behaviors by relevance/frequency;
- pool transient visuals and traces;
- introduce computation-graph LOD and inspection streaming;
- split/lazy-load large UI and advanced content modules;
- add repeatable mobile hardware budgets for memory, draw calls, triangles, and frame time.
