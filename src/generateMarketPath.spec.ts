import { renderAsciiChart } from './asciiChart';
import {generateMarketPath} from "./market-path";

describe('market generator - visual scenarios', () => {

    it('📈 bull market (100 -> 140)', () => {
        const data = generateMarketPath({
            startPrice: 100,
            targetPrice: 140,
            steps: 20,
            startDate: '2026-01-01T10:00:00Z',
            ticker: 'BULL',
            seed: 42,
        });

        const prices = data.map(d => d.price);

        console.log('\nBULL MARKET\n');
        console.log(renderAsciiChart(prices));

        expect(prices.at(-1)).toBe(140);
    });

    it('📉 bear market (200 -> 120)', () => {
        const data = generateMarketPath({
            startPrice: 200,
            targetPrice: 120,
            steps: 20,
            startDate: '2026-01-01T10:00:00Z',
            ticker: 'BEAR',
            seed: 7,
        });

        const prices = data.map(d => d.price);

        console.log('\nBEAR MARKET\n');
        console.log(renderAsciiChart(prices));

        expect(prices.at(-1)).toBe(120);
    });

    it('💥 crash scenario (150 -> 60)', () => {
        const data = generateMarketPath({
            startPrice: 150,
            targetPrice: 60,
            steps: 25,
            startDate: '2026-01-01T10:00:00Z',
            ticker: 'CRASH',
            seed: 99,
        });

        const prices = data.map(d => d.price);

        console.log('\nCRASH\n');
        console.log(renderAsciiChart(prices));

        expect(prices.at(-1)).toBe(60);
    });

    it('📊 flat market (100 -> 102)', () => {
        const data = generateMarketPath({
            startPrice: 100,
            targetPrice: 102,
            steps: 15,
            startDate: '2026-01-01T10:00:00Z',
            ticker: 'FLAT',
            seed: 3,
        });

        const prices = data.map(d => d.price);

        console.log('\nFLAT\n');
        console.log(renderAsciiChart(prices));

        expect(prices.at(-1)).toBe(102);
    });

    it('🔒 deterministic check', () => {
        const a = generateMarketPath({
            startPrice: 100,
            targetPrice: 120,
            steps: 10,
            startDate: '2026-01-01T10:00:00Z',
            ticker: 'ALG',
            seed: 123,
        });

        const b = generateMarketPath({
            startPrice: 100,
            targetPrice: 120,
            steps: 10,
            startDate: '2026-01-01T10:00:00Z',
            ticker: 'ALG',
            seed: 123,
        });

        expect(a.map(x => x.price)).toEqual(b.map(x => x.price));
    });
});
