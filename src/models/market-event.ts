import {MarketEventEffect} from "./market-event-code";

// Company sobie konsumuje taki event i samo reaguje jak ma zachowac sie jej kurs.

export interface MarketEvent {
    message: string;
    effect: MarketEventEffect;
    //priceEffectFactor01: number;
}
export interface CompanyEvent {
    message: string;
    ticker: string;
    effect: MarketEventEffect;
    dateIso: string;
    code: string;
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
