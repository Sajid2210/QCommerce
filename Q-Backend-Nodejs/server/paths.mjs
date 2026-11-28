import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function localDatabasePath(){
  if(process.env.QUESEC_DB)return resolve(process.env.QUESEC_DB);
  const current=fileURLToPath(new URL('../.data/store.sqlite',import.meta.url));
  const original=fileURLToPath(new URL('../../quesec-bikes/.data/store.sqlite',import.meta.url));
  if(existsSync(current) && existsSync(original))throw Error('Two Quesec databases found. Set QUESEC_DB to the active database.');
  return existsSync(original) ? original : current;
}
