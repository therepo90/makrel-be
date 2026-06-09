import moment from 'moment';

export function renderLabeledChart(
    values: { price: number; dateIso: string }[],
    height = 12,
    width = 80
): string {
    const prices = values.map(v => v.price);

    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min || 1;

    const step = Math.max(1, Math.floor(values.length / (width * 2)));
    const sampled = values.filter((_, i) => i % step === 0).slice(0, width);

    const grid: string[][] = Array.from({ length: height }, () =>
        Array(width).fill(' ')
    );

    sampled.forEach((v, x) => {
        const y = Math.round(((v.price - min) / range) * (height - 1));
        const invertedY = height - 1 - y;

        grid[invertedY][x] = '#'; // Changed plotting character to '#'
    });

    const chartLines = grid.map(r => r.join(''));

    // Add Y-axis labels
    const maxPriceLabel = max.toFixed(2);
    const minPriceLabel = min.toFixed(2);
    chartLines[0] = maxPriceLabel.padEnd(width, ' ').slice(0, width - maxPriceLabel.length) + chartLines[0].slice(maxPriceLabel.length);
    chartLines[height - 1] = minPriceLabel.padEnd(width, ' ').slice(0, width - minPriceLabel.length) + chartLines[height - 1].slice(minPriceLabel.length);

    const chart = chartLines.join('\n');

    // Show only start and end date
    const firstValue = values[0];
    const lastValue = values[values.length - 1];

    const startDateLabel = moment.utc(firstValue.dateIso).format('YYYY-MM-DD');
    const endDateLabel = moment.utc(lastValue.dateIso).format('YYYY-MM-DD');

    const padding = width - startDateLabel.length - endDateLabel.length;
    const formattedXLabels = startDateLabel + ' '.repeat(Math.max(0, padding)) + endDateLabel;

    return `${chart}\n\n${formattedXLabels}`;
}
