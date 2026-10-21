import {HttpError, RequestContext, Router} from "./http";
import {GameService} from "../services/game-service";
import {MarketEngine} from "../market/market-engine";

const requireDevice = (ctx: RequestContext): string => {
    if (!ctx.deviceId) throw new HttpError(400, 'Brak nagłówka X-Device-Id');
    return ctx.deviceId;
};

const intParam = (value: string | null, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

export function buildRouter(game: GameService, engine: MarketEngine): Router {
    const router = new Router()
        .get('/api/health', () => ({ok: true, time: new Date().toISOString()}))

        // ustawienia gry: cykl inwestowania, prowizja, typy spółek
        .get('/api/meta', () => game.meta())
        .get('/api/season', () => game.seasonDto())

        // gracz
        .get('/api/me', ctx => game.me(requireDevice(ctx)))
        .patch('/api/me', ctx => game.updateMe(requireDevice(ctx), ctx.body))

        // giełda
        .get('/api/companies', () => game.listCompanies())
        .get('/api/companies/:ticker', ctx => game.companyDetail(
            ctx.params.ticker,
            intParam(ctx.query.get('points'), 180),
            ctx.deviceId,
        ))
        .get('/api/events', ctx => game.listEvents(
            intParam(ctx.query.get('limit'), 30),
            ctx.query.get('after'),
        ))

        // portfel i handel
        .get('/api/portfolio', ctx => game.portfolio(requireDevice(ctx)))
        .post('/api/trades', ctx => game.trade(requireDevice(ctx), ctx.body))

        // ranking wg stopy zwrotu w bieżącym cyklu
        .get('/api/leaderboard', ctx => game.leaderboard(ctx.deviceId));

    // Do testów: ręczne odpalenie eventu (np. POST /api/dev/events {"ticker":"ALG"} albo {"global":true})
    if (process.env.NODE_ENV !== 'production') {
        router.post('/api/dev/events', async ctx => {
            const event = await engine.fireRandomEvent({
                ticker: typeof ctx.body?.ticker === 'string' ? ctx.body.ticker.toUpperCase() : undefined,
                global: ctx.body?.global === true ? true : undefined,
            }).catch(e => {
                throw new HttpError(400, e instanceof Error ? e.message : String(e));
            });
            return {id: event.id, message: event.message, effect: event.effect, kind: event.kind, ticker: event.ticker};
        });
    }

    return router;
}
