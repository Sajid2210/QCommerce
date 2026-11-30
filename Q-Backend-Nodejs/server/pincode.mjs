import {readFile} from 'node:fs/promises';

// This directory ships with the backend release. Nothing is fetched at checkout.
const directory=await readFile(new URL('./postal-data/india.tsv',import.meta.url),'utf8');
const places=new Map(directory.trimEnd().split('\n').map(line=>{
  const [pin,city,state]=line.trimEnd().split('\t');
  return [pin,{city,state}];
}));

export function lookupPin(pin){
  return places.get(pin);
}
