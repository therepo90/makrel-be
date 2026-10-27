import {inject, injectable} from "inversify";
import {DataSource, IsNull, LessThanOrEqual, Not} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import {PlayerEntity} from "../entities/player.entity";
import {TradeEntity} from "../entities/trade.entity";
import {EventKind} from "./event-templates";
import {MarketSeasonService} from "./market-season.service";
import {NewsOutcome} from "./news-outcome";

// Ocena newsów: gdy kurs przetrawi news (>= NEWS_RESOLVE_AFTER_MS), sprawdzamy, w którą stronę faktycznie
// poszedł kurs. Ten wynik jest ujawniany graczom, a za trafne reakcje (kupno przed wzrostem / sprzedaż
// przed spadkiem) dostają XP.
@injectable()
export class NewsResolutionService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(MarketSeasonService) private readonly marketSeason: MarketSeasonService,
    ) {
    }

    // Wywoływane co tick, po zapisaniu nowych cen
    async resolveDue(companies: CompanyEntity[]) {
        const due = await this.ds.manager.find(MarketEventEntity, {
            where: {
                seasonNumber: this.marketSeason.currentSeasonNumber,
                resolvedAtIso: IsNull(),
                endsAtIso: LessThanOrEqual(new Date().toISOString()),
                kind: Not(EventKind.PAYOUT),
            },
            order: {dateIso: 'ASC'},
        });
        if (!due.length) return;

        const prices = new Map(companies.map(c => [c.ticker, c.price]));
        for (const event of due) {
            await this.resolve(event, prices);
        }
    }

    private async resolve(event: MarketEventEntity, prices: Map<string, number>) {
        const changePct = NewsOutcome.averageChangePct(await this.startPrices(event, prices));
        const outcome = NewsOutcome.classify(changePct, this.config.market.newsNeutralThresholdPct);
        const xp = this.config.game.goodReactionXp;

        await this.ds.transaction(async manager => {
            event.resolvedAtIso = new Date().toISOString();
            event.outcome = outcome;
            event.actualChangePct = changePct;
            await manager.save(event);

            const trades = await manager.findBy(TradeEntity, {reactedToEventId: event.id, reactionVerdict: IsNull()});
            let good = 0;
            for (const trade of trades) {
                const verdict = NewsOutcome.verdict(trade.side, outcome);
                trade.reactionVerdict = verdict;
                if (verdict === 'GOOD') {
                    trade.reactionXp = xp;
                    good++;
                    // atomowo, żeby nie nadpisać XP z równoległej transakcji gracza
                    await manager.increment(PlayerEntity, {id: trade.playerId}, 'xp', xp);
                }
            }
            if (trades.length) await manager.save(trades);
            console.log(`[market] oceniono news ${event.ticker ?? 'RYNEK'}: ${outcome} (${changePct}%), trafne reakcje: ${good}/${trades.length}`);
        });
    }

    // Ceny w chwili newsa: pierwszy krok ścieżki każdej spółki, której news dotyczył
    private async startPrices(event: MarketEventEntity, prices: Map<string, number>) {
        if (!event.isGlobal && event.ticker && event.startingPrice) {
            return [{start: event.startingPrice, end: prices.get(event.ticker) ?? event.startingPrice}];
        }
        const steps = await this.ds.manager.find(MarketEventStepEntity, {
            where: {marketEventId: event.id},
            order: {dateIso: 'ASC'},
        });
        const firstByTicker = new Map<string, number>();
        for (const step of steps) {
            if (!firstByTicker.has(step.ticker)) firstByTicker.set(step.ticker, step.price);
        }
        return [...firstByTicker].map(([ticker, start]) => ({start, end: prices.get(ticker) ?? start}));
    }
}
