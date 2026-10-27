import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {typeProfile} from "../models/companyType";
import {MarketEventEffect} from "../models/market-event-code";
import {companyEventTemplates, EventKind, EventTemplate, genericDividendTemplates, genericEventTemplates} from "./event-templates";
import {fairValue} from "./valuation";
import {FundamentalsService} from "./fundamentals.service";
import {PricePathService} from "./price-path.service";
import {PricePathStore} from "./price-path-store";
import {clamp, pick, randBetween, round2} from "./random";

// Newsy dotyczące jednej spółki (wyniki, plotki, dywidendy).
@injectable()
export class CompanyEventGenerator {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(FundamentalsService) private readonly fundamentals: FundamentalsService,
        @inject(PricePathService) private readonly pricePaths: PricePathService,
        @inject(PricePathStore) private readonly paths: PricePathStore,
    ) {
    }

    async fire(company: CompanyEntity): Promise<MarketEventEntity> {
        const profile = typeProfile(company.type);
        const kind = this.chooseKind(company);
        const effect = this.chooseEffect(company, kind);
        const template = this.pickTemplate(company, kind, effect);
        const kindWeight = template.kind === EventKind.DIVIDEND ? 0.5 : 1;
        const move = clamp(signedFactor(template) * profile.eventSensitivity * kindWeight, -0.6, 0.6);
        const targetPrice = Math.max(1, round2(company.price * Math.exp(move)));
        const startIso = new Date().toISOString();
        const endIso = new Date(Date.now() + this.fundamentals.randomDuration()).toISOString();

        const event = await this.fundamentals.saveEvent({
            ticker: company.ticker,
            isGlobal: false,
            code: null,
            kind: template.kind,
            message: template.message,
            effect: template.effect,
            priceEffectFactor01: round2(move),
            dateIso: startIso,
            endsAtIso: endIso,
            startingPrice: company.price,
            targetPrice,
        });
        const steps = await this.pricePaths.createPricePath({
            company, marketEventId: event.id, targetPrice, startIso, endIso,
            steps: 24, seed: Math.floor(Math.random() * 1e9),
        });
        this.paths.set(company.ticker, event.id, steps);

        this.fundamentals.applyFundamentals(company, template.kind, template.effect, move);
        await this.ds.manager.save(company);
        console.log(`[market] news ${company.ticker} [${template.kind}]: ${template.message}`);
        return event;
    }

    // Najpierw losujemy rodzaj newsa, potem czy dobry/zły.
    private chooseKind(company: CompanyEntity): EventKind {
        const {dividendEventChance} = this.config.market;
        const dps = Number(company.dividendPerShare) || 0;
        const r = Math.random();
        if ((dps > 0 || this.fundamentals.seedDividend(company.ticker) > 0) && r < dividendEventChance) return EventKind.DIVIDEND;
        if (r < dividendEventChance + 0.3) return EventKind.SENTIMENT;
        return EventKind.EARNINGS;
    }

    // Szansa na zły news rośnie, gdy:
    //  - (wyniki) zysk odjechał w górę od tego, czego można się spodziewać po typie i tempie wzrostu,
    //  - (emocje) kurs jest drogi względem wartości godziwej, czyli C/Z wysokie jak na typ,
    //  - (dywidenda) dywidenda jest już dużo wyższa niż na starcie sezonu.
    // I odwrotnie - dzięki temu kursy przez tydzień nie odpływają w nieskończoność.
    private chooseEffect(company: CompanyEntity, kind: EventKind): MarketEventEffect {
        if (kind !== EventKind.DIVIDEND && Math.random() < 0.12) return MarketEventEffect.NEUTRAL;
        let ratio = 1;
        let weight = 1.5;
        if (kind === EventKind.EARNINGS) {
            ratio = this.fundamentals.earningsVsPlan(company);
        } else if (kind === EventKind.SENTIMENT) {
            const fair = fairValue(company);
            ratio = fair > 0 ? company.price / fair : 1;
            weight = 1.2;
        } else {
            const seedDps = this.fundamentals.seedDividend(company.ticker);
            const dps = Number(company.dividendPerShare) || 0;
            ratio = seedDps > 0 ? dps / seedDps : 1;
            weight = 0.8;
        }
        return Math.random() < this.fundamentals.negativeChance(ratio, weight) ? MarketEventEffect.NEGATIVE : MarketEventEffect.POSITIVE;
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
}

export function signedFactor(template: { effect: MarketEventEffect; min: number; max: number }): number {
    const magnitude = randBetween(template.min, template.max);
    if (template.effect === MarketEventEffect.NEGATIVE) return -magnitude;
    if (template.effect === MarketEventEffect.POSITIVE) return magnitude;
    return Math.random() < 0.5 ? -magnitude : magnitude;
}
