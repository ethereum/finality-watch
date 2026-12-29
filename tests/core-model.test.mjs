import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  allStake,
  consolidate,
  entitiesToCross,
  mergeGroup,
  selectCore,
} from "../app/lib/core-model.ts";
import { CORE_SIZE, MAX_EFFECTIVE_BALANCE_IZAR_ETH } from "../app/lib/pq-orbit.ts";

const validator = (balance, entity, group = entity) => ({ balance, entity, group });

function balancesAt(validators, cap, progress) {
  const [{ validators: remaining, tally }] = consolidate(validators, cap, [progress]);
  const balances = [...tally.values()]
    .flatMap((counts) => [...counts].flatMap(([balance, count]) => Array(count).fill(balance)))
    .sort((a, b) => b - a);
  assert.equal(balances.length, remaining);
  return balances;
}

test("consolidation merges whole validators within a group, up to the cap", () => {
  const validators = [
    validator(60, "pool", "operator 1"),
    validator(50, "pool", "operator 1"),
    validator(30, "pool", "operator 1"),
    validator(20, "pool", "operator 1"),
    // Same entity, other operator: nothing to merge with.
    validator(10, "pool", "operator 2"),
    // Together above the cap.
    validator(70, "exchange"),
    validator(40, "exchange"),
    // Not known to belong together.
    validator(5, "", null),
    validator(5, "", null),
  ];

  assert.deepEqual(balancesAt(validators, 100, 0), [70, 60, 50, 40, 30, 20, 10, 5, 5]);
  // 20 joins 60; 30 no longer fits there and joins 50.
  assert.deepEqual(balancesAt(validators, 100, 1), [80, 80, 70, 40, 10, 5, 5]);
});

test("only validators with the same known address, operator and allocator merge", () => {
  const group = (operator_organisation, organisation = "pool", withdrawal_address = "0xb9d7") =>
    mergeGroup({ withdrawal_address, operator_organisation, organisation });

  assert.equal(group("operator 1"), group("operator 1"));
  assert.notEqual(group("operator 1"), null);
  assert.notEqual(group("operator 1"), group("operator 2"));
  // Unlabelled validators at a pool's address can have different operators.
  assert.equal(group(""), null);
  assert.equal(group("operator 1", ""), null);
  // BLS credentials have no withdrawal address.
  assert.equal(group("operator 1", "pool", ""), null);
});

test("the core takes the largest balances and shares its last seats among ties", () => {
  const [{ tally }] = consolidate(
    [
      validator(100, "a"),
      validator(50, "b"),
      validator(50, "b", "b2"),
      validator(50, "c"),
      validator(10, "d"),
    ],
    100,
    [0],
  );

  assert.equal(allStake(tally).eth, 260);
  const core = selectCore(tally, 3);
  // Two seats are left for three validators of 50.
  assert.equal(core.smallestEth, 50);
  assert.ok(Math.abs(core.eth - 200) < 1e-9);
  assert.deepEqual(
    core.entities.map(({ entity, eth }) => [entity, Math.round(eth * 100) / 100]),
    [["a", 100], ["b", 66.67], ["c", 33.33]],
  );
});

test("stalling takes more than a third, finalizing two thirds, of named stake", () => {
  const stake = (eth, entities) => ({
    eth,
    entities: entities.map(([entity, entityEth]) => ({ entity, eth: entityEth })),
  });

  // Exactly a third does not stall; exactly two thirds finalizes.
  assert.deepEqual(
    entitiesToCross(stake(90, [["a", 30], ["b", 30], ["c", 20], ["d", 10]])),
    { stall: 2, finalize: 2 },
  );
  assert.deepEqual(
    entitiesToCross(stake(90, [["a", 31], ["b", 28], ["c", 21], ["d", 10]])),
    { stall: 1, finalize: 3 },
  );
  // Unattributed stake counts in the total and toward no one.
  assert.deepEqual(entitiesToCross(stake(90, [["", 60], ["a", 30]])), {
    stall: null,
    finalize: null,
  });
});

// Changing a parameter without rerunning `npm run snapshot:core` would leave the
// page describing one core and plotting another.
test("the core snapshot was built with the page's parameters", async () => {
  const snapshot = JSON.parse(
    await readFile(new URL("../app/data/core-snapshot.json", import.meta.url), "utf8"),
  );

  assert.equal(snapshot.coreSize, CORE_SIZE);
  assert.equal(snapshot.maxBalanceEth, MAX_EFFECTIVE_BALANCE_IZAR_ETH);
  assert.equal(snapshot.steps.length, 101);
  assert.equal(snapshot.steps[0].validators, snapshot.today.validators);
  snapshot.steps.forEach((step, percent) => {
    assert.ok(step.coreEth <= snapshot.today.stakeEth);
    assert.ok(
      percent === 0 || step.coreEth >= snapshot.steps[percent - 1].coreEth,
      `Core stake falls at ${percent}%`,
    );
  });
});
