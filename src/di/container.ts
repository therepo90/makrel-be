import {Container} from "inversify";
import {DataSource} from "typeorm";
import {TYPES} from "./types";
import {AppConfig} from "../config/env";
import {SeasonService} from "../season/season.service";
import {PriceHistoryCache} from "../market/price-history-cache";
import {PricePathStore} from "../market/price-path-store";
import {PricePathService} from "../market/price-path.service";
import {MarketSeasonService} from "../market/market-season.service";
import {DividendService} from "../market/dividend.service";
import {FundamentalsService} from "../market/fundamentals.service";
import {CompanyEventGenerator} from "../market/company-event.generator";
import {MarketWideEventGenerator} from "../market/market-wide-event.generator";
import {MarketEngine} from "../market/market-engine";
import {PlayerService} from "../players/player.service";
import {CompanyQueryService} from "../companies/company-query.service";
import {EventQueryService} from "../events/event-query.service";
import {PortfolioService} from "../portfolio/portfolio.service";
import {ReactionEvaluator} from "../trading/reaction-evaluator";
import {TradingService} from "../trading/trading.service";
import {LeaderboardService} from "../leaderboard/leaderboard.service";
import {MetaService} from "../meta/meta.service";
import {StatusService} from "../status/status.service";
import {LegacySimulationService} from "../runners/legacy-simulation.service";
import {NewsResolutionService} from "../market/news-resolution.service";
import {BotService} from "../bots/bot.service";

// Wszystkie serwisy aplikacji. Każdy jest singletonem - silnik rynku trzyma stan w pamięci.
const SERVICES = [
    SeasonService,
    PriceHistoryCache,
    PricePathStore,
    PricePathService,
    MarketSeasonService,
    DividendService,
    FundamentalsService,
    CompanyEventGenerator,
    MarketWideEventGenerator,
    NewsResolutionService,
    MarketEngine,
    PlayerService,
    CompanyQueryService,
    EventQueryService,
    PortfolioService,
    ReactionEvaluator,
    TradingService,
    LeaderboardService,
    MetaService,
    StatusService,
    LegacySimulationService,
    BotService,
];

export function buildContainer(config: AppConfig, dataSource: DataSource): Container {
    const container = new Container();
    container.bind<AppConfig>(TYPES.Config).toConstantValue(config);
    container.bind<DataSource>(TYPES.DataSource).toConstantValue(dataSource);    for (const service of SERVICES) {
        container.bind(service as any).toSelf().inSingletonScope();
    }
    return container;
}
