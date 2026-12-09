// Runs only the verification check. Not part of `yarn test`, so a finding here never breaks CI.
// Run from the repo root: see SKILL.md.
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        globals: true,
        environment: "node",
        include: [".claude/skills/verify-review-publish/*.check.ts"],
    },
    plugins: [swc.vite()],
    oxc: false,
});
