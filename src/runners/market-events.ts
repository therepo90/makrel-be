import {CompanyEvent, MarketEventEffect} from "../models/market-event";

export const companyEvents: CompanyEvent[] = [
    {
        message: "Zwiększono liczbę mieszkań na rafie koralowej",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-03"
    }
];
