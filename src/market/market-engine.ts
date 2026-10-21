import {MoreThan} from "typeorm";
import {getDataSource} from "../container";
import {CompanyEntity} from "../entities/company";
import {CompanyPriceEntity} from "../entities/company-price";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import {SeasonEntity} from "../entities/season.entity";
import {AccountEntity} from "../entities/account.entity";
import {PositionEntity} from "../entities/position.entity";
import {CompanyType, typeProfile} from "../models/companyType";
import {MarketEventEffect} from "../models/market-event-code";
import {CompanyService} from "../services/company-service";
import {gameConfig, SeasonInfo, seasonAt} from "../config/game-config";
import {buildCompanyEntity, companySeeds, resetCompanyToSeed} from "../runners/companies";
import {
    companyEventTemplates,
    EventKind,
    EventTemplate,
    genericDividendTemplates,
    genericEventTemplates,
    globalEventTemplates,
    PAYOUT_MESSAGE,
} from "./event-templates";
import {fairValue} from "./valuation";

export interface MarketEngineConfig {
    tickMs: number;               // co ile przesuwamy kursy
    eventMinMs: number;           // minimalny odstęp między eventami
    eventMaxMs: number;           // maksymalny odstęp między eventami
    eventDurationMinMs: number;   // jak długo kurs "trawi" news (dojście do nowej ceny)
    eventDurationMaxMs: number;
    globalEventChance: number;    // szansa, że event dotyczy całej rafy
    dividendEventChance: number;  // szansa na news o dywidendzie (dla spółek, które ją płacą)
    reversionStrength: number;    // jak mocno kurs ciągnie do wartości godziwej (na tick)
    recentPricesLimit: number;    // ile ostatnich cen trzymamy w pamięci (sparkline na liście)
    backfillPoints: number;       // ile punktów historii generujemy na start cyklu
}

const envNumber = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const defaultEngineConfig = (): MarketEngineConfig => ({
    tickMs: envNumber('TICK_MS', 5000),
    eventMinMs: envNumber('EVENT_MIN_MS', 60000),
    eventMaxMs: envNumber('EVENT_MAX_MS', 150000),
    eventDurationMinMs: envNumber('EVENT_DURATION_MIN_MS', 60000),
    eventDurationMaxMs: envNumber('EVENT_DURATION_MAX_MS', 150000),
    globalEventChance: 0.15,
    dividendEventChance: 0.12,
    reversionStrength: envNumber('REVERSION_STRENGTH', 0.0015),
    recentPricesLimit: 240,
    backfillPoints: 120,
});

interface ActivePath {
    eventId: string;
    points: { t: number; price: number }[];
    endT: number;
}

