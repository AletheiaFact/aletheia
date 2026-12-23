export const formatShare = (share: number, locale: string): string =>
    new Intl.NumberFormat(locale, {
        style: "percent",
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
    }).format(share);

/** Difference between two shares, in percentage points, always signed. */
export const formatGap = (gap: number, locale: string): string =>
    new Intl.NumberFormat(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
        signDisplay: "exceptZero",
    })
        .format(gap * 100)
        .replace("-", "\u2212");

/**
 * The calendar day in Brasília, where the sittings happen, whatever the
 * reader's time zone. A date without a time is already a calendar day.
 */
export const formatSittingDate = (value: string, locale: string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    return date.toLocaleDateString(locale, {
        timeZone: dateOnly ? "UTC" : "America/Sao_Paulo",
        day: "numeric",
        month: "short",
        year: "numeric",
    });
};
