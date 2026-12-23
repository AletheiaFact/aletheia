import type { Response } from "express";
import type { BaseRequest } from "../types";

/**
 * For public pages and routes that answer a session with more than they give
 * visitors: the fuller answer is not stored anywhere, and no cache serves the
 * answer of one session to another.
 */
export function varyBySession(req: BaseRequest, res: Response): void {
    res.vary("Cookie");
    if (req.user) res.setHeader("Cache-Control", "private, no-store");
}