export interface PricePoint {
    dateIso: string;
    price: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const randBetween = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

// Rozkład normalny (Box-Muller)
const gaussian = () => {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

export class MarketEngine {
    private paths = new Map<string, ActivePath>();
    private recentPrices = new Map<string, PricePoint[]>();
    private tickTimer: NodeJS.Timeout | null = null;
    private eventTimer: NodeJS.Timeout | null = null;
    private seasonNumber: number | null = null;
    // Tick i eventy modyfikują te same spółki - wykonujemy je po kolei, żeby nie nadpisywać zmian
    private queue: Promise<unknown> = Promise.resolve();
    private tickQueued = false;

    constructor(
        private readonly companyService = new CompanyService(),
        readonly config: MarketEngineConfig = defaultEngineConfig(),
    ) {
    }

    async start() {
        await this.ensureSeason(seasonAt());
        await this.restoreState();
        this.tickTimer = setInterval(() => this.safeTick(), this.config.tickMs);
        this.scheduleNextEvent();
        const season = seasonAt();
        console.log(`[market] silnik ruszył: tick co ${this.config.tickMs}ms, eventy co ${this.config.eventMinMs}-${this.config.eventMaxMs}ms`);
        console.log(`[market] cykl ${season.number}: ${season.status}, ${new Date(season.start).toISOString()} → ${new Date(season.end).toISOString()}`);
    }

    stop() {
        if (this.tickTimer) clearInterval(this.tickTimer);
        if (this.eventTimer) clearTimeout(this.eventTimer);
        this.tickTimer = null;
        this.eventTimer = null;
    }

    getRecentPrices(ticker: string): PricePoint[] {
        return this.recentPrices.get(ticker) ?? [];
    }

    // ---------------------------------------------------------------- cykle

    // Pierwsze trafienie na nowy cykl = reset rynku do stanu początkowego
    private async ensureSeason(season: SeasonInfo) {
        if (this.seasonNumber === season.number) return;
        const ds = getDataSource();
        const existing = await ds.manager.findOneBy(SeasonEntity, {number: season.number});
        if (!existing) {
            await this.resetMarket();
            // jeśli serwer wstał w trakcie cyklu, nie wypłacamy wstecz zaległych rat dywidend
            const interval = gameConfig.seasonLengthMs / gameConfig.dividendPayouts;
            const alreadyDue = Math.min(
                gameConfig.dividendPayouts,
                Math.max(0, Math.floor((Math.min(Date.now(), season.end) - season.start) / interval)),
            );
            await ds.manager.save(ds.manager.create(SeasonEntity, {
                number: season.number,
                startIso: new Date(season.start).toISOString(),
                endIso: new Date(season.end).toISOString(),
                dividendsPaid: alreadyDue,
            }));
            console.log(`[market] nowy cykl ${season.number} - rynek zresetowany`);
        }
        this.seasonNumber = season.number;
    }

    private async resetMarket() {
        const ds = getDataSource();
        await ds.transaction(async manager => {
            await manager.createQueryBuilder().delete().from(CompanyPriceEntity).execute();
            await manager.createQueryBuilder().delete().from(MarketEventStepEntity).execute();

            const existing = await manager.find(CompanyEntity);
            const byTicker = new Map(existing.map(c => [c.ticker, c]));
            for (const seed of companySeeds) {
                const current = byTicker.get(seed.ticker);
                const company = await manager.save(current ? resetCompanyToSeed(current, seed) : buildCompanyEntity(seed));
                await manager.save(this.backfillHistory(company));
            }
        });
        this.paths.clear();
        this.recentPrices.clear();
    }

    // Losowy spacer wstecz od ceny startowej - żeby wykresy nie startowały puste
    private backfillHistory(company: CompanyEntity): CompanyPriceEntity[] {
        const ds = getDataSource();
        const vol = typeProfile(company.type).volatility * 1.5;
        const now = Date.now();
        const n = this.config.backfillPoints;
        const prices: number[] = [company.price];
        for (let i = 1; i < n; i++) {
            const change = (Math.random() * 2 - 1) * vol;
            prices.unshift(Math.max(0.5, round2(prices[0] / (1 + change))));
        }
        return prices.map((price, i) => ds.manager.create(CompanyPriceEntity, {
            ticker: company.ticker,
            price,
            dateIso: new Date(now - (n - 1 - i) * this.config.tickMs).toISOString(),
            company: {id: company.id} as CompanyEntity,
        }));
    }

    // ---------------------------------------------------------------- stan po restarcie

    private async restoreState() {
        const ds = getDataSource();
        const nowIso = new Date().toISOString();

        const activeEvents = await ds.manager.find(MarketEventEntity, {
            where: {endsAtIso: MoreThan(nowIso), seasonNumber: this.seasonNumber ?? 0},
        });
        for (const event of activeEvents) {
            const steps = await ds.manager.find(MarketEventStepEntity, {
                where: {marketEventId: event.id},
                order: {dateIso: 'ASC'},
            });
            const byTicker = new Map<string, MarketEventStepEntity[]>();
            for (const step of steps) {
                byTicker.set(step.ticker, [...(byTicker.get(step.ticker) ?? []), step]);
            }
            byTicker.forEach((tickerSteps, ticker) => this.setPath(ticker, event.id, tickerSteps));
        }

        const companies = await ds.manager.find(CompanyEntity);
        for (const company of companies) {
            const history = await ds.manager.find(CompanyPriceEntity, {
                where: {ticker: company.ticker},
                order: {dateIso: 'DESC'},
                take: this.config.recentPricesLimit,
            });
            this.recentPrices.set(
                company.ticker,
                history.reverse().map(h => ({dateIso: h.dateIso, price: h.price})),
            );
        }
    }

    private setPath(ticker: string, eventId: string, steps: MarketEventStepEntity[]) {
        if (!steps.length) return;
        const points = steps.map(s => ({t: Date.parse(s.dateIso), price: s.price}));
        this.paths.set(ticker, {eventId, points, endT: points[points.length - 1].t});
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
        } catch (e) {
            console.error('[market] błąd ticka', e);
        } finally {
            this.tickQueued = false;
        }
    }

    async tick() {
        const season = seasonAt();
        const seasonChanged = this.seasonNumber !== season.number;
        await this.ensureSeason(season);
        if (seasonChanged) await this.restoreState();
        if (season.status !== 'OPEN') {
            // giełda zamknięta - kursy stoją; po końcu cyklu dopłacamy ostatnią ratę dywidendy
            if (season.status === 'BREAK' || season.status === 'FINISHED') {
                await this.payDividendsIfDue(season);
            }
            return;
        }

        const ds = getDataSource();
        const now = Date.now();
        const nowIso = new Date(now).toISOString();
        const companies = await ds.manager.find(CompanyEntity);
        const history: CompanyPriceEntity[] = [];
        // jaka część "roku" (cyklu) mija w jednym ticku
        const yearFraction = this.config.tickMs / gameConfig.seasonLengthMs;

        for (const company of companies) {
            // zysk rośnie w czasie zgodnie z tempem wzrostu spółki
            if (company.eps > 0 && company.profitGrowth) {
                company.eps = round4(company.eps * Math.pow(1 + Number(company.profitGrowth), yearFraction));
            }
            const price = Math.max(0.5, round2(this.nextPrice(company, now, yearFraction)));
            company.price = price;
            history.push(ds.manager.create(CompanyPriceEntity, {
                ticker: company.ticker,
                dateIso: nowIso,
                price,
                company: {id: company.id} as CompanyEntity,
            }));
            this.pushRecentPrice(company.ticker, {dateIso: nowIso, price});
        }

        await ds.manager.save(companies);
        await ds.manager.save(history);
        await this.payDividendsIfDue(season);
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
            const onPath = this.interpolate(path, now);
            return onPath * (1 + gaussian() * profile.volatility * 0.3);
        }

        // bez newsów: wzrost zysku + powrót do wartości godziwej (C/Z typu) + szum
        const fair = fairValue(company);
        const growth = Math.pow(1 + Math.max(0, Number(company.profitGrowth) || 0), yearFraction) - 1;
        const reversion = fair > 0 ? this.config.reversionStrength * Math.log(fair / company.price) : 0;
        const change = growth + reversion + gaussian() * profile.volatility;
        return company.price * (1 + change);
    }

