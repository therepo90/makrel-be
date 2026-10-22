import {MarketEventCode, MarketEventEffect} from "../models/market-event-code";
import {CompanyType} from "../models/companyType";
import {EventKind} from "./event-templates";

// Definicja wydarzenia rynkowego (dotyczy wszystkich spółek naraz).
export interface MarketEventDefinition {
    code: MarketEventCode;
    title: string;
    emoji: string;
    effect: MarketEventEffect;
    // EARNINGS - zmienia zyski spółek, kursy przesuwają się na stałe;
    // SENTIMENT - emocje rynku, fundamenty bez zmian, kursy z czasem wracają do wartości godziwej
    kind: EventKind.EARNINGS | EventKind.SENTIMENT;
    // bazowa siła ruchu (ułamek ceny), mnożona przez globalSensitivity typu spółki
    min: number;
    max: number;
    // jak często występuje na tle innych wydarzeń o tym samym efekcie
    weight: number;
    // dodatkowe mnożniki reakcji dla wybranych typów spółek
    typeMultipliers?: Partial<Record<CompanyType, number>>;
    // jak długo rynek trawi news (mnożnik czasu trwania)
    durationMultiplier?: number;
    messages: string[];
}

const P = MarketEventEffect.POSITIVE;
const N = MarketEventEffect.NEGATIVE;
const Z = MarketEventEffect.NEUTRAL;

export const MARKET_EVENTS: Record<MarketEventCode, MarketEventDefinition> = {
    [MarketEventCode.HOSSA]: {
        code: MarketEventCode.HOSSA,
        title: 'Hossa',
        emoji: '🐂',
        effect: P,
        kind: EventKind.SENTIMENT,
        min: 0.03,
        max: 0.06,
        weight: 1,
        typeMultipliers: {[CompanyType.FAST_GROWER]: 1.3, [CompanyType.TURNAROUND]: 1.3, [CompanyType.CYCLICAL]: 0.7},
        messages: [
            'HOSSA NA RAFIE! Wszystkie ryby kupują akcje. Nawet ślimaki otworzyły rachunki maklerskie.',
            'Euforia w głębinach! Indeks rafy bije rekordy, a krewetki z Wall Street zamawiają szampana.',
        ],
    },
    [MarketEventCode.CRASH]: {
        code: MarketEventCode.CRASH,
        title: 'Krach',
        emoji: '💥',
        effect: N,
        kind: EventKind.SENTIMENT,
        min: 0.09,
        max: 0.16,
        weight: 0.35,
        durationMultiplier: 0.6,
        typeMultipliers: {
            [CompanyType.CYCLICAL]: 0.6,
            [CompanyType.FAST_GROWER]: 1.1,
            [CompanyType.TURNAROUND]: 1.3,
            [CompanyType.STALWART]: 0.9,
        },
        messages: [
            'KRACH NA RAFIE! Panika w ławicy, wszyscy sprzedają wszystko. Fundamenty spółek bez zmian...',
            'CZARNY CZWARTEK W GŁĘBINACH! Wieloryb wyprzedał portfel i pociągnął za sobą cały rynek.',
        ],
    },
    [MarketEventCode.TAXOWKARZ_PRZEGLADA_PORTFOLIO]: {
        code: MarketEventCode.TAXOWKARZ_PRZEGLADA_PORTFOLIO,
        title: 'Taksówkarz przegląda portfolio',
        emoji: '🚕',
        effect: N,
        kind: EventKind.SENTIMENT,
        min: 0.01,
        max: 0.025,
        weight: 1,
        messages: [
            'Taksówkarz-flądra przegląda swoje portfolio i poleca akcje pasażerom. To nigdy nie wróży dobrze...',
            'Fryzjer-konik morski pyta klientów, w co zainwestować. Starzy inwestorzy nerwowo spoglądają na wykresy.',
        ],
    },
    [MarketEventCode.OBNIZKA_STOP]: {
        code: MarketEventCode.OBNIZKA_STOP,
        title: 'Obniżka stóp',
        emoji: '🏦',
        effect: P,
        kind: EventKind.EARNINGS,
        min: 0.01,
        max: 0.02,
        weight: 1,
        messages: ['Bank Centralny Głębin obniża stopy procentowe. Ryby wydają muszelki garściami.'],
    },
    [MarketEventCode.PODWYZKA_STOP]: {
        code: MarketEventCode.PODWYZKA_STOP,
        title: 'Podwyżka stóp',
        emoji: '🏦',
        effect: N,
        kind: EventKind.EARNINGS,
        min: 0.01,
        max: 0.02,
        weight: 1,
        messages: ['Inflacja planktonu! Bank Centralny Głębin podnosi stopy procentowe.'],
    },
    [MarketEventCode.CIEPLY_PRAD]: {
        code: MarketEventCode.CIEPLY_PRAD,
        title: 'Ciepły prąd',
        emoji: '🌡️',
        effect: P,
        kind: EventKind.EARNINGS,
        min: 0.01,
        max: 0.02,
        weight: 1,
        messages: ['Ciepły prąd morski przyniósł turystów i obfitość planktonu. Konsumpcja na rafie rośnie!'],
    },
    [MarketEventCode.SZTORM]: {
        code: MarketEventCode.SZTORM,
        title: 'Sztorm',
        emoji: '🌪️',
        effect: N,
        kind: EventKind.EARNINGS,
        min: 0.01,
        max: 0.02,
        weight: 1,
        messages: ['Sztorm na powierzchni! Statki rybackie krążą nad rafą, gospodarka hamuje.'],
    },
    [MarketEventCode.NUDNY_RAPORT]: {
        code: MarketEventCode.NUDNY_RAPORT,
        title: 'Raport banku centralnego',
        emoji: '📊',
        effect: Z,
        kind: EventKind.SENTIMENT,
        min: 0,
        max: 0.003,
        weight: 1,
        messages: ['Raport Banku Centralnego Głębin: "Woda jest mokra". Rynek bez reakcji.'],
    },
};

export const marketEventDefinition = (code: string | null | undefined): MarketEventDefinition | undefined =>
    code ? MARKET_EVENTS[code as MarketEventCode] : undefined;
