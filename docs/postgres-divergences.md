# Postgres migration: known divergences, phases 2b to 9

Where the two backends answer differently on purpose. The rules are in
[postgres-migration-foundation.md](./postgres-migration-foundation.md); its
section 6 holds the rows of phases 0 to 2a. A difference that is in neither
file is a bug.

Old links (**planned, not in the code yet**): `LegacyIdInterceptor` will
translate an ObjectId in a path or in a known query parameter to its uuid, on
Postgres only, and leave request bodies alone. It comes in its own PR of this
series, "keep links with a Mongo ObjectId working". No route may use
`routeEntityId` before that PR.

## Text that Postgres cannot store (all modules)

| Behavior | Mongo (authoritative) | Postgres | Why |
|---|---|---|---|
| NUL (`\u0000`) in text, text[] or jsonb | stored | removed on write | Postgres cannot store it |
| unpaired surrogate (e.g. an emoji cut by `substring`) in jsonb | stored as U+FFFD | stored as U+FFFD | jsonb rejects the escape; same result as Mongo |
