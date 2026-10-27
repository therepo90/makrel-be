import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {PositionEntity} from "../entities/position.entity";
import {TradeEntity} from "../entities/trade.entity";
import {SeasonService} from "../season/season.service";
import {PlayerService} from "../players/player.service";
import {positionDto, tradeDto} from "./portfolio.mappers";

// Portfel gracza w bieżącym sezonie: podsumowanie, pozycje, ostatnie transakcje.
@injectable()
export class PortfolioService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(PlayerService) private readonly players: PlayerService,
    ) {
    }

    async portfolio(deviceId: string) {
        const season = this.seasons.seasonAt();
        const player = await this.players.getOrCreatePlayer(deviceId);
        const account = await this.players.getOrCreateAccount(player, season);
        const positions = await this.ds.manager.find(PositionEntity, {
            where: {playerId: player.id, seasonNumber: season.number},
            order: {ticker: 'ASC'},
        });
        const companies = new Map((await this.ds.manager.find(CompanyEntity)).map(c => [c.ticker, c]));
        const trades = await this.ds.manager.find(TradeEntity, {
            where: {playerId: player.id, seasonNumber: season.number},
            order: {dateIso: 'DESC'},
            take: 15,
        });
        return {
            me: await this.players.summary(player, account),
            positions: positions
                .map(p => positionDto(p, companies.get(p.ticker), this.config.game.dividendPayouts))
                .sort((a, b) => b.value - a.value),
            recentTrades: trades.map(t => tradeDto(t, companies.get(t.ticker))),
        };
    }
}
