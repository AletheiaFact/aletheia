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

## Name-spaces

| Behavior | Mongo (authoritative) | Postgres | Why |
|---|---|---|---|
| `update` return value | pre-update document | updated entity | callers ignore it |
| `findOne(match)` | any filter | `slug` and `_id`; others or empty 501 | only live shapes |
| duplicate slugs (not unique on either) | natural order | oldest (`created_at`, `id`) | deterministic |

## History, state events, tracking, Wikidata cache

| Behavior | Mongo (authoritative) | Postgres | Why |
|---|---|---|---|
| history storage of `user` | one mixed field | uuid string -> `user_id`, anything else -> `performed_by` jsonb; reads rebuild the single `user` value (`{_id, name}` for a known user, the raw value otherwise) | §2 shape decision |
| `details` values | BSON (ObjectId, Date) | jsonb: strings, ISO dates; `undefined` keys are dropped (Mongo stores `null`) | jsonb has no such types; same JSON on the wire except null vs absent |
| history order for equal `date` | undefined | `created_at`, then `id` | deterministic paging |
| history / state-event with a malformed target, claim or task id | stored as given: the Mongo schemas declare `type: mongoose.Types.ObjectId`, which Mongoose treats as Mixed | driver error (22P02) | real uuid columns |
| wikidata cache expiry | TTL index deletes the row | row older than the TTL reads as absent and is overwritten in place by the next write | no TTL index; rows of items nobody requests again stay (small; a purge job could use `wikidata_cache_created_at_idx`) |

## Found by the parity harness (to be approved by a reviewer)

| Behavior | Mongo (authoritative) | Postgres | Why |
|---|---|---|---|
| cached Wikidata item without a label or description | the cached `null` blanks the stored text | stored text kept | Mongo bug |
