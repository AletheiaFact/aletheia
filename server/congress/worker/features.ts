/**
 * Turns labelled sentences into training rows with the same feature code the
 * pipeline runs, so training and serving cannot drift.
 * node dist/server/congress/worker/features.js labelled.jsonl rows.jsonl
 * Input lines: {"group":"<speech id>","text":"...","label":0|1}
 */
import { readFileSync, writeFileSync } from "fs";
import { z } from "zod";
import { handFeatures, terms } from "../pipeline/classify";

const Row = z.object({
    group: z.string(),
    text: z.string(),
    label: z.union([z.literal(0), z.literal(1)]),
});

const [input, output] = process.argv.slice(2);
const lines = readFileSync(input, "utf8").split("\n").filter(Boolean);
writeFileSync(
    output,
    lines
        .map((line) => {
            const { group, text, label } = Row.parse(JSON.parse(line));
            return JSON.stringify({
                group,
                label,
                terms: terms(text),
                features: handFeatures(text),
            });
        })
        .join("\n")
);
