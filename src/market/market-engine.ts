import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {CompanyPriceEntity} from "../entities/company-price";
import {MarketEventEntity} from "../entities/market-event.entity";
import {typeProfile} from "../models/companyType";
import {MarketEventCode} from "../models/market-event-code";
import {SeasonService} from "../season/season.service";
import {fairValue} from "./valuation";
import {MarketSeasonService} from "./market-season.service";
import {DividendService} from "./dividend.service";
import {PriceHistoryCache} from "./price-history-cache";
import {PricePathStore} from "./price-path-store";
import {CompanyEventGenerator} from "./company-event.generator";
import {MarketWideEventGenerator} from "./market-wide-event.generator";
import {gaussian, pick, randBetween, round2, round4} from "./random";

export interface FireEventOptions {
    // konkretna spółka
    ticker?: string;
    // news dotyczący całego rynku (opcjonalnie konkretny kod, np. CRASH)
    market?: boolean;
    code?: MarketEventCode;
}

// Serce symulacji: co TICK_MS przesuwa kursy, co EVENT_MIN_MS..EVENT_MAX_MS publikuje news,
// pilnuje cykli i dywidend.
@injectable()
export class MarketEngine {
    private tickTimer: NodeJS.Timeout | null = null;
    private eventTimer: NodeJS.Timeout | null = null;
    // Tick i newsy modyfikują te same spółki - wykonujemy je po kolei, żeby nie nadpisywać zmian
    private queue: Promise<unknown> = Promise.resolve();
    private tickQueued = false;

