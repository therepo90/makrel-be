import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {SeasonEntity} from "../entities/season.entity";
import {CompanyEntity} from "../entities/company";
import {PositionEntity} from "../entities/position.entity";
import {AccountEntity} from "../entities/account.entity";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventEffect} from "../models/market-event-code";
import {SeasonInfo, SeasonService} from "../season/season.service";
import {EventKind, PAYOUT_MESSAGE} from "./event-templates";
import {round2} from "./random";

// Dywidenda roczna (= na cały sezon) wypłacana jest w ratach rozłożonych równo na sezon.
@injectable()
export class DividendService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
    ) {
    }

    async payIfDue(season: SeasonInfo) {
        const payouts = this.config.game.dividendPayouts;
        const due = this.seasons.dividendsDue(season);
        const seasonRow = await this.ds.manager.findOneBy(SeasonEntity, {number: season.number});
        if (!seasonRow || seasonRow.dividendsPaid >= due) return;

        const installments = due - seasonRow.dividendsPaid;
        const total = await this.ds.transaction(async manager => {
            const companies = await manager.find(CompanyEntity);
            const dpsByTicker = new Map(companies.map(c => [c.ticker, Number(c.dividendPerShare) || 0]));
            const positions = await manager.findBy(PositionEntity, {seasonNumber: season.number});
            const perPlayer = new Map<string, number>();
            for (const p of positions) {
                const dps = dpsByTicker.get(p.ticker) ?? 0;
                if (dps <= 0) continue;
                const amount = (p.quantity * dps * installments) / payouts;
                perPlayer.set(p.playerId, (perPlayer.get(p.playerId) ?? 0) + amount);
            }
            let sum = 0;
            // atomowe UPDATE ... SET cash = cash + x, żeby nie nadpisać równoległej transakcji gracza
            for (const [playerId, raw] of perPlayer) {
                const amount = round2(raw);
                if (amount <= 0) continue;
                await manager.createQueryBuilder()
                    .update(AccountEntity)
                    .set({
                        cash: () => `cash + ${amount}`,
                        dividendsReceived: () => `"dividendsReceived" + ${amount}`,
                    })
                    .where('"playerId" = :playerId AND "seasonNumber" = :season', {playerId, season: season.number})
                    .execute();
                sum += amount;
            }
            seasonRow.dividendsPaid = due;
            await manager.save(seasonRow);
            return sum;
        });

        const nowIso = new Date().toISOString();
        await this.ds.manager.save(this.ds.manager.create(MarketEventEntity, {
            ticker: null as any,
            isGlobal: true,
            kind: EventKind.PAYOUT,
            effect: MarketEventEffect.NEUTRAL,
            message: PAYOUT_MESSAGE,
            dateIso: nowIso,
            endsAtIso: nowIso,
            seasonNumber: season.number,
            priceEffectFactor01: 0,
        }));
        console.log(`[market] wypłacono dywidendy (rata ${due}/${payouts}): ${round2(total)} 🐚`);
    }
}
