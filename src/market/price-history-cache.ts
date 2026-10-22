import {inject, injectable} from "inversify";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";

export interface PricePoint {
    dateIso: string;
    price: number;
}

// Ostatnie ceny każdej spółki trzymane w pamięci (sparkline na liście, zmiana % bez pytania bazy).
@injectable()
export class PriceHistoryCache {
    private readonly prices = new Map<string, PricePoint[]>();

    constructor(@inject(TYPES.Config) private readonly config: AppConfig) {
    }

    get(ticker: string): PricePoint[] {
        return this.prices.get(ticker) ?? [];
    }

    set(ticker: string, points: PricePoint[]) {
        this.prices.set(ticker, points.slice(-this.config.market.recentPricesLimit));
    }

    push(ticker: string, point: PricePoint) {
        const list = this.prices.get(ticker) ?? [];
        list.push(point);
        const limit = this.config.market.recentPricesLimit;
        if (list.length > limit) list.splice(0, list.length - limit);
        this.prices.set(ticker, list);
    }

    clear() {
        this.prices.clear();
    }
}
