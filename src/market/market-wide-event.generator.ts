import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {CompanyType, typeProfile} from "../models/companyType";
import {MarketEventCode, MarketEventEffect} from "../models/market-event-code";
import {MARKET_EVENTS, MarketEventDefinition} from "./market-event-catalog";
import {FundamentalsService} from "./fundamentals.service";
import {PricePathService} from "./price-path.service";
import {PricePathStore} from "./price-path-store";
import {signedFactor} from "./company-event.generator";
import {fairValue} from "./valuation";
import {clamp, pick, randBetween, round2, weightedPick} from "./random";

// Newsy dotyczące całego rynku: hossa, krach, stopy procentowe, pogoda w gospodarce...
// Każda spółka reaguje na nie inaczej - zależnie od globalSensitivity swojego typu
// (cykliczne najmocniej przy zmianach zysków) i mnożników zdefiniowanych dla danego wydarzenia.
@injectable()
export class MarketWideEventGenerator {
    // Taksówkarz przeglądający portfolio to sygnał ostrzegawczy - kolejny news rynkowy częściej będzie krachem
    private crashWarning = false;

    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(FundamentalsService) private readonly fundamentals: FundamentalsService,
        @inject(PricePathService) private readonly pricePaths: PricePathService,
        @inject(PricePathStore) private readonly paths: PricePathStore,
    ) {
    }

    get isCrashWarningActive(): boolean {
        return this.crashWarning;
    }

    async fire(companies: CompanyEntity[], code?: MarketEventCode): Promise<MarketEventEntity> {
        const definition = code ? MARKET_EVENTS[code] : this.chooseDefinition(companies);
        this.crashWarning = definition.code === MarketEventCode.TAXOWKARZ_PRZEGLADA_PORTFOLIO;

        const message = pick(definition.messages);
        const startIso = new Date().toISOString();
        const endIso = new Date(Date.now() + this.fundamentals.randomDuration(definition.durationMultiplier ?? 1)).toISOString();
        const base = signedFactor(definition);

        const event = await this.fundamentals.saveEvent({
            ticker: null as any,
            isGlobal: true,
            code: definition.code,
            kind: definition.kind,
            message,
            effect: definition.effect,
            priceEffectFactor01: round2(base),
            dateIso: startIso,
            endsAtIso: endIso,
        });

        let moveSum = 0;
        for (const company of companies) {
            const move = this.companyMove(definition, company.type as CompanyType, base);
            moveSum += move;
            const targetPrice = Math.max(1, round2(company.price * Math.exp(move)));
            const steps = await this.pricePaths.createPricePath({
                company, marketEventId: event.id, targetPrice, startIso, endIso,
                steps: 24, seed: Math.floor(Math.random() * 1e9),
            });
            this.paths.set(company.ticker, event.id, steps);
            this.fundamentals.applyFundamentals(company, definition.kind, definition.effect, move);
        }
        await this.ds.manager.save(companies);

        // średni ruch całego rynku - pokazywany graczowi po rozstrzygnięciu newsa
        event.priceEffectFactor01 = round2(moveSum / Math.max(1, companies.length));
        await this.ds.manager.save(event);
        console.log(`[market] news RYNKOWY ${definition.code} [${definition.kind}]: ${message}`);
        return event;
    }

    private companyMove(definition: MarketEventDefinition, type: CompanyType, base: number): number {
        const profile = typeProfile(type);
        const typeMultiplier = definition.typeMultipliers?.[type] ?? 1;
        const limit = definition.code === MarketEventCode.CRASH ? 0.45 : 0.3;
        return clamp(base * profile.globalSensitivity * typeMultiplier * randBetween(0.7, 1.3), -limit, limit);
    }

    // Najpierw efekt (dobry/zły/neutralny), potem konkretne wydarzenie wg wag.
    // Gospodarka wraca do równowagi: gdy zyski i wyceny całej rafy są ponad normę, częściej przychodzą złe wieści.
    private chooseDefinition(companies: CompanyEntity[]): MarketEventDefinition {
        const earnings = average(companies.map(c => this.fundamentals.earningsVsPlan(c)));
        const pricing = average(companies.map(c => {
            const fair = fairValue(c);
            return fair > 0 ? c.price / fair : 1;
        }));
        const negativeChance = this.fundamentals.negativeChance((earnings + pricing) / 2, 1.5);
        const effect = Math.random() < 0.12
            ? MarketEventEffect.NEUTRAL
            : Math.random() < negativeChance ? MarketEventEffect.NEGATIVE : MarketEventEffect.POSITIVE;

        const pool = Object.values(MARKET_EVENTS).filter(d => d.effect === effect);
        return weightedPick(pool, d => {
            if (d.code === MarketEventCode.CRASH) {
                // krach jest dużo bardziej prawdopodobny po sygnale ostrzegawczym i gdy rynek jest przegrzany
                return d.weight * (this.crashWarning ? 4 : 1) * (pricing > 1.1 ? 2 : 1);
            }
            if (d.code === MarketEventCode.HOSSA && pricing < 0.9) {
                // po spadkach rynek chętniej odbija
                return d.weight * 2;
            }
            return d.weight;
        });
    }
}

const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
