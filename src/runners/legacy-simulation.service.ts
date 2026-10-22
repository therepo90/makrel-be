import {inject, injectable} from "inversify";
import {DataSource, LessThanOrEqual} from "typeorm";
import moment from "moment";
import {TYPES} from "../di/types";
import {CompanyEvent} from "../models/market-event";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import {PricePathService} from "../market/price-path.service";
import {round2} from "../market/random";

// Stara symulacja offline (npm run start:runsim:dev) - przepuszcza listę eventów i przesuwa czas godzina po godzinie.
@injectable()
export class LegacySimulationService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(PricePathService) private readonly pricePaths: PricePathService,
    ) {
    }

    computeTargetPrice(company: CompanyEntity, priceEffectFactor01: number): number {
        const rtr = Number(company.riskToReward) || 1;
        const priceChange = company.price * priceEffectFactor01 * rtr;
        return Math.max(1, round2(company.price + priceChange));
    }

    async consumeCompanyEvent(event: CompanyEvent) {
        const company = await this.ds.manager.findOneByOrFail(CompanyEntity, {ticker: event.ticker});
        const targetPrice = this.computeTargetPrice(company, event.priceEffectFactor01);
        console.log({...event, priceChange: round2(targetPrice - company.price)});

        const startIso = moment(event.dateIso).toISOString();
        const endIso = moment(event.dateIso).add(1, 'day').toISOString();

        const marketEvent = this.ds.manager.create(MarketEventEntity, {
            targetPrice,
            ticker: event.ticker,
            priceEffectFactor01: event.priceEffectFactor01,
            effect: event.effect,
            dateIso: event.dateIso,
            endsAtIso: endIso,
            isGlobal: false,
            startingPrice: company.price,
            message: event.message,
        });
        const saved = await this.ds.manager.save(marketEvent);
        const steps = await this.pricePaths.createPricePath({
            company, marketEventId: saved.id, targetPrice, startIso, endIso, steps: 20, seed: 42,
        });
        return {marketEvent: saved, steps};
    }

    // Ustawia cenę wg ostatniego kroku <= dateIso
    async updateCompanyPrices(dateIso: string) {
        const companies = await this.ds.manager.find(CompanyEntity, {relations: ['priceHistory']});
        for (const company of companies) {
            const lastPriceStep = await this.ds.manager.findOne(MarketEventStepEntity, {
                where: {ticker: company.ticker, dateIso: LessThanOrEqual(dateIso)},
                order: {dateIso: 'DESC'},
            });
            if (lastPriceStep) {
                console.log(`Updating price for ${company.ticker} to ${lastPriceStep.price} at ${dateIso}`);
                company.price = lastPriceStep.price;
                company.priceHistory.push({dateIso, price: lastPriceStep.price, ticker: company.ticker} as any);
                await this.ds.manager.save(company);
            }
        }
    }
}
