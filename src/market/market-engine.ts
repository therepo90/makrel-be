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
import {MarketSeasonService} from "./market-season.service";
import {NewsResolutionService} from "./news-resolution.service";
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
// ocenia przetrawione newsy, pilnuje sezonów i dywidend.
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
        @inject(NewsResolutionService) private readonly resolutions: NewsResolutionService,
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
        console.log(`[market] sezon ${season.number}: ${season.status}, ${new Date(season.start).toISOString()} → ${new Date(season.end).toISOString()}`);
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
            // giełda zamknięta - kursy stoją; po końcu sezonu dopłacamy ostatnią ratę dywidendy
            if (season.status === 'BREAK' || season.status === 'FINISHED') {
                await this.dividends.payIfDue(season);
            }
            return;
        }

        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const companies = await this.ds.manager.find(CompanyEntity);
        const history: CompanyPriceEntity[] = [];
        // jaka część "roku" (sezonu) mija w jednym ticku
        const yearFraction = this.config.market.tickMs / this.config.game.seasonLengthMs;

        for (const company of companies) {
            // zysk rośnie w czasie zgodnie z tempem wzrostu spółki
            if (company.eps > 0 && company.profitGrowth) {
                company.eps = round4(company.eps * Math.pow(1 + Number(company.profitGrowth), yearFraction));
            }
            const price = Math.max(0.5, round2(this.nextPrice(company, now)));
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
        await this.resolutions.resolveDue(companies);
    }

    // Jedynym motorem kursu jest ostatni news: kurs płynie po jego ścieżce, a potem stoi przy cenie docelowej.
    // Typ spółki, jej wycena i zyski wpływają na to, jak mocny i w którą stronę jest news (generatory newsów),
    // ale między newsami kurs już sam nie dryfuje - dzięki temu trafna reakcja na news zawsze się opłaca.
    private nextPrice(company: CompanyEntity, now: number): number {
        const noise = 1 + gaussian() * typeProfile(company.type).volatility * 0.3;
        const path = this.paths.get(company.ticker);
        if (path) {
            if (now >= path.endT) {
                // news "przetrawiony" - lądujemy dokładnie na cenie docelowej
                this.paths.finish(company.ticker);
                return path.points[path.points.length - 1].price;
            }
            return this.paths.interpolate(path, now) * noise;
        }

        // bez newsa: szum wokół ostatniej ceny docelowej (nie kumuluje się, więc kurs nie odpływa)
        let anchor = this.paths.anchor(company.ticker);
        if (anchor === undefined) {
            anchor = company.price;
            this.paths.setAnchor(company.ticker, anchor);
        }
        return anchor * noise;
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

    // null - wszystkie spółki trawią jeszcze swoje newsy, tym razem nic nie wychodzi
    fireRandomEvent(options: FireEventOptions = {}): Promise<MarketEventEntity | null> {
        return this.exclusive(() => this.fireNow(options));
    }

    private async fireNow(options: FireEventOptions): Promise<MarketEventEntity | null> {
        if (this.seasons.seasonAt().status !== 'OPEN') {
            throw new Error('Giełda jest zamknięta - poza sezonem nie ma newsów');
        }
        const companies = await this.ds.manager.find(CompanyEntity);
        if (!companies.length) {
            throw new Error('Brak spółek - nie ma komu robić newsów');
        }

        // News nie przerywa newsa, który spółka jeszcze trawi - inaczej ocena wcześniejszego newsa
        // (po >= 30 min) mierzyłaby skutki kolejnego. Wyjątek: ręczne newsy z /api/dev/events.
        const forced = !!options.ticker || !!options.market || !!options.code;
        const idle = companies.filter(c => !this.paths.isActive(c.ticker));
        if (!forced && !idle.length) return null;

        const marketWide = options.market || !!options.code
            || (!options.ticker && idle.length >= companies.length / 2 && Math.random() < this.config.market.marketEventChance);
        let event: MarketEventEntity;
        if (marketWide) {
            event = await this.marketEvents.fire(forced ? companies : idle, options.code);
        } else {
            let company: CompanyEntity | undefined;
            if (options.ticker) {
                company = companies.find(c => c.ticker === options.ticker);
                if (!company) throw new Error(`Nie ma spółki ${options.ticker}`);
            } else {
                company = pick(idle);
            }
            event = await this.companyEvents.fire(company);
        }
        this.eventsFired++;
        return event;
    }
}