    // statystyki do /api/status
    private startedAt: number | null = null;
    private ticks = 0;
    private lastTickAt: number | null = null;
    private lastTickError: string | null = null;
    private nextEventAt: number | null = null;
    private eventsFired = 0;

    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(MarketSeasonService) private readonly marketSeason: MarketSeasonService,
        @inject(DividendService) private readonly dividends: DividendService,
        @inject(PriceHistoryCache) private readonly priceCache: PriceHistoryCache,
        @inject(PricePathStore) private readonly paths: PricePathStore,
        @inject(CompanyEventGenerator) private readonly companyEvents: CompanyEventGenerator,
        @inject(MarketWideEventGenerator) private readonly marketEvents: MarketWideEventGenerator,
    ) {
    }

    async start() {
        const season = this.seasons.seasonAt();
        await this.marketSeason.ensureSeason(season);
        await this.marketSeason.restoreState();
        const {tickMs, eventMinMs, eventMaxMs} = this.config.market;
        this.tickTimer = setInterval(() => this.safeTick(), tickMs);
        this.scheduleNextEvent();
        this.startedAt = Date.now();
        console.log(`[market] silnik ruszył: tick co ${tickMs}ms, newsy co ${eventMinMs}-${eventMaxMs}ms`);
        console.log(`[market] cykl ${season.number}: ${season.status}, ${new Date(season.start).toISOString()} → ${new Date(season.end).toISOString()}`);
    }

    stop() {
        if (this.tickTimer) clearInterval(this.tickTimer);
        if (this.eventTimer) clearTimeout(this.eventTimer);
        this.tickTimer = null;
        this.eventTimer = null;
        this.nextEventAt = null;
    }

    stats() {
        const iso = (t: number | null) => (t ? new Date(t).toISOString() : null);
        return {
            running: this.tickTimer !== null,
            startedIso: iso(this.startedAt),
            tickMs: this.config.market.tickMs,
            ticks: this.ticks,
            lastTickIso: iso(this.lastTickAt),
            lastTickError: this.lastTickError,
            nextEventIso: iso(this.nextEventAt),
            eventsFired: this.eventsFired,
            activeEventIds: this.paths.activeEventIds(),
            crashWarning: this.marketEvents.isCrashWarningActive,
        };
    }

    // ---------------------------------------------------------------- kursy

    private exclusive<T>(fn: () => Promise<T>): Promise<T> {
        const run = this.queue.then(fn, fn);
        this.queue = run.catch(() => undefined);
        return run;
    }

    private async safeTick() {
        if (this.tickQueued) return; // poprzedni tick jeszcze czeka
        this.tickQueued = true;
        try {
            await this.exclusive(() => this.tick());
            this.lastTickError = null;
        } catch (e) {
            this.lastTickError = e instanceof Error ? e.message : String(e);
            console.error('[market] błąd ticka', e);
        } finally {
            this.tickQueued = false;
        }
    }

    async tick() {
        const season = this.seasons.seasonAt();
        if (await this.marketSeason.ensureSeason(season)) {
            await this.marketSeason.restoreState();
        }
        this.ticks++;
        this.lastTickAt = Date.now();
        if (season.status !== 'OPEN') {
            // giełda zamknięta - kursy stoją; po końcu cyklu dopłacamy ostatnią ratę dywidendy
            if (season.status === 'BREAK' || season.status === 'FINISHED') {
                await this.dividends.payIfDue(season);
            }
            return;
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const companies = await this.ds.manager.find(CompanyEntity);
        const history: CompanyPriceEntity[] = [];
        // jaka część "roku" (cyklu) mija w jednym ticku
        const yearFraction = this.config.market.tickMs / this.config.game.seasonLengthMs;

        for (const company of companies) {
            // zysk rośnie w czasie zgodnie z tempem wzrostu spółki
            if (company.eps > 0 && company.profitGrowth) {
                company.eps = round4(company.eps * Math.pow(1 + Number(company.profitGrowth), yearFraction));
            }
            const price = Math.max(0.5, round2(this.nextPrice(company, now, yearFraction)));
            company.price = price;
            history.push(this.ds.manager.create(CompanyPriceEntity, {
                ticker: company.ticker,
                dateIso: nowIso,
                price,
                company: {id: company.id} as CompanyEntity,
            }));
            this.priceCache.push(company.ticker, {dateIso: nowIso, price});
        }

        await this.ds.manager.save(companies);
        await this.ds.manager.save(history);
        await this.dividends.payIfDue(season);
    }

    private nextPrice(company: CompanyEntity, now: number, yearFraction: number): number {
        const profile = typeProfile(company.type);
        const path = this.paths.get(company.ticker);
        if (path) {
            if (now >= path.endT) {
                // news "przetrawiony" - lądujemy dokładnie na cenie docelowej
                this.paths.delete(company.ticker);
                return path.points[path.points.length - 1].price;
            }
            const onPath = this.paths.interpolate(path, now);
            return onPath * (1 + gaussian() * profile.volatility * 0.3);
        }

        // bez newsów: wzrost zysku + powrót do wartości godziwej (C/Z typu) + szum
        const fair = fairValue(company);
        const growth = Math.pow(1 + Math.max(0, Number(company.profitGrowth) || 0), yearFraction) - 1;
        const reversion = fair > 0 ? this.config.market.reversionStrength * Math.log(fair / company.price) : 0;
        const change = growth + reversion + gaussian() * profile.volatility;
        return company.price * (1 + change);
    }

    // ---------------------------------------------------------------- newsy

    private scheduleNextEvent() {
        const delay = randBetween(this.config.market.eventMinMs, this.config.market.eventMaxMs);
        this.nextEventAt = Date.now() + delay;
        this.eventTimer = setTimeout(async () => {
            try {
                if (this.seasons.seasonAt().status === 'OPEN') {
                    await this.fireRandomEvent();
                }
            } catch (e) {
                console.error('[market] błąd newsa', e);
            }
            this.scheduleNextEvent();
        }, delay);
    }

    fireRandomEvent(options: FireEventOptions = {}): Promise<MarketEventEntity> {
        return this.exclusive(() => this.fireNow(options));
    }

    private async fireNow(options: FireEventOptions): Promise<MarketEventEntity> {
        if (this.seasons.seasonAt().status !== 'OPEN') {
            throw new Error('Giełda jest zamknięta - poza cyklem nie ma newsów');
        }
        const companies = await this.ds.manager.find(CompanyEntity);
        if (!companies.length) {
            throw new Error('Brak spółek - nie ma komu robić newsów');
        }

        const marketWide = options.market || !!options.code
            || (!options.ticker && Math.random() < this.config.market.marketEventChance);
        let event: MarketEventEntity;
        if (marketWide) {
            event = await this.marketEvents.fire(companies, options.code);
        } else {
            let company: CompanyEntity | undefined;
            if (options.ticker) {
                company = companies.find(c => c.ticker === options.ticker);
                if (!company) throw new Error(`Nie ma spółki ${options.ticker}`);
            } else {
                // wolimy spółki, które akurat nie trawią innego newsa
                const idle = companies.filter(c => !this.paths.has(c.ticker));
                company = pick(idle.length ? idle : companies);
            }
            event = await this.companyEvents.fire(company);
        }
        this.eventsFired++;
        return event;
    }
}
