import {CompanyEvent} from "../models/market-event";
import {CompanyEventCode, MarketEventCode, MarketEventEffect} from "../models/market-event-code";

export const companyEvents: CompanyEvent[] = [
    {
        message: "Zwiększono liczbę mieszkań na rafie koralowej",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-03",
        code: CompanyEventCode.ZWIEKSZ_LICZBA_MIESZKAN,
    }
];
