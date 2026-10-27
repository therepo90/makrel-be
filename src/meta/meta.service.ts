import {inject, injectable} from "inversify";
import {COMPANY_TYPE_PROFILES} from "../models/companyType";
import {MARKET_EVENTS} from "../market/market-event-catalog";
import {SeasonService} from "../season/season.service";

// Ustawienia gry dla aplikacji: sezon inwestowania, prowizja, typy spółek, rodzaje newsów rynkowych.
@injectable()
export class MetaService {
    constructor(@inject(SeasonService) private readonly seasons: SeasonService) {
    }

    meta() {
        return {
            season: this.seasons.seasonDto(),
            types: Object.values(COMPANY_TYPE_PROFILES).map(p => ({
                type: p.type,
                label: p.label,
                emoji: p.emoji,
                description: p.description,
                fairPe: p.fairPe,
                risk: p.risk,
            })),
            marketEvents: Object.values(MARKET_EVENTS).map(d => ({
                code: d.code,
                title: d.title,
                emoji: d.emoji,
                effect: d.effect,
                kind: d.kind,
            })),
        };
    }
}
