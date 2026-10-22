export const round2 = (n: number) => Math.round(n * 100) / 100;
export const round4 = (n: number) => Math.round(n * 10000) / 10000;
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const randBetween = (min: number, max: number) => min + Math.random() * (max - min);
export const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];
export const pct = (now: number, before: number) => (before ? round2(((now - before) / before) * 100) : 0);

export function weightedPick<T>(items: T[], weight: (item: T) => number): T {
    const total = items.reduce((sum, item) => sum + Math.max(0, weight(item)), 0);
    let r = Math.random() * total;
    for (const item of items) {
        r -= Math.max(0, weight(item));
        if (r <= 0) return item;
    }
    return items[items.length - 1];
}

// Rozkład normalny (Box-Muller)
export const gaussian = () => {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
