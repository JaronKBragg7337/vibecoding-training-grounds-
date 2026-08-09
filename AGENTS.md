# AGENTS.md — project handoff

This repository is the source of truth for Vibecoding Training Grounds. Read this file and `docs/ARCHITECTURE.md` before changing runtime architecture.

## Product invariant

This is a programmable world, not a collection of disconnected teaching screens. Natural language, structured intent, code, visual logic, physical computation, binary, direct transforms, debugging, and persistence must refer to the same entities and behaviors whenever the supported subset permits it.

Do not replace the shared model with renderer-only state, and do not add a feature that maintains a parallel hidden truth.

## Non-negotiable technical invariants

1. `src/core` stays renderer-independent. Deterministic core tests must run in a Node test environment without WebGL or the DOM.
2. `WorldStore` owns authoritative entities, relationships, behaviors, prompts, player state, settings, learning progress, diagnostics, and traces.
3. Three.js visuals are projections of the model. Direct manipulation commits transforms back through `WorldStore.updateTransform()`.
4. Physical computation is semantic first. `computationRuntime.ts` updates real entity/link state; `SignalLinkVisuals.ts` only visualizes it.
5. Player code is never executed with application/browser authority. Expand the reversible compiler rather than introducing `eval()`, `new Function()`, unsandboxed workers, or generated code injection.
6. Save data contains semantic world state, not Three.js meshes/materials/geometries.
7. Desktop and mobile are adapters over the same movement/look/selection/manipulation systems.
8. Runtime failures should become contextual `Diagnostic` records when practical. Do not silently auto-repair every error.
9. Generated and procedural visuals should explain construction through silhouette, secondary forms, connectors, seams, fasteners, materials, and functional detail. Preserve performance through reuse and lazy visualization.
10. Be honest about supported subsets. Do not label roadmap-only systems as implemented.

## Runtime flow

```text
input adapter
  → deterministic parser or safe code compiler
  → validated WorldInstruction / BehaviorProgram
  → WorldStore mutation
  → behavior + physical computation ticks
  → snapshot publication
  → Three.js and React projections
  → IndexedDB autosave
```

The animation loop samples unified player input, ticks semantic behavior/computation, syncs visuals, and renders. React subscribes through `useSyncExternalStore` and is not the authority for world entities.

## Directory map

- `src/core/model.ts` — serializable schema and shared IR.
- `src/core/entityCatalog.ts` — entity kinds, capabilities, defaults, and learning metadata.
- `src/core/worldStore.ts` — authoritative mutations, intent application, serialization, diagnostics, and traces.
- `src/core/intentParser.ts` — deterministic natural-language adapter.
- `src/core/safeCodeCompiler.ts` — reversible JavaScript-shaped subset and authority rejection.
- `src/core/behaviorRuntime.ts` — approved actions, conditions, events, and lightweight physics.
- `src/core/computationRuntime.ts` — signal sensors, gates, links, memory, and receivers.
- `src/core/representations.ts` — code, plain-language, graph, and abstraction-ladder projections.
- `src/core/knowledgeGraph.ts` / `binary.ts` — navigable programming concepts and encoding bridge.
- `src/core/persistence.ts` — IndexedDB/memory adapters, hydration, autosave, JSON validation.
- `src/world` — Three.js environment, entity construction, materials, input, transforms, and signal rendering.
- `src/ui` — world HUD and contextual representation panels.
- `docs` — architecture, research, provenance, and roadmap.

## Representation synchronization contract

When adding a supported behavior:

1. Model it in serializable IR.
2. Execute that IR in a runtime with approved capabilities.
3. Generate code and plain language from the IR.
4. Generate visual-logic and abstraction-depth views from the IR/live state.
5. If the code or visual representation is editable, compile edits back into the same IR.
6. Persist it and add a round-trip test.
7. Surface failures as diagnostics with expected/actual values and possible repairs.

Partial bidirectionality is acceptable when clearly stated. A decorative representation that claims to be live is not.

## Verification before handoff

Run:

```bash
npm run typecheck
npm test
npm run build
```

Then verify in a fresh browser session:

- no console/page errors;
- initial world loads with WebGL2;
- create → inspect → modify → autosave → reload works;
- the physical circuit's visible 0/1 matches entity and relationship state;
- changing a gate or threshold updates code and explanation;
- phone viewport keeps the world usable and the joystick absent until touched;
- left touch movement, right touch look, selection, and manipulation do not share a pointer session;
- import/export and reset are not broken.

Use a fresh page rather than relying only on hot-module replacement when checking animation loops and persistence listeners.

## Current high-value work

See `docs/ROADMAP.md`. The next architectural step should be an AST-backed reversible behavior compiler and a direct in-world signal construction workflow, followed by a lazily instantiated traversable “inside the machine” space. Preserve the existing semantic/visual separation while doing this.
