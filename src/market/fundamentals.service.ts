import {inject, injectable} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {CompanyEntity} from "../entities/company";
import {MarketEventEntity} from "../entities/market-event.entity";
import {CompanyType, typeProfile} from "../models/companyType";
import {MarketEventEffect} from "../models/market-event-code";
import {buildCompanyEntity, companySeeds} from "../runners/companies";
import {SeasonService} from "../season/season.service";
import {EventKind} from "./event-templates";
import {fairValue} from "./valuation";
import {MarketSeasonService} from "./market-season.service";
import {clamp, randBetween, round2, round4} from "./random";

// Wspólne reguły dla newsów spółek i newsów rynkowych:
// wpływ newsa na fundamenty, oczekiwana wartość spółki, czas trwania i zapis eventu.
@injectable()
export class FundamentalsService {
    constructor(
        @inject(TYPES.DataSource) private readonly ds: DataSource,
        @inject(TYPES.Config) private readonly config: AppConfig,
        @inject(SeasonService) private readonly seasons: SeasonService,
        @inject(MarketSeasonService) private readonly marketSeason: MarketSeasonService,
    ) {
    }

    seedDividend(ticker: string): number {
        return companySeeds.find(s => s.ticker === ticker)?.dividendPerShare ?? 0;
    }

    // Wartość godziwa, jaką spółka "powinna" mieć teraz, gdyby rosła dokładnie zgodnie z planem
    expectedFairValue(company: CompanyEntity): number {
        const seed = companySeeds.find(s => s.ticker === company.ticker);
        if (!seed) return fairValue(company);
        const progress = this.seasons.progress(this.seasons.seasonAt());
        const expected = buildCompanyEntity(seed);
        expected.eps = seed.eps > 0 ? seed.eps * Math.pow(1 + seed.profitGrowth, progress) : seed.eps;
        return fairValue(expected);
    }

    // >1 gdy zyski spółki odjechały ponad plan, <1 gdy są poniżej
    earningsVsPlan(company: CompanyEntity): number {
        const expected = this.expectedFairValue(company);
        return expected > 0 ? fairValue(company) / expected : 1;
    }

    // Czas trawienia newsa = czas do jego oceny, więc nigdy krótszy niż NEWS_RESOLVE_AFTER_MS
    randomDuration(multiplier = 1): number {
        const {eventDurationMinMs, eventDurationMaxMs, newsResolveAfterMs} = this.config.market;
        return Math.max(newsResolveAfterMs, Math.round(randBetween(eventDurationMinMs, eventDurationMaxMs) * multiplier));
    }

    // Wpływ newsa na fundamenty: zmiana zysku (EARNINGS) albo dywidendy (DIVIDEND).
    // SENTIMENT nie zmienia nic - wycena odjeżdża od wartości godziwej, więc kolejne newsy
    // częściej będą ją korygować (negativeChance).
    applyFundamentals(company: CompanyEntity, kind: EventKind, effect: MarketEventEffect, move: number) {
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
            if (effect === MarketEventEffect.POSITIVE) {
                // po wcześniejszym zawieszeniu firma wraca do wypłat
                company.dividendPerShare = round4(dps > 0 ? dps * randBetween(1.1, 1.3) : this.seedDividend(company.ticker) * 0.5);
            } else {
                company.dividendPerShare = round4(dps * randBetween(0.5, 0.8));
            }
        }
    }

    // Szansa na zły news rośnie, gdy wskaźnik (np. zysk vs plan, cena vs wartość godziwa) jest powyżej 1
    negativeChance(ratio: number, weight: number): number {
        return clamp(0.5 + (ratio - 1) * weight, 0.15, 0.85);
    }

    async saveEvent(fields: Partial<MarketEventEntity>): Promise<MarketEventEntity> {
        return this.ds.manager.save(this.ds.manager.create(MarketEventEntity, {
            ...fields,
            seasonNumber: this.marketSeason.currentSeasonNumber,
        }));
    }
}
