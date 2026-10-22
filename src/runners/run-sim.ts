import 'reflect-metadata';
import moment from 'moment';
import {DataSource} from "typeorm";
import {companies} from "./companies";
import {companyEvents} from "./market-events";
import {loadConfig} from "../config/env";
import {createDataSource} from "../db/data-source";
import {buildContainer} from "../di/container";
import {TYPES} from "../di/types";
import {LegacySimulationService} from "./legacy-simulation.service";
import {CompanyEntity} from "../entities/company";
import {renderLabeledChart} from "../asciiChart";

const config = loadConfig();
const container = buildContainer(config, createDataSource(config));
const getDataSource = () => container.get<DataSource>(TYPES.DataSource);
const initContainer = async () => {
    console.log('initContainer');
    await getDataSource().initialize();
};

const cleanupDb = async () => {
    console.log("Cleaning database...");
    const dataSource = await getDataSource();

    const tableNames = dataSource.entityMetadatas
        .map(meta => `"${meta.tableName}"`)
        .join(', ');

    await dataSource.query(`
    TRUNCATE ${tableNames}
    RESTART IDENTITY
    CASCADE;
`);
};

const initDb =async () => {
    console.log("Preparing database");
    await cleanupDb();
    const dataSource = await getDataSource();
    console.log("Creating entities");
    await dataSource.manager.save(companies);
};

const companyService = container.get(LegacySimulationService);
export async function run(): Promise<void>  {
    console.log('Run');
    await initContainer();
    await initDb();

    const today = moment.utc('2026-01-03T15:00:00Z').toISOString();
    console.log({today});
    for (const event of companyEvents) {
        const company = companies.find(c => c.ticker === event.ticker);
        if (!company) {
            throw new Error('No company found for this event');
        }
        await companyService.consumeCompanyEvent(event);
    }

    let currDate = moment('2026-01-03,00:00:00Z');
    const targetDate = moment('2026-01-03,20:00:00Z');

    while(currDate.isBefore(targetDate)) {
        currDate = currDate.add(1, 'hour');
        //await delay(10);
        await companyService.updateCompanyPrices(currDate.toISOString());
    }

    // Tutaj przeprowadzamy symulacje przesuwajac czas i biorac ostatnia cene ze stepu
    // i ustawiamy aktualna cene firmy i dodajemy do historii


    const ds = getDataSource();
    const algCompany = await ds.manager.findOneOrFail(CompanyEntity, {
        where: {
            ticker: 'ALG',
        },
        relations: {
            priceHistory: true,
        },
    });
    console.log('AlgCompany price history:');
    const chart = renderLabeledChart(algCompany.priceHistory);
    console.log(chart);
}

if (require.main === module) {
    run().catch(e => {
        console.error('Błąd:', e);
        process.exit(1);
    });
}
