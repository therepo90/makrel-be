import {inject, injectable} from "inversify";
import {DataSource, MoreThan} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {SeasonEntity} from "../entities/season.entity";
import {CompanyEntity} from "../entities/company";
import {CompanyPriceEntity} from "../entities/company-price";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import {typeProfile} from "../models/companyType";
import {buildCompanyEntity, companySeeds, resetCompanyToSeed} from "../runners/companies";
import {SeasonInfo, SeasonService} from "../season/season.service";
import {PriceHistoryCache} from "./price-history-cache";
import {PricePathStore} from "./price-path-store";
import {round2} from "./random";

// Pilnuje, żeby rynek był w stanie zgodnym z bieżącym sezonem:
// pierwsze trafienie na nowy sezon resetuje spółki, a po restarcie serwera odtwarza stan w pamięci.
@injectable()
export class MarketSeasonService {
    private seasonNumber: number | null = null;

    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(PriceHistoryCache) private readonly priceCache: PriceHistoryCache,
        @inject(PricePathStore) private readonly paths: PricePathStore,
    ) {
    }

    get currentSeasonNumber(): number {
        return this.seasonNumber ?? this.seasons.seasonAt().number;
    }

    // Zwraca true, gdy właśnie przeszliśmy na inny sezon (trzeba odtworzyć stan w pamięci)
    async ensureSeason(season: SeasonInfo): Promise<boolean> {
        if (this.seasonNumber === season.number) return false;
        const existing = await this.ds.manager.findOneBy(SeasonEntity, {number: season.number});
        if (!existing) {
            await this.resetMarket();
            // jeśli serwer wstał w trakcie sezonu, nie wypłacamy wstecz zaległych rat dywidend
            await this.ds.manager.save(this.ds.manager.create(SeasonEntity, {
                number: season.number,
                startIso: new Date(season.start).toISOString(),
                endIso: new Date(season.end).toISOString(),
                dividendsPaid: this.seasons.dividendsDue(season),
            }));
            console.log(`[market] nowy sezon ${season.number} - rynek zresetowany`);
        }
        this.seasonNumber = season.number;
        return true;
    }

    private async resetMarket() {
        await this.ds.transaction(async manager => {
            await manager.createQueryBuilder().delete().from(CompanyPriceEntity).execute();
            await manager.createQueryBuilder().delete().from(MarketEventStepEntity).execute();

            const existing = await manager.find(CompanyEntity);
            const byTicker = new Map(existing.map(c => [c.ticker, c]));
            for (const seed of companySeeds) {
                const current = byTicker.get(seed.ticker);
                const company = await manager.save(current ? resetCompanyToSeed(current, seed) : buildCompanyEntity(seed));
                await manager.save(this.backfillHistory(company));
            }
        });
        this.paths.clear();
        this.priceCache.clear();
    }

    // Losowy spacer wstecz od ceny startowej - żeby wykresy nie startowały puste
    private backfillHistory(company: CompanyEntity): CompanyPriceEntity[] {
        const {backfillPoints: n, tickMs} = this.config.market;
        const vol = typeProfile(company.type).volatility * 1.5;
        const now = Date.now();
        const prices: number[] = [company.price];
        for (let i = 1; i < n; i++) {
            const change = (Math.random() * 2 - 1) * vol;
            prices.unshift(Math.max(0.5, round2(prices[0] / (1 + change))));
        }
        return prices.map((price, i) => this.ds.manager.create(CompanyPriceEntity, {
            ticker: company.ticker,
            price,
            dateIso: new Date(now - (n - 1 - i) * tickMs).toISOString(),
            company: {id: company.id} as CompanyEntity,
        }));
    }

    // Po restarcie: wczytaj trwające ścieżki newsów i ostatnie ceny do pamięci
    async restoreState() {
        const nowIso = new Date().toISOString();
        this.paths.clear();

        const activeEvents = await this.ds.manager.find(MarketEventEntity, {
            where: {endsAtIso: MoreThan(nowIso), seasonNumber: this.currentSeasonNumber},
            order: {dateIso: 'ASC'},
        });
        for (const event of activeEvents) {
            const steps = await this.ds.manager.find(MarketEventStepEntity, {
                where: {marketEventId: event.id},
                order: {dateIso: 'ASC'},
            });
            const byTicker = new Map<string, MarketEventStepEntity[]>();
            for (const step of steps) {
                byTicker.set(step.ticker, [...(byTicker.get(step.ticker) ?? []), step]);
            }
            byTicker.forEach((tickerSteps, ticker) => this.paths.set(ticker, event.id, tickerSteps));
        }

        const companies = await this.ds.manager.find(CompanyEntity);
        for (const company of companies) {
            const history = await this.ds.manager.find(CompanyPriceEntity, {
                where: {ticker: company.ticker},
                order: {dateIso: 'DESC'},
                take: this.config.market.recentPricesLimit,
            });
            this.priceCache.set(company.ticker, history.reverse().map(h => ({dateIso: h.dateIso, price: h.price})));
        }
    }
}
