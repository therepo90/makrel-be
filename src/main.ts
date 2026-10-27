import 'reflect-metadata';
import {loadConfig} from "./config/env";
import {createDataSource} from "./db/data-source";
import {buildContainer} from "./di/container";
import {MarketEngine} from "./market/market-engine";
import {createApp} from "./api/app";
import {BotService} from "./bots/bot.service";

async function bootstrap() {
    const config = loadConfig();
    const dataSource = createDataSource(config);
    await dataSource.initialize();

    const container = buildContainer(config, dataSource);

    // silnik sam zakłada spółki i resetuje rynek na początku każdego sezonu
    const engine = container.get(MarketEngine);
    await engine.start();
    const bots = container.get(BotService);
    await bots.start();
    const app = createApp(container);
    const server = app.listen(config.http.port, () => {
        console.log(`🐟 Makrel BE (${config.env}) słucha na porcie ${config.http.port} - API pod /api`);
    });

    const shutdown = () => {
        console.log('Zamykam rafę...');
        bots.stop();
        engine.stop();
        server.close(() => {
            dataSource.destroy().finally(() => process.exit(0));
        });
        setTimeout(() => process.exit(0), 3000).unref();
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}

bootstrap().catch(e => {
    console.error('Błąd startu:', e instanceof Error ? e.message : e);
    process.exit(1);
});
