import dotenv from "dotenv";
import {z} from "zod";

dotenv.config({quiet: true} as any);

// Konfiguracja całej aplikacji z .env, walidowana przez zod.
// Wartości w .default(...) to ustawienia domyślne, gdy zmiennej nie ma albo jest pusta.

const flag = (fallback: boolean) => z.stringbool().default(fallback);
const positive = (fallback: number) => z.coerce.number().positive().default(fallback);
const nonNegative = (fallback: number) => z.coerce.number().min(0).default(fallback);

const isoDate = z.string().refine(v => !Number.isNaN(Date.parse(v)), {message: 'Niepoprawna data (oczekiwany ISO, np. 2026-11-10T09:00:00+01:00)'});

export const EnvSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    // dozwolone originy dla CORS, po przecinku ("*" = wszystkie)
    CORS_ORIGIN: z.string().default('*'),
    // endpoint POST /api/dev/events do ręcznego odpalania newsów (domyślnie wyłączony na produkcji)
    DEV_ENDPOINTS: z.stringbool().optional(),

    // --- baza danych
    POSTGRES_HOST: z.string().min(1),
    POSTGRES_PORT: z.coerce.number().int().positive().default(5432),
    POSTGRES_USER: z.string().min(1),
    POSTGRES_PASSWORD: z.string().min(1),
    POSTGRES_DB: z.string().min(1),
    DB_SYNC: flag(false),
    DB_LOGGING: flag(false),

    // --- cykle inwestowania
    // data otwarcia giełdy
    SEASON_START: isoDate.default('2026-11-10T09:00:00+01:00'),
    // długość jednego cyklu w godzinach (168 = tydzień)
    SEASON_LENGTH_HOURS: positive(168),
    // przerwa między cyklami w godzinach - giełda zamknięta, ranking zamrożony (24 = 1 dzień)
    SEASON_BREAK_HOURS: nonNegative(24),
    // czy po przerwie rusza kolejny cykl
    SEASON_REPEAT: flag(true),

    // --- gracz i handel
    // ile muszelek dostaje każdy gracz na start cyklu
    STARTING_CASH: positive(10000),
    // prowizja od transakcji w % i minimalna kwota prowizji
    TRADE_FEE_PCT: z.coerce.number().min(0).max(100).default(0.2),
    TRADE_FEE_MIN: nonNegative(1),
    // ile razy w cyklu wypłacane są dywidendy (7 = codziennie przy tygodniowym cyklu)
    DIVIDEND_PAYOUTS: z.coerce.number().int().min(1).default(7),
    // czy w rankingu pokazywać sztuczne ryby, gdy graczy jest mało
    LEADERBOARD_BOTS: flag(true),
    // ile czasu po newsie transakcja liczy się jako reakcja na niego
    REACTION_WINDOW_MS: positive(3 * 60 * 1000),

    // --- silnik rynku
    TICK_MS: z.coerce.number().int().min(100).default(5000),
    EVENT_MIN_MS: positive(60000),
    EVENT_MAX_MS: positive(150000),
    EVENT_DURATION_MIN_MS: positive(60000),
    EVENT_DURATION_MAX_MS: positive(150000),
    // szansa, że news dotyczy całego rynku (hossa, krach, stopy...), a nie jednej spółki
    MARKET_EVENT_CHANCE: z.coerce.number().min(0).max(1).default(0.2),
    // jak mocno kurs ciągnie do wartości godziwej (na tick)
    REVERSION_STRENGTH: positive(0.0015),
})
    .refine(e => e.EVENT_MIN_MS <= e.EVENT_MAX_MS, {message: 'EVENT_MIN_MS nie może być większe od EVENT_MAX_MS', path: ['EVENT_MIN_MS']})
    .refine(e => e.EVENT_DURATION_MIN_MS <= e.EVENT_DURATION_MAX_MS, {message: 'EVENT_DURATION_MIN_MS nie może być większe od EVENT_DURATION_MAX_MS', path: ['EVENT_DURATION_MIN_MS']});

export type Env = z.infer<typeof EnvSchema>;

export interface AppConfig {
    env: Env['NODE_ENV'];
    isProduction: boolean;
    http: {
        port: number;
        corsOrigins: string[] | '*';
        devEndpoints: boolean;
    };
    db: {
        host: string;
        port: number;
        username: string;
        password: string;
        database: string;
        synchronize: boolean;
        logging: boolean;
    };
    game: {
        seasonStart: number;
        seasonLengthMs: number;
        seasonBreakMs: number;
        seasonRepeat: boolean;
        startingCash: number;
        feeRate: number;
        feeMin: number;
        dividendPayouts: number;
        leaderboardBots: boolean;
        reactionWindowMs: number;
    };
    market: {
        tickMs: number;
        eventMinMs: number;
        eventMaxMs: number;
        eventDurationMinMs: number;
        eventDurationMaxMs: number;
        marketEventChance: number;
        dividendEventChance: number;
        reversionStrength: number;
        recentPricesLimit: number;
        backfillPoints: number;
    };
}

const HOUR = 3600 * 1000;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
    // puste zmienne (np. "PORT=") traktujemy jak brak - wtedy działa wartość domyślna
    const cleaned = Object.fromEntries(
        Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ''),
    );
    const result = EnvSchema.safeParse(cleaned);
    if (!result.success) {
        const lines = result.error.issues.map(issue => `  - ${issue.path.join('.') || '(env)'}: ${issue.message}`);
        throw new Error(`Niepoprawna konfiguracja (.env):\n${lines.join('\n')}`);
    }
    const e = result.data;
    const origins = e.CORS_ORIGIN.split(',').map(o => o.trim()).filter(Boolean);
    return {
        env: e.NODE_ENV,
        isProduction: e.NODE_ENV === 'production',
        http: {
            port: e.PORT,
            corsOrigins: origins.includes('*') || !origins.length ? '*' : origins,
            devEndpoints: e.DEV_ENDPOINTS ?? e.NODE_ENV !== 'production',
        },
        db: {
            host: e.POSTGRES_HOST,
            port: e.POSTGRES_PORT,
            username: e.POSTGRES_USER,
            password: e.POSTGRES_PASSWORD,
            database: e.POSTGRES_DB,
            synchronize: e.DB_SYNC,
            logging: e.DB_LOGGING,
        },
        game: {
            seasonStart: Date.parse(e.SEASON_START),
            seasonLengthMs: e.SEASON_LENGTH_HOURS * HOUR,
            seasonBreakMs: e.SEASON_BREAK_HOURS * HOUR,
            seasonRepeat: e.SEASON_REPEAT,
            startingCash: e.STARTING_CASH,
            feeRate: e.TRADE_FEE_PCT / 100,
            feeMin: e.TRADE_FEE_MIN,
            dividendPayouts: e.DIVIDEND_PAYOUTS,
            leaderboardBots: e.LEADERBOARD_BOTS,
            reactionWindowMs: e.REACTION_WINDOW_MS,
        },
        market: {
            tickMs: e.TICK_MS,
            eventMinMs: e.EVENT_MIN_MS,
            eventMaxMs: e.EVENT_MAX_MS,
            eventDurationMinMs: e.EVENT_DURATION_MIN_MS,
            eventDurationMaxMs: e.EVENT_DURATION_MAX_MS,
            marketEventChance: e.MARKET_EVENT_CHANCE,
            dividendEventChance: 0.12,
            reversionStrength: e.REVERSION_STRENGTH,
            recentPricesLimit: 240,
            backfillPoints: 120,
        },
    };
}
