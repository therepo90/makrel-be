import dotenv from 'dotenv';
//import FormData

dotenv.config();

const promisify = require('util').promisify;

export async function run(): Promise<void> {
console.log('Hello');


}

if (require.main === module) {
  run().catch(e => {
    console.error('Błąd:', e);
    process.exit(1);
  });
}
