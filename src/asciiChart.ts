export function renderAsciiChart(values: number[], height = 12, width = 40): string {
    const min = Math.min(...values);
    const max = Math.max(...values);

    const range = max - min || 1;

    // resize X axis to width
    const step = Math.max(1, Math.floor(values.length / width));

    const sampled = values.filter((_, i) => i % step === 0).slice(0, width);

    const grid: string[][] = Array.from({ length: height }, () =>
        Array(width).fill(' ')
    );

    sampled.forEach((v, x) => {
        const y = Math.round(((v - min) / range) * (height - 1));

        const invertedY = height - 1 - y;

        grid[invertedY][x] = '█';
    });

    return grid.map(row => row.join('')).join('\n');
}
