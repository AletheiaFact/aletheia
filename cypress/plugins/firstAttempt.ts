import { appendFileSync } from "fs";

// Cypress retries once in run mode, so a green job hides flaky first attempts.
// When CI_FIRST_ATTEMPT_FILE is set, append one JSON line per test with the
// state of its first attempt and its final state. No-op otherwise.
export const recordFirstAttempts = (on: Cypress.PluginEvents) => {
    const file = process.env.CI_FIRST_ATTEMPT_FILE;
    if (!file) return;
    on("after:spec", (spec, results) => {
        for (const test of results?.tests ?? []) {
            appendFileSync(
                file,
                JSON.stringify({
                    spec: spec.relative,
                    title: test.title.join(" > "),
                    first: test.attempts[0]?.state,
                    final: test.state,
                }) + "\n"
            );
        }
    });
};
