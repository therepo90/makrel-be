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
        const targetPrice = this._price + priceChange;
        // Chcemy ta symulacje przeprowadzic plynnie tak naprawde, a nie skokowo.
        // no ale czy ja chce to robic w pamieci?
        // Nie, to na poziomie bazy. Czyli tak naprawde mam po prostu encje
        // ktore beda updatowane z zewnatrz ceną, a nie beda same tu ustalaly
        //lub ta klasa bedzie sobie zapisywac target i do niego dazyc
        /*
        czyli dep do repo company, zapisuje se log eventow i target price.
         I sciezka do tej ceny predefiniowana rowniez.
         Do nastepnego eventu. A inny event przerywa sciezke do ktorej szlismy, ew
         jesli jest niedokonczone to bierze jakos pod uwage gdzie zmierzalismy

         Czyli:
         1. zapisz target price gdzies i predefiniuj sciezke krokow dzielac czas do nastepnego eventu,
          bo wiem kiedy bedzie nastepny, bo to symulacja.
         2. Jakis zewnetrzny price updater bedzie tu robil nextPriceTick() i przesuwał
         aktualna cene do najblizszej(bo mam date przy kazdym ticku to wiem ktora jest latest)
         I dopiero wtedy tutaj updatujemy cene i history
         */
        this._price += priceChange;
        this._priceHistory.push({dateIso: event.dateIso, price: this._price});
    }
}
