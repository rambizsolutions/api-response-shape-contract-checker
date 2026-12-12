# JSON Contract Inferencer

Infers a structural JSON contract (required vs optional keys, observed types, array item shapes, nullability, per-field confidence) from pasted example responses, then reports every violation in a new response as a flat copyable list; contracts export and re-import as JSON for offline team checks.

## What it does

- Paste one or more example JSON responses (separate multiple examples with a line containing only `---`).
- The tool infers a contract: for every field it records the observed types, whether the field was present in every example (required) or only some (optional), whether `null` was ever observed (nullable), array item shapes, and a confidence note (how often the field/type was seen).
- Paste a new response and get a flat, copyable list of violations: `missing-required`, `type-change`, `unexpected-key`, with JSON paths like `$.profile.age` and `$.tags[1]`.
- Export the inferred contract as JSON and re-import it later to check payloads offline.

## How to run

Open `index.html` directly in a browser (works from the file system, no server, no network). Click **Load sample** to see it work, or paste your own examples.

## How to test

```
node tests/logic.test.js
```

Expected output:

```
ok - 40 checks passed
```

The suite uses only Node's built-in `assert` and exits non-zero on failure.

## Limits

- Inference is observational: a field is "required" only if it appeared in every example you pasted. Paste more examples for a stronger contract.
- Type unions are recorded (e.g. `number|string`), but there is no numeric range, string format, or enum checking.
- Arrays are treated as homogeneous: item shapes are merged across all elements, so mixed-shape arrays produce a union rather than per-index contracts.
- `unexpected-key` is reported for any key not seen during inference; there is no allow-list or ignore-path feature.
- No schema standard (JSON Schema/OpenAPI) import or export; the contract format is this tool's own versioned JSON.
- Everything runs client-side; nothing is uploaded or persisted beyond the page session.
