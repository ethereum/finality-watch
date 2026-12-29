// Rebuilds app/data/core-snapshot.json: who would sit in the PQ Orbit core, from
// today's balances to all modelled merges. Balances and labels are adapted from
// Stakalytics by pintail (https://pintail.xyz/staking/treemap/), CC BY 4.0.
import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import {
  allStake,
  consolidate,
  entitiesToCross,
  mergeGroup,
  selectCore,
} from "../app/lib/core-model.ts";
import { CORE_SIZE, MAX_EFFECTIVE_BALANCE_IZAR_ETH } from "../app/lib/pq-orbit.ts";

const OUTPUT_URL = new URL("../app/data/core-snapshot.json", import.meta.url);
const DATASET_URL = "https://pintail.xyz/staking/treemap/data/dataset/";
const STEPS = Array.from({ length: 101 }, (_, percent) => percent / 100);

async function download(name) {
  const response = await fetch(new URL(name, DATASET_URL), {
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${name} responded with ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// Fields never span lines in this dataset, and quotes only delimit them.
function splitQuoted(line) {
  const fields = [""];
  let quoted = false;
  for (const character of line) {
    if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) fields.push("");
    else fields[fields.length - 1] += character;
  }
  return fields;
}

function parseCsv(text) {
  const [header, ...rows] = text
    .trimEnd()
    .split(/\r?\n/)
    .map((line) => (line.includes('"') ? splitQuoted(line) : line.split(",")));
  return rows.map((row) => {
    if (row.length !== header.length) throw new Error(`Malformed CSV row: ${row}`);
    return Object.fromEntries(header.map((column, index) => [column, row[index]]));
  });
}

const manifest = JSON.parse(await download("manifest.json"));
if (
  manifest.format !== "stakalytics-treemap-dataset/2" ||
  manifest.measure !== "effective_balance_eth" ||
  manifest.licence !== "CC-BY-4.0"
) {
  throw new Error("Stakalytics changed its format or licence; review before updating");
}

async function verified(name) {
  const file = manifest.files.find((candidate) => candidate.name === name);
  const data = await download(name);
  const digest = createHash("sha256").update(data).digest("hex");
  if (digest !== file?.sha256) throw new Error(`Checksum mismatch for ${name}`);
  const records = parseCsv((name.endsWith(".gz") ? gunzipSync(data) : data).toString("utf8"));
  if (records.length !== file.rows) throw new Error(`Expected ${file.rows} rows in ${name}`);
  return records;
}

const names = new Map(
  (await verified("entities.csv")).map(({ entity, name }) => [entity, name]),
);
const records = await verified("validators.csv.gz");

const validatorsBy = (label) =>
  records.map((record) => ({
    balance: Number(record.effective_balance_eth),
    entity: record[label],
    group: mergeGroup(record),
  }));

const share = (eth, total) => Math.round((eth / total) * 10_000) / 10_000;

const unattributed = (stake) =>
  share(stake.entities.find(({ entity }) => entity === "")?.eth ?? 0, stake.eth);

// The largest allocators, as many as it takes to reach two thirds.
const largest = (stake) =>
  stake.entities
    .filter(({ entity }) => entity !== "")
    .slice(0, entitiesToCross(stake).finalize ?? undefined)
    .map(({ entity, eth }) => ({
      name: names.get(entity) ?? entity,
      share: share(eth, stake.eth),
    }));

const run = (label) =>
  consolidate(validatorsBy(label), MAX_EFFECTIVE_BALANCE_IZAR_ETH, STEPS);

const operators = [];
let operatorsToday;
for (const { tally } of run("operator_organisation")) {
  operatorsToday ??= allStake(tally);
  operators.push(entitiesToCross(selectCore(tally, CORE_SIZE)));
}

const steps = [];
let today;
for (const { validators, tally } of run("organisation")) {
  if (!today) {
    const stake = allStake(tally);
    today = {
      validators,
      stakeEth: stake.eth,
      unattributed: {
        allocators: unattributed(stake),
        operators: unattributed(operatorsToday),
      },
      allocators: entitiesToCross(stake),
      operators: entitiesToCross(operatorsToday),
      largest: largest(stake),
    };
  }
  const core = selectCore(tally, CORE_SIZE);
  steps.push({
    validators,
    coreEth: Math.round(core.eth),
    smallestEth: core.smallestEth,
    allocators: entitiesToCross(core),
    operators: operators[steps.length],
    largest: largest(core),
  });
}

const head = {
  source: new URL("README.md", DATASET_URL).href,
  licence: "CC BY 4.0",
  epoch: manifest.through_epoch,
  observedAt: manifest.through_time,
  coreSize: CORE_SIZE,
  maxBalanceEth: MAX_EFFECTIVE_BALANCE_IZAR_ETH,
  today,
};
// One field or step per line keeps updates reviewable.
const json = [
  "{",
  ...Object.entries(head).map(([key, value]) => `  "${key}": ${JSON.stringify(value)},`),
  '  "steps": [',
  steps.map((step) => `    ${JSON.stringify(step)}`).join(",\n"),
  "  ]",
  "}",
  "",
].join("\n");
JSON.parse(json);
await writeFile(OUTPUT_URL, json, "utf8");
console.log(
  `Updated core snapshot: ${today.validators.toLocaleString("en-US")} validators at epoch ${manifest.through_epoch.toLocaleString("en-US")}; the core holds ${((100 * steps[0].coreEth) / today.stakeEth).toFixed(1)}% of stake today and ${((100 * steps[100].coreEth) / today.stakeEth).toFixed(1)}% after all modelled merges.`,
);
