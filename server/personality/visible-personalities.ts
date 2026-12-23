import { administersAnyNameSpace } from "../auth/viewer";

type RequestLike = Parameters<typeof administersAnyNameSpace>[0];

/** The personalities of a list that the caller may see: hidden ones are for admins. */
export function toVisiblePersonalities<T>(
    personalities: T[],
    req: RequestLike
): T[] {
    return administersAnyNameSpace(req)
        ? personalities
        : personalities.filter((personality: any) => !personality?.isHidden);
}

/** A claim, or a revision of one, with the personalities the caller may see. */
export function withVisiblePersonalities<T>(claim: T, req: RequestLike): T {
    const personalities = (claim as any)?.personalities;
    return Array.isArray(personalities)
        ? {
              ...claim,
              personalities: toVisiblePersonalities(personalities, req),
          }
        : claim;
}
