import {registerHooks} from 'node:module';

// Replay the wallet-season cohort from before the four recovered April rating overrides.
const ratingsURL = new URL('../data/aprilFmRatings.js', import.meta.url).href;
registerHooks({load(url, context, nextLoad) {
  if (url === ratingsURL) return {format:'module', shortCircuit:true, source:'export const APRIL_FM_RATINGS = [];'};
  return nextLoad(url, context);
}});
process.argv.push('--squad-trial');
await import('./persona-seasons.mjs');
