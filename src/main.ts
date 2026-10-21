import 'reflect-metadata';
import {initContainer} from "./container";
import {MarketEngine} from "./market/market-engine";
import {GameService} from "./services/game-service";
import {buildRouter} from "./api/routes";
import {createHttpServer} from "./api/http";

async function bootstrap() {
    await initContainer();

    // silnik sam zakłada spółki i resetuje rynek na początku każdego cyklu
    const engine = new MarketEngine();
    await engine.start();

    const game = new GameService(engine);
    const server = createHttpServer(buildRouter(game, engine));
    const port = Number(process.env.PORT) || 3000;
    server.listen(port, () => {
        console.log(`🐟 Makrel BE słucha na http://localhost:${port}/api`);
    });

    const shutdown = () => {
        console.log('Zamykam rafę...');
        engine.stop();
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 2000).unref();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

bootstrap().catch(e => {
    console.error('Błąd startu:', e);
    process.exit(1);
});
