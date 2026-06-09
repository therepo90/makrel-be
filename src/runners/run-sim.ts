import dotenv from 'dotenv';
import moment from 'moment';
import 'reflect-metadata';
import {companies} from "./companies";
import {companyEvents} from "./market-events";
import {getDataSource, initContainer} from "../container";
import {CompanyService} from "../services/company-service";

dotenv.config();

const promisify = require('util').promisify;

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

const companyService = new CompanyService();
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
    const algCompany = companies.find(c => c.ticker === 'ALG');
    console.log('AlgCompany price history:');
    console.log(algCompany.priceHistory);
}
if (require.main === module) {
    run().catch(e => {
        console.error('Błąd:', e);
        process.exit(1);
    });
}
