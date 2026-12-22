# Tuplepress

**An offline field guide for Solidity contract ABIs.** Compare overloaded functions, unfold nested tuples and hand someone the exact argument positions without asking them to read a compiler artifact.

![Tuplepress showing the two record overloads from Waypost Registry, a nested input tree and a positional JSON example](docs/desktop.png)

## Open it

1. Download [`index.html`](index.html) using GitHub’s **Download raw file** action, then open that file in your browser. No installation, server, account or network connection is needed.
2. In the built-in **Waypost Registry**, click **Compare 2 overloads** under `record`. The first signature expects an array of stops; the second expects one station ID. The comparison identifies the first input that differs.
3. Open **Outputs** to see return values instead of arguments, or **Open ABI** to choose your JSON file. Use **Export guide** for the entire interface, including entries currently hidden by a filter.

The [synthetic demo fixture](examples/waypost.json) is also available from **Quick guide → Save demo JSON** in the standalone file. [Mobile screenshot](docs/mobile.png) · [Overload comparison](docs/overloads.png).

## A small example

The demo includes both of these declarations:

```text
record((uint32,(int32,int32),string[])[],bytes8)
record(uint32)
```

In the first overload, `stops` is input **0**. The first element has a station ID at position **0**, a coordinate tuple at **1** and a callsign list at **2**. The coordinate tuple's first value is `north`, not `east`: in the Markdown guide its path is `[0][*][1][0]`. Switch **Dynamic arrays** from **One item** to **Empty** to see the outer list become `[]` without changing the fixed-length `bytes8` field.

## What you can do

- **Browse by field as well as entry.** Search inside input and output tuples, combine terms, or filter by functions, events, errors, constructors, receive and fallback entries.
- **Compare like names.** Compare canonical input types in source order. The comparison explains the first different or missing input position. Identical declared input signatures are not counted as distinct overloads, and duplicate source entries are retained.
- **Read a positional tree.** Array dimensions and unnamed fields are preserved. Event indexing is displayed when supplied, not guessed. Parameter names and return types are not part of the canonical input signature.
- **Save useful artifacts.** Copy signatures, download a positional JSON example for the selected direction, or export a Markdown reference for every entry. All exports are generated in the browser. If a local file lacks clipboard permission, the text is selected for manual copying.

## Accepted input

A JSON ABI array or a compiler artifact with an `abi` array and optional `contractName`. Function entries must declare `inputs` and `outputs` arrays; use `[]` for none. A tuple must have a `components` array. Names on input and output fields may be absent or empty. Common shorthand types such as `uint` and `int` are normalized to their canonical widths.

The local work budget is **1 MiB of UTF-8 JSON, 500 entries, 4,000 fields and 16 nesting levels**. A JSON example requires at most 256 scalar/container nodes; when a declared array is bigger, Tuplepress withholds the example rather than silently truncating it. The complete signature and Markdown field reference are still available. Zero-length fixed arrays are represented as empty arrays. Examples use decimal **strings** for integer/fixed-point placeholders and arrays for tuples; they are illustrative, not a promise about any client library’s input format.

## Boundaries

This is an interface documentation tool. It does not fetch artifacts, connect to RPC, inspect bytecode, infer contract behavior, compute selectors, encode calldata or execute anything. An ABI is a declaration supplied by its author, not proof of a deployment or a decoded transaction. An event example describes declared argument positions, not the contents of a receipt. Files are held in memory; reopening the page starts the demo again.

The format follows the [Solidity ABI JSON specification](https://docs.soliditylang.org/en/stable/abi-spec.html#json), including its [tuple component rules](https://docs.soliditylang.org/en/stable/abi-spec.html#handling-tuple-types).

## Build and verify

Node 18+ can rebuild the release with **no npm dependencies**:

```sh
node scripts/build.cjs
node --test tests/core.test.cjs
node scripts/build.cjs --check
```

`src/core.cjs` is shared by the browser and engine tests. The shell, styles, interaction code and sample artifact are assembled into a reproducible standalone `index.html`. See [verification notes](docs/QA.md) for offline browser commands, scenario coverage and limitations.
