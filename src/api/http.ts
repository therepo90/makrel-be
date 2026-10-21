import http, {IncomingMessage, ServerResponse} from 'http';

// Minimalny router na wbudowanym module http - bez dodatkowych zależności.

export class HttpError extends Error {
    constructor(public readonly status: number, message: string) {
        super(message);
    }
}

export interface RequestContext {
    req: IncomingMessage;
    params: Record<string, string>;
    query: URLSearchParams;
    body: any;
    deviceId: string | null;
}

type Handler = (ctx: RequestContext) => Promise<unknown> | unknown;

interface Route {
    method: string;
    regex: RegExp;
    keys: string[];
    handler: Handler;
}

const MAX_BODY_BYTES = 100 * 1024;

export class Router {
    private routes: Route[] = [];

    get(path: string, handler: Handler) {
        return this.add('GET', path, handler);
    }

    post(path: string, handler: Handler) {
        return this.add('POST', path, handler);
    }

    patch(path: string, handler: Handler) {
        return this.add('PATCH', path, handler);
    }

    private add(method: string, path: string, handler: Handler) {
        const keys: string[] = [];
        const pattern = path.replace(/\/:([a-zA-Z]+)/g, (_, key) => {
            keys.push(key);
            return '/([^/]+)';
        });
        this.routes.push({method, regex: new RegExp(`^${pattern}/?$`), keys, handler});
        return this;
    }

    async handle(req: IncomingMessage, res: ServerResponse) {
        setCors(res);
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        const url = new URL(req.url ?? '/', 'http://localhost');
        try {
            let methodMismatch = false;
            for (const route of this.routes) {
                const match = route.regex.exec(url.pathname);
                if (!match) continue;
                if (route.method !== req.method) {
                    methodMismatch = true;
                    continue;
                }
                const params: Record<string, string> = {};
                route.keys.forEach((key, i) => (params[key] = decodeURIComponent(match[i + 1])));
                const body = req.method === 'GET' ? undefined : await readJsonBody(req);
                const deviceHeader = req.headers['x-device-id'];
                const deviceId = typeof deviceHeader === 'string' && deviceHeader.trim() ? deviceHeader.trim() : null;
                const result = await route.handler({req, params, query: url.searchParams, body, deviceId});
                sendJson(res, 200, result ?? {ok: true});
                return;
            }
            throw new HttpError(methodMismatch ? 405 : 404, methodMismatch ? 'Metoda niedozwolona' : 'Nie znaleziono');
        } catch (e) {
            if (e instanceof HttpError) {
                sendJson(res, e.status, {error: e.message});
            } else {
                console.error(`[api] ${req.method} ${url.pathname}`, e);
                sendJson(res, 500, {error: 'Coś poszło nie tak na dnie oceanu'});
            }
        }
    }
}

export const createHttpServer = (router: Router) =>
    http.createServer((req, res) => {
        void router.handle(req, res);
    });

function setCors(res: ServerResponse) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Device-Id');
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
    res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify(payload));
}

function readJsonBody(req: IncomingMessage): Promise<any> {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                reject(new HttpError(413, 'Za duże zapytanie'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (!chunks.length) return resolve({});
            try {
                resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
            } catch {
                reject(new HttpError(400, 'Niepoprawny JSON'));
            }
        });
        req.on('error', reject);
    });
}
