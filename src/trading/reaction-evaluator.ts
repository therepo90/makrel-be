import {inject, injectable} from "inversify";
import {EntityManager, In, IsNull, MoreThanOrEqual} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {TradeEntity} from "../entities/trade.entity";
import {ReactionVerdict} from "../market/news-outcome";

export type {ReactionVerdict} from "../market/news-outcome";

export interface Reaction {
    eventId: string;
    message: string;
    // efekt newsa jest nieznany, dopóki news nie zostanie oceniony (inaczej mała transakcja zdradzałaby wynik)
    effect: string | null;
    kind: string;
    code: string | null;
    verdict: ReactionVerdict;
    // kiedy news zostanie oceniony, a gracz dostanie XP za trafną reakcję
    resolvesAtIso: string | null;
}

// Pierwsza transakcja na spółce po świeżym newsie (jej własnym albo rynkowym) to reakcja na ten news.
// Werdykt (kupno przed wzrostem / sprzedaż przed spadkiem = trafna) zapada dopiero przy ocenie newsa
// w NewsResolutionService - tutaj tylko zapamiętujemy, na który news gracz zareagował.
@injectable()
export class ReactionEvaluator {
    constructor(@inject(TYPES.Config) private readonly config: AppConfig) {
    }

    async evaluate(manager: EntityManager, playerId: string, company: CompanyEntity, seasonNumber: number): Promise<Reaction | null> {
        const windowStartIso = new Date(Date.now() - this.config.game.reactionWindowMs).toISOString();
        const event = await manager.findOne(MarketEventEntity, {
            where: [
                {ticker: company.ticker, seasonNumber, resolvedAtIso: IsNull(), dateIso: MoreThanOrEqual(windowStartIso)},
                {isGlobal: true, seasonNumber, resolvedAtIso: IsNull(), kind: In(['EARNINGS', 'SENTIMENT']), dateIso: MoreThanOrEqual(windowStartIso)},
            ],
            order: {dateIso: 'DESC'},
        });
        if (!event) return null;

        const alreadyReacted = await manager.findOneBy(TradeEntity, {playerId, reactedToEventId: event.id});
        if (alreadyReacted) return null;

        return {
            eventId: event.id,
            message: event.message,
            effect: null,
            kind: event.kind ?? 'EARNINGS',
            code: event.code ?? null,
            verdict: 'PENDING',
            resolvesAtIso: event.endsAtIso ?? null,
        };
    }
}
