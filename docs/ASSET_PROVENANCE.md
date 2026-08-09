# Asset and dependency provenance

## World visuals

Field Build 01 does not download or redistribute external texture, model, image, audio, or video assets.

All visible world geometry is assembled procedurally in `src/world/entityVisuals.ts` and `src/world/environment.ts`. Detail textures and PBR variation are generated at runtime with Canvas 2D in `src/world/materials.ts`. This includes painted metal wear, wood grain, rubber/steel/concrete/grass/bark/leaf breakup, labels, seams, fasteners, emissive panels, and signal components.

These visuals are original to this project. No project-wide license has been selected yet.

## Runtime dependencies visible in the product

| Package | Use | License | Source |
| --- | --- | --- | --- |
| Three.js | 3D renderer and controls | MIT | [threejs.org](https://threejs.org/) |
| React / React DOM | Contextual UI | MIT | [react.dev](https://react.dev/) |
| Lucide React | Interface icons | ISC | [lucide.dev](https://lucide.dev/) |
| Manrope variable font package | UI typography | SIL Open Font License 1.1 | [Fontsource: Manrope](https://fontsource.org/fonts/manrope) |
| JetBrains Mono variable font package | Code typography | SIL Open Font License 1.1 | [Fontsource: JetBrains Mono](https://fontsource.org/fonts/jetbrains-mono) |

Exact versions are locked in `package-lock.json`.

## Research references

CraftGPT source/video is research precedent only. No Minecraft world, Redstone layout, weight file, token file, emulator code, video, or other CraftGPT asset is copied or distributed by this repository. See `docs/CRAFTGPT_RESEARCH.md`.

## Adding future assets

Prefer original, CC0, or public-domain-compatible assets suitable for redistribution. Record for every addition:

- original URL and author;
- exact asset/file names;
- license and version/date accessed;
- modifications performed;
- required attribution text;
- intended texture scale/texel density and material channel use.

Do not add an asset when its redistribution or model-training provenance is unclear.
