import {CompanyType} from "./companyType";
import {CompanyEvent, MarketEvent} from "./market-event";
import {CompanyEventCode} from "./market-event-code";

export class Company {
    get price(): number {
        return this._price;
    }
    get ticker(): string {
        return this._ticker;
    }
    private name: string;
    private _price: number;
    private priceHistory: { dateIso: string; price: number }[];
    private riskToReward: number;
    private _ticker: string;
    private type: CompanyType;

    consumeMarketEvent(event: MarketEvent) {

    }

    consumeCompanyEvent(event: CompanyEvent) {
        console.log(`Company ${this._ticker} consuming event: ${event.message} with effect ${event.effect}`);
        switch (event.code) {
            case CompanyEventCode.ZWIEKSZ_LICZBA_MIESZKAN:
                switch (this.type) {
                    case CompanyType.FAST_GROWER: {
                        const priceFactor = 0.2;
                        this._price += priceFactor * this._price;
                        break;
                    }
                    case CompanyType.SLOW_GROWER: {
                        const priceFactor = 0.05;
                        this._price += priceFactor * this._price;
                        break;
                    }
                    case CompanyType.TURNAROUND: {
                        const priceFactor = 0.3;
                        this._price += priceFactor * this._price;
                        break;
                    }
                }

        }
    }
}
