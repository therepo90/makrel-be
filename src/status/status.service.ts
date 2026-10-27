import {inject, injectable} from "inversify";
import {DataSource, In, MoreThanOrEqual} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {PlayerEntity} from "../entities/player.entity";
import {AccountEntity} from "../entities/account.entity";
import {TradeEntity} from "../entities/trade.entity";
import {SeasonEntity} from "../entities/season.entity";
import {companySeeds} from "../runners/companies";
import {SeasonInfo, SeasonService} from "../season/season.service";
import {MarketEngine} from "../market/market-engine";
import {EventQueryService} from "../events/event-query.service";
import {PricePathStore} from "../market/price-path-store";
import {valuation} from "../market/valuation";
import {pct, round2} from "../market/random";

const packageVersion = (): string => {
    try {
        return require('../../package.json').version;
    } catch {
        return 'unknown';
    }
};

const formatDuration = (ms: number): string => {
    const totalMinutes = Math.max(0, Math.round(ms / 60000));
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    return [days && `${days} d`, (days || hours) && `${hours} h`, `${minutes} min`].filter(Boolean).join(' ');
};

// "Co się dzieje na rafie" - podgląd stanu gry dla dewelopera / admina: GET /api/status
@injectable()
export class StatusService {
    private readonly bootedAt = Date.now();

    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(MarketEngine) private readonly engine: MarketEngine,
        @inject(EventQueryService) private readonly events: EventQueryService,
        @inject(PricePathStore) private readonly paths: PricePathStore,
    ) {
    }

    async status() {
        const now = Date.now();
        const season = this.seasons.seasonAt(now);
        const seasonRow = await this.ds.manager.findOneBy(SeasonEntity, {number: season.number});
        const companies = await this.ds.manager.find(CompanyEntity, {order: {ticker: 'ASC'}});
        const byTicker = new Map(companies.map(c => [c.ticker, c]));
        const engine = this.engine.stats();

        const activeEvents = engine.activeEventIds.length
            ? await this.ds.manager.find(MarketEventEntity, {where: {id: In(engine.activeEventIds)}, order: {dateIso: 'DESC'}})
            : [];
        const recentEvents = await this.ds.manager.find(MarketEventEntity, {
            where: {seasonNumber: season.number},
            order: {dateIso: 'DESC'},
            take: 5,
        });
        const eventsInSeason = await this.ds.manager.countBy(MarketEventEntity, {seasonNumber: season.number});
        const marketEventsInSeason = await this.ds.manager.countBy(MarketEventEntity, {seasonNumber: season.number, isGlobal: true});

        const dayAgoIso = new Date(now - 24 * 3600 * 1000).toISOString();
        const [playersTotal, bots, playersInSeason, tradesInSeason, tradesLast24h] = await Promise.all([
            this.ds.manager.countBy(PlayerEntity, {isBot: false}),
            this.ds.manager.countBy(PlayerEntity, {isBot: true}),
            this.ds.manager.countBy(AccountEntity, {seasonNumber: season.number}),
            this.ds.manager.countBy(TradeEntity, {seasonNumber: season.number}),
            this.ds.manager.countBy(TradeEntity, {dateIso: MoreThanOrEqual(dayAgoIso)}),
        ]);

        // Indeks rafy: średnia zmiana kursów od startu sezonu, 1000 pkt = poziom startowy
        const ratios = companySeeds
            .map(seed => {
                const company = byTicker.get(seed.ticker);
                return company ? company.price / seed.price : null;
            })
            .filter((r): r is number => r !== null);
        const indexRatio = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 1;

        return {
            ok: true,
            summary: this.summary(season, now),
            nowIso: new Date(now).toISOString(),
            env: this.config.env,
            version: packageVersion(),
            uptime: formatDuration(now - this.bootedAt),
            season: {
                ...this.seasons.seasonDto(season),
                progressPct: round2(this.seasons.progress(season, now) * 100),
                dividendsPaid: seasonRow?.dividendsPaid ?? 0,
            },
            market: {
                ...engine,
                activeEventIds: undefined,
                index: {
                    value: round2(indexRatio * 1000),
                    changeSinceSeasonStartPct: round2((indexRatio - 1) * 100),
                },
                eventsInSeason,
                marketEventsInSeason,
                activeEvents: activeEvents.map(e => this.events.toDto(e, byTicker)),
                recentEvents: recentEvents.map(e => this.events.toDto(e, byTicker)),
                companies: companies.map(c => {
                    const seed = companySeeds.find(s => s.ticker === c.ticker);
                    return {
                        ticker: c.ticker,
                        type: c.type,
                        price: c.price,
                        changeSinceSeasonStartPct: seed ? pct(c.price, seed.price) : null,
                        valuation: valuation(c),
                        // czy kurs właśnie płynie po ścieżce po newsie
                        reactingToNews: this.paths.isActive(c.ticker, now),
                    };
                }),
            },
            players: {
                // prawdziwi gracze; boty liczone osobno (inSeason i transakcje obejmują jednych i drugich)
                total: playersTotal,
                bots,
                inSeason: playersInSeason,
                tradesInSeason,
                tradesLast24h,
            },
        };
    }

    // Jedno zdanie po ludzku: gdzie jesteśmy w harmonogramie
    private summary(season: SeasonInfo, now: number): string {
        const at = (t: number) => new Date(t).toLocaleString('pl-PL', {timeZone: 'Europe/Warsaw'});
        switch (season.status) {
            case 'UPCOMING':
                return `Giełda jeszcze zamknięta. Sezon ${season.number} startuje ${at(season.start)} (za ${formatDuration(season.start - now)}).`;
            case 'OPEN':
                return `Trwa sezon ${season.number}: ${Math.round(this.seasons.progress(season, now) * 100)}% za nami, do końca ${formatDuration(season.end - now)} (${at(season.end)}).`;
            case 'BREAK':
                return `Przerwa po sezonie ${season.number}. Sezon ${season.number + 1} startuje ${at(season.nextStart!)} (za ${formatDuration(season.nextStart! - now)}).`;
            case 'FINISHED':
                return `Ostatni sezon (${season.number}) zakończył się ${at(season.end)}. Kolejnych nie będzie (SEASON_REPEAT=false).`;
        }
    }
}
