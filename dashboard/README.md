# Impact dashboard data

`yarn impact:report` turns a database export into the figures of epic #2489:
stage durations, per-namespace numbers and the July 2026 analysis recomputed
from the `histories` collection. It reads files only and never connects to a
database. The logic lives in `lib/review-task-metrics/`.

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

The older `*.js` files in this folder are Mongo shell snippets over
`stateevents`; they are kept for reference and are not used by the report.
