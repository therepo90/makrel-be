import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {CompanyEntity} from "../entities/company";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import {generateMarketPath} from "../market-path";
import {round2} from "./random";

// Generuje i zapisuje kroki ceny prowadzące od obecnej ceny spółki do ceny docelowej.
@injectable()
export class PricePathService {
    constructor(@inject(TYPES.DataSource) private readonly ds: DataSource) {
    }

    async createPricePath(params: {
        company: CompanyEntity;
        marketEventId: string;
        targetPrice: number;
        startIso: string;
        endIso: string;
        steps: number;
        seed: number;
    }): Promise<MarketEventStepEntity[]> {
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
        return this.ds.manager.save(entities);
    }
}
