import {DataSource} from "typeorm";
import {AppConfig} from "../config/env";
import {MarketEventEntity} from "../entities/market-event.entity";
import {MarketEventStepEntity} from "../entities/market-event-step.entity";
import {CompanyEntity} from "../entities/company";
import {CompanyPriceEntity} from "../entities/company-price";
import {PlayerEntity} from "../entities/player.entity";
import {PositionEntity} from "../entities/position.entity";
import {TradeEntity} from "../entities/trade.entity";
import {SeasonEntity} from "../entities/season.entity";
import {AccountEntity} from "../entities/account.entity";

export const ENTITIES = [
    MarketEventEntity,
    MarketEventStepEntity,
    CompanyEntity,
    CompanyPriceEntity,
    PlayerEntity,
    PositionEntity,
    TradeEntity,
    SeasonEntity,
    AccountEntity,
];

export const createDataSource = (config: AppConfig): DataSource => new DataSource({
    type: 'postgres',
    host: config.db.host,
    port: config.db.port,
    username: config.db.username,
    password: config.db.password,
    database: config.db.database,
    entities: ENTITIES,
    synchronize: config.db.synchronize,
    logging: config.db.logging,
});
