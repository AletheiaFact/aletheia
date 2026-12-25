import { sql, SQL } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";
import { accentInsensitiveRegex } from "../../util/regex.util";

/** Case- and accent-insensitive substring match, as the repository filters use. */
export function containsText(column: SQLWrapper, text: string): SQL {
    return sql`${column} ~* ${accentInsensitiveRegex(text)}`;
}

/** LIKE pattern for a substring; wildcards in the text are plain characters. */
export function likeSubstring(text: string): string {
    return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}
