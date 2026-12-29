// PQ Orbit (EIP-8558) as specified in the consensus-specs for Izar.
// Values are provisional and change often; update PQ_ORBIT_AS_OF with them.
export const PQ_ORBIT_AS_OF = "2026-12-28";
export const PQ_ORBIT_SPEC_COMMIT = "6d0669e6a6c7a5b985a95e518f4e991a412422cd";
export const PQ_ORBIT_SPEC_URL = `https://github.com/ethereum/consensus-specs/tree/${PQ_ORBIT_SPEC_COMMIT}/specs/izar`;

export const CORE_SIZE = 7_168;
export const ORBIT_SIZE = 1_024;
export const SLOTS_PER_EPOCH = 32;
export const SECONDS_PER_SLOT = 12;
export const XMSS_SIGNATURE_BYTES = 2_264;
export const BLS_SIGNATURE_BYTES = 96;
export const MAX_ATTESTATION_SIGNATURES_PER_BLOCK = 1_024;
export const MAX_ORBIT_ATTESTATION_SIGNATURES_PER_BLOCK = 128;
// In epochs.
export const UNREGISTERED_VALIDATOR_WITHDRAWABILITY_DELAY = 16_384;
export const MAX_EFFECTIVE_BALANCE_ELECTRA_ETH = 2_048;
// EIP-8561, in the Izar base that both post-quantum paths share.
export const MAX_EFFECTIVE_BALANCE_IZAR_ETH = 8_192;

export const ATTESTERS_PER_EPOCH = CORE_SIZE + ORBIT_SIZE;
export const ATTESTERS_PER_SLOT = ATTESTERS_PER_EPOCH / SLOTS_PER_EPOCH;
export const EPOCH_SECONDS = SLOTS_PER_EPOCH * SECONDS_PER_SLOT;

export function signatureBytesPerSlot(attestersPerEpoch: number) {
  return (attestersPerEpoch / SLOTS_PER_EPOCH) * XMSS_SIGNATURE_BYTES;
}

// An orbit is drawn uniformly from the validators outside the core, so one of
// them waits candidates / ORBIT_SIZE epochs between duties on average and is
// paid that multiple of a core validator's attestation reward when drawn.
export function orbitMultiplier(validatorsOutsideCore: number) {
  return Math.max(1, validatorsOutsideCore / ORBIT_SIZE);
}

export function hoursBetweenOrbitDuties(validatorsOutsideCore: number) {
  return (orbitMultiplier(validatorsOutsideCore) * EPOCH_SECONDS) / 3_600;
}

// The relative standard deviation of a year of orbit attestation rewards: the
// number of draws is binomial over the year's epochs.
export function yearlyRewardSpread(validatorsOutsideCore: number) {
  const drawProbability = 1 / orbitMultiplier(validatorsOutsideCore);
  const epochsPerYear = (365.25 * 86_400) / EPOCH_SECONDS;
  return Math.sqrt((1 - drawProbability) / (epochsPerYear * drawProbability));
}

// A small seeded generator, so a sampled draw renders the same on the server
// and in the browser.
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

// Two conflicting finalized checkpoints make at least a third of the stake that
// finalizes slashable, less what entered or left it in between. Under PQ Orbit
// that stake is the core's.
export function slashableStake(finalizingStakeEth: number) {
  return finalizingStakeEth / 3;
}

export type ConsolidationScenarioId = "low" | "medium" | "high";

export type ConsolidationScenario = {
  id: ConsolidationScenarioId;
  label: string;
  coreStakeEth: number;
  coreShare: number;
  validatorsOutsideCore: number;
  smallestCoreValidatorEth: number;
  outlook: string;
};

// The scenarios of the Ethlabs note on Ethereum Magicians (2026-12-10), which
// assume an 8,192 ETH maximum effective balance and a 7,168 + 1,024 split.
export const CONSOLIDATION_SCENARIOS: readonly ConsolidationScenario[] = [
  {
    id: "low",
    label: "Low",
    coreStakeEth: 26_600_000,
    coreShare: 0.6,
    validatorsOutsideCore: 223_000,
    smallestCoreValidatorEth: 2_048,
    outlook: "The authors of the Ethlabs note expect this with very high confidence.",
  },
  {
    id: "medium",
    label: "Medium",
    coreStakeEth: 31_100_000,
    coreShare: 0.7,
    validatorsOutsideCore: 104_000,
    smallestCoreValidatorEth: 2_048,
    outlook: "Reachable with active outreach to operators, per the Ethlabs note.",
  },
  {
    id: "high",
    label: "High",
    coreStakeEth: 42_800_000,
    coreShare: 0.96,
    validatorsOutsideCore: 4_400,
    smallestCoreValidatorEth: 575,
    outlook: "Perfect consolidation of the ~8,000 staking nodes the Ethlabs note counts.",
  },
];

export function formatEth(value: number) {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M ETH`;
  }
  return `${new Intl.NumberFormat("en-US").format(Math.round(value))} ETH`;
}

export function formatMegabytes(bytes: number) {
  const megabytes = bytes / 1_000_000;
  return `${megabytes.toFixed(megabytes >= 10 ? 1 : 2)} MB`;
}

export function formatInterval(hours: number) {
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  return `${Math.round(hours)} h`;
}
