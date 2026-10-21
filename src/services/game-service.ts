import {EntityManager, In, MoreThan, MoreThanOrEqual} from "typeorm";
import {getDataSource} from "../container";
import {CompanyEntity} from "../entities/company";
import {CompanyPriceEntity} from "../entities/company-price";
import {MarketEventEntity} from "../entities/market-event.entity";
import {PlayerEntity} from "../entities/player.entity";
import {PositionEntity} from "../entities/position.entity";
import {TradeEntity, TradeSide} from "../entities/trade.entity";
import {AccountEntity} from "../entities/account.entity";
import {HttpError} from "../api/http";
import {MarketEngine} from "../market/market-engine";
import {COMPANY_TYPE_PROFILES, typeProfile} from "../models/companyType";
import {MarketEventEffect} from "../models/market-event-code";
import {gameConfig, SeasonInfo, seasonAt, tradeFee} from "../config/game-config";
import {dividendYield, fairValue, peRatio, valuation} from "../market/valuation";

// Ile czasu po newsie transakcja liczy się jako "reakcja" na niego
const REACTION_WINDOW_MS = Number(process.env.REACTION_WINDOW_MS) || 3 * 60 * 1000;
// Okno, z którego liczymy zmianę % na liście spółek
const CHANGE_WINDOW_MS = 5 * 60 * 1000;

const XP = {
    TRADE: 5,
    FIRST_TRADE_OF_DAY: 10,
    GOOD_REACTION: 25,
    PROFIT_MAX: 30,
};

const LEVEL_TITLES = ['Narybek', 'Płotka', 'Śledź', 'Makrela', 'Tuńczyk', 'Barakuda', 'Rekin', 'Orka', 'Wieloryb'];
const FISH_NAMES = ['Makrela', 'Płotka', 'Dorsz', 'Śledź', 'Sardynka', 'Flądra', 'Okoń', 'Szprotka', 'Karaś', 'Sielawa'];

// Sztuczni rywale w rankingu (wyłączalne: LEADERBOARD_BOTS=false). Stopa zwrotu faluje w trakcie cyklu.
const BOTS = [
    {nickname: 'Wieloryb Waldek', trend: 0.18, amp: 0.04, period: 37, phase: 0.3, level: 9},
    {nickname: 'Rekin Ryszard', trend: 0.12, amp: 0.06, period: 23, phase: 1.1, level: 7},
    {nickname: 'Ośmiornica Ola', trend: 0.07, amp: 0.03, period: 31, phase: 2.2, level: 6},
    {nickname: 'Krewetka z Wall Street', trend: 0.03, amp: 0.08, period: 17, phase: 0.8, level: 5},
    {nickname: 'Sum Sylwek', trend: 0.01, amp: 0.02, period: 41, phase: 4.1, level: 4},
    {nickname: 'Taksówkarz Flądra', trend: -0.05, amp: 0.1, period: 13, phase: 3.3, level: 3},
    {nickname: 'Płotka Zenek', trend: -0.08, amp: 0.03, period: 29, phase: 5.0, level: 2},
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const pct = (now: number, before: number) => (before ? round2(((now - before) / before) * 100) : 0);
const todayKey = (date = new Date()) => date.toISOString().slice(0, 10);

export function levelInfo(xp: number) {
    // Poziom L zaczyna się od 50*L*(L-1) XP: 0, 100, 300, 600, 1000, ...
    let level = 1;
    while (50 * level * (level + 1) <= xp) level++;
    return {
        level,
        levelTitle: LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)],
        levelStartXp: 50 * (level - 1) * level,
        nextLevelXp: 50 * level * (level + 1),
    };
}

export class GameService {
    constructor(private readonly engine: MarketEngine) {
    }

    // ---------------------------------------------------------------- cykl i ustawienia

