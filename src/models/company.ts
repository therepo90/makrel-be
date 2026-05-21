import {CompanyType} from "./companyType";
import {CompanyEvent, MarketEvent} from "./market-event";
import {CompanyEventCode} from "./market-event-code";

export class Company {
    get name(): string {
        return this._name;
    }
    get priceHistory(): { dateIso: string; price: number }[] {
        return this._priceHistory;
    }
    get type(): CompanyType {
        return this._type;
    }
    get riskToReward(): number {
        return this._riskToReward;
    }
    get price(): number {
        return this._price;
    }
    get ticker(): string {
        return this._ticker;
    }
    private _name: string;
    private _price: number;
    private _priceHistory: { dateIso: string; price: number }[];
    private _riskToReward: number;
    private _ticker: string;
    private _type: CompanyType;

    consumeMarketEvent(event: MarketEvent) {

    }

    consumeCompanyEvent(event: CompanyEvent) {
        let priceChange = this._price * event.priceEffectFactor01 * this._riskToReward;
        console.log({
            ...event,
            priceChange
        });
        this._price += priceChange;
        this._priceHistory.push({dateIso: event.dateIso, price: this._price});
    }
}
