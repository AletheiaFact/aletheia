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

## Name-spaces

| Behavior | Mongo (authoritative) | Postgres | Why |
|---|---|---|---|
| `update` return value | pre-update document | updated entity | callers ignore it |
| `findOne(match)` | any filter | `slug` and `_id`; others or empty 501 | only live shapes |
| duplicate slugs (not unique on either) | natural order | oldest (`created_at`, `id`) | deterministic |
| Novu topic key and subscriber ids of a backfilled row | the ObjectIds | the uuids, so Novu does not know them until they are recreated | **cutover step, before the site reopens**: a command recreates every subscriber and namespace topic under the new ids without sending anything (it comes with the backfill, in a later PR of this series). Callers of `POST api/daily-report/topic/:topic/send/:nameSpace` switch to the new key. Per-user preferences and old notifications stay with the old subscriber: to be decided before the cutover |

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
