// Who sits in the PQ Orbit core as stake consolidates. The snapshot script runs
// this over every active validator; the site only reads the resulting table.

export type Validator = {
  balance: number;
  // The staking service that chose the operator; "" when unattributed.
  entity: string;
  // Validators that can merge with each other share a group; null for the rest.
  group: string | null;
};

// Merging takes one withdrawal address, which validators with BLS credentials
// lack, and one operator. An address alone is not enough: a pool's can hold
// hundreds of operators, so validators missing a label stay as they are.
export function mergeGroup(record: {
  withdrawal_address: string;
  operator_organisation: string;
  organisation: string;
}): string | null {
  const labels = [
    record.withdrawal_address,
    record.operator_organisation,
    record.organisation,
  ];
  return labels.every(Boolean) ? labels.join("|") : null;
}

type Merge = { target: number; source: number; eth: number };

// Validators merge whole. The smallest go into the largest, up to the cap, which
// frees the most seats for the least stake moved.
export function planMerges(descending: readonly number[], cap: number): Merge[] {
  const merges: Merge[] = [];
  let source = descending.length - 1;
  for (let target = 0; target < source; target += 1) {
    let room = cap - descending[target];
    while (source > target && descending[source] <= room) {
      merges.push({ target, source, eth: descending[source] });
      room -= descending[source];
      source -= 1;
    }
  }
  return merges;
}

// Validators counted by entity and balance.
export type Tally = Map<string, Map<number, number>>;

function count(tally: Tally, entity: string, balance: number, change: number) {
  let balances = tally.get(entity);
  if (!balances) tally.set(entity, (balances = new Map()));
  const next = (balances.get(balance) ?? 0) + change;
  if (next === 0) balances.delete(balance);
  else balances.set(balance, next);
}

// The validator set at each step of consolidation. At progress p, groups have on
// average moved p of the stake they can move. Whole validators make that lumpy in
// small groups, so each group starts at its own offset instead of all in step.
export function* consolidate(
  validators: readonly Validator[],
  cap: number,
  steps: readonly number[],
): Generator<{ progress: number; validators: number; tally: Tally }> {
  const tally: Tally = new Map();
  const members = new Map<string, Validator[]>();
  for (const validator of validators) {
    count(tally, validator.entity, validator.balance, 1);
    if (validator.group === null) continue;
    const group = members.get(validator.group);
    if (group) group.push(validator);
    else members.set(validator.group, [validator]);
  }

  const groups = [...members.values()].flatMap((group, index) => {
    const balances = group.map((validator) => validator.balance).sort((a, b) => b - a);
    const merges = planMerges(balances, cap);
    if (merges.length === 0) return [];
    const movable = merges.reduce((sum, merge) => sum + merge.eth, 0);
    // Multiples of the golden ratio spread offsets evenly between 0 and 1.
    const offset = ((index + 1) * 0.618_033_988_75) % 1;
    return [
      { entity: group[0].entity, balances, merges, movable, offset, moved: 0, next: 0 },
    ];
  });

  let remaining = validators.length;
  for (const progress of steps) {
    for (const group of groups) {
      while (group.next < group.merges.length) {
        const { target, eth } = group.merges[group.next];
        if (group.moved + group.offset * eth > progress * group.movable) break;
        count(tally, group.entity, group.balances[target], -1);
        count(tally, group.entity, eth, -1);
        group.balances[target] += eth;
        count(tally, group.entity, group.balances[target], 1);
        group.moved += eth;
        group.next += 1;
        remaining -= 1;
      }
    }
    yield { progress, validators: remaining, tally };
  }
}

export type Stake = {
  eth: number;
  // Largest entity first; unattributed stake is kept under "".
  entities: { entity: string; eth: number }[];
};

function rank(byEntity: Map<string, number>): Stake["entities"] {
  return [...byEntity]
    .map(([entity, eth]) => ({ entity, eth }))
    .sort((a, b) => b.eth - a.eth || (a.entity < b.entity ? -1 : 1));
}

export function allStake(tally: Tally): Stake {
  const byEntity = new Map<string, number>();
  let eth = 0;
  for (const [entity, balances] of tally) {
    let stake = 0;
    for (const [balance, validators] of balances) stake += balance * validators;
    byEntity.set(entity, stake);
    eth += stake;
  }
  return { eth, entities: rank(byEntity) };
}

// The core takes the largest balances. Validators tied at the cutoff are drawn at
// random, so each counts with its chance of getting one of the seats left.
export function selectCore(tally: Tally, seats: number): Stake & { smallestEth: number } {
  const totals = new Map<number, number>();
  for (const balances of tally.values()) {
    for (const [balance, validators] of balances) {
      totals.set(balance, (totals.get(balance) ?? 0) + validators);
    }
  }

  const chance = new Map<number, number>();
  let left = seats;
  let smallestEth = 0;
  for (const [balance, validators] of [...totals].sort((a, b) => b[0] - a[0])) {
    if (left === 0) break;
    const seated = Math.min(left, validators);
    chance.set(balance, seated / validators);
    smallestEth = balance;
    left -= seated;
  }

  const byEntity = new Map<string, number>();
  let eth = 0;
  for (const [entity, balances] of tally) {
    let stake = 0;
    for (const [balance, validators] of balances) {
      stake += balance * validators * (chance.get(balance) ?? 0);
    }
    if (stake === 0) continue;
    byEntity.set(entity, stake);
    eth += stake;
  }
  return { eth, smallestEth, entities: rank(byEntity) };
}

// How many of the largest named entities together hold more than a third of a
// stake, which can stall finality, and at least two thirds, which can finalize
// alone; null when all of them fall short.
export function entitiesToCross(stake: Stake): {
  stall: number | null;
  finalize: number | null;
} {
  const needed = (reached: (sum: number) => boolean) => {
    let sum = 0;
    let entities = 0;
    for (const { entity, eth } of stake.entities) {
      if (entity === "") continue;
      sum += eth;
      entities += 1;
      if (reached(sum)) return entities;
    }
    return null;
  };
  return {
    stall: needed((sum) => sum * 3 > stake.eth),
    finalize: needed((sum) => sum * 3 >= stake.eth * 2),
  };
}
