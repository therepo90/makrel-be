import {inject, injectable} from "inversify";
import {EntityManager, In, MoreThanOrEqual} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {TradeEntity, TradeSide} from "../entities/trade.entity";
import {MarketEventEffect} from "../models/market-event-code";

export type ReactionVerdict = 'GOOD' | 'BAD' | 'NEUTRAL';

export interface Reaction {
    eventId: string;
    message: string;
    effect: string;
    kind: string;
    code: string | null;
    verdict: ReactionVerdict;
}

// Pierwsza transakcja na spółce po świeżym newsie (jej własnym albo rynkowym) jest oceniana:
// kupno po dobrym lub sprzedaż po złym newsie = trafna reakcja.
@injectable()
export class ReactionEvaluator {
    constructor(@inject(TYPES.Config) private readonly config: AppConfig) {
    }

    async evaluate(manager: EntityManager, playerId: string, company: CompanyEntity, side: TradeSide, seasonNumber: number): Promise<Reaction | null> {
        const windowStartIso = new Date(Date.now() - this.config.game.reactionWindowMs).toISOString();
        const event = await manager.findOne(MarketEventEntity, {
            where: [
                {ticker: company.ticker, seasonNumber, dateIso: MoreThanOrEqual(windowStartIso)},
                {isGlobal: true, seasonNumber, kind: In(['EARNINGS', 'SENTIMENT']), dateIso: MoreThanOrEqual(windowStartIso)},
            ],
            order: {dateIso: 'DESC'},
        });
        if (!event) return null;

        const alreadyReacted = await manager.findOneBy(TradeEntity, {playerId, reactedToEventId: event.id});
        if (alreadyReacted) return null;

        let verdict: ReactionVerdict = 'NEUTRAL';
        if (event.effect === MarketEventEffect.POSITIVE) verdict = side === TradeSide.BUY ? 'GOOD' : 'BAD';
        if (event.effect === MarketEventEffect.NEGATIVE) verdict = side === TradeSide.SELL ? 'GOOD' : 'BAD';

        return {
            eventId: event.id,
            message: event.message,
            effect: event.effect,
            kind: event.kind ?? 'EARNINGS',
            code: event.code ?? null,
            verdict,
        };
    }
}
