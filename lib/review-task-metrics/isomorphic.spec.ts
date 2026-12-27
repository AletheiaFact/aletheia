import { readdirSync, readFileSync } from "fs";
import { join } from "path";

/**
 * The library runs on the server, in a script over an export and (later) in
 * the browser, so it may import nothing but itself: same rule as
 * lib/schemas/.
 */
describe("lib/review-task-metrics is isomorphic", () => {
    const sources = readdirSync(__dirname).filter(
        (file) => file.endsWith(".ts") && !file.endsWith(".spec.ts")
    );

    it.each(sources)("%s imports only its own folder", (file) => {
        const imports = [
            ...readFileSync(join(__dirname, file), "utf8").matchAll(
                /(?:from|import|require\()\s*["']([^"']+)["']/g
            ),
        ].map((match) => match[1]);

        for (const specifier of imports) {
            expect(specifier).toMatch(/^\.\/[a-z-]+$/);
        }
    });
});
