import {injectable} from "inversify";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";

export interface ActivePath {
    eventId: string;
    points: { t: number; price: number }[];
    endT: number;
}

// Ścieżki cen: po newsie kurs spółki płynie po wygenerowanej ścieżce do ceny docelowej.
// Ostatni news jest jedynym motorem kursu - po dojściu do celu kurs stoi przy cenie docelowej
// (tylko drobny szum, bez dryfu), aż przyjdzie kolejny news.
@injectable()
export class PricePathStore {
    private readonly paths = new Map<string, ActivePath>();
    // cena, przy której kurs stoi, gdy żaden news nie jest trawiony
    private readonly anchors = new Map<string, number>();

    set(ticker: string, eventId: string, steps: Pick<MarketEventStepEntity, 'dateIso' | 'price'>[]) {
        if (!steps.length) return;
        const points = steps.map(s => ({t: Date.parse(s.dateIso), price: s.price}));
        this.paths.set(ticker, {eventId, points, endT: points[points.length - 1].t});
    }

    get(ticker: string): ActivePath | undefined {
        return this.paths.get(ticker);
    }

    // Czy spółka właśnie trawi news (kurs płynie po ścieżce)
    isActive(ticker: string, now = Date.now()): boolean {
        const path = this.paths.get(ticker);
        return !!path && now < path.endT;
    }

    // Ścieżka dobiegła końca - od teraz kurs stoi przy jej cenie docelowej
    finish(ticker: string) {
        const path = this.paths.get(ticker);
        if (!path) return;
        this.anchors.set(ticker, path.points[path.points.length - 1].price);
        this.paths.delete(ticker);
    }

    anchor(ticker: string): number | undefined {
        return this.anchors.get(ticker);
    }

    setAnchor(ticker: string, price: number) {
        this.anchors.set(ticker, price);
    }

    clear() {
        this.paths.clear();
        this.anchors.clear();
    }

    activeEventIds(now = Date.now()): string[] {
        return [...new Set([...this.paths.values()].filter(p => now < p.endT).map(p => p.eventId))];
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
