import {inject, injectable} from "inversify";
import {DataSource, In} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {AccountEntity} from "../entities/account.entity";
import {PlayerEntity} from "../entities/player.entity";
import {PositionEntity} from "../entities/position.entity";
import {CompanyEntity} from "../entities/company";
import {SeasonService} from "../season/season.service";
import {levelInfo} from "../players/levels";
import {pct, round2} from "../market/random";

// Ranking graczy wg stopy zwrotu w bieżącym sezonie
@injectable()
export class LeaderboardService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
    ) {
    }

    async leaderboard(deviceId: string | null) {
        const season = this.seasons.seasonAt();
        const accounts = await this.ds.manager.findBy(AccountEntity, {seasonNumber: season.number});
        const playerIds = accounts.map(a => a.playerId);
        const players = playerIds.length ? await this.ds.manager.findBy(PlayerEntity, {id: In(playerIds)}) : [];
        const playersById = new Map(players.map(p => [p.id, p]));
        const positions = playerIds.length
            ? await this.ds.manager.findBy(PositionEntity, {seasonNumber: season.number, playerId: In(playerIds)})
            : [];
        const prices = new Map((await this.ds.manager.find(CompanyEntity)).map(c => [c.ticker, c.price]));

        const valueByPlayer = new Map<string, number>();
        for (const p of positions) {
            valueByPlayer.set(p.playerId, (valueByPlayer.get(p.playerId) ?? 0) + p.quantity * (prices.get(p.ticker) ?? 0));
        }

        const entries = accounts
            .map(account => {
                const player = playersById.get(account.playerId);
                if (!player) return null;
                const totalValue = round2(account.cash + (valueByPlayer.get(account.playerId) ?? 0));
                return {
                    nickname: player.nickname,
                    totalValue,
                    returnPct: pct(totalValue, account.startingCash),
                    level: levelInfo(player.xp).level,
                    isMe: player.deviceId === deviceId,
                    // boty (BotService) celowo wyglądają w aplikacji jak zwykli gracze - flaga jest tylko w bazie
                    isBot: false,
                };
            })
            .filter((e): e is NonNullable<typeof e> => e !== null);

        const ranked = entries
            .sort((a, b) => b.returnPct - a.returnPct || b.totalValue - a.totalValue)
            .map((e, i) => ({rank: i + 1, ...e}));
        const top = ranked.slice(0, 20);
        const meEntry = ranked.find(e => e.isMe);
        if (meEntry && !top.includes(meEntry)) top.push(meEntry);
        return {season: this.seasons.seasonDto(season), entries: top};
    }
}