    private interpolate(path: ActivePath, now: number): number {
        const {points} = path;
        if (now <= points[0].t) return points[0].price;
        for (let i = 0; i < points.length - 1; i++) {
            const a = points[i];
            const b = points[i + 1];
            if (now >= a.t && now < b.t) {
                const progress = (now - a.t) / (b.t - a.t);
                return a.price + (b.price - a.price) * progress;
            }
        }
        return points[points.length - 1].price;
    }

    private pushRecentPrice(ticker: string, point: PricePoint) {
        const list = this.recentPrices.get(ticker) ?? [];
        list.push(point);
        if (list.length > this.config.recentPricesLimit) {
            list.splice(0, list.length - this.config.recentPricesLimit);
        }
        this.recentPrices.set(ticker, list);
    }

    // ---------------------------------------------------------------- dywidendy

    // Dywidenda roczna wypłacana jest w ratach rozłożonych równo na cały cykl
    private async payDividendsIfDue(season: SeasonInfo) {
        const ds = getDataSource();
        const interval = gameConfig.seasonLengthMs / gameConfig.dividendPayouts;
        const now = Math.min(Date.now(), season.end);
        const due = Math.min(gameConfig.dividendPayouts, Math.floor((now - season.start) / interval));
        const seasonRow = await ds.manager.findOneBy(SeasonEntity, {number: season.number});
        if (!seasonRow || seasonRow.dividendsPaid >= due) return;

        const installments = due - seasonRow.dividendsPaid;
        const total = await ds.transaction(async manager => {
            const companies = await manager.find(CompanyEntity);
            const dpsByTicker = new Map(companies.map(c => [c.ticker, Number(c.dividendPerShare) || 0]));
            const positions = await manager.findBy(PositionEntity, {seasonNumber: season.number});
            const perPlayer = new Map<string, number>();
            for (const p of positions) {
                const dps = dpsByTicker.get(p.ticker) ?? 0;
                if (dps <= 0) continue;
                const amount = (p.quantity * dps * installments) / gameConfig.dividendPayouts;
                perPlayer.set(p.playerId, (perPlayer.get(p.playerId) ?? 0) + amount);
            }
            let sum = 0;
            if (perPlayer.size) {
                // atomowe UPDATE ... SET cash = cash + x, żeby nie nadpisać równoległej transakcji gracza
                for (const [playerId, raw] of perPlayer) {
                    const amount = round2(raw);
                    if (amount <= 0) continue;
                    await manager.createQueryBuilder()
                        .update(AccountEntity)
                        .set({
                            cash: () => `cash + ${amount}`,
                            dividendsReceived: () => `"dividendsReceived" + ${amount}`,
                        })
                        .where('"playerId" = :playerId AND "seasonNumber" = :season', {playerId, season: season.number})
                        .execute();
                    sum += amount;
                }
            }
            seasonRow.dividendsPaid = due;
            await manager.save(seasonRow);
            return sum;
        });

        const nowIso = new Date().toISOString();
        await ds.manager.save(ds.manager.create(MarketEventEntity, {
            ticker: null as any,
            isGlobal: true,
            kind: EventKind.PAYOUT,
            effect: MarketEventEffect.NEUTRAL,
            message: PAYOUT_MESSAGE,
            dateIso: nowIso,
            endsAtIso: nowIso,
            seasonNumber: season.number,
            priceEffectFactor01: 0,
        }));
        console.log(`[market] wypłacono dywidendy (rata ${due}/${gameConfig.dividendPayouts}): ${round2(total)} 🐚`);
    }

