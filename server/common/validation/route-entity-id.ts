import dbConfig from "../../config/db.config";
import { entityId, objectId } from "../../../lib/schemas";

/**
 * An entity id in a route, in the format of the running backend: an ObjectId
 * on Mongo, a uuid on Postgres (LegacyIdInterceptor has already translated old
 * ObjectIds there). A uuid sent to Mongo stays a 400.
 */
export const routeEntityId = dbConfig.type === "postgres" ? entityId : objectId;
