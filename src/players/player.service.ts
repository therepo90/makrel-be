import {inject, injectable} from "inversify";
import {DataSource, EntityManager} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {PlayerEntity} from "../entities/player.entity";
import {AccountEntity} from "../entities/account.entity";
import {PositionEntity} from "../entities/position.entity";
import {CompanyEntity} from "../entities/company";
import {HttpError} from "../api/http-error";
import {SeasonInfo, SeasonService} from "../season/season.service";
import {pct, round2} from "../market/random";
import {FISH_NAMES, levelInfo, todayKey} from "./levels";

// Gracze (rozpoznawani po id urządzenia) i ich konta w kolejnych sezonach.
@injectable()
export class PlayerService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
    ) {
    }

    async getOrCreatePlayer(deviceId: string): Promise<PlayerEntity> {
        const existing = await this.ds.manager.findOneBy(PlayerEntity, {deviceId});
        if (existing) return existing;

        const player = this.ds.manager.create(PlayerEntity, {
            deviceId,
            nickname: `${FISH_NAMES[Math.floor(Math.random() * FISH_NAMES.length)]} #${Math.floor(1000 + Math.random() * 9000)}`,
            xp: 0,
            streak: 0,
            lastTradeDay: null,
            tradesCount: 0,
        });
        try {
            return await this.ds.manager.save(player);
        } catch (e) {
            // równoległe pierwsze zapytania z tego samego urządzenia
            const again = await this.ds.manager.findOneBy(PlayerEntity, {deviceId});
            if (again) return again;
            throw e;
        }
    }

    // Konto w danym sezonie - zakładane przy pierwszej wizycie (dołączyć można w trakcie sezonu)
    async getOrCreateAccount(player: PlayerEntity, season: SeasonInfo): Promise<AccountEntity> {
        const existing = await this.ds.manager.findOneBy(AccountEntity, {playerId: player.id, seasonNumber: season.number});
        if (existing) return existing;
        const startingCash = this.config.game.startingCash;
        const account = this.ds.manager.create(AccountEntity, {
            playerId: player.id,
            seasonNumber: season.number,
            cash: startingCash,
            startingCash,
            dividendsReceived: 0,
            feesPaid: 0,
        });
        try {
            return await this.ds.manager.save(account);
        } catch (e) {
            const again = await this.ds.manager.findOneBy(AccountEntity, {playerId: player.id, seasonNumber: season.number});
            if (again) return again;
            throw e;
        }
    }

    async me(deviceId: string) {
        const player = await this.getOrCreatePlayer(deviceId);
        const account = await this.getOrCreateAccount(player, this.seasons.seasonAt());
        return this.summary(player, account);
    }

    async updateNickname(deviceId: string, nickname: string | undefined) {
        const player = await this.getOrCreatePlayer(deviceId);
        if (nickname !== undefined) {
            player.nickname = nickname;
            await this.ds.manager.save(player);
        }
        return this.me(deviceId);
    }

    async summary(player: PlayerEntity, account: AccountEntity, manager: EntityManager = this.ds.manager) {
        const positions = await manager.findBy(PositionEntity, {playerId: player.id, seasonNumber: account.seasonNumber});
        const companies = await manager.find(CompanyEntity);
        const prices = new Map(companies.map(c => [c.ticker, c.price]));
        const positionsValue = round2(positions.reduce((sum, p) => sum + p.quantity * (prices.get(p.ticker) ?? 0), 0));
        const totalValue = round2(account.cash + positionsValue);
        return {
            id: player.id,
            nickname: player.nickname,
            xp: player.xp,
            ...levelInfo(player.xp),
            streak: this.currentStreak(player),
            tradesCount: player.tradesCount,
            seasonNumber: account.seasonNumber,
            joinedIso: account.createdAt?.toISOString?.() ?? null,
            cash: account.cash,
            positionsValue,
            totalValue,
            startingCash: account.startingCash,
            profit: round2(totalValue - account.startingCash),
            returnPct: pct(totalValue, account.startingCash),
            dividendsReceived: account.dividendsReceived,
            feesPaid: account.feesPaid,
        };
    }

    // Passa wygasa, jeśli wczoraj nie było żadnej transakcji
    currentStreak(player: PlayerEntity) {
        if (!player.lastTradeDay) return 0;
        const yesterday = todayKey(new Date(Date.now() - 24 * 3600 * 1000));
        return player.lastTradeDay >= yesterday ? player.streak : 0;
    }

    static assertDeviceId(deviceId: string | null): string {
        if (!deviceId) throw new HttpError(400, 'Brak nagłówka X-Device-Id');
        return deviceId;
    }
}
