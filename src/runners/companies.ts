import {CompanyType, typeProfile} from "../models/companyType";
import {plainToInstance} from "class-transformer";
import moment from "moment";
import {CompanyEntity} from "../entities/company";

export interface CompanySeed {
    ticker: string;
    name: string;
    emoji: string;
    sector: string;
    description: string;
    type: CompanyType;
    price: number;
    eps: number;              // zysk na akcję (roczny = na cały sezon)
    dividendPerShare: number; // dywidenda na akcję (roczna = na cały sezon)
    profitGrowth: number;     // wzrost zysku w ciągu sezonu
    sharesMln: number;        // liczba akcji (mln)
}

// 12 spółek podwodnej giełdy - po dwie na każdy typ. Część jest celowo trochę za droga
// albo za tania względem swojego typu (C/Z), żeby uważny gracz mógł to wyłapać.
export const companySeeds: CompanySeed[] = [
    // 🚀 szybko rosnące
    {
        ticker: 'ALG', name: 'AlgCompany', emoji: '🌿', sector: 'Rolnictwo podwodne',
        description: 'Hoduje algi na skalę przemysłową. Zielona przyszłość, dosłownie.',
        type: CompanyType.FAST_GROWER, price: 100, eps: 3.5, dividendPerShare: 0, profitGrowth: 0.25, sharesMln: 50,
    },
    {
        ticker: 'DELF', name: 'Delfin Media', emoji: '🐬', sector: 'Rozrywka',
        description: 'Streaming dla ławic. Algorytm poleca same skoki przez obręcz.',
        type: CompanyType.FAST_GROWER, price: 88, eps: 2.6, dividendPerShare: 0, profitGrowth: 0.2, sharesMln: 80,
    },
    // 🛡️ solidne
    {
        ticker: 'ORKA', name: 'Orka Tech', emoji: '🐳', sector: 'Technologia',
        description: 'Sonar w każdym domu. Big Tech, ale naprawdę big.',
        type: CompanyType.STALWART, price: 155, eps: 9.8, dividendPerShare: 2.4, profitGrowth: 0.1, sharesMln: 200,
    },
    {
        ticker: 'REKN', name: 'Rekin Capital', emoji: '🦈', sector: 'Bankowość',
        description: 'Bank z zębami. Kredyty na każdą kieszeń i płetwę.',
        type: CompanyType.STALWART, price: 230, eps: 14, dividendPerShare: 6.9, profitGrowth: 0.07, sharesMln: 120,
    },
    // 🐢 wolno rosnące
    {
        ticker: 'ZOLW', name: 'Żółw Express', emoji: '🐢', sector: 'Transport',
        description: 'Najstarsza linia transportowa oceanu. Dywidendy od 150 lat.',
        type: CompanyType.SLOW_GROWER, price: 64, eps: 5.9, dividendPerShare: 3.6, profitGrowth: 0.03, sharesMln: 60,
    },
    {
        ticker: 'KRAB', name: 'Krabby Logistics', emoji: '🦀', sector: 'Logistyka',
        description: 'Kurierzy, którzy chodzą bokiem. Wolno, ale zawsze dochodzą.',
        type: CompanyType.SLOW_GROWER, price: 42, eps: 4.6, dividendPerShare: 2.3, profitGrowth: 0.04, sharesMln: 90,
    },
    // 🎢 cykliczne
    {
        ticker: 'OSTR', name: 'Ostryga Luxury', emoji: '🦪', sector: 'Dobra luksusowe',
        description: 'Perły dla najbogatszych ryb. Gdy rafie dobrze się wiedzie - perły znikają z półek.',
        type: CompanyType.CYCLICAL, price: 310, eps: 25, dividendPerShare: 6, profitGrowth: 0.06, sharesMln: 30,
    },
    {
        ticker: 'HOMR', name: 'Homar Motors', emoji: '🦞', sector: 'Motoryzacja',
        description: 'Skutery podwodne z napędem na szczypce. W hossie każdy chce nowy model.',
        type: CompanyType.CYCLICAL, price: 74, eps: 6.3, dividendPerShare: 1.8, profitGrowth: 0.05, sharesMln: 70,
    },
    // 🩹 wychodzące z dołka
    {
        ticker: 'MEDZ', name: 'Meduza Energy', emoji: '⚡', sector: 'Energetyka',
        description: 'Prąd z parzydełek. Na razie przynosi stratę, ale nowy zarząd obiecuje cuda.',
        type: CompanyType.TURNAROUND, price: 18, eps: -0.6, dividendPerShare: 0, profitGrowth: 0, sharesMln: 40,
    },
    {
        ticker: 'KLMR', name: 'Kałamarnica Ink', emoji: '🦑', sector: 'Media i druk',
        description: 'Drukarnia na własnym atramencie. Ledwo zarabia, ale szuka pomysłu na siebie.',
        type: CompanyType.TURNAROUND, price: 9, eps: 0.2, dividendPerShare: 0, profitGrowth: 0, sharesMln: 100,
    },
    // 💎 ukryte skarby
    {
        ticker: 'KORL', name: 'Koral Estate', emoji: '🪸', sector: 'Nieruchomości',
        description: 'Ma pół rafy na własność. Mieszkania z widokiem na głębię.',
        type: CompanyType.ASSET_PLAY, price: 120, eps: 13.3, dividendPerShare: 3.6, profitGrowth: 0.02, sharesMln: 40,
    },
    {
        ticker: 'WRAK', name: 'Skarby Wraku', emoji: '⚓', sector: 'Surowce',
        description: 'Posiada 40 zatopionych statków. Nikt nie sprawdził, co jest w ładowniach.',
        type: CompanyType.ASSET_PLAY, price: 35, eps: 4.6, dividendPerShare: 0.7, profitGrowth: 0.02, sharesMln: 25,
    },
];

export const buildCompanyEntity = (seed: CompanySeed): CompanyEntity =>
    plainToInstance(CompanyEntity, {
        ...seed,
        basePrice: seed.price,
        riskToReward: typeProfile(seed.type).eventSensitivity,
    }) as CompanyEntity;

// Ustawia spółce wartości startowe (na początku każdego sezonu)
export const resetCompanyToSeed = (company: CompanyEntity, seed: CompanySeed) => {
    Object.assign(company, {
        name: seed.name,
        emoji: seed.emoji,
        sector: seed.sector,
        description: seed.description,
        type: seed.type,
        price: seed.price,
        basePrice: seed.price,
        eps: seed.eps,
        dividendPerShare: seed.dividendPerShare,
        profitGrowth: seed.profitGrowth,
        sharesMln: seed.sharesMln,
        riskToReward: typeProfile(seed.type).eventSensitivity,
    });
    return company;
};

// Używane przez run-sim (stara symulacja offline na spółce ALG)
export const companies: CompanyEntity[] = companySeeds.map(seed => {
    const company = buildCompanyEntity(seed);
    if (seed.ticker === 'ALG') {
        company.priceHistory = [
            {dateIso: moment.utc('2026-01-01T10:00:00Z').toISOString(), price: 90, ticker: "ALG"},
            {dateIso: moment.utc('2026-01-02T10:00:00Z').toISOString(), price: 100, ticker: "ALG"},
        ] as any;
    }
    return company;
});
