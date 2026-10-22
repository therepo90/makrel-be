// Typy spółek wg Petera Lyncha ("One Up on Wall Street").
export enum CompanyType {
    SLOW_GROWER = 'SLOW_GROWER',
    STALWART = 'STALWART',
    FAST_GROWER = 'FAST_GROWER',
    CYCLICAL = 'CYCLICAL',
    TURNAROUND = 'TURNAROUND',
    ASSET_PLAY = 'ASSET_PLAY',
}

export interface CompanyTypeProfile {
    type: CompanyType;
    // nazwa typu wg Lyncha - celowo bez tłumaczenia
    label: string;
    emoji: string;
    description: string;
    // "Normalne" C/Z (P/E) dla typu. Kurs ciągnie do: zysk na akcję × fairPe.
    fairPe: number;
    // Zmienność kursu na tick (bez newsów)
    volatility: number;
    // Mnożnik siły reakcji na newsy spółki
    eventSensitivity: number;
    // Mnożnik reakcji na newsy dotyczące całej rafy (gospodarka)
    globalSensitivity: number;
    // Ryzyko 1-3 do pokazania w UI
    risk: number;
}

export const COMPANY_TYPE_PROFILES: Record<CompanyType, CompanyTypeProfile> = {
    [CompanyType.SLOW_GROWER]: {
        type: CompanyType.SLOW_GROWER,
        label: 'Slow Grower',
        emoji: '🐢',
        description: 'Duża, dojrzała firma. Zysk rośnie powoli, ale płaci wysoką dywidendę. Kurs nudny i spokojny.',
        fairPe: 11,
        volatility: 0.0011,
        eventSensitivity: 1,
        globalSensitivity: 0.7,
        risk: 1,
    },
    [CompanyType.STALWART]: {
        type: CompanyType.STALWART,
        label: 'Stalwart',
        emoji: '🛡️',
        description: 'Solidny gigant. Zysk rośnie przyzwoicie, jest dywidenda, a w kryzysie trzyma się lepiej niż inni.',
        fairPe: 16,
        volatility: 0.0017,
        eventSensitivity: 1.5,
        globalSensitivity: 0.8,
        risk: 1,
    },
    [CompanyType.FAST_GROWER]: {
        type: CompanyType.FAST_GROWER,
        label: 'Fast Grower',
        emoji: '🚀',
        description: 'Mała, dynamiczna firma. Zysk rośnie bardzo szybko, więc rynek płaci za nią wysokie C/Z. Bez dywidendy, mocno reaguje na newsy.',
        fairPe: 28,
        volatility: 0.0028,
        eventSensitivity: 3,
        globalSensitivity: 1.3,
        risk: 2,
    },
    [CompanyType.CYCLICAL]: {
        type: CompanyType.CYCLICAL,
        label: 'Cyclical',
        emoji: '🎢',
        description: 'Jej zyski zależą od koniunktury. Newsy o całym rynku (stopy, koniunktura) ruszają nią najmocniej.',
        fairPe: 12,
        volatility: 0.0024,
        eventSensitivity: 2,
        globalSensitivity: 3,
        risk: 2,
    },
    [CompanyType.TURNAROUND]: {
        type: CompanyType.TURNAROUND,
        label: 'Turnaround',
        emoji: '🩹',
        description: 'Firma w tarapatach, często ze stratą. Albo się podniesie i kurs wystrzeli, albo zatonie. Najwyższe ryzyko.',
        fairPe: 15,
        volatility: 0.0045,
        eventSensitivity: 4,
        globalSensitivity: 1.2,
        risk: 3,
    },
    [CompanyType.ASSET_PLAY]: {
        type: CompanyType.ASSET_PLAY,
        label: 'Asset Play',
        emoji: '💎',
        description: 'Ma cenne aktywa (ziemię, wraki, patenty), których rynek nie docenia. Niskie C/Z, a newsy o odkryciach potrafią mocno podbić kurs.',
        fairPe: 9,
        volatility: 0.0015,
        eventSensitivity: 2.5,
        globalSensitivity: 0.7,
        risk: 2,
    },
};

export const typeProfile = (type: string): CompanyTypeProfile =>
    COMPANY_TYPE_PROFILES[type as CompanyType] ?? COMPANY_TYPE_PROFILES[CompanyType.STALWART];
