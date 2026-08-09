# Vibecoding Training Grounds

Vibecoding Training Grounds is a playable Three.js world where natural-language intent, real JavaScript-shaped code, visual logic, direct 3D manipulation, physical computation, binary, persistence, and debugging are different views of the same world model.

**[Enter the public training grounds](https://jaronkbragg7337.github.io/vibecoding-training-grounds-/)**

This is Field Build 01: a functioning vertical slice, not a claim that the full long-term vision is complete.

## Try the vertical slice

1. Move through the world and select an object.
2. Enter `Make me a red ball.` and then `Make it bounce.`
3. Enter `Make this lamp turn on when I walk over here.`
4. Open the selected logic node's **Logic** view. Its sensor, gate, link, and lamp values are live runtime state.
5. Change `BUFFER` to `NOT` and watch the signal and generated code invert.
6. Open **Code**, change the radius in `areaSensor.contains(player, 2.4)`, and apply it. The natural-language explanation, sensor property, visual graph, and saved behavior update together.
7. Open **Inside** to descend through experience → intent → code → operations → physical computation → binary → stored state.

The deterministic prompt translator works without an AI key. Unsupported requests stay inspectable and produce contextual diagnostics instead of being sent to opaque generated code.

## What is implemented

- A renderer-independent, serializable entity/relationship/behavior model.
- A detailed procedural starting environment with a robot, creature, lamps, door, switch, pressure plate, ball, cube, rover, structure, trees, target dummy, and a live gate circuit.
- Desktop first-person movement, mouse look, selection, interaction, and `TransformControls` for move/rotate/scale with snapping.
- Mobile input through the same movement system: an invisible-until-touched floating stick on the left and drag-to-look on the right.
- Deterministic natural-language parsing for object creation, actions, behaviors, conditions, duplication, grouping, relationships, and a sensor → logic → lamp circuit.
- A controlled JavaScript-shaped compiler for supported capability calls and conditional behaviors. Player code is parsed and validated; it is never passed to unrestricted `eval()`.
- Reversible intent, code, logic, live state, explanation, debug, knowledge, physical computation, binary, and storage views.
- Real signal propagation through sensor, logic, memory, relationship, and receiver state. Visual pulses read the same `signalValue` used by the runtime.
- IndexedDB autosave plus JSON export/import and a storage-adapter boundary for future cloud saves.
- Procedural PBR materials, shared geometry/material caches, instanced environmental details, adaptive pixel ratio, and shadow quality controls.
- Automated tests for intent parsing, safe code compilation, computation, behavior, transforms, persistence, and binary encoding.

See [Architecture](docs/ARCHITECTURE.md), [current limitations and roadmap](docs/ROADMAP.md), and [asset provenance](docs/ASSET_PROVENANCE.md).

## Controls

### Desktop

| Input | Action |
| --- | --- |
| `W A S D` / arrows | Move |
| Mouse drag | Look |
| Click | Select |
| `E` | Interact with the selected/reachable object |
| `Shift` | Sprint |
| `/` | Focus the intent prompt |
| Move / Rotate / Scale toolbar | Manipulate the selected object |

### Mobile

- Touch the left side of the world to summon the floating movement stick under your thumb; release to hide it.
- Drag on the right side to look.
- Tap an object to select it.
- The manipulation toolbar and inspector use touch-sized controls and suppress competing camera/movement gestures while dragging a gizmo.

## Architecture at a glance

```text
natural language ─┐
editable code ────┼─> validated intent/behavior IR ─> WorldStore ─> runtime state
visual logic ─────┤                │                    │               │
direct 3D edits ──┘                ├─ explanations      ├─ persistence ├─ Three.js view
                                   ├─ physical graph    └─ diagnostics └─ binary view
                                   └─ generated code
```

Semantic computation and its visualization are intentionally separate. A boolean does not need a mesh in order to execute; when visualized, the mesh reads the authoritative semantic state. This is the architectural lesson extracted from sammyuri's CraftGPT—not a Redstone recreation. Read the [CraftGPT research note](docs/CRAFTGPT_RESEARCH.md).

## Local development

Requires a current Node.js release (Node 24 is used in CI).

```bash
npm ci
npm run dev
```

Verification:

```bash
npm run typecheck
npm test
npm run build
npm run preview
```

No API key, account, backend, or external texture download is required.

## Safety boundary

The code editor preserves recognizable JavaScript and Three.js concepts while granting only world capabilities. The current compiler accepts a coherent reversible subset: entity methods, position mutations, collision handlers, distance conditions, sensor conditions, and supported branches. Browser globals, network access, storage access, dynamic imports, and `eval()` are rejected.

The authority boundary is a feature, not a fake language: the UI shows the real code-shaped representation and clearly identifies what the current compiler can reverse into world instructions.

## Licensing note

No project-wide license has been selected yet. Third-party runtime and font licenses are recorded in [asset provenance](docs/ASSET_PROVENANCE.md).
