/**
 * Quantile by linear interpolation between the two nearest ranks (the
 * "type 7" definition: NumPy's and R's default). For an even count the
 * median is the mean of the two middle values. `null` for an empty sample.
 */
export function quantile(values: number[], q: number): number | null {
    if (values.length === 0) {
        return null;
    }
    const sorted = [...values].sort((a, b) => a - b);
    const position = (sorted.length - 1) * q;
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function round(value: number, decimals: number): number {
    const factor = 10 ** decimals;
    const rounded = Math.round(value * factor) / factor;
    // No "-0" in the output file.
    return rounded === 0 ? 0 : rounded;
}
