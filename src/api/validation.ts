import {z} from "zod";
import {TradeSide} from "../entities/trade.entity";
import {MarketEventCode} from "../models/market-event-code";
import {HttpError} from "./http-error";

// Walidacja zapytań HTTP (body, query, nagłówki) przez zod

export const DeviceIdSchema = z.string().trim().min(1, 'Brak nagłówka X-Device-Id').max(100, 'Za długie id urządzenia');

export const UpdateMeSchema = z.object({
    nickname: z.string().trim()
        .min(2, 'Nick musi mieć od 2 do 24 znaków')
        .max(24, 'Nick musi mieć od 2 do 24 znaków')
        .optional(),
});

export const TradeSchema = z.object({
    ticker: z.string({error: 'Podaj spółkę'}).trim().min(1, 'Podaj spółkę').transform(t => t.toUpperCase()),
    side: z.enum(TradeSide, {error: 'Strona transakcji musi być BUY albo SELL'}),
    quantity: z.coerce.number({error: 'Ilość akcji musi być dodatnią liczbą całkowitą'})
        .int('Ilość akcji musi być dodatnią liczbą całkowitą')
        .positive('Ilość akcji musi być dodatnią liczbą całkowitą')
        .max(1_000_000, 'Maksymalnie 1 000 000 akcji naraz'),
});

const positiveIntOr = (fallback: number) =>
    z.coerce.number().int().positive().catch(fallback).default(fallback);

export const CompanyDetailQuerySchema = z.object({
    points: positiveIntOr(180),
});

export const EventsQuerySchema = z.object({
    limit: positiveIntOr(30),
    after: z.string().optional(),
});

export const DevEventSchema = z.object({
    ticker: z.string().trim().min(1).transform(t => t.toUpperCase()).optional(),
    // news dotyczący całego rynku; "global" zostawione dla zgodności ze starszą wersją
    market: z.boolean().optional(),
    global: z.boolean().optional(),
    code: z.enum(MarketEventCode).optional(),
});

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
    const result = schema.safeParse(data ?? {});
    if (!result.success) {
        throw new HttpError(400, result.error.issues[0]?.message ?? 'Niepoprawne dane');
    }
    return result.data;
}
