import {inject, injectable} from "inversify";
import {DataSource, EntityManager, In} from "typeorm";
import {TYPES} from "../di/types";
import {CompanyEntity} from "../entities/company";
import {CompanyPriceEntity} from "../entities/company-price";
import {MarketEventEntity} from "../entities/market-event.entity";
import {PositionEntity} from "../entities/position.entity";
import {HttpError} from "../api/http-error";
import {typeProfile} from "../models/companyType";
import {SeasonService} from "../season/season.service";
import {PriceHistoryCache} from "../market/price-history-cache";
import {dividendYield, fairValue, peRatio, valuation} from "../market/valuation";
import {pct, round2} from "../market/random";
import {EventQueryService} from "../events/event-query.service";
import {PlayerService} from "../players/player.service";
import {positionDto} from "../portfolio/portfolio.mappers";
import {AppConfig} from "../config/env";

// Okno, z którego liczymy zmianę % na liście spółek
const CHANGE_WINDOW_MS = 5 * 60 * 1000;

// Odczyt spółek: lista z mini-wykresami i szczegóły spółki.
@injectable()
export class CompanyQueryService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(PriceHistoryCache) private readonly priceCache: PriceHistoryCache,
        @inject(EventQueryService) private readonly events: EventQueryService,
        @inject(PlayerService) private readonly players: PlayerService,
    ) {
    }

    async byTicker(manager: EntityManager = this.ds.manager): Promise<Map<string, CompanyEntity>> {
        const companies = await manager.find(CompanyEntity);
        return new Map(companies.map(c => [c.ticker, c]));
    }

    async list() {
        const companies = await this.ds.manager.find(CompanyEntity, {order: {ticker: 'ASC'}});
        return companies.map(c => this.toDto(c));
    }

    async detail(ticker: string, points: number, deviceId: string | null) {
        const season = this.seasons.seasonAt();
        const company = await this.ds.manager.findOneBy(CompanyEntity, {ticker: ticker.toUpperCase()});
        if (!company) throw new HttpError(404, 'Nie ma takiej spółki na rafie');

        const history = await this.ds.manager.find(CompanyPriceEntity, {
            where: {ticker: company.ticker},
            order: {dateIso: 'DESC'},
            take: Math.min(Math.max(points, 10), 720),
        });
        const events = await this.ds.manager.find(MarketEventEntity, {
            where: [
                {ticker: company.ticker, seasonNumber: season.number},
                {isGlobal: true, seasonNumber: season.number, kind: In(['EARNINGS', 'SENTIMENT'])},
            ],
            order: {dateIso: 'DESC'},
            take: 15,
        });

        let position = null;
        if (deviceId) {
            const player = await this.players.getOrCreatePlayer(deviceId);
            const pos = await this.ds.manager.findOneBy(PositionEntity, {
                playerId: player.id, seasonNumber: season.number, ticker: company.ticker,
            });
            if (pos) position = positionDto(pos, company, this.config.game.dividendPayouts);
        }

        const companies = new Map([[company.ticker, company]]);
        return {
            ...this.toDto(company),
            history: history.reverse().map(h => ({dateIso: h.dateIso, price: h.price})),
            events: events.map(e => this.events.toDto(e, companies)),
            position,
        };
    }

    toDto(company: CompanyEntity) {
        const recent = this.priceCache.get(company.ticker);
        const windowStart = Date.now() - CHANGE_WINDOW_MS;
        const inWindow = recent.filter(p => Date.parse(p.dateIso) >= windowStart);
        const reference = inWindow[0] ?? recent[0];
        const profile = typeProfile(company.type);
        const eps = Number(company.eps) || 0;
        const dps = Number(company.dividendPerShare) || 0;
        const pe = peRatio(company);
        return {
            ticker: company.ticker,
            name: company.name,
            emoji: company.emoji,
            sector: company.sector,
            description: company.description,
            type: company.type,
            typeLabel: profile.label,
            typeEmoji: profile.emoji,
            risk: profile.risk,
            price: company.price,
            changePct: reference ? pct(company.price, reference.price) : 0,
            sparkline: (inWindow.length >= 2 ? inWindow : recent.slice(-60)).map(p => p.price),
            indicators: {
                // zysk całej firmy w mln (roczny) i na akcję
                profitMln: round2(eps * (Number(company.sharesMln) || 0)),
                eps: round2(eps),
                profitGrowthPct: round2((Number(company.profitGrowth) || 0) * 100),
                dividendPerShare: round2(dps),
                dividendYieldPct: round2(dividendYield(company) * 100),
                pe: pe === null ? null : round2(pe),
                fairPe: profile.fairPe,
                valuation: valuation(company),
                fairValue: round2(fairValue(company)),
            },
        };
    }
}
