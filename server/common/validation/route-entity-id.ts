import dbConfig from "../../config/db.config";
import { entityId, objectId } from "../../../lib/schemas";

/**
 * An entity id in a route, in the format of the running backend: an ObjectId
 * on Mongo, a uuid on Postgres. A uuid sent to Mongo stays a 400.
 *
 * Not for use yet: on Postgres it lets an old ObjectId through for the planned
 * LegacyIdInterceptor to translate (docs/postgres-divergences.md).
 */
export const routeEntityId = dbConfig.type === "postgres" ? entityId : objectId;