    // ---------------------------------------------------------------- eventy

    private scheduleNextEvent() {
        const delay = randBetween(this.config.eventMinMs, this.config.eventMaxMs);
        this.eventTimer = setTimeout(async () => {
            try {
                if (seasonAt().status === 'OPEN') {
                    await this.fireRandomEvent();
                }
            } catch (e) {
                console.error('[market] błąd eventu', e);
            }
            this.scheduleNextEvent();
        }, delay);
    }

    fireRandomEvent(options: { ticker?: string; global?: boolean } = {}): Promise<MarketEventEntity> {
        return this.exclusive(() => this.fireRandomEventNow(options));
    }

    private async fireRandomEventNow(options: { ticker?: string; global?: boolean }): Promise<MarketEventEntity> {
        if (seasonAt().status !== 'OPEN') {
            throw new Error('Giełda jest zamknięta - poza cyklem nie ma newsów');
        }
        const ds = getDataSource();
        const companies = await ds.manager.find(CompanyEntity);
        if (!companies.length) {
            throw new Error('Brak spółek - nie ma komu robić eventów');
        }

        const isGlobal = options.global ?? (!options.ticker && Math.random() < this.config.globalEventChance);
        if (isGlobal) {
            return this.fireGlobalEvent(companies);
        }

        let company: CompanyEntity | undefined;
        if (options.ticker) {
            company = companies.find(c => c.ticker === options.ticker);
            if (!company) throw new Error(`Nie ma spółki ${options.ticker}`);
        } else {
            // wolimy spółki, które akurat nie trawią innego newsa
            const idle = companies.filter(c => !this.paths.has(c.ticker));
            company = pick(idle.length ? idle : companies);
        }
        return this.fireCompanyEvent(company);
    }

    // Najpierw losujemy rodzaj newsa, potem czy dobry/zły. Szansa na zły news rośnie, gdy:
    //  - (wyniki) zysk odjechał w górę od tego, czego można się spodziewać po typie i tempie wzrostu,
    //  - (emocje) kurs jest drogi względem wartości godziwej, czyli C/Z wysokie jak na typ,
    //  - (dywidenda) dywidenda jest już dużo wyższa niż na starcie cyklu.
    // I odwrotnie - dzięki temu kursy przez tydzień nie odpływają w nieskończoność.
    private chooseKind(company: CompanyEntity): EventKind {
        const dps = Number(company.dividendPerShare) || 0;
        const seedDps = companySeeds.find(s => s.ticker === company.ticker)?.dividendPerShare ?? 0;
        const r = Math.random();
        if ((dps > 0 || seedDps > 0) && r < this.config.dividendEventChance) return EventKind.DIVIDEND;
        if (r < this.config.dividendEventChance + 0.3) return EventKind.SENTIMENT;
        return EventKind.EARNINGS;
    }

