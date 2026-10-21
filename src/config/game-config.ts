import dotenv from "dotenv";
dotenv.config();

// Ustawienia gry. Wszystko można nadpisać w .env (wartości w nawiasach to domyślne).
//
// SEASON_START          data otwarcia giełdy (2026-11-10T09:00:00+01:00)
// SEASON_LENGTH_HOURS   długość jednego cyklu inwestowania (168 = tydzień)
// SEASON_BREAK_HOURS    przerwa między cyklami - giełda zamknięta, ranking zamrożony (24 = 1 dzień)
// SEASON_REPEAT         czy po przerwie rusza kolejny cykl (true)
// STARTING_CASH         ile muszelek dostaje każdy gracz na start cyklu (10000)
// TRADE_FEE_PCT         prowizja od transakcji w % (0.2)
// TRADE_FEE_MIN         minimalna prowizja w muszelkach (1)
// DIVIDEND_PAYOUTS      ile razy w cyklu wypłacane są dywidendy (7 = codziennie)
// LEADERBOARD_BOTS      czy w rankingu pokazywać sztuczne ryby, gdy graczy jest mało (true)

const num = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(value) ? value : fallback;
};

const seasonStartIso = process.env.SEASON_START || '2026-11-10T09:00:00+01:00';
if (Number.isNaN(Date.parse(seasonStartIso))) {
    throw new Error(`Niepoprawna data SEASON_START: ${seasonStartIso}`);
}

export const gameConfig = {
    seasonStart: Date.parse(seasonStartIso),
    seasonLengthMs: num('SEASON_LENGTH_HOURS', 168) * 3600 * 1000,
    seasonBreakMs: num('SEASON_BREAK_HOURS', 24) * 3600 * 1000,
    seasonRepeat: process.env.SEASON_REPEAT !== 'false',
    startingCash: num('STARTING_CASH', 10000),
    feeRate: num('TRADE_FEE_PCT', 0.2) / 100,
    feeMin: num('TRADE_FEE_MIN', 1),
    dividendPayouts: Math.max(1, Math.round(num('DIVIDEND_PAYOUTS', 7))),
    leaderboardBots: process.env.LEADERBOARD_BOTS !== 'false',
};

// UPCOMING - przed pierwszym otwarciem, OPEN - trwa cykl, BREAK - przerwa po cyklu (czekamy na następny),
// FINISHED - ostatni cykl się skończył i kolejnego nie będzie (SEASON_REPEAT=false)
export type SeasonStatus = 'UPCOMING' | 'OPEN' | 'BREAK' | 'FINISHED';

export interface SeasonInfo {
    number: number;
    status: SeasonStatus;
    start: number;
    end: number;
    // start następnego cyklu (null, gdy kolejnego nie będzie)
    nextStart: number | null;
}

// Harmonogram: cykl (np. 7 dni) → przerwa (np. 1 dzień) → cykl → przerwa ... od SEASON_START.
// W przerwie numer cyklu wskazuje ten, który właśnie się skończył.
export function seasonAt(now = Date.now()): SeasonInfo {
    const {seasonStart, seasonLengthMs, seasonBreakMs, seasonRepeat} = gameConfig;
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

export function tradeFee(total: number): number {
    return Math.round(Math.max(gameConfig.feeMin, total * gameConfig.feeRate) * 100) / 100;
}
