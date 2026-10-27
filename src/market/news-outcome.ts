import {MarketEventEffect} from "../models/market-event-code";
import {TradeSide} from "../entities/trade.entity";

// PENDING - news jeszcze nie oceniony (kurs go trawi), reszta - ocena reakcji gracza po przetrawieniu newsa
export type ReactionVerdict = 'GOOD' | 'BAD' | 'NEUTRAL' | 'PENDING';

// Reguły oceny newsa i reakcji gracza - czyste funkcje, bez bazy.
export class NewsOutcome {
    // Czy news okazał się dobry: decyduje faktyczna zmiana kursu od newsa do oceny
    static classify(changePct: number, neutralThresholdPct: number): MarketEventEffect {
        if (changePct > neutralThresholdPct) return MarketEventEffect.POSITIVE;
        if (changePct < -neutralThresholdPct) return MarketEventEffect.NEGATIVE;
        return MarketEventEffect.NEUTRAL;
    }

    // Kupno przed wzrostem albo sprzedaż przed spadkiem = trafna reakcja
    static verdict(side: TradeSide, outcome: MarketEventEffect): ReactionVerdict {
        if (outcome === MarketEventEffect.NEUTRAL) return 'NEUTRAL';
        const expected = outcome === MarketEventEffect.POSITIVE ? TradeSide.BUY : TradeSide.SELL;
        return side === expected ? 'GOOD' : 'BAD';
    }

    // Średnia zmiana kursów (w %) - dla newsa spółki jest jedna para, dla rynkowego tyle, ile spółek objął
    static averageChangePct(pairs: { start: number; end: number }[]): number {
        const valid = pairs.filter(p => p.start > 0);
        if (!valid.length) return 0;
        const sum = valid.reduce((acc, p) => acc + (p.end - p.start) / p.start, 0);
        return Math.round((sum / valid.length) * 100 * 100) / 100;
    }
}
