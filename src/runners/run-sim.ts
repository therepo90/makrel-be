import dotenv from 'dotenv';
import moment from 'moment';
import 'reflect-metadata';
import {companies} from "./companies";
import {companyEvents} from "./market-events";

dotenv.config();

const promisify = require('util').promisify;

export async function run(): Promise<void>  {
    console.log('Run');

    const today = moment.utc('2026-01-03T15:00:00Z').toISOString();
    console.log({today});
    for (const event of companyEvents) {
        const company = companies.find(c => c.ticker === event.ticker);
        if (!company) {
            throw new Error('No company found for this event');
        }
        company.consumeCompanyEvent(event);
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
