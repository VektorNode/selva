# @selvajs/schemas

Single source of truth for the shapes shared between the web UI, the Selva server and the Grasshopper plugin. Three JSON schemas, each generating both sides:

| Source               | What it holds                                                                                     | TypeScript                | C#                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------ |
| `ui-schema.json`     | The UI schema saved into a .gh: inputs, outputs, layout, widgets, viewer options. Versioned.      | `src/generated/schema.ts` | `Models/UISchema.Generated.cs`, `Constants/SchemaVersion.cs` |
| `wire-schema.json`   | Messages and runtime state: discovery, solve events, diagnostics, the solve outcome. Never saved. | `src/generated/wire.ts`   | `Models/Wire.Generated.cs`                                   |
| `preset-schema.json` | Saved parameter presets.                                                                          | `src/generated/preset.ts` | none                                                         |

C# paths are under `Plugin/Selva.Schema/`, all in the `Selva.Schema.Models` namespace. A wire type may reference a UI type with `"$ref": "ui-schema.json#/definitions/X"`; the generators import it rather than emit it twice.

Never edit the generated files. Edit the JSON schema and run, from the repo root:

```bash
pnpm generate
```

Generated output is committed; CI regenerates and fails if it is stale.

## Editing the schema

Standard JSON Schema draft-07 under `definitions`. A property is optional unless listed in `required`; optional value types become nullable in C#.

| JSON                             | TypeScript | C# (required) | C# (optional) |
| -------------------------------- | ---------- | ------------- | ------------- |
| `string`                         | `string`   | `string`      | `string`      |
| `number`                         | `number`   | `double`      | `double?`     |
| `integer`                        | `number`   | `int`         | `int?`        |
| `boolean`                        | `boolean`  | `bool`        | `bool?`       |
| `array`                          | `T[]`      | `List<T>`     | `List<T>`     |
| `string` + `format: "date-time"` | `string`   | `DateTime`    | `DateTime`    |
| `string` + `format: "guid"`      | `string`   | `Guid`        | `Guid`        |

Conventions the generators rely on:

- **GUID fields declare `format: "guid"`.** That is the only thing that makes a C# property `System.Guid` — the description is documentation and nothing more.
- **Section comments** are `"//_NAME": "--- ... ---"` pseudo-keys inside `definitions`. Keys must be unique: JSON silently drops duplicate keys on parse. A test enforces this.
- **Top-level string enums** (`ParamType`, `InputStructure`) become TS string unions and plain `string` in C# — the wire value is the lowercase string, never an enum ordinal.
- **Discriminated unions** are `oneOf` refs whose variants carry `const` discriminators (`type`, `widgetType`). The C# generator emits a base class and a JsonConverter per union. The TS generator derives the `InputLayoutItem` / `OutputLayoutItem` aliases and every `is...Widget` guard from the union, so a new variant gets its guard for free — nothing to keep in sync by hand.

## Changing the schema format = version bump

The `default` on `UISchema.properties.schemaVersion` versions the **saved-schema format**; it is what lets the plugin migrate old saved definitions. The generators refuse to run when a definition `UISchema` reaches changed without a bump (`scripts/lib/version-guard.js`). Doc-only edits (descriptions, section comments) and definitions nothing saved can reach don't count. `wire-schema.json` is never versioned: the fixtures below pin it.

When you bump:

1. Raise the `schemaVersion` default (e.g. `2.14.0` → `2.15.0`).
2. Only if saved data has to change, add a `MigrateTo_X_Y_Z` step in `Plugin/Selva.Schema/Services/SchemaMigrator.cs`. Loading stamps the current version either way. Say what an absent field means in its `description`.
3. Add a changeset describing the change.

Locally the guard compares against `HEAD`, so it fires before you commit. In CI the working tree always matches `HEAD`, so the workflow sets `SCHEMA_GUARD_BASE_REF` to the PR's base branch instead.

## Runtime exports

Besides the generated types, the package exports small modules every schema consumer shares:

- `traversal.ts` — `getGroups` / `getLayoutItems` / `getInputItems`, the single place that knows how to walk a layout (tabbed vs flat). Readers are defensive: missing layout or groups yield empty results, never a throw.
- `defaults.ts` — `getDefaultValue(paramType)`, the value an input carries when the schema provides none.
- `param-type-traits.ts` — `paramTypeTraits(paramType)`, the row of `constants.paramTypeTraits` in `ui-schema.json`. C# reads the same rows through `ParamTypeTraits.For(paramType)`. A trait belongs there only when both stacks need it. Generation fails for a `ParamType` without a row.

The JSON schemas themselves are published and importable: `@selvajs/schemas/ui-schema.json`, `@selvajs/schemas/wire-schema.json`, `@selvajs/schemas/preset-schema.json`.

## Fixtures

`fixtures/` holds wire-format payloads asserted from **both** stacks — test contracts, not published artifacts.

`fixtures/wire/` carries one fixture per outbound WebSocket envelope. The C# side generates them and keeps them honest (`WireFixtureContractTests` serializes every `OutboundEnvelopes` factory and compares byte-for-byte; a reflection test forbids a factory without a fixture), and the TS side validates every fixture against the Zod guards the dispatcher runs on live messages (`plugin-ui`'s `wire-fixtures.test.ts`, which also requires a fixture per validated message type). After an intentional shape change, regenerate with:

```bash
UPDATE_WIRE_FIXTURES=1 dotnet test --filter WireFixtureContractTests
```

`fixtures/wire-inbound/` is the other direction: one hand-written fixture per command the plugin accepts. `InboundMessageParserTests` parses each and checks its fields, and needs one per `InboundKind`. `plugin-ui`'s `wire-inbound-fixtures.test.ts` makes the real client send each command and compares. To add a command, add it to `plugin-ui`'s `commands.ts`, to `InboundKind` and here: type-check and both suites name what is still missing.

`fixtures/slva/` carries golden binary mesh blobs, one per SLVA format variant (quantized, float32, UV/color chunks, uint32 indices, SLVZ container). The C# `SlvaWriter` produces them (`SlvaFixtureContractTests` byte-compares against the committed files) and `@selvajs/visualization`'s `slva-fixtures.test.ts` decodes them against the writer inputs recorded in each `.expected.json`. This is the only place the real C# encoder meets the real TS decoder — the other parser tests consume TS-built bytes. After an intentional format change:

```bash
UPDATE_SLVA_FIXTURES=1 dotnet test --filter SlvaFixtureContractTests
```

The remaining fixtures (`dynamic-value-list-payload.json`) are shared the same way by `packages/ui` and the C# `OutputPayloadContractTests`.

`fixtures/definitions/` holds Grasshopper definitions that tests in more than one package solve: `bench-display.gh` backs the compute live contract test and the Selva core-loop e2e.

## Testing

```bash
pnpm test
```

Covers layout traversal, input defaults, the version guard's canonicalisation, and `schema-integrity.test.ts`, which validates `ui-schema.json` itself: every `$ref` resolves, every union variant declares its discriminators, comment keys are unique, and the schema version matches the generated `UI_SCHEMA_VERSION`. The generator scripts have no direct tests beyond the guard; their committed output plus the CI regeneration check acts as the snapshot.
