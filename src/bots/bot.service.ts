import {inject, injectable} from "inversify";
import {DataSource, In, IsNull, MoreThanOrEqual, Not} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {PlayerEntity} from "../entities/player.entity";
import {PositionEntity} from "../entities/position.entity";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {TradeSide} from "../entities/trade.entity";
import {SeasonInfo, SeasonService} from "../season/season.service";
import {PlayerService} from "../players/player.service";
import {TradingService} from "../trading/trading.service";
import {pick, randBetween} from "../market/random";
import {BotProfile, BotRoster} from "./bot-roster";

// Sztuczni gracze, żeby rafa nie wyglądała na pustą. To zwykłe wiersze w tabeli player (isBot = true),
// które handlują przez TradingService jak każdy gracz: dostają XP, passę i miejsce w rankingu.
// Aplikacja nie odróżnia ich od ludzi.
@injectable()
export class BotService {
    private timer: NodeJS.Timeout | null = null;
    private running = false;
    private bots: BotProfile[] = [];

    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(PlayerService) private readonly players: PlayerService,
        @inject(TradingService) private readonly trading: TradingService,
    ) {
    }

    async start() {
        const {enabled, count, tickMs} = this.config.bots;
        if (!enabled || count === 0) {
            console.log('[bots] wyłączone');
            return;
        }
        this.bots = BotRoster.build(count);
        await this.ensurePlayers();
        this.timer = setInterval(() => this.safeTick(), tickMs);
        console.log(`[bots] ${this.bots.length} botów, ruch co ${tickMs}ms`);
    }

    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    // Zakłada brakujące boty i oznacza je w bazie; nicków już istniejących nie ruszamy
    private async ensurePlayers() {
        for (const bot of this.bots) {
            const player = await this.players.getOrCreatePlayer(bot.deviceId);
            if (!player.isBot || player.tradesCount === 0) {
                await this.ds.manager.update(PlayerEntity, {id: player.id}, {
                    isBot: true,
                    nickname: player.tradesCount === 0 ? bot.nickname : player.nickname,
                });
            }
        }
    }

    private async safeTick() {
        if (this.running) return;
        this.running = true;
        try {
            await this.tick();
        } catch (e) {
            console.error('[bots] błąd ticka', e);
        } finally {
            this.running = false;
        }
    }

    private async tick() {
        const season = this.seasons.seasonAt();
        if (season.status !== 'OPEN') return;

        const companies = await this.ds.manager.find(CompanyEntity);
        if (!companies.length) return;
        const windowStartIso = new Date(Date.now() - this.config.game.reactionWindowMs).toISOString();
        const freshNews = await this.ds.manager.find(MarketEventEntity, {
            where: [
                {ticker: Not(IsNull()), seasonNumber: season.number, resolvedAtIso: IsNull(), dateIso: MoreThanOrEqual(windowStartIso)},
                {isGlobal: true, seasonNumber: season.number, resolvedAtIso: IsNull(), kind: In(['EARNINGS', 'SENTIMENT']), dateIso: MoreThanOrEqual(windowStartIso)},
            ],
        });

        for (const bot of this.bots) {
            if (Math.random() >= bot.activity) continue;
            try {
                await this.act(bot, season, companies, freshNews);
            } catch {
                // np. za mało gotówki albo giełda właśnie się zamknęła - bot spróbuje następnym razem
            }
        }
    }

    private async act(bot: BotProfile, season: SeasonInfo, companies: CompanyEntity[], freshNews: MarketEventEntity[]) {
        const player = await this.players.getOrCreatePlayer(bot.deviceId);
        const account = await this.players.getOrCreateAccount(player, season);
        const positions = await this.ds.manager.findBy(PositionEntity, {playerId: player.id, seasonNumber: season.number});

        let ticker: string;
        let side: TradeSide;
        if (freshNews.length && Math.random() < 0.8) {
            // reakcja na news: dobry bot częściej zgaduje kierunek, w którym news popchnie kurs
            const event = pick(freshNews);
            ticker = event.isGlobal ? pick(companies).ticker : event.ticker;
            const up = BotService.newsPointsUp(event);
            side = (Math.random() < bot.skill) === up ? TradeSide.BUY : TradeSide.SELL;
        } else if (positions.length && Math.random() < 0.4) {
            // realizacja zysku / przetasowanie portfela
            ticker = pick(positions).ticker;
            side = TradeSide.SELL;
        } else {
            ticker = pick(companies).ticker;
            side = TradeSide.BUY;
        }

        const company = companies.find(c => c.ticker === ticker);
        if (!company) return;
        let quantity: number;
        if (side === TradeSide.BUY) {
            quantity = Math.floor((account.cash * bot.risk * randBetween(0.5, 1)) / company.price);
        } else {
            const held = positions.find(p => p.ticker === ticker)?.quantity ?? 0;
            quantity = Math.ceil(held * randBetween(0.3, 1));
        }
        if (quantity < 1) return;
        await this.trading.trade(bot.deviceId, {ticker, side, quantity});
    }

    // Kierunek, w który news pcha kurs (bot "zna" zamiar generatora - tak jak doświadczony gracz czyta news)
    static newsPointsUp(event: Pick<MarketEventEntity, 'isGlobal' | 'priceEffectFactor01' | 'targetPrice' | 'startingPrice'>): boolean {
        if (!event.isGlobal && event.targetPrice && event.startingPrice) {
            return event.targetPrice >= event.startingPrice;
        }
        return (Number(event.priceEffectFactor01) || 0) >= 0;
    }
}
