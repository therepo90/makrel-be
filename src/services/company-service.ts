import {CompanyEvent} from "../models/market-event";
import {getDataSource} from "../container";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import moment from "moment";

export class CompanyService {
    async consumeCompanyEvent(event: CompanyEvent) {
        const dbSource = await getDataSource();
        const company = await dbSource.manager.findOneByOrFail(CompanyEntity, {ticker: event.ticker});
        let priceChange = company.price * event.priceEffectFactor01 * company.riskToReward;
        console.log({
            ...event,
            priceChange
        });
        const targetPrice =company.price + priceChange;
        const marketEvent = new MarketEventEntity();
        marketEvent.targetPrice = targetPrice;
        marketEvent.ticker = event.ticker;
        marketEvent.priceEffectFactor01 = event.priceEffectFactor01;
        marketEvent.effect = event.effect;
        marketEvent.dateIso = event.dateIso;
        marketEvent.startingPrice = company.price;
        marketEvent.message = event.message;
        await dbSource.manager.save(marketEvent);

        // Wygeneruj stepsy prowadzace do tej ceny
        const marketEventPriceSteps: MarketEventStepEntity[] = [];
        const stepsCount = 10;
        const nextDay = moment(event.dateIso).add(1, 'day');
        const targetDate = nextDay;//moment(event.dateIso);
        for (let i = 1; i <= stepsCount; i++) {
            const step = new MarketEventStepEntity();
            step.price = company.price + (priceChange * i / stepsCount);
            step.dateIso = moment(event.dateIso).add(i, 'hour').toISOString();
            step.ticker = event.ticker;
            marketEventPriceSteps.push(step);
        }
    }
}
