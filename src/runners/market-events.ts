import {CompanyEvent} from "../models/market-event";
import {MarketEventEffect} from "../models/market-event-code";

export const companyEvents: CompanyEvent[] = [
    {
        message: "Zwiększono liczbę dziupli mieszkalnych na rafie koralowej",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-03",
        // price factor jest skalowalne do SG, bo SG ma rtr=1
        priceEffectFactor01: 0.05,
    },
    {
        message: "AlgCompany odkryła przełomową metodę fotosyntezy! Akcje świecą w ciemności!",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-05",
        priceEffectFactor01: 0.12,
    },
    {
        message: "Rekin-CEO odszedł z firmy bez podania przyczyny. Podobno zjadł CFO podczas lunchu.",
        ticker: "ALG",
        effect: MarketEventEffect.NEGATIVE,
        dateIso: "2026-01-08",
        priceEffectFactor01: -0.08,
    },
    {
        message: "Tsunami marketingowe! Kampania 'Algi dla wszystkich' dotarła do 3 miliardów ryb!",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-12",
        priceEffectFactor01: 0.09,
    },
    {
        message: "Krab przejął dział HR. Teraz wszyscy chodzą bokiem i szczypią się na spotkaniach.",
        ticker: "ALG",
        effect: MarketEventEffect.NEUTRAL,
        dateIso: "2026-01-15",
        priceEffectFactor01: 0.01,
    },
    {
        message: "Konkurencja Plankton Corp. wypuściła darmowy produkt. Ale jest mikroskopijny więc nikt go nie widzi.",
        ticker: "ALG",
        effect: MarketEventEffect.NEGATIVE,
        dateIso: "2026-01-18",
        priceEffectFactor01: -0.03,
    },
    {
        message: "WIELORYB-INWESTOR wpłynął! Zakupił 30% akcji i kazał wszystkim śpiewać wielorybią przyśpiewkę!",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-22",
        priceEffectFactor01: 0.15,
    },
    {
        message: "Przypływ zamówień! Q4 beats estimates! Krewetki z Wall Street są zachwycone!",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-01-25",
        priceEffectFactor01: 0.10,
    },
    {
        message: "SKANDAL! Meduza-sekretarka wyciekła dokumenty pokazujące, że algi są... zielone! Szok!",
        ticker: "ALG",
        effect: MarketEventEffect.NEGATIVE,
        dateIso: "2026-01-28",
        priceEffectFactor01: -0.07,
    },
    {
        message: "Partnership z KoralCorp ogłoszony! Rozwój ekosystemu algowo-koralowego na Pacyfiku!",
        ticker: "ALG",
        effect: MarketEventEffect.POSITIVE,
        dateIso: "2026-02-01",
        priceEffectFactor01: 0.11,
    }
];


//rzucam se event dowolny dla tickera
