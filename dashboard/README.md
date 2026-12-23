# Impact dashboard data

`yarn impact:report` turns a database export into the figures of epic #2489:
stage durations, per-namespace numbers and the July 2026 analysis recomputed
from the `histories` collection. It reads files only and never connects to a
database. The logic lives in `lib/review-task-metrics/`. The same figures are
served live by `GET /api/stats/review-task-metrics` (section 4).

## 1. Export

Run against the database with a read-only user, one file per collection:

```bash
mongoexport --uri "$MONGO_URI" --collection reviewtasks --out reviewtasks.jsonl
mongoexport --uri "$MONGO_URI" --collection histories \
  --query '{"targetModel":{"$in":["ReviewTask","ClaimReviewTask"]}}' --out histories.jsonl
mongoexport --uri "$MONGO_URI" --collection claimreviews \
  --fields _id,data_hash,date,createdAt,isPublished,isHidden,isDeleted,nameSpace --out claimreviews.jsonl
mongoexport --uri "$MONGO_URI" --collection claims \
  --fields _id,nameSpace,createdAt,isHidden,isDeleted --out claims.jsonl
gzip *.jsonl
```

`claims` is optional; without it the `claims.*` metrics are reported as not
computable. Both names of the review-task target model are needed: rows written
before June 2024 say `ClaimReviewTask`.

## 2. Report

```bash
yarn impact:report --input ./export --out ./out --source production \
  --as-of 2026-12-23T00:00:00Z --namespace-map namespaces.json
```

- `--source` is a free label printed on every output (for example `production`
  or `staging`), so a rehearsal can never pass for production figures.
- `--as-of` is the cut-off; nothing after it is counted. Default: the latest
  instant found in the export.
- `--namespace-map` is a JSON object of namespace slug to `hub`, `workshop`,
  `test` or `event`. `main` is always core. Slugs left out are classified by
  the default rules, or reported as `unclassified`.
- `--published-at first|latest` decides which public review dates a task that
  was published more than once. Default: `first`.

## 3. Output

- `impact.json`: every metric with id, value, unit, n, definition and cut-off,
  plus the reconciliation of each figure quoted from the July 2026 analysis
  (`reproduced`, `corrected` or `notComputable`). A metric id is stable and can
  be cited, e.g. `stage.approvalToPublication.medianHours.core`.
- `tasks.csv`: one row per review task. User ids never leave the script.
- `provenance.json`: the files read, with size, SHA-256 and row counts, the
  options used, and rows that could not be attached to a task.

## 4. Live endpoint

`GET /api/stats/review-task-metrics` computes the same figures from the live
database, with the same library, so a dashboard does not need an export.

```bash
curl -H "Authorization: Bearer $M2M_TOKEN" \
  "$BASE_URL/api/stats/review-task-metrics?asOf=2026-12-01T00:00:00Z"
```

- **Who can call it:** an admin or super-admin of the `main` namespace (browser
  session), or a machine client with the `integration` role (bearer token).
  The route has no namespace prefix: the answer covers every namespace, sliced
  by scope (`core`, `nonCore`, `type.<type>`, `ns.<slug>`), so the admin of a
  single namespace cannot read it.
- **Parameters**, both optional:
  - `asOf`: the cut-off, an ISO date-time with an offset
    (`2026-12-01T00:00:00Z`; URL-encode the `+` of `+01:00`). Default: now. A
    cut-off later than the moment the rows were read is that moment.
  - `publishedAtPolicy`: `first` (default) or `latest`, as `--published-at`.
  - `scope` and `cohort`: return only the metrics of one scope (`core`,
    `ns.<slug>`, …) and/or one cohort (`all`, `y2026`, …), using the ids listed
    under `scopes` and `cohorts` in any answer. Without them the answer holds
    one metric per scope and cohort and runs to several megabytes, so a
    dashboard should ask for the slice it shows.
  - An invalid value is a 400 with the list of issues; unknown parameters are
    ignored.
- **What it returns:** `asOf`, `metrics`, `scopes`, `cohorts`, `reconciliation`
  and `counts`, as in `impact.json` and `provenance.json`. Aggregates only:
  there is no per-task row (`tasks.csv` exists only offline), no user id and no
  pseudonymous token.
- **Namespaces:** there is no `--namespace-map` here. `main` is core and the
  default rules classify test, workshop and event slugs; a partner hub is
  `unclassified` by type but still has its own `ns.<slug>` scope.
- **Cache:** each server process reads the database at most once every 10
  minutes, whatever the parameters. Every answer in that window is computed
  from the same rows, and `asOf` of a call without parameters says when they
  were read. A task changed since then shows up after the window. Each replica
  keeps its own copy, so two calls can hit different reads.

The older `*.js` files in this folder are Mongo shell snippets over
`stateevents`; they are kept for reference and are not used by the report.
