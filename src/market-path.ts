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
    endDate: string;
    ticker: string;
    seed?: number;
}) {
    const {
        startPrice,
        targetPrice,
        steps,
        startDate,
        endDate,
        ticker,
        seed = 1,
    } = params;

    const random = mulberry32(seed);

    const startTime = new Date(startDate).getTime();
    const endTime = new Date(endDate).getTime();

    const timeStep = (endTime - startTime) / (steps - 1);

    let price = startPrice;

    const result: PriceStep[] = [];

    for (let i = 0; i < steps; i++) {
        const progress = i / (steps - 1);

        // 🎯 mean reversion do target
        const pullStrength = 0.1 + progress * 0.4;
        const pull = (targetPrice - price) * pullStrength;

        // 📊 volatility (market phases)
        const regime = random() < 0.2 ? 2.5 : 1;

        const volatility =
            Math.abs(targetPrice - startPrice) * 0.05 * regime;

        const noise = (random() * 2 - 1) * volatility;

        price += pull + noise;

        const finalPrice =
            i === steps - 1
                ? targetPrice
                : Number(price.toFixed(2));

        result.push({
            price: clamp(finalPrice, 0, Infinity),
            dateIso: new Date(startTime + i * timeStep).toISOString(),
            ticker,
        });
    }

    return result;
}