    seasonDto(season: SeasonInfo = seasonAt()) {
        const now = Date.now();
        const interval = gameConfig.seasonLengthMs / gameConfig.dividendPayouts;
        let nextDividendIso: string | null = null;
        if (season.status === 'OPEN') {
            const next = season.start + (Math.floor((now - season.start) / interval) + 1) * interval;
            nextDividendIso = next <= season.end ? new Date(next).toISOString() : null;
        }
        return {
            number: season.number,
            status: season.status,
            startIso: new Date(season.start).toISOString(),
            endIso: new Date(season.end).toISOString(),
            nextStartIso: season.nextStart ? new Date(season.nextStart).toISOString() : null,
            breakHours: Math.round(gameConfig.seasonBreakMs / 360000) / 10,
            nowIso: new Date(now).toISOString(),
            repeats: gameConfig.seasonRepeat,
            nextDividendIso,
            dividendPayouts: gameConfig.dividendPayouts,
            startingCash: gameConfig.startingCash,
            feePct: round2(gameConfig.feeRate * 100 * 100) / 100,
            feeMin: gameConfig.feeMin,
        };
    }

    meta() {
        return {
            season: this.seasonDto(),
            types: Object.values(COMPANY_TYPE_PROFILES).map(p => ({
                type: p.type,
                label: p.label,
                emoji: p.emoji,
                description: p.description,
                fairPe: p.fairPe,
                risk: p.risk,
            })),
        };
    }

    // ---------------------------------------------------------------- spółki

    async listCompanies() {
        const companies = await getDataSource().manager.find(CompanyEntity, {order: {ticker: 'ASC'}});
        return companies.map(c => this.companyDto(c));
    }

    async companyDetail(ticker: string, points: number, deviceId: string | null) {
        const ds = getDataSource();
        const season = seasonAt();
        const company = await ds.manager.findOneBy(CompanyEntity, {ticker: ticker.toUpperCase()});
        if (!company) throw new HttpError(404, 'Nie ma takiej spółki na rafie');

        const history = await ds.manager.find(CompanyPriceEntity, {
            where: {ticker: company.ticker},
            order: {dateIso: 'DESC'},
            take: Math.min(Math.max(points, 10), 720),
        });
        const events = await ds.manager.find(MarketEventEntity, {
            where: [
                {ticker: company.ticker, seasonNumber: season.number},
                {isGlobal: true, seasonNumber: season.number, kind: In(['EARNINGS', 'SENTIMENT'])},
            ],
            order: {dateIso: 'DESC'},
            take: 15,
        });

        let position = null;
        if (deviceId) {
            const player = await this.getOrCreatePlayer(deviceId);
            const pos = await ds.manager.findOneBy(PositionEntity, {
                playerId: player.id, seasonNumber: season.number, ticker: company.ticker,
            });
            if (pos) position = this.positionDto(pos, company);
        }

        const companies = new Map([[company.ticker, company]]);
        return {
            ...this.companyDto(company),
            history: history.reverse().map(h => ({dateIso: h.dateIso, price: h.price})),
            events: events.map(e => this.eventDto(e, companies)),
            position,
        };
    }

