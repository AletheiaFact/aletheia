// Public pages about the organisation (methodology, corrections policy,
// funding and transparency). The id is passed by the view controller to
// src/pages/institutional-page.tsx; the value is the public path.
export const INSTITUTIONAL_PAGES = {
    methodology: "/methodology",
    "corrections-policy": "/corrections-policy",
    "funding-transparency": "/funding-transparency",
} as const;

export type InstitutionalPageId = keyof typeof INSTITUTIONAL_PAGES;

export const INSTITUTIONAL_PAGE_IDS = Object.keys(
    INSTITUTIONAL_PAGES
) as InstitutionalPageId[];
