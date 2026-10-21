import {CompanyEvent} from "../models/market-event";
import {getDataSource} from "../container";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import moment from "moment";
import {generateMarketPath} from "../market-path";
import {LessThanOrEqual} from "typeorm";

export interface ConsumeEventOptions {
    // Ile trwa dojście kursu do ceny docelowej. Domyślnie 1 dzień (stara symulacja offline).
    durationMs?: number;
    steps?: number;
    seed?: number;
}

export interface CreatedPath {
    marketEvent: MarketEventEntity;
    steps: MarketEventStepEntity[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export class CompanyService {

    computeTargetPrice(company: CompanyEntity, priceEffectFactor01: number): number {
        const rtr = Number(company.riskToReward) || 1;
        const priceChange = company.price * priceEffectFactor01 * rtr;
        return Math.max(1, round2(company.price + priceChange));
    }

    // Generuje i zapisuje kroki ceny prowadzące od obecnej ceny spółki do ceny docelowej.
    async createPricePath(params: {
        company: CompanyEntity;
        marketEventId: string;
        targetPrice: number;
        startIso: string;
        endIso: string;
        steps: number;
        seed: number;
    }): Promise<MarketEventStepEntity[]> {
        const ds = getDataSource();
        const data = generateMarketPath({
            startPrice: params.company.price,
            targetPrice: params.targetPrice,
            steps: params.steps,
            startDate: params.startIso,
            endDate: params.endIso,
            ticker: params.company.ticker,
            seed: params.seed,
        });

        const entities = data.map(step => {
            const stepEntity = new MarketEventStepEntity();
            stepEntity.dateIso = step.dateIso;
            stepEntity.price = Math.max(0.5, round2(step.price));
            stepEntity.ticker = step.ticker;
            stepEntity.marketEventId = params.marketEventId;
            return stepEntity;
        });
        return ds.manager.save(entities);
    }

    async consumeCompanyEvent(event: CompanyEvent, options: ConsumeEventOptions = {}): Promise<CreatedPath> {
        const ds = getDataSource();
        const company = await ds.manager.findOneByOrFail(CompanyEntity, {ticker: event.ticker});
        const targetPrice = this.computeTargetPrice(company, event.priceEffectFactor01);
        console.log({
            ...event,
            priceChange: round2(targetPrice - company.price),
        });

        const startIso = moment(event.dateIso).toISOString();
        const endIso = options.durationMs
            ? moment(event.dateIso).add(options.durationMs, 'ms').toISOString()
            : moment(event.dateIso).add(1, 'day').toISOString();

        const marketEvent = new MarketEventEntity();
        marketEvent.targetPrice = targetPrice;
        marketEvent.ticker = event.ticker;
        marketEvent.priceEffectFactor01 = event.priceEffectFactor01;
        marketEvent.effect = event.effect;
        marketEvent.dateIso = event.dateIso;
        marketEvent.endsAtIso = endIso;
        marketEvent.isGlobal = false;
        marketEvent.startingPrice = company.price;
        marketEvent.message = event.message;
        const marketEventDb = await ds.manager.save(marketEvent);

        const steps = await this.createPricePath({
            company,
            marketEventId: marketEventDb.id,
            targetPrice,
            startIso,
            endIso,
            steps: options.steps ?? 20,
            seed: options.seed ?? 42,
        });
        return {marketEvent: marketEventDb, steps};
    }

    // Stara symulacja offline: ustawia cenę wg ostatniego kroku <= dateIso.
    async updateCompanyPrices(dateIso: string) {
        const ds = getDataSource();
        const companies = await ds.manager.find(CompanyEntity, {
            relations: ['priceHistory']
        });
        for (const company of companies) {
            const lastPriceStep = await ds.manager.findOne(MarketEventStepEntity, {
                where: {
                    ticker: company.ticker,
                    dateIso: LessThanOrEqual(dateIso),
                },
                order: {dateIso: 'DESC'},
            });
            if (lastPriceStep) {
                console.log(`Updating price for ${company.ticker} to ${lastPriceStep.price} at ${dateIso}`);
                company.price = lastPriceStep.price;
                company.priceHistory.push({
                    dateIso,
                    price: lastPriceStep.price,
                    ticker: company.ticker,
                } as any);
                await ds.manager.save(company);
            }
        }
    }
}