    private chooseEffect(company: CompanyEntity, kind: EventKind): MarketEventEffect {
        if (kind !== EventKind.DIVIDEND && Math.random() < 0.12) return MarketEventEffect.NEUTRAL;
        let ratio = 1;
        let weight = 1.5;
        if (kind === EventKind.EARNINGS) {
            const expected = this.expectedFairValue(company);
            ratio = expected > 0 ? fairValue(company) / expected : 1;
        } else if (kind === EventKind.SENTIMENT) {
            const fair = fairValue(company);
            ratio = fair > 0 ? company.price / fair : 1;
            weight = 1.2;
        } else {
            const seedDps = companySeeds.find(s => s.ticker === company.ticker)?.dividendPerShare ?? 0;
            const dps = Number(company.dividendPerShare) || 0;
            ratio = seedDps > 0 ? dps / seedDps : 1;
            weight = 0.8;
        }
        const negativeChance = clamp(0.5 + (ratio - 1) * weight, 0.15, 0.85);
        return Math.random() < negativeChance ? MarketEventEffect.NEGATIVE : MarketEventEffect.POSITIVE;
    }

    // Wartość godziwa, jaką spółka "powinna" mieć teraz, gdyby rosła dokładnie zgodnie z planem
    private expectedFairValue(company: CompanyEntity): number {
        const seed = companySeeds.find(s => s.ticker === company.ticker);
        if (!seed) return fairValue(company);
        const season = seasonAt();
        const progress = clamp((Date.now() - season.start) / gameConfig.seasonLengthMs, 0, 1);
        const expected = buildCompanyEntity(seed);
        expected.eps = seed.eps > 0 ? seed.eps * Math.pow(1 + seed.profitGrowth, progress) : seed.eps;
        return fairValue(expected);
    }

    private pickTemplate(company: CompanyEntity, kind: EventKind, effect: MarketEventEffect): EventTemplate {
        const own = (companyEventTemplates[company.ticker] ?? []).filter(t => t.effect === effect);
        let pool: EventTemplate[];
        if (kind === EventKind.DIVIDEND) {
            const ownDiv = own.filter(t => t.kind === EventKind.DIVIDEND);
            pool = ownDiv.length ? ownDiv : genericDividendTemplates.filter(t => t.effect === effect);
        } else if (effect === MarketEventEffect.NEUTRAL) {
            pool = [...own, ...genericEventTemplates.filter(t => t.effect === effect)];
        } else {
            const ownOfKind = own.filter(t => t.kind === kind);
            const genericOfKind = genericEventTemplates.filter(t => t.effect === effect && t.kind === kind);
            pool = ownOfKind.length && Math.random() > 0.25 ? ownOfKind : [...ownOfKind, ...genericOfKind];
            if (!pool.length) pool = [...own.filter(t => t.kind !== EventKind.DIVIDEND), ...genericEventTemplates.filter(t => t.effect === effect)];
        }
        const template = pick(pool);
        return {...template, message: template.message.replace(/\{name\}/g, company.name)};
    }

    private signedFactor(template: EventTemplate): number {
        const magnitude = randBetween(template.min, template.max);
        if (template.effect === MarketEventEffect.NEGATIVE) return -magnitude;
        if (template.effect === MarketEventEffect.POSITIVE) return magnitude;
        return Math.random() < 0.5 ? -magnitude : magnitude;
    }

    private randomDuration() {
        return Math.round(randBetween(this.config.eventDurationMinMs, this.config.eventDurationMaxMs));
    }

    // Wpływ newsa na fundamenty: zmiana zysku (EARNINGS) albo dywidendy (DIVIDEND).
    // SENTIMENT nie zmienia nic - kurs po skoku wróci w stronę wartości godziwej.
    private applyFundamentals(company: CompanyEntity, kind: EventKind, effect: MarketEventEffect, move: number) {
        if (kind === EventKind.EARNINGS) {
            const eps = Number(company.eps) || 0;
            // ruchy w skali logarytmicznej (exp), żeby +x% i −x% się znosiły
            const factor = Math.exp(move);
            if (company.type === CompanyType.TURNAROUND) {
                // firma w dołku: dobre wieści zmniejszają stratę albo wyprowadzają na plus
                const anchor = company.basePrice || company.price;
                company.eps = round4(eps + (move * anchor) / typeProfile(company.type).fairPe * 3);
                company.basePrice = round2(Math.max(1, anchor * factor));
            } else if (eps > 0) {
                company.eps = round4(eps * factor);
            } else {
                company.eps = round4(eps + Math.abs(eps) * (factor - 1));
            }
        }
        if (kind === EventKind.DIVIDEND) {
            const dps = Number(company.dividendPerShare) || 0;
            const seedDps = companySeeds.find(s => s.ticker === company.ticker)?.dividendPerShare ?? 0;
            if (effect === MarketEventEffect.POSITIVE) {
                // po wcześniejszym zawieszeniu firma wraca do wypłat
                company.dividendPerShare = round4(dps > 0 ? dps * randBetween(1.1, 1.3) : seedDps * 0.5);
            } else {
                company.dividendPerShare = round4(dps * randBetween(0.5, 0.8));
            }
        }
    }

