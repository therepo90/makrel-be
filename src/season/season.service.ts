import {inject, injectable} from "inversify";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {round2} from "../market/random";

// UPCOMING - przed pierwszym otwarciem, OPEN - trwa sezon, BREAK - przerwa po sezonie (tylko gdy SEASON_BREAK_HOURS > 0),
// FINISHED - ostatni sezon się skończył i kolejnego nie będzie (SEASON_REPEAT=false)
export type SeasonStatus = 'UPCOMING' | 'OPEN' | 'BREAK' | 'FINISHED';

export interface SeasonInfo {
    number: number;
    status: SeasonStatus;
    start: number;
    end: number;
    // start następnego sezonu (null, gdy kolejnego nie będzie)
    nextStart: number | null;
}

// Harmonogram sezonów: sezon (domyślnie 2 tygodnie) → od razu kolejny sezon → ... od SEASON_START.
// Przerwa między sezonami jest możliwa (SEASON_BREAK_HOURS), ale domyślnie jej nie ma - zawsze da się grać.
@injectable()
export class SeasonService {
    constructor(@inject(TYPES.Config) private readonly config: AppConfig) {
    }

    private get game() {
        return this.config.game;
    }

    // W przerwie numer sezonu wskazuje ten, który właśnie się skończył.
    seasonAt(now = Date.now()): SeasonInfo {
        const {seasonStart, seasonLengthMs, seasonBreakMs, seasonRepeat} = this.game;
        const period = seasonLengthMs + seasonBreakMs;
        if (now < seasonStart) {
            return {number: 1, status: 'UPCOMING', start: seasonStart, end: seasonStart + seasonLengthMs, nextStart: seasonStart};
        }
        const index = seasonRepeat ? Math.floor((now - seasonStart) / period) : 0;
        const start = seasonStart + index * period;
        const end = start + seasonLengthMs;
        const nextStart = seasonRepeat ? start + period : null;
        if (now < end) {
            return {number: index + 1, status: 'OPEN', start, end, nextStart};
        }
        return {number: index + 1, status: seasonRepeat ? 'BREAK' : 'FINISHED', start, end, nextStart};
    }

    // Jaka część sezonu już minęła (0..1)
    progress(season: SeasonInfo, now = Date.now()): number {
        return Math.min(1, Math.max(0, (now - season.start) / this.game.seasonLengthMs));
    }

    get dividendIntervalMs(): number {
        return this.game.seasonLengthMs / this.game.dividendPayouts;
    }

    // Ile rat dywidendy powinno być już wypłaconych w tym sezonie
    dividendsDue(season: SeasonInfo, now = Date.now()): number {
        const until = Math.min(now, season.end);
        return Math.min(this.game.dividendPayouts, Math.max(0, Math.floor((until - season.start) / this.dividendIntervalMs)));
    }

    tradeFee(total: number): number {
        return round2(Math.max(this.game.feeMin, total * this.game.feeRate));
    }

    seasonDto(season: SeasonInfo = this.seasonAt()) {
        const now = Date.now();
        let nextDividendIso: string | null = null;
        if (season.status === 'OPEN') {
            const interval = this.dividendIntervalMs;
            const next = season.start + (Math.floor((now - season.start) / interval) + 1) * interval;
            nextDividendIso = next <= season.end ? new Date(next).toISOString() : null;
        }
        return {
            number: season.number,
            status: season.status,
            startIso: new Date(season.start).toISOString(),
            endIso: new Date(season.end).toISOString(),
            nextStartIso: season.nextStart ? new Date(season.nextStart).toISOString() : null,
            breakHours: Math.round(this.game.seasonBreakMs / 360000) / 10,
            nowIso: new Date(now).toISOString(),
            repeats: this.game.seasonRepeat,
            nextDividendIso,
            dividendPayouts: this.game.dividendPayouts,
            startingCash: this.game.startingCash,
            feePct: round2(this.game.feeRate * 100 * 100) / 100,
            feeMin: this.game.feeMin,
        };
    }
}
