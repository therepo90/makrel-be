import {injectable} from "inversify";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";

export interface ActivePath {
    eventId: string;
    points: { t: number; price: number }[];
    endT: number;
}

// Aktywne ścieżki cen: po newsie kurs spółki płynie po wygenerowanej ścieżce do ceny docelowej.
@injectable()
export class PricePathStore {
    private readonly paths = new Map<string, ActivePath>();

    set(ticker: string, eventId: string, steps: Pick<MarketEventStepEntity, 'dateIso' | 'price'>[]) {
        if (!steps.length) return;
        const points = steps.map(s => ({t: Date.parse(s.dateIso), price: s.price}));
        this.paths.set(ticker, {eventId, points, endT: points[points.length - 1].t});
    }

    get(ticker: string): ActivePath | undefined {
        return this.paths.get(ticker);
    }

    has(ticker: string): boolean {
        return this.paths.has(ticker);
    }

    delete(ticker: string) {
        this.paths.delete(ticker);
    }

    clear() {
        this.paths.clear();
    }

    activeEventIds(): string[] {
        return [...new Set([...this.paths.values()].map(p => p.eventId))];
    }

    interpolate(path: ActivePath, now: number): number {
        const {points} = path;
        if (now <= points[0].t) return points[0].price;
        for (let i = 0; i < points.length - 1; i++) {
            const a = points[i];
            const b = points[i + 1];
            if (now >= a.t && now < b.t) {
                const progress = (now - a.t) / (b.t - a.t);
                return a.price + (b.price - a.price) * progress;
            }
        }
        return points[points.length - 1].price;
    }
}
