import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {PlayerEntity} from "../entities/player.entity";
import {AccountEntity} from "../entities/account.entity";
import {CompanyEntity} from "../entities/company";
import {PositionEntity} from "../entities/position.entity";
import {TradeEntity, TradeSide} from "../entities/trade.entity";
import {HttpError} from "../api/http-error";
import {SeasonInfo, SeasonService} from "../season/season.service";
import {PlayerService} from "../players/player.service";
import {levelInfo, todayKey} from "../players/levels";
import {tradeDto} from "../portfolio/portfolio.mappers";
import {pct, round2} from "../market/random";
import {ReactionEvaluator} from "./reaction-evaluator";
import {XP, XpItem} from "./xp";

export interface TradeRequest {
    ticker: string;
    side: TradeSide;
    quantity: number;
}

const plDate = (t: number) => new Date(t).toLocaleString('pl-PL', {timeZone: 'Europe/Warsaw'});

// Kupno i sprzedaż akcji z prowizją, XP, passą i oceną reakcji na newsy.
@injectable()
export class TradingService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(PlayerService) private readonly players: PlayerService,
        @inject(ReactionEvaluator) private readonly reactions: ReactionEvaluator,
    ) {
    }

    async trade(deviceId: string, request: TradeRequest) {
        const {ticker, side, quantity} = request;
        const season = this.seasons.seasonAt();
        this.assertMarketOpen(season);

        const player = await this.players.getOrCreatePlayer(deviceId);
        await this.players.getOrCreateAccount(player, season);

        return this.ds.transaction(async manager => {
            const me = await manager.findOne(PlayerEntity, {where: {id: player.id}, lock: {mode: 'pessimistic_write'}});
            const account = await manager.findOne(AccountEntity, {
                where: {playerId: player.id, seasonNumber: season.number},
                lock: {mode: 'pessimistic_write'},
            });
            if (!me || !account) throw new HttpError(404, 'Gracz odpłynął');
            const company = await manager.findOneBy(CompanyEntity, {ticker});
            if (!company) throw new HttpError(404, 'Nie ma takiej spółki na rafie');

            const levelBefore = levelInfo(me.xp).level;
            const price = company.price;
            const total = round2(price * quantity);
            const fee = this.seasons.tradeFee(total);
            let position = await manager.findOneBy(PositionEntity, {playerId: me.id, seasonNumber: season.number, ticker});
            let realizedProfit: number | null = null;
            const xpBreakdown: XpItem[] = [{label: 'Transakcja', xp: XP.TRADE}];

            if (side === TradeSide.BUY) {
                const cost = round2(total + fee);
                if (cost > account.cash) {
                    throw new HttpError(400, `Za mało muszelek. Masz ${account.cash.toFixed(2)}, potrzebujesz ${cost.toFixed(2)} (z prowizją).`);
                }
                account.cash = round2(account.cash - cost);
                // średnia cena zawiera prowizję - tyle naprawdę kosztowała akcja
                if (position) {
                    position.avgPrice = (position.quantity * position.avgPrice + cost) / (position.quantity + quantity);
                    position.quantity += quantity;
                } else {
                    position = manager.create(PositionEntity, {
                        playerId: me.id, seasonNumber: season.number, ticker, quantity, avgPrice: cost / quantity,
                    });
                }
                await manager.save(position);
            } else {
                if (!position || position.quantity < quantity) {
                    throw new HttpError(400, `Masz tylko ${position?.quantity ?? 0} akcji ${ticker}`);
                }
                const proceeds = round2(total - fee);
                realizedProfit = round2(proceeds - position.avgPrice * quantity);
                account.cash = round2(account.cash + proceeds);
                const profitPct = pct(proceeds / quantity, position.avgPrice);
                position.quantity -= quantity;
                if (position.quantity === 0) {
                    await manager.remove(position);
                } else {
                    await manager.save(position);
                }
                if (profitPct > 0) {
                    xpBreakdown.push({label: 'Sprzedaż z zyskiem', xp: Math.min(XP.PROFIT_MAX, Math.max(1, Math.round(profitPct)))});
                }
            }
            account.feesPaid = round2(account.feesPaid + fee);

            const streakBonus = this.updateStreak(me);
            if (streakBonus) xpBreakdown.push(streakBonus);

            const reaction = await this.reactions.evaluate(manager, me.id, company, side, season.number);
            if (reaction?.verdict === 'GOOD') {
                xpBreakdown.push({label: 'Trafna reakcja na news', xp: XP.GOOD_REACTION});
            }

            const xpGained = xpBreakdown.reduce((sum, item) => sum + item.xp, 0);
            me.xp += xpGained;
            me.tradesCount += 1;
            await manager.save(me);
            await manager.save(account);

            const trade = await manager.save(manager.create(TradeEntity, {
                playerId: me.id,
                seasonNumber: season.number,
                ticker,
                side,
                quantity,
                price,
                total,
                fee,
                realizedProfit,
                xpGained,
                reactedToEventId: reaction?.eventId ?? null,
                dateIso: new Date().toISOString(),
            }));

            return {
                trade: tradeDto(trade, company),
                xpGained,
                xpBreakdown,
                reaction,
                levelUp: levelInfo(me.xp).level > levelBefore,
                me: await this.players.summary(me, account, manager),
            };
        });
    }

    private assertMarketOpen(season: SeasonInfo) {
        if (season.status === 'UPCOMING') {
            throw new HttpError(400, `Giełda jeszcze zamknięta. Otwarcie: ${plDate(season.start)}`);
        }
        if (season.status === 'BREAK' && season.nextStart) {
            throw new HttpError(400, `Przerwa między cyklami. Następny start: ${plDate(season.nextStart)}`);
        }
        if (season.status === 'FINISHED') {
            throw new HttpError(400, 'Cykl inwestowania się zakończył. Sprawdź ranking!');
        }
    }

    // Passa dni z transakcją (jak dni nauki w Duolingo)
    private updateStreak(me: PlayerEntity): XpItem | null {
        const today = todayKey();
        if (me.lastTradeDay === today) return null;
        const yesterday = todayKey(new Date(Date.now() - 24 * 3600 * 1000));
        me.streak = me.lastTradeDay === yesterday ? me.streak + 1 : 1;
        me.lastTradeDay = today;
        return {label: `Pierwsza transakcja dnia (passa: ${me.streak} ${me.streak === 1 ? 'dzień' : 'dni'} z rzędu)`, xp: XP.FIRST_TRADE_OF_DAY};
    }
}
