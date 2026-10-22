export enum MarketEventEffect {
    POSITIVE = 'POSITIVE',
    NEGATIVE = 'NEGATIVE',
    NEUTRAL = 'NEUTRAL',
}

export enum CompanyEventCode {
    ZWIEKSZ_LICZBA_MIESZKAN = 'ZWIEKSZ_LICZBA_MIESZKAN',
}

// Wydarzenia dotyczące całego rynku (całej rafy), a nie jednej spółki.
// Każda spółka reaguje na nie inaczej - zależnie od typu (patrz market/market-event-catalog.ts).
export enum MarketEventCode {
    HOSSA = 'HOSSA',
    CRASH = 'CRASH',
    TAXOWKARZ_PRZEGLADA_PORTFOLIO = 'TAXOWKARZ_PRZEGLADA_PORTFOLIO',
    OBNIZKA_STOP = 'OBNIZKA_STOP',
    PODWYZKA_STOP = 'PODWYZKA_STOP',
    CIEPLY_PRAD = 'CIEPLY_PRAD',
    SZTORM = 'SZTORM',
    NUDNY_RAPORT = 'NUDNY_RAPORT',
}
