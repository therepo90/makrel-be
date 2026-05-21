import {CompanyEvent} from "../models/market-event";
import {CompanyEventCode, MarketEventCode, MarketEventEffect} from "../models/market-event-code";

export const companyEvents: CompanyEvent[] = [
    {
        message: "Zwiększono liczbę dziupli mieszkalnych na rafie koralowej",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-03",
        // price factor jest skalowalne do SG, bo SG ma rtr=1
        priceEffectFactor01: 0.05,
    }
];


//rzucam se event dowolny dla tickera
