# CraftGPT research and extracted principle

## Correct reference

This note refers specifically to sammyuri's project:

- [sammyuri/craftgpt](https://github.com/sammyuri/craftgpt)
- [“I built ChatGPT with Minecraft redstone!”](https://www.youtube.com/watch?v=VaeI9YgE1o8) by sammyuri

It does **not** refer to Minecraft plugins with the same name that call an external chat API.

## What was actually built

CraftGPT is a small transformer-like language model whose inference path was physically implemented with vanilla Minecraft Redstone mechanics. According to the creator's repository and video description, it has 5,087,280 parameters, a 240-value embedding, a 1,920-token vocabulary, six layers, five attention heads, and a 64-token context window. Most weights are quantized to 8 bits; embeddings and LayerNorm weights use higher precision.

The physical build contains the model's input/token handling, token and positional embeddings, fixed-point arithmetic, matrix multiplication, LayerNorm, multi-head attention with key/value cache, MLP/ReLU stages, residual paths, unembedding/probability work, random sampling, counters, memory, and output. Training happened outside Minecraft; inference is the part represented in Redstone.

The included [emulator.py](https://github.com/sammyuri/craftgpt/blob/main/emulator.py) is especially useful architectural evidence. It mirrors the constrained integer/fixed-point implementation: 24-bit fixed-point state, quantized matrix operations, LayerNorm, attention/cache, MLP blocks, embeddings, unembedding, PRNG, and token processing. It is not the source of the in-world visual spectacle; it is a faster semantic counterpart and a way to validate inputs/results.

## What is accelerated or visual-only

CraftGPT remains compatible with vanilla Redstone semantics, but practical execution uses [MCHPRS](https://github.com/MCHPR/MCHPRS), a high-performance Redstone server. The project instructions compile the Redstone with `/rp c -io`; the I/O option avoids sending non-input/output block updates to the player and is materially faster. The creator reports roughly 40,000× tick acceleration, still taking about two hours for a response; vanilla execution could take years.

Distant Horizons is described as a filming/rendering aid for seeing the enormous build at distance. It does not replace the computation. The model was trained in Python, and the Python emulator is recommended for testing prompts/seeds before spending hours on the physical run.

The important distinction is:

```text
training: external
inference semantics: genuinely represented by Redstone
execution speed: accelerated by a specialized simulator/server
distant appearance: optimized for capture through LOD
emulator: faster matching implementation and validation aid
```

## Extracted architectural principles

These are design inferences for Vibecoding Training Grounds, not claims made by the CraftGPT author:

1. **World objects can be a computational substrate.** State, storage, routing, and operations become understandable because they occupy space and visibly affect one another.
2. **The visual state must correspond to the computation.** Physicality is educational only when an on/off component, counter, memory value, or pulse reflects real state.
3. **Semantic execution and visualization may have different costs.** A faithful accelerated executor can preserve meaning without forcing the normal renderer to process every low-level transition.
4. **An emulator/reference implementation is valuable.** The same operation expressed in a compact runtime makes testing and debugging the physical representation possible.
5. **Abstraction is necessary when the platform is not constrained to Redstone.** A matrix node can execute an actual matrix operation and reveal progressively deeper explanations instead of requiring millions of individually rendered switches.
6. **LOD belongs in computation visualization too.** The world should materialize only the inspected depth while the semantic graph continues to execute efficiently.

## How the principle is implemented here

Field Build 01 adds a native computation family rather than recreating Redstone:

- area sensor;
- live signal link;
- logic node (`BUFFER`, `NOT`, with runtime support for `AND`, `OR`, and `XOR`);
- retained memory node runtime;
- lamp/receiver state;
- binary and abstraction-depth projections.

For the first circuit:

```text
player position
  → sensor.state.output
  → relationship.signalValue
  → logic.state.output
  → relationship.signalValue
  → lamp.state.isOn / actual Three.js light
```

The moving pulse reads `relationship.signalValue`. The inspector reads the same entity and relationship state. The code and explanation are generated from the behavior IR. Editing the gate or radius updates that IR and the sensor behavior. Save/reload serializes the construction.

## Explicit non-goals

- No Minecraft implementation or Redstone mechanics are copied.
- No block-for-block CraftGPT recreation is attempted.
- Binary is not the application's universal hidden semantic engine.
- Low-level meshes are not created for every unobserved bit.
- “Inside the machine” currently provides an inspectable abstraction chamber; a fully traversable interior is future work and is not presented as complete.

## Sources

- [Official CraftGPT repository and run instructions](https://github.com/sammyuri/craftgpt)
- [Official creator video](https://www.youtube.com/watch?v=VaeI9YgE1o8)
- [Official emulator source](https://github.com/sammyuri/craftgpt/blob/main/emulator.py)
- [MCHPRS repository](https://github.com/MCHPR/MCHPRS)
