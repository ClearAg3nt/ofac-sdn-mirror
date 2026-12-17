// Builds the worker's fallback SDN bundle from this run's gated artifacts, in the same shape as
// clearchain/data/sdn_bundle.json ({listVersion, rows, wallets, walletOwners}). The sync job writes
// it to R2 at fallback/sdn_bundle.json; the worker reads it when the live KV list is unavailable.
//   node build_fallback_bundle.mjs sdn_identifiers.json wallets.json fallback_bundle.json
import { readFileSync, writeFileSync } from 'node:fs';

const [idsPath, walletsPath, outPath] = process.argv.slice(2);
if (!outPath) { console.error('usage: build_fallback_bundle.mjs <sdn_identifiers.json> <wallets.json> <out.json>'); process.exit(2); }
const idx = JSON.parse(readFileSync(idsPath, 'utf8'));
const w = JSON.parse(readFileSync(walletsPath, 'utf8'));
if (w.listVersion?.sha256 !== idx.listVersion?.sha256) throw new Error('wallets index is from a different build');
if (!idx.listVersion?.ofacLastModified) throw new Error('listVersion.ofacLastModified missing: the worker could not judge freshness');

const T = { individual: 'i', entity: 'e', vessel: 'v', aircraft: 'a' };
const rows = Object.values(idx.entries).flatMap((e) =>
  [e.name, ...(e.aliases || []).map((a) => a.name)].map((n) => [e.uid, n, T[e.type] || 'e']));
if (rows.length < 1000) throw new Error(`only ${rows.length} name rows: refusing to publish a thin fallback`);

const CHAINS = ['eth', 'btc', 'trx', 'usdt', 'usdc', 'sol'];
const wallets = { listVersion: { source: w.walletSource || 'OFAC_SDN_XML', fetchedAt: idx.listVersion.fetchedAt } };
for (const c of CHAINS) wallets[c] = w.wallets?.[c] || [];
writeFileSync(outPath, JSON.stringify({ listVersion: idx.listVersion, rows, wallets, walletOwners: w.owners || {} }));
console.log(JSON.stringify({ listVersion: idx.listVersion, rows: rows.length, wallets: Object.fromEntries(CHAINS.map((c) => [c, wallets[c].length])) }));
