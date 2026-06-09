import {CompanyEvent} from "../models/market-event";
import {getDataSource} from "../container";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import moment from "moment";
import {generateMarketPath} from "../market-path";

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
        const marketEventDb = await dbSource.manager.save(marketEvent);

        // Wygeneruj stepsy prowadzace do tej ceny
        const marketEventPriceSteps: MarketEventStepEntity[] = [];
        const nextDay = moment(event.dateIso).add(1, 'day');
        const targetDate = nextDay;//moment(event.dateIso);

        const data = generateMarketPath({
            startPrice: company.price,
            targetPrice,
            steps: 20,
            startDate: event.dateIso,
            endDate: targetDate.toISOString(),
            ticker: event.ticker,
            seed: 42,
        });

        for (const step of data) {
            const stepEntity = new MarketEventStepEntity();
            stepEntity.dateIso = step.dateIso;
            stepEntity.price = step.price;
            stepEntity.ticker = step.ticker;
            stepEntity.marketEventId = marketEventDb.id;
            marketEventPriceSteps.push(stepEntity);
        }
        await dbSource.manager.save(marketEventPriceSteps);
    }
}
