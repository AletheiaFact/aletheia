# Postgres migration: known divergences, phases 2b to 9

Where the two backends answer differently on purpose. The rules are in
[postgres-migration-foundation.md](./postgres-migration-foundation.md); its
section 6 holds the rows of phases 0 to 2a. A difference that is in neither
file is a bug.

Old links: an ObjectId in a path or in a known query parameter is translated
to its uuid by `LegacyIdInterceptor` (Postgres only). Request bodies are not.

## Text that Postgres cannot store (all modules)

| Behavior | Mongo (authoritative) | Postgres | Why |
|---|---|---|---|
| NUL (`\u0000`) in text, text[] or jsonb | stored | removed on write | Postgres cannot store it |
| unpaired surrogate (e.g. an emoji cut by `substring`) in jsonb | stored as U+FFFD | stored as U+FFFD | jsonb rejects the escape; same result as Mongo |
