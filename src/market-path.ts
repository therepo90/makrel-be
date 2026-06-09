type PriceStep = {
    price: number;
    dateIso: string;
    ticker: string;
};

function mulberry32(seed: number) {
    return function () {
        let t = (seed += 0x6d2b79f5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function clamp(n: number, min: number, max: number) {
    return Math.max(min, Math.min(max, n));
}

export function generateMarketPath(params: {
    startPrice: number;
    targetPrice: number;
    steps: number;
    startDate: string;
    ticker: string;
    seed?: number;
}) {
    const {
        startPrice,
        targetPrice,
        steps,
        startDate,
        ticker,
        seed = 1,
    } = params;

    const random = mulberry32(seed);

    let price = startPrice;

    const result: PriceStep[] = [];

    for (let i = 1; i <= steps; i++) {
        const progress = i / steps;

        // mean reversion do targetu
        const pull = (targetPrice - price) * (0.1 + progress * 0.4);

        // volatility regime (market phases)
        const regime = random() < 0.2 ? 2.5 : 1;

        const volatility =
            Math.abs(targetPrice - startPrice) * 0.05 * regime;

        const noise = (random() * 2 - 1) * volatility;

        price += pull + noise;

        const finalPrice =
            i === steps
                ? targetPrice
                : Number(price.toFixed(2));

        result.push({
            price: clamp(finalPrice, 0, Infinity),
            dateIso: new Date(
                new Date(startDate).getTime() + i * 3600_000
            ).toISOString(),
            ticker,
        });
    }

    return result;
}
