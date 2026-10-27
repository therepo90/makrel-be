import {inject, injectable} from "inversify";
import {DataSource, MoreThan} from "typeorm";
import {TYPES} from "../di/types";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {SeasonService} from "../season/season.service";
import {marketEventDefinition} from "../market/market-event-catalog";
import {pct, round2} from "../market/random";

export type EventScope = 'COMPANY' | 'MARKET';

// Odczyt newsów. Efekt i faktyczna zmiana kursu są ujawniane dopiero, gdy news zostanie oceniony
// (>= 30 min po publikacji) - wcześniej gracz musi sam ocenić, czy to dobra czy zła wiadomość.
@injectable()
export class EventQueryService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(SeasonService) private readonly seasons: SeasonService,
    ) {
    }

    async list(limit: number, afterIso: string | null) {
        const season = this.seasons.seasonAt();
        const events = await this.ds.manager.find(MarketEventEntity, {
            where: afterIso
                ? {seasonNumber: season.number, dateIso: MoreThan(afterIso)}
                : {seasonNumber: season.number},
            order: {dateIso: 'DESC'},
            take: Math.min(Math.max(limit, 1), 100),
        });
        const companies = await this.ds.manager.find(CompanyEntity);
        const byTicker = new Map(companies.map(c => [c.ticker, c]));
        return events.map(e => this.toDto(e, byTicker));
    }

    toDto(event: MarketEventEntity, companies: Map<string, CompanyEntity>) {
        const company = event.ticker ? companies.get(event.ticker) : undefined;
        const isPayout = event.kind === 'PAYOUT';
        // news jest oceniany dopiero po przetrawieniu (NewsResolutionService), wypłata dywidend od razu
        const resolved = isPayout || !!event.resolvedAtIso;
        const market = marketEventDefinition(event.code);
        const scope: EventScope = event.isGlobal ? 'MARKET' : 'COMPANY';
        let changePct: number | null = null;
        if (resolved && !isPayout) {
            if (event.actualChangePct !== null && event.actualChangePct !== undefined) {
                changePct = event.actualChangePct;
            } else if (!event.isGlobal && event.startingPrice) {
                changePct = pct(event.targetPrice, event.startingPrice);
            } else if (event.isGlobal && event.code) {
                // dla newsów rynkowych: średnia zmiana kursów wszystkich spółek
                changePct = round2((Math.exp(Number(event.priceEffectFactor01) || 0) - 1) * 100);
            }
        }
        return {
            id: event.id,
            scope,
            code: event.code ?? null,
            title: market?.title ?? null,
            ticker: event.ticker ?? null,
            isGlobal: !!event.isGlobal,
            kind: event.kind ?? 'EARNINGS',
            companyName: company?.name ?? (event.isGlobal ? (isPayout ? 'Dywidendy' : 'Cały rynek') : event.ticker),
            emoji: company?.emoji ?? (isPayout ? '💰' : market?.emoji ?? (event.isGlobal ? '🌊' : '📰')),
            message: event.message,
            dateIso: event.dateIso,
            endsAtIso: event.endsAtIso ?? null,
            resolved,
            // faktyczny wynik (w którą stronę poszedł kurs), a nie zamiar generatora
            effect: resolved ? (event.outcome ?? event.effect) : null,
            changePct,
        };
    }
}