    private async createEvent(fields: Partial<MarketEventEntity>): Promise<MarketEventEntity> {
        const ds = getDataSource();
        return ds.manager.save(ds.manager.create(MarketEventEntity, {
            ...fields,
            seasonNumber: this.seasonNumber ?? seasonAt().number,
        }));
    }

    private async fireCompanyEvent(company: CompanyEntity): Promise<MarketEventEntity> {
        const ds = getDataSource();
        const profile = typeProfile(company.type);
        const kind = this.chooseKind(company);
        const effect = this.chooseEffect(company, kind);
        const template = this.pickTemplate(company, kind, effect);
        const kindWeight = template.kind === EventKind.DIVIDEND ? 0.5 : 1;
        const move = clamp(this.signedFactor(template) * profile.eventSensitivity * kindWeight, -0.6, 0.6);
        const targetPrice = Math.max(1, round2(company.price * Math.exp(move)));
        const startIso = new Date().toISOString();
        const endIso = new Date(Date.now() + this.randomDuration()).toISOString();

        const event = await this.createEvent({
            ticker: company.ticker,
            isGlobal: false,
            kind: template.kind,
            message: template.message,
            effect: template.effect,
            priceEffectFactor01: round2(move),
            dateIso: startIso,
            endsAtIso: endIso,
            startingPrice: company.price,
            targetPrice,
        });
        const steps = await this.companyService.createPricePath({
            company, marketEventId: event.id, targetPrice, startIso, endIso,
            steps: 24, seed: Math.floor(Math.random() * 1e9),
        });
        this.setPath(company.ticker, event.id, steps);

        this.applyFundamentals(company, template.kind, template.effect, move);
        await ds.manager.save(company);
        console.log(`[market] event ${company.ticker} [${template.kind}]: ${template.message}`);
        return event;
    }

    private async fireGlobalEvent(companies: CompanyEntity[]): Promise<MarketEventEntity> {
        const ds = getDataSource();
        // gospodarka też wraca do równowagi: gdy zyski całej rafy są ponad plan, częściej przychodzą złe wieści
        const ratios = companies.map(c => {
            const expected = this.expectedFairValue(c);
            return expected > 0 ? fairValue(c) / expected : 1;
        });
        const avgRatio = ratios.reduce((a, b) => a + b, 0) / Math.max(1, ratios.length);
        const negative = Math.random() < clamp(0.5 + (avgRatio - 1) * 1.5, 0.15, 0.85);
        const wanted = Math.random() < 0.12 ? MarketEventEffect.NEUTRAL : negative ? MarketEventEffect.NEGATIVE : MarketEventEffect.POSITIVE;
        const pool = globalEventTemplates.filter(t => t.effect === wanted);
        const template = pick(pool.length ? pool : globalEventTemplates);
        const startIso = new Date().toISOString();
        const endIso = new Date(Date.now() + this.randomDuration()).toISOString();
        const base = this.signedFactor(template);

        const event = await this.createEvent({
            ticker: null as any,
            isGlobal: true,
            kind: template.kind,
            message: template.message,
            effect: template.effect,
            priceEffectFactor01: round2(base),
            dateIso: startIso,
            endsAtIso: endIso,
        });

        for (const company of companies) {
            const profile = typeProfile(company.type);
            // każda spółka reaguje inaczej - cykliczne najmocniej
            const move = clamp(base * profile.globalSensitivity * randBetween(0.7, 1.3), -0.5, 0.5);
            const targetPrice = Math.max(1, round2(company.price * Math.exp(move)));
            const steps = await this.companyService.createPricePath({
                company, marketEventId: event.id, targetPrice, startIso, endIso,
                steps: 24, seed: Math.floor(Math.random() * 1e9),
            });
            this.setPath(company.ticker, event.id, steps);
            this.applyFundamentals(company, template.kind, template.effect, move);
        }
        await ds.manager.save(companies);
        console.log(`[market] event GLOBALNY [${template.kind}]: ${template.message}`);
        return event;
    }
}
