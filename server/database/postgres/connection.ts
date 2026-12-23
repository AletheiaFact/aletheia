import { Pool } from "pg";
import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { withCleanParams } from "./clean-params";
import * as schema from "./schema";

export type DrizzleClient = NodePgDatabase<typeof schema>;

export function createPool(uri: string, poolSize: number): Pool {
    return new Pool({ connectionString: uri, max: poolSize });
}

export function createDrizzle(pool: Pool): DrizzleClient {
    return withCleanParams(drizzle(pool, { schema }));
}
