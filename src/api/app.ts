import express, {NextFunction, Request, Response} from "express";
import cors from "cors";
import {Container} from "inversify";
import {TYPES} from "../di/types";
import {AppConfig} from "../config/env";
import {HttpError} from "./http-error";
import {buildApiRouter} from "./routes";
import {PRIVACY_POLICY_HTML} from "./privacy";

// Aplikacja Express: CORS, JSON, trasy /api, obsługa błędów.
export function createApp(container: Container) {
    const config = container.get<AppConfig>(TYPES.Config);
    const app = express();
    app.disable('x-powered-by');
    // za proxy Caprovera (nginx) - poprawne req.ip / req.protocol
    app.set('trust proxy', true);

    app.use(cors({
        origin: config.http.corsOrigins,
        methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'X-Device-Id'],
    }));
    app.use(express.json({limit: '100kb'}));

    // sprawdzenie, czy serwer żyje (np. dla Caprovera / monitoringu)
    app.get('/', (_req: Request, res: Response) => {
        res.type('text/plain').send('OK');
    });

    // polityka prywatności (link w Google Play Console)
    app.get('/privacy', (_req: Request, res: Response) => {
        res.type('html').send(PRIVACY_POLICY_HTML);
    });

    app.use('/api', buildApiRouter(container));

    app.use((_req: Request, res: Response) => {
        res.status(404).json({error: 'Nie znaleziono'});
    });

    app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
        if (err instanceof HttpError) {
            res.status(err.status).json({error: err.message});
            return;
        }
        if (err?.type === 'entity.parse.failed') {
            res.status(400).json({error: 'Niepoprawny JSON'});
            return;
        }
        if (err?.type === 'entity.too.large') {
            res.status(413).json({error: 'Za duże zapytanie'});
            return;
        }
        console.error(`[api] ${req.method} ${req.originalUrl}`, err);
        res.status(500).json({error: 'Coś poszło nie tak na dnie oceanu'});
    });

    return app;
}
