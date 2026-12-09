#!/usr/bin/env bash
# Samples runner memory every 2s so browser E2E jobs can be compared.
#   mem-sampler.sh start <dir>
#   mem-sampler.sh stop  <dir> <job-status>
# Writes <dir>/samples.csv and <dir>/summary.json. Records no env values.
set -u
cmd=${1:?usage: mem-sampler.sh start|stop <dir> [job-status]}
dir=${2:?missing dir}

case "$cmd" in
start)
    mkdir -p "$dir"
    echo "ts,used_mib,phase,top_rss" >"$dir/samples.csv"
    export dir
    setsid nohup bash -c '
        while :; do
            used=$(awk "/MemTotal/{t=\$2} /MemAvailable/{a=\$2} END{printf \"%d\", (t-a)/1024}" /proc/meminfo)
            if pgrep -f "\.cache/Cypress/[0-9.]+/Cypress/Cypress" >/dev/null; then phase=test
            elif ss -ltn 2>/dev/null | grep -q ":3000 "; then phase=app-up
            else phase=startup; fi
            top=$(ps -eo rss=,comm= --sort=-rss | head -5 | awk "{printf \"%s:%dMiB \", \$2, \$1/1024}")
            echo "$(date +%s),$used,$phase,$top" >>"$dir/samples.csv"
            sleep 2
        done' >/dev/null 2>&1 &
    echo $! >"$dir/pid"
    ;;
stop)
    status=${3:-unknown}
    [ -f "$dir/pid" ] && kill "$(cat "$dir/pid")" 2>/dev/null
    awk -F, -v status="$status" -v image="${ImageOS:-unknown}-${ImageVersion:-unknown}" '
        NR == 1 { next }
        { if (!first) first = $1; last = $1
          n[$3]++; if ($2 > peak[$3]) { peak[$3] = $2; at[$3] = $4 }
          if ($2 > all) all = $2 }
        END {
            printf "{\"runner_image\":\"%s\",\"job_status\":\"%s\",\"wall_seconds\":%d,\"peak_mib\":%d,\"phases\":{", image, status, last - first, all
            sep = ""
            for (p in n) {
                gsub(/"/, "", at[p])
                printf "%s\"%s\":{\"samples\":%d,\"peak_mib\":%d,\"top_rss_at_peak\":\"%s\"}", sep, p, n[p], peak[p], at[p]
                sep = ","
            }
            print "}}"
        }' "$dir/samples.csv" >"$dir/summary.json"
    # First-attempt results come from cypress/plugins/firstAttempt.ts.
    if [ -s "$dir/first-attempt.jsonl" ]; then
        jq -s '{tests: length, first_attempt_failed: map(select(.first == "failed")) | length, final_failed: map(select(.final == "failed")) | length}' \
            "$dir/first-attempt.jsonl" >"$dir/first-attempt-summary.json"
    fi
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
        { echo '### Memory sampler'; echo '```json'; cat "$dir/summary.json"
          [ -f "$dir/first-attempt-summary.json" ] && cat "$dir/first-attempt-summary.json"
          echo '```'; } >>"$GITHUB_STEP_SUMMARY"
    fi
    cat "$dir/summary.json"
    ;;
*)
    echo "unknown command: $cmd" >&2
    exit 2
    ;;
esac
