export enum MarketEventEffect {
    POSITIVE = 'POSITIVE',
    NEGATIVE = 'NEGATIVE',
    NEUTRAL = 'NEUTRAL',
}

// Company sobie konsumuje taki event i samo reaguje jak ma zachowac sie jej kurs.

export enum CompanyEventCode { // to powinno byc per company
    ZWIEKSZ_LICZBA_MIESZKAN = 'ZWIEKSZ_LICZBA_MIESZKAN',
}

export enum MarketEventCode { // to powinno byc per company
    HOSSA = 'HOSSA',
    CRASH = 'CRASH',
    TAXOWKARZ_PRZEGLADA_PORTFOLIO = 'TAXOWKARZ_PRZEGLADA_PORTFOLIO',
}

export interface MarketEvent {
    message: string;
    ticker?: string; //  no ticker means its global
    effect: MarketEventEffect;
    //priceEffectFactor01: number;
}
// new MarketEvent('dom', 'zwiekszona liczba mieszkan', CompanyEventCode.ZWIEKSZ_LICZBA_MIESZKAN, positive)
// new MarketEvent('TAXOWKARZ_PRZEGLADA_PORTFOLIO', MarketEventCode.TAXOWKARZ_PRZEGLADA_PORTFOLIO, negative)
/*
.push(event)
 */

/*
 company.consume(event) :
 switch -> change price
 */
