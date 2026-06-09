export function renderLabeledChart(
    values: { price: number; dateIso: string }[],
    height = 12,
    width = 50
): string {
    const prices = values.map(v => v.price);

    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min || 1;

    const step = Math.max(1, Math.floor(values.length / width));
    const sampled = values.filter((_, i) => i % step === 0).slice(0, width);

    const grid: string[][] = Array.from({ length: height }, () =>
        Array(width).fill(' ')
    );

    sampled.forEach((v, x) => {
        const y = Math.round(((v.price - min) / range) * (height - 1));
        const invertedY = height - 1 - y;

        grid[invertedY][x] = '█';
    });

    const chart = grid.map(r => r.join('')).join('\n');

    const labels = sampled
        .map(v => {
            const d = new Date(v.dateIso);
            const shortDate = `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
            return `${shortDate}:${v.price.toFixed(2)}`;
        })
        .join(' | ');

    return `${chart}\n\n${labels}`;
}