    private companyDto(company: CompanyEntity) {
        const recent = this.engine.getRecentPrices(company.ticker);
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

    // ---------------------------------------------------------------- wydarzenia

    async listEvents(limit: number, afterIso: string | null) {
        const ds = getDataSource();
        const season = seasonAt();
        const events = await ds.manager.find(MarketEventEntity, {
            where: afterIso
                ? {seasonNumber: season.number, dateIso: MoreThan(afterIso)}
                : {seasonNumber: season.number},
            order: {dateIso: 'DESC'},
            take: Math.min(Math.max(limit, 1), 100),
        });
        const companies = await this.companiesByTicker();
        return events.map(e => this.eventDto(e, companies));
    }

    // Efekt i faktyczna zmiana kursu są ujawniane dopiero, gdy rynek "przetrawi" news -
    // wcześniej gracz musi sam ocenić, czy to dobra czy zła wiadomość.
    private eventDto(event: MarketEventEntity, companies: Map<string, CompanyEntity>) {
        const company = event.ticker ? companies.get(event.ticker) : undefined;
        const resolved = !event.endsAtIso || Date.parse(event.endsAtIso) <= Date.now();
        const isPayout = event.kind === 'PAYOUT';
        return {
            id: event.id,
            ticker: event.ticker ?? null,
            isGlobal: !!event.isGlobal,
            kind: event.kind ?? 'EARNINGS',
            companyName: company?.name ?? (event.isGlobal ? (isPayout ? 'Dywidendy' : 'Cała rafa') : event.ticker),
            emoji: company?.emoji ?? (isPayout ? '💰' : event.isGlobal ? '🌊' : '📰'),
            message: event.message,
            dateIso: event.dateIso,
            endsAtIso: event.endsAtIso ?? null,
            resolved,
            effect: resolved ? event.effect : null,
            changePct: resolved && !event.isGlobal && event.startingPrice
                ? pct(event.targetPrice, event.startingPrice)
                : null,
        };
    }

    private async companiesByTicker(manager: EntityManager = getDataSource().manager) {
        const companies = await manager.find(CompanyEntity);
        return new Map(companies.map(c => [c.ticker, c]));
    }

    // ---------------------------------------------------------------- gracz i konto

    async getOrCreatePlayer(deviceId: string): Promise<PlayerEntity> {
        if (deviceId.length > 100) throw new HttpError(400, 'Za długie id urządzenia');
        const ds = getDataSource();
        const existing = await ds.manager.findOneBy(PlayerEntity, {deviceId});
        if (existing) return existing;

        const player = ds.manager.create(PlayerEntity, {
            deviceId,
            nickname: `${FISH_NAMES[Math.floor(Math.random() * FISH_NAMES.length)]} #${Math.floor(1000 + Math.random() * 9000)}`,
            xp: 0,
            streak: 0,
            lastTradeDay: null,
            tradesCount: 0,
        });
        try {
            return await ds.manager.save(player);
        } catch (e) {
            // równoległe pierwsze zapytania z tego samego urządzenia
            const again = await ds.manager.findOneBy(PlayerEntity, {deviceId});
            if (again) return again;
            throw e;
        }
    }

    // Konto w bieżącym cyklu - zakładane przy pierwszej wizycie (dołączyć można w trakcie cyklu)
    private async getOrCreateAccount(player: PlayerEntity, season: SeasonInfo): Promise<AccountEntity> {
        const ds = getDataSource();
        const existing = await ds.manager.findOneBy(AccountEntity, {playerId: player.id, seasonNumber: season.number});
        if (existing) return existing;
        const account = ds.manager.create(AccountEntity, {
            playerId: player.id,
            seasonNumber: season.number,
            cash: gameConfig.startingCash,
            startingCash: gameConfig.startingCash,
            dividendsReceived: 0,
            feesPaid: 0,
        });
        try {
            return await ds.manager.save(account);
        } catch (e) {
            const again = await ds.manager.findOneBy(AccountEntity, {playerId: player.id, seasonNumber: season.number});
            if (again) return again;
            throw e;
        }
    }

    async me(deviceId: string) {
        const player = await this.getOrCreatePlayer(deviceId);
        const account = await this.getOrCreateAccount(player, seasonAt());
        return this.playerSummary(player, account);
    }

    async updateMe(deviceId: string, body: any) {
        const player = await this.getOrCreatePlayer(deviceId);
        if (typeof body?.nickname === 'string') {
            const nickname = body.nickname.trim();
            if (nickname.length < 2 || nickname.length > 24) {
                throw new HttpError(400, 'Nick musi mieć od 2 do 24 znaków');
            }
            player.nickname = nickname;
            await getDataSource().manager.save(player);
        }
        return this.me(deviceId);
    }

    private async playerSummary(player: PlayerEntity, account: AccountEntity, manager: EntityManager = getDataSource().manager) {
        const positions = await manager.findBy(PositionEntity, {playerId: player.id, seasonNumber: account.seasonNumber});
        const companies = await this.companiesByTicker(manager);
        const positionsValue = round2(positions.reduce((sum, p) => sum + p.quantity * (companies.get(p.ticker)?.price ?? 0), 0));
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
    private currentStreak(player: PlayerEntity) {
        if (!player.lastTradeDay) return 0;
        const yesterday = todayKey(new Date(Date.now() - 24 * 3600 * 1000));
        return player.lastTradeDay >= yesterday ? player.streak : 0;
    }

    // ---------------------------------------------------------------- portfel

    async portfolio(deviceId: string) {
        const ds = getDataSource();
        const season = seasonAt();
        const player = await this.getOrCreatePlayer(deviceId);
        const account = await this.getOrCreateAccount(player, season);
        const positions = await ds.manager.find(PositionEntity, {
            where: {playerId: player.id, seasonNumber: season.number},
            order: {ticker: 'ASC'},
        });
        const companies = await this.companiesByTicker();
        const trades = await ds.manager.find(TradeEntity, {
            where: {playerId: player.id, seasonNumber: season.number},
            order: {dateIso: 'DESC'},
            take: 15,
        });
        return {
            me: await this.playerSummary(player, account),
            positions: positions
                .map(p => this.positionDto(p, companies.get(p.ticker)))
                .sort((a, b) => b.value - a.value),
            recentTrades: trades.map(t => this.tradeDto(t, companies.get(t.ticker))),
        };
    }

    private positionDto(position: PositionEntity, company?: CompanyEntity) {
        const price = company?.price ?? 0;
        const value = round2(position.quantity * price);
        const cost = position.quantity * position.avgPrice;
        const dps = Number(company?.dividendPerShare) || 0;
        return {
            ticker: position.ticker,
            name: company?.name ?? position.ticker,
            emoji: company?.emoji ?? '🐟',
            quantity: position.quantity,
            avgPrice: round2(position.avgPrice),
            price,
            value,
            profit: round2(value - cost),
            profitPct: pct(value, cost),
            // ile ta pozycja dostanie z jednej raty dywidendy
            dividendPerPayout: round2((position.quantity * dps) / gameConfig.dividendPayouts),
        };
    }

    private tradeDto(trade: TradeEntity, company?: CompanyEntity) {
        return {
            id: trade.id,
            ticker: trade.ticker,
            name: company?.name ?? trade.ticker,
            emoji: company?.emoji ?? '🐟',
            side: trade.side,
            quantity: trade.quantity,
            price: trade.price,
            total: trade.total,
            fee: trade.fee,
            realizedProfit: trade.realizedProfit,
            xpGained: trade.xpGained,
            dateIso: trade.dateIso,
        };
    }

    // ---------------------------------------------------------------- handel

    async trade(deviceId: string, body: any) {
        const ticker = typeof body?.ticker === 'string' ? body.ticker.toUpperCase() : '';
        const side = body?.side === TradeSide.BUY || body?.side === TradeSide.SELL ? body.side as TradeSide : null;
        const quantity = Number(body?.quantity);
        if (!ticker) throw new HttpError(400, 'Podaj spółkę');
        if (!side) throw new HttpError(400, 'Strona transakcji musi być BUY albo SELL');
        if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 1_000_000) {
            throw new HttpError(400, 'Ilość akcji musi być dodatnią liczbą całkowitą');
        }

        const season = seasonAt();
        if (season.status === 'UPCOMING') {
            throw new HttpError(400, `Giełda jeszcze zamknięta. Otwarcie: ${new Date(season.start).toLocaleString('pl-PL', {timeZone: 'Europe/Warsaw'})}`);
        }
        if (season.status === 'BREAK' && season.nextStart) {
            throw new HttpError(400, `Przerwa między cyklami. Następny start: ${new Date(season.nextStart).toLocaleString('pl-PL', {timeZone: 'Europe/Warsaw'})}`);
        }
        if (season.status === 'FINISHED') {
            throw new HttpError(400, 'Cykl inwestowania się zakończył. Sprawdź ranking!');
        }

        const player = await this.getOrCreatePlayer(deviceId);
        await this.getOrCreateAccount(player, season);
        const ds = getDataSource();

        return ds.transaction(async manager => {
            const me = await manager.findOne(PlayerEntity, {
                where: {id: player.id},
                lock: {mode: 'pessimistic_write'},
            });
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
            const fee = tradeFee(total);
            let position = await manager.findOneBy(PositionEntity, {playerId: me.id, seasonNumber: season.number, ticker});
            let realizedProfit: number | null = null;
            const xpBreakdown: { label: string; xp: number }[] = [{label: 'Transakcja', xp: XP.TRADE}];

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

            // passa dni z transakcją (jak dni nauki w Duolingo)
            const today = todayKey();
            if (me.lastTradeDay !== today) {
                const yesterday = todayKey(new Date(Date.now() - 24 * 3600 * 1000));
                me.streak = me.lastTradeDay === yesterday ? me.streak + 1 : 1;
                me.lastTradeDay = today;
                xpBreakdown.push({label: `Pierwsza transakcja dnia (passa ${me.streak} 🔥)`, xp: XP.FIRST_TRADE_OF_DAY});
            }

            const reaction = await this.evaluateReaction(manager, me.id, company, side, season.number);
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

            const levelAfter = levelInfo(me.xp).level;
            return {
                trade: this.tradeDto(trade, company),
                xpGained,
                xpBreakdown,
                reaction,
                levelUp: levelAfter > levelBefore,
                me: await this.playerSummary(me, account, manager),
            };
        });
    }

    // Pierwsza transakcja na spółce po świeżym newsie jest oceniana: kupno po dobrym
    // lub sprzedaż po złym newsie = trafna reakcja.
    private async evaluateReaction(manager: EntityManager, playerId: string, company: CompanyEntity, side: TradeSide, seasonNumber: number) {
        const windowStartIso = new Date(Date.now() - REACTION_WINDOW_MS).toISOString();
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

        let verdict: 'GOOD' | 'BAD' | 'NEUTRAL' = 'NEUTRAL';
        if (event.effect === MarketEventEffect.POSITIVE) verdict = side === TradeSide.BUY ? 'GOOD' : 'BAD';
        if (event.effect === MarketEventEffect.NEGATIVE) verdict = side === TradeSide.SELL ? 'GOOD' : 'BAD';

        return {
            eventId: event.id,
            message: event.message,
            effect: event.effect,
            kind: event.kind ?? 'EARNINGS',
            verdict,
        };
    }

    // ---------------------------------------------------------------- ranking

    // Ranking graczy wg stopy zwrotu w bieżącym cyklu
    async leaderboard(deviceId: string | null) {
        const ds = getDataSource();
        const season = seasonAt();
        const accounts = await ds.manager.findBy(AccountEntity, {seasonNumber: season.number});
        const playerIds = accounts.map(a => a.playerId);
        const players = playerIds.length ? await ds.manager.findBy(PlayerEntity, {id: In(playerIds)}) : [];
        const playersById = new Map(players.map(p => [p.id, p]));
        const positions = playerIds.length
            ? await ds.manager.findBy(PositionEntity, {seasonNumber: season.number, playerId: In(playerIds)})
            : [];
        const companies = await this.companiesByTicker();

        const valueByPlayer = new Map<string, number>();
        for (const p of positions) {
            valueByPlayer.set(p.playerId, (valueByPlayer.get(p.playerId) ?? 0) + p.quantity * (companies.get(p.ticker)?.price ?? 0));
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
                    isBot: false,
                };
            })
            .filter((e): e is NonNullable<typeof e> => e !== null);

        if (gameConfig.leaderboardBots) {
            // im dalej w cyklu, tym bardziej boty "odjeżdżają" od zera
            const progress = Math.min(1, Math.max(0, (Date.now() - season.start) / gameConfig.seasonLengthMs));
            const minutes = Date.now() / 60000;
            for (const bot of BOTS) {
                const returnFraction = progress * bot.trend + progress * bot.amp * Math.sin(minutes / bot.period + bot.phase);
                const totalValue = round2(gameConfig.startingCash * (1 + returnFraction));
                entries.push({
                    nickname: bot.nickname,
                    totalValue,
                    returnPct: pct(totalValue, gameConfig.startingCash),
                    level: bot.level,
                    isMe: false,
                    isBot: true,
                });
            }
        }

        const ranked = entries
            .sort((a, b) => b.returnPct - a.returnPct || b.totalValue - a.totalValue)
            .map((e, i) => ({rank: i + 1, ...e}));
        const top = ranked.slice(0, 20);
        const meEntry = ranked.find(e => e.isMe);
        if (meEntry && !top.includes(meEntry)) top.push(meEntry);
        return {season: this.seasonDto(season), entries: top};
    }
}
