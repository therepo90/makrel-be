import {NewsOutcome} from "./news-outcome";
import {MarketEventEffect} from "../models/market-event-code";
import {TradeSide} from "../entities/trade.entity";

describe('NewsOutcome', () => {
    it('classifies a price rise above the threshold as a good news', () => {
        expect(NewsOutcome.classify(1.2, 0.5)).toBe(MarketEventEffect.POSITIVE);
    });

    it('classifies a price drop below the threshold as a bad news', () => {
        expect(NewsOutcome.classify(-3, 0.5)).toBe(MarketEventEffect.NEGATIVE);
    });

    it('classifies a tiny move as a neutral news', () => {
        expect(NewsOutcome.classify(0.3, 0.5)).toBe(MarketEventEffect.NEUTRAL);
    });

    it('rewards buying before a rise and selling before a drop', () => {
        expect(NewsOutcome.verdict(TradeSide.BUY, MarketEventEffect.POSITIVE)).toBe('GOOD');
        expect(NewsOutcome.verdict(TradeSide.SELL, MarketEventEffect.NEGATIVE)).toBe('GOOD');
    });

    it('marks the opposite reaction as bad', () => {
        expect(NewsOutcome.verdict(TradeSide.SELL, MarketEventEffect.POSITIVE)).toBe('BAD');
        expect(NewsOutcome.verdict(TradeSide.BUY, MarketEventEffect.NEGATIVE)).toBe('BAD');
    });

    it('does not judge reactions to a neutral news', () => {
        expect(NewsOutcome.verdict(TradeSide.BUY, MarketEventEffect.NEUTRAL)).toBe('NEUTRAL');
    });

    it('averages the actual change over all companies a market news touched', () => {
        const change = NewsOutcome.averageChangePct([{start: 100, end: 110}, {start: 50, end: 45}]);

        expect(change).toBe(0);
    });
});
