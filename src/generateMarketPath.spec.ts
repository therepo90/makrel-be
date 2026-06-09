import { renderLabeledChart } from './asciiChart';
import {generateMarketPath} from "./market-path";

describe('market visual tests', () => {

    it('📈 BULL MARKET 100 → 140', () => {
        const data = generateMarketPath({
            startPrice: 100,
            targetPrice: 140,
            steps: 20,
            startDate: '2026-01-01T10:00:00Z',
            endDate: '2026-01-05T10:00:00Z',
            ticker: 'BULL',
            seed: 42,
        });

        console.log('\n📈 BULL MARKET\n');
        console.log(renderLabeledChart(data));

        expect(data.at(-1)!.price).toBe(140);
    });

    it('📉 BEAR MARKET 200 → 120', () => {
        const data = generateMarketPath({
            startPrice: 200,
            targetPrice: 120,
            steps: 20,
            startDate: '2026-01-01T10:00:00Z',
            endDate: '2026-01-05T10:00:00Z',
            ticker: 'BEAR',
            seed: 7,
        });

        console.log('\n📉 BEAR MARKET\n');
        console.log(renderLabeledChart(data));

        expect(data.at(-1)!.price).toBe(120);
    });

    it('💥 CRASH 150 → 60', () => {
        const data = generateMarketPath({
            startPrice: 150,
            targetPrice: 60,
            steps: 25,
            startDate: '2026-01-01T10:00:00Z',
            endDate: '2026-01-03T10:00:00Z',
            ticker: 'CRASH',
            seed: 99,
        });

        console.log('\n💥 CRASH\n');
        console.log(renderLabeledChart(data));

        expect(data.at(-1)!.price).toBe(60);
    });

    it('📊 FLAT 100 → 102', () => {
        const data = generateMarketPath({
            startPrice: 100,
            targetPrice: 102,
            steps: 15,
            startDate: '2026-01-01T10:00:00Z',
            endDate: '2026-01-02T10:00:00Z',
            ticker: 'FLAT',
            seed: 3,
        });

        console.log('\n📊 FLAT\n');
        console.log(renderLabeledChart(data));

        expect(data.at(-1)!.price).toBe(102);
    });
});
