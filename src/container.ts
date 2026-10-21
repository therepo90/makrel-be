import dotenv from "dotenv";
dotenv.config();
import {DataSource, DataSourceOptions} from "typeorm";
import {MarketEventEntity} from "./entities/market-event.entity";
import {MarketEventStepEntity} from "./entities/market-event-step.entity";
import {CompanyEntity} from "./entities/company";
import {CompanyPriceEntity} from "./entities/company-price";
import {PlayerEntity} from "./entities/player.entity";
import {PositionEntity} from "./entities/position.entity";
import {TradeEntity} from "./entities/trade.entity";
import {SeasonEntity} from "./entities/season.entity";
import {AccountEntity} from "./entities/account.entity";

export const typeOrmConfig:DataSourceOptions = {
    type: 'postgres',
    host: process.env.POSTGRES_HOST,
    port: parseInt(process.env.POSTGRES_PORT as any),
    username: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: process.env.POSTGRES_DB,
    entities: [
        MarketEventEntity,
        MarketEventStepEntity,
        CompanyEntity,
        CompanyPriceEntity,
        PlayerEntity,
        PositionEntity,
        TradeEntity,
        SeasonEntity,
        AccountEntity,
    ],
    synchronize: process.env.DB_SYNC === "true" ? true : false,
    logging: process.env.DB_LOGGING === "true",
};


const dataSource = new DataSource(typeOrmConfig);
export const getDataSource = (): DataSource => {
    if(!dataSource.isInitialized){
        throw new Error('Data source not initialized');
    }
    return dataSource;
};


export const initContainer = async () => {
    console.log('initContainer');
    await dataSource.initialize();
}
