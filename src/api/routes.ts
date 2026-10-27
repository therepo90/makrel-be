import {Request, Response, Router} from "express";
import {Container} from "inversify";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {HttpError} from "./http-error";
import {
    CompanyDetailQuerySchema,
    DeviceIdSchema,
    DevEventSchema,
    EventsQuerySchema,
    parse,
    TradeSchema,
    UpdateMeSchema,
} from "./validation";
import {MetaService} from "../meta/meta.service";
import {SeasonService} from "../season/season.service";
import {PlayerService} from "../players/player.service";
import {CompanyQueryService} from "../companies/company-query.service";
import {EventQueryService} from "../events/event-query.service";
import {PortfolioService} from "../portfolio/portfolio.service";
import {TradingService} from "../trading/trading.service";
import {LeaderboardService} from "../leaderboard/leaderboard.service";
import {StatusService} from "../status/status.service";
import {MarketEngine} from "../market/market-engine";

// Zwraca wynik handlera jako JSON. Express 5 sam przekazuje odrzucone Promise do obsługi błędów.
const json = (handler: (req: Request) => unknown) =>
    async (req: Request, res: Response) => {
        res.json((await handler(req)) ?? {ok: true});
    };

// Id urządzenia gracza z nagłówka X-Device-Id (gracze nie mają jeszcze logowania)
const optionalDevice = (req: Request): string | null => {
    const result = DeviceIdSchema.safeParse(req.header('x-device-id'));
    return result.success ? result.data : null;
};
const requireDevice = (req: Request): string => parse(DeviceIdSchema, req.header('x-device-id') ?? '');

export function buildApiRouter(container: Container): Router {
    const config = container.get<AppConfig>(TYPES.Config);
    const meta = container.get(MetaService);
    const seasons = container.get(SeasonService);
    const players = container.get(PlayerService);
    const companies = container.get(CompanyQueryService);
    const events = container.get(EventQueryService);
    const portfolio = container.get(PortfolioService);
    const trading = container.get(TradingService);
    const leaderboard = container.get(LeaderboardService);
    const status = container.get(StatusService);
    const engine = container.get(MarketEngine);

    const router = Router();

    router.get('/health', json(() => ({ok: true, time: new Date().toISOString()})));
    // co się dzieje na rafie: sezon, silnik rynku, aktywne newsy, gracze
    router.get('/status', json(() => status.status()));

    // ustawienia gry: sezon inwestowania, prowizja, typy spółek, newsy rynkowe
    router.get('/meta', json(() => meta.meta()));
    router.get('/season', json(() => seasons.seasonDto()));

    // gracz
    router.get('/me', json(req => players.me(requireDevice(req))));
    router.patch('/me', json(req => players.updateNickname(requireDevice(req), parse(UpdateMeSchema, req.body).nickname)));

    // giełda
    router.get('/companies', json(() => companies.list()));
    router.get('/companies/:ticker', json(req => companies.detail(
        String(req.params.ticker),
        parse(CompanyDetailQuerySchema, req.query).points,
        optionalDevice(req),
    )));
    router.get('/events', json(req => {
        const query = parse(EventsQuerySchema, req.query);
        return events.list(query.limit, query.after ?? null);
    }));

    // portfel i handel
    router.get('/portfolio', json(req => portfolio.portfolio(requireDevice(req))));
    router.post('/trades', json(req => {
        const body = parse(TradeSchema, req.body);
        return trading.trade(requireDevice(req), {ticker: body.ticker, side: body.side, quantity: body.quantity});
    }));

    // ranking wg stopy zwrotu w bieżącym sezonie
    router.get('/leaderboard', json(req => leaderboard.leaderboard(optionalDevice(req))));

    // Do testów: ręczne odpalenie newsa, np. POST /api/dev/events
    //   {"ticker":"ALG"} | {"market":true} | {"code":"CRASH"}
    if (config.http.devEndpoints) {
        router.post('/dev/events', json(async req => {
            const body = parse(DevEventSchema, req.body);
            const event = await engine.fireRandomEvent({
                ticker: body.ticker,
                market: body.market ?? body.global,
                code: body.code,
            }).catch(e => {
                throw new HttpError(400, e instanceof Error ? e.message : String(e));
            });
            if (!event) throw new HttpError(409, 'Wszystkie spółki trawią jeszcze swoje newsy');
            return {id: event.id, message: event.message, effect: event.effect, kind: event.kind, code: event.code, ticker: event.ticker};
        }));
    }

    return router;
}
