import {CompanyType} from "./companyType";
import {CompanyEvent, MarketEvent} from "./market-event";

export class Company {
    name: string;
    price: number;
    priceHistory: { dateIso: string; price: number }[];
    riskToReward: number;
    ticker: string;
    type: CompanyType;

    consumeMarketEvent(event: MarketEvent) {

    }
    consumeCompanyEvent(event: CompanyEvent) {
        console.log(`Company ${this.ticker} consuming event: ${event.message} with effect ${event.effect}`);
    }
}
