import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { OrbitRewards } from "../components/OrbitRewards";
import { OrbitSecurity } from "../components/OrbitSecurity";
import { OrbitSelection } from "../components/OrbitSelection";
import {
  ExternalArrow,
  SiteFooter,
  SiteHeader,
  WipBanner,
} from "../components/SiteChrome";
import coreSnapshot from "../data/core-snapshot.json";
import {
  REFERENCE_ROUND_SECONDS,
  SLOT_SECONDS,
  calculateFinalityTiming,
  formatCompactCount,
  formatDuration,
} from "../lib/model";
import {
  ATTESTERS_PER_EPOCH,
  ATTESTERS_PER_SLOT,
  BLS_SIGNATURE_BYTES,
  CORE_SIZE,
  EPOCH_SECONDS,
  MAX_ATTESTATION_SIGNATURES_PER_BLOCK,
  MAX_ORBIT_ATTESTATION_SIGNATURES_PER_BLOCK,
  ORBIT_SIZE,
  PQ_ORBIT_AS_OF,
  PQ_ORBIT_SPEC_COMMIT,
  PQ_ORBIT_SPEC_URL,
  SLOTS_PER_EPOCH,
  UNREGISTERED_VALIDATOR_WITHDRAWABILITY_DELAY,
  XMSS_SIGNATURE_BYTES,
  formatMegabytes,
  signatureBytesPerSlot,
} from "../lib/pq-orbit";

const TITLE = "PQ Orbit";
const DESCRIPTION =
  "How PQ Orbit (EIP-8558) would move Ethereum’s consensus layer to post-quantum signatures without aggregation: a core of the largest validators, a rotating orbit of everyone else, and what that means for finality.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: "article",
    url: "/pq-orbit",
    siteName: "finality.watch",
    title: "PQ Orbit explained",
    description: DESCRIPTION,
    images: [
      {
        url: "/og-pq-orbit.png",
        width: 1734,
        height: 907,
        alt: "A core of 7,168 validators that votes every epoch, inside an orbit of 1,024 drawn from everyone else",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PQ Orbit explained · finality.watch",
    description: DESCRIPTION,
    images: ["/og-pq-orbit.png"],
  },
};

const SECTIONS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#finality", label: "Finality" },
  { href: "#tradeoffs", label: "Trade-offs" },
  { href: "#status", label: "Status" },
];

const numberFormatter = new Intl.NumberFormat("en-US");
const formatCount = (value: number) => numberFormatter.format(value);

const asOf = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(PQ_ORBIT_AS_OF));

// Gasper is unchanged, so expected finality is the explorer's coupled baseline.
const gasperFinality = calculateFinalityTiming(REFERENCE_ROUND_SECONDS, SLOT_SECONDS, 2);

const unregisteredExitDays = Math.round(
  (UNREGISTERED_VALIDATOR_WITHDRAWABILITY_DELAY * EPOCH_SECONDS) / 86_400,
);

const { today } = coreSnapshot;
const coreToday = coreSnapshot.steps[0];
const validatorsToday = formatCompactCount(today.validators);
// The stake of one orbit, relative to the core's, with today's balances.
const orbitToCoreStake =
  (((today.stakeEth - coreToday.coreEth) / (today.validators - CORE_SIZE)) * ORBIT_SIZE) /
  coreToday.coreEth;

const SELECTION_DETAILS: readonly { question: string; answer: ReactNode }[] = [
  {
    question: "Who gets a core seat?",
    answer: `At the fork, the ${formatCount(CORE_SIZE)} active validators with the largest effective balances. With today’s balances that takes ${formatCount(coreToday.smallestEth)} ETH. From then on the core must change slowly, because that is what keeps a third of its stake slashable if finality is reverted. So a higher-ranked validator replaces the lowest-ranked member only within a budget that grows each epoch. A hash that changes every epoch breaks ties. During an inactivity leak, no one enters unless the core is empty.`,
  },
  {
    question: "What is the orbit for?",
    answer:
      "It lets validators outside the core prove they are online and earn attestation rewards. The draw is uniform, with a new RANDAO seed every epoch, so a 32 ETH validator is as likely to be picked as a 1,500 ETH one. It is fixed one epoch ahead, like proposer duties.",
  },
  {
    question: "Why don’t orbit votes count toward finality?",
    answer: `Finality is safe because two conflicting checkpoints need many of the same validators to vote for both, and those can be slashed. That overlap is guaranteed only if the voters change slowly, as the core does. An orbit that counted would have to rotate slowly too, so small validators would vote in long stretches with long gaps in between. It would also add little: with today’s balances an orbit holds about ${(orbitToCoreStake * 100).toFixed(1)}% as much stake as the core. To pick the head of the chain, clients count the latest votes of the last justified checkpoint’s core.`,
  },
  {
    question: "Who proposes blocks?",
    answer:
      "Every active, unslashed validator, with odds proportional to its stake, as today. Validators outside the core keep proposing blocks and earning the fees and MEV. Only the payload timeliness committee now comes from the validators that vote in that epoch.",
  },
  {
    question: "How do votes reach the chain?",
    answer: `Each vote travels as its own signature. Every node joins one attestation subnet and receives all of them, and proposers include them in blocks. A block holds up to ${formatCount(MAX_ATTESTATION_SIGNATURES_PER_BLOCK)} signatures, four slots’ worth, so votes can catch up after missed slots. At most ${MAX_ORBIT_ATTESTATION_SIGNATURES_PER_BLOCK} of them can come from the orbit, which leaves room for the core.`,
  },
  {
    question: "What must validators do before the fork?",
    answer: `Register a post-quantum key, or a merge into a validator that has one, early enough to be finalized before the fork. A validator with neither is exited at the fork and can withdraw about ${unregisteredExitDays} days later. A validator that still has BLS (0x00) withdrawal credentials cannot register, and its stake stays locked unless it first switches to an execution address.`,
  },
];

const SIGNATURE_LOAD = [
  {
    label: "Every validator, every epoch",
    detail: `${validatorsToday} attesters`,
    attesters: today.validators,
  },
  {
    label: "Upper estimate under test",
    detail: "16,384 attesters",
    attesters: 16_384,
  },
  {
    label: "PQ Orbit",
    detail: `${formatCount(ATTESTERS_PER_EPOCH)} attesters`,
    attesters: ATTESTERS_PER_EPOCH,
    highlight: true,
  },
];
const maximumLoad = signatureBytesPerSlot(today.validators);

const TRADEOFFS = [
  {
    title: "Less stake, held by fewer",
    body: "Only the core’s stake secures finality, and stakers who merge early hold a larger share of it than of all stake. Both gaps narrow as more stake consolidates.",
  },
  {
    title: "Easier short reorgs",
    body: `Each slot’s block gets about ${CORE_SIZE / SLOTS_PER_EPOCH} core votes, against ${formatCompactCount(today.validators / SLOTS_PER_EPOCH)} votes today. With so few, a large staker who proposes one block can by luck hold enough votes to displace the next proposer’s, without a slashable vote. Finalized blocks are not affected.`,
  },
  {
    title: "Proposers shape small validators’ pay",
    body: `After missed slots, a proposer chooses which waiting votes to include, at most ${MAX_ORBIT_ATTESTATION_SIGNATURES_PER_BLOCK} of them from the orbit. A dropped orbit vote loses a scaled reward.`,
  },
  {
    title: "Stateful keys",
    body: "Each leanXMSS leaf must sign only once, and PQ Orbit accepts a signature at any leaf. The signer’s record of used leaves is the main protection: restoring a backup or running two signers can reuse one.",
  },
  {
    title: "Heavier gossip",
    body: `Every node receives every vote, ≈${formatMegabytes(signatureBytesPerSlot(ATTESTERS_PER_EPOCH))} of signatures per slot, and a block can carry ≈${formatMegabytes(MAX_ATTESTATION_SIGNATURES_PER_BLOCK * XMSS_SIGNATURE_BYTES)}. Devnets are measuring whether 8k or 16k attesters fit.`,
  },
  {
    title: "No sync-committee light clients",
    body: "Izar removes sync committees (EIP-8390), so light clients that follow them lose that check. A replacement that follows the core’s votes is proposed (EIP-8576).",
  },
];

const TIMELINE = [
  {
    date: "Dec 2023",
    text: "Vitalik Buterin proposes capping finality votes at 8,192 signatures per slot.",
    href: "https://ethresear.ch/t/sticking-to-8192-signatures-per-slot-post-ssf-how-and-why/17989",
  },
  {
    date: "Jun 2024",
    text: "Francesco D’Amato’s Orbit SSF rotates which validators vote, the design PQ Orbit simplifies.",
    href: "https://ethresear.ch/t/orbit-ssf-solo-staking-friendly-validator-set-management-for-ssf/19928",
  },
  {
    date: "Dec 8, 2026",
    text: "Core developers discuss a “fastest path” to a post-quantum consensus layer that caps attesters instead of waiting for leanVM.",
    href: "https://github.com/ethereum/eth-rnd-archive/tree/master/pq-cl/_threads/Fastest%20path%20to%20pq-cl",
  },
  {
    date: "Dec 10",
    text: "Ethlabs proposes PQ Orbit. ACDC #193 rules out decoupled consensus as the first post-quantum step, keeps PQ Orbit and PQ Gasper open, and names the fork Izar.",
    href: "https://forkcast.org/calls/acdc/193/",
  },
  {
    date: "Dec 14",
    text: "ACDT #107 keeps Hegotá minimal and pencils the 8,192 ETH maximum balance and fork-time consolidations into Izar.",
    href: "https://forkcast.org/calls/acdt/107/",
  },
  {
    date: "Dec 15",
    text: "EIP-8558 is merged as a draft. The spec settles on 7,168 core and 1,024 orbit seats; the EIP text still says 6,144 and 2,048.",
    href: "https://github.com/ethereum/EIPs/pull/12904",
  },
  {
    date: "Dec 16",
    text: "Izar specs merge as the base that PQ Orbit and PQ Gasper share.",
    href: "https://github.com/ethereum/consensus-specs/tree/master/specs/izar",
  },
  {
    date: "Dec 17",
    text: "orb-devnet-0 starts from a PQ Orbit genesis. It is shut down within days: blob expiry was not set and nodes ran out of disk.",
    href: "https://forkcast.org/calls/acdt/108/",
  },
  {
    date: "Dec 22",
    text: "ACDC #194 makes PQ Orbit the headliner of Izar and schedules it for inclusion, with no objections. EIP-8558 is merged into the Izar specs the same day.",
    href: "https://forkcast.org/calls/acdc/194/",
  },
  {
    date: "Dec 23",
    text: "consensus-specs v1.7.2 is the first release with PQ Orbit in Izar.",
    href: "https://github.com/ethereum/consensus-specs/releases/tag/v1.7.2",
  },
  {
    date: "Dec 28",
    text: "orb-devnet-1 starts and runs PQ Orbit from genesis to collect data. On ACDT #109, Vitalik Buterin asks core developers to move the consensus layer first, and faster.",
    href: "https://forkcast.org/calls/acdt/109/",
  },
];

const SOURCES = [
  { label: "EIP-8558: Post-Quantum Orbit Consensus", href: "https://eips.ethereum.org/EIPS/eip-8558" },
  { label: "EIP-8558 update to match the spec (open PR)", href: "https://github.com/ethereum/EIPs/pull/12933" },
  { label: `Izar specs @ ${PQ_ORBIT_SPEC_COMMIT.slice(0, 7)}`, href: PQ_ORBIT_SPEC_URL },
  {
    label: "Ladislaus: Core attester diversity simulator (code)",
    href: "https://github.com/ladidan/pq-orbit-diversity-sim",
  },
  {
    label: "Stakalytics by pintail: attributed validator set, CC BY 4.0",
    href: coreSnapshot.source,
  },
  { label: "detychey: pq-orbit on today’s validators", href: "https://detychey.tech/pqorbit/" },
  { label: "EIP-8530: Post-Quantum Consensus Signatures", href: "https://eips.ethereum.org/EIPS/eip-8530" },
  { label: "EIP-8561: Raise Maximum Effective Balance to 8192 ETH", href: "https://eips.ethereum.org/EIPS/eip-8561" },
  { label: "EIP-8576: PQ Light Client Verification", href: "https://eips.ethereum.org/EIPS/eip-8576" },
  {
    label: "Ethlabs: The fastest path to pqai consensus (Ethereum Magicians)",
    href: "https://ethereum-magicians.org/t/the-fastest-path-to-pqai-consensus-pq-orbit/30718",
  },
  {
    label: "Eth R&D Discord: #pq-cl › pq-orbit (archive)",
    href: "https://github.com/ethereum/eth-rnd-archive/tree/master/pq-cl/_threads/pq-orbit",
  },
  { label: "PQ-CL breakout #9", href: "https://forkcast.org/calls/pqcl/009/" },
  { label: "PQ-CL breakout #10", href: "https://forkcast.org/calls/pqcl/010/" },
  { label: "PQ-CL breakout #11", href: "https://forkcast.org/calls/pqcl/011/" },
  { label: "orb-devnet-1", href: "https://notes.ethereum.org/@ethpandaops/orb-devnet-1" },
];

export default function PqOrbitPage() {
  return (
    <main>
      <WipBanner />
      <SiteHeader current="pq-orbit" sections={SECTIONS} />

      <section className="orbit-hero" aria-labelledby="orbit-title">
        <div>
          <p className="section-kicker">Post-quantum consensus · EIP-8558</p>
          <h1 id="orbit-title">PQ Orbit</h1>
          <p className="orbit-lede">
            leanXMSS, the post-quantum signature planned for consensus, is about{" "}
            {Math.round(XMSS_SIGNATURE_BYTES / BLS_SIGNATURE_BYTES)} times larger than a
            BLS signature and much harder to aggregate. PQ Orbit keeps today’s
            consensus protocol, Gasper, and caps who attests: a slow-changing core of
            the {formatCount(CORE_SIZE)} largest validators votes every epoch,
            and {formatCount(ORBIT_SIZE)} others, drawn at random, fill the remaining
            seats.
          </p>
        </div>
        <aside className="orbit-status" aria-label="Proposal status">
          <div className="network-status is-snapshot">
            <span className="status-dot" aria-hidden="true" />
            Scheduled · Izar
          </div>
          <p>
            On Dec 22, core developers chose PQ Orbit for <strong>Izar</strong>, the
            consensus-layer fork that moves validators to post-quantum keys. It is
            meant as an interim step until leanVM is ready. Izar has no date yet.
          </p>
          <small>
            Checked {asOf} ·{" "}
            <a href={PQ_ORBIT_SPEC_URL} rel="noreferrer" target="_blank">
              Izar specs @ {PQ_ORBIT_SPEC_COMMIT.slice(0, 7)} <ExternalArrow />
            </a>
          </small>
        </aside>
      </section>

      <section className="orbit-figures-section" aria-label="PQ Orbit at a glance">
        <dl className="orbit-figures">
          <div>
            <dt>Attesters per epoch</dt>
            <dd>{formatCount(ATTESTERS_PER_EPOCH)}</dd>
            <small>
              {formatCount(CORE_SIZE)} core + {formatCount(ORBIT_SIZE)} orbit, of{" "}
              {validatorsToday} validators
            </small>
          </div>
          <div>
            <dt>Signatures per slot</dt>
            <dd>{formatCount(ATTESTERS_PER_SLOT)}</dd>
            <small>
              ≈{formatMegabytes(signatureBytesPerSlot(ATTESTERS_PER_EPOCH))} of leanXMSS
              signatures, none aggregated
            </small>
          </div>
          <div className="is-accent">
            <dt>Votes that finalize</dt>
            <dd>Core only</dd>
            <small>Orbit votes are paid but don’t count toward finality</small>
          </div>
          <div>
            <dt>Expected finality</dt>
            <dd>
              <span className="approximate-value">
                <span className="sr-only">approximately </span>
                <span aria-hidden="true" className="approximation-mark">≈</span>
                <span>{formatDuration(gasperFinality.totalSeconds)}</span>
              </span>
            </dd>
            <small>
              Unchanged: {formatDuration(gasperFinality.expectedInclusionSeconds)} to
              inclusion, {formatDuration(gasperFinality.expectedFinalityGadgetWaitSeconds)}{" "}
              to the next checkpoint, then two 32-slot epochs
            </small>
          </div>
        </dl>
      </section>

      <section className="orbit-section" id="how-it-works" aria-labelledby="how-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Attester selection</p>
            <h2 id="how-title">A sticky core and a rotating orbit.</h2>
          </div>
          <p>
            Each epoch, {formatCount(ATTESTERS_PER_EPOCH)} validators vote instead of all{" "}
            {validatorsToday}. Most seats go to the largest validators. The rest rotate
            among everyone else.
          </p>
        </div>

        <OrbitSelection />

        <div className="orbit-details">
          {SELECTION_DETAILS.map(({ question, answer }) => (
            <details className="orbit-detail" key={question}>
              <summary>
                {question}
                <i aria-hidden="true">+</i>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="orbit-section" id="why" aria-labelledby="why-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">The constraint</p>
            <h2 id="why-title">leanXMSS votes don’t merge like BLS.</h2>
          </div>
          <p>
            Today a committee’s BLS signatures merge into one {BLS_SIGNATURE_BYTES}-byte
            aggregate. leanXMSS signatures take {formatCount(XMSS_SIGNATURE_BYTES)} bytes
            and don’t merge that way. PQ Gasper would prove many of them at once with
            leanVM, which isn’t ready. PQ Orbit carries each one separately, so fewer
            validators can vote.
          </p>
        </div>
        <figure className="orbit-load">
          <figcaption>Signature bytes per slot, with every vote a separate signature</figcaption>
          <ul>
            {SIGNATURE_LOAD.map((row) => {
              const bytes = signatureBytesPerSlot(row.attesters);
              return (
                <li className={row.highlight ? "is-orbit" : undefined} key={row.label}>
                  <span className="orbit-load-label">
                    <b>{row.label}</b>
                    {row.detail} per epoch
                  </span>
                  <span className="orbit-load-bar" aria-hidden="true">
                    <i style={{ width: `${(bytes / maximumLoad) * 100}%` }} />
                  </span>
                  <span className="orbit-load-value">{formatMegabytes(bytes)}</span>
                </li>
              );
            })}
          </ul>
        </figure>
      </section>

      <section className="orbit-section" id="finality" aria-labelledby="finality-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Finality</p>
            <h2 id="finality-title">Same clock, smaller jury.</h2>
          </div>
          <p>
            PQ Orbit keeps Gasper’s 32-slot epochs, so finality takes as long as it
            does now. But only the core’s votes count toward it. On{" "}
            <Link href="/bls-dc">BLS DC</Link>, consolidation buys speed. Here it puts more
            stake behind finality.
          </p>
        </div>
        <OrbitSecurity finalitySeconds={gasperFinality.totalSeconds} />
      </section>

      <section className="orbit-section" id="rewards" aria-labelledby="rewards-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Incentives</p>
            <h2 id="rewards-title">Same expected pay, lumpier timing.</h2>
          </div>
          <p>
            A core validator earns today’s attestation rewards every epoch. An
            orbit validator’s rewards and penalties are multiplied by the number of
            validators outside the core divided by {formatCount(ORBIT_SIZE)}, so on
            average everyone earns what an every-epoch attester earns. How lumpy
            that is depends on how much stake consolidates.
          </p>
        </div>
        <OrbitRewards />
        <p className="orbit-aside">
          <strong>Leaks fall mostly on the core.</strong> Inactivity penalties are not scaled,
          and a validator outside the core accrues them only in epochs it is drawn,
          so an offline small validator loses far less in a leak than an offline
          core member. Sync-committee rewards move to the source and head votes.
        </p>
      </section>

      <section className="orbit-section" id="tradeoffs" aria-labelledby="tradeoffs-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Trade-offs</p>
            <h2 id="tradeoffs-title">What it gives up to ship sooner.</h2>
          </div>
          <p>
            PQ Orbit is meant to last only until aggregation is ready; then every
            validator can attest every epoch again. These costs come from the EIP,
            the Ethlabs note and the discussion since.
          </p>
        </div>
        <ul className="orbit-tradeoffs">
          {TRADEOFFS.map((item) => (
            <li key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
        <div className="orbit-open">
          <h3>Still open</h3>
          <ul>
            <li>
              The split between core and orbit, and whether the network can carry
              8,192 or 16,384 attesters.
            </li>
            <li>
              How much stake consolidates. When a validator registers its post-quantum
              key, its owner picks a maximum balance of up to 8,192 ETH, which cannot
              change later, or registers a merge that takes effect at the fork.
            </li>
            <li>
              What happens to validators that don’t register in time. On ACDT #109,
              developers leaned against letting them register after the fork, and the
              contract for new deposits may come later than Izar.
            </li>
            <li>
              When Izar ships. On ACDC #194, some aimed for the end of March 2027 and
              others expected late April or early May. Since then there is a push to go
              faster. Until the fork, the details of PQ Orbit can still change.
            </li>
          </ul>
        </div>
      </section>

      <section className="orbit-section" id="status" aria-labelledby="status-title">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Status</p>
            <h2 id="status-title">Chosen for Izar.</h2>
          </div>
          <p>
            PQ Gasper, the alternative, also keeps today’s protocol but needs leanVM.
            Decoupled consensus, which shortens finality, could follow once
            aggregation exists.
          </p>
        </div>

        <div className="orbit-paths" role="region" aria-label="Post-quantum consensus paths" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Property</span></th>
                <th scope="col" className="is-orbit">PQ Orbit</th>
                <th scope="col">PQ Gasper</th>
                <th scope="col">PQ DC</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Idea</th>
                <td className="is-orbit">Keep Gasper; carry votes as single signatures from a core and an orbit</td>
                <td>Keep Gasper; aggregate leanXMSS votes with leanVM</td>
                <td>Replace Gasper with decoupled consensus</td>
              </tr>
              <tr>
                <th scope="row">Depends on</th>
                <td className="is-orbit">leanXMSS only, no leanVM</td>
                <td>leanVM, networking changes</td>
                <td>leanVM, new consensus and networking</td>
              </tr>
              <tr>
                <th scope="row">Minimum finality</th>
                <td className="is-orbit">12.8 min</td>
                <td>12.8 min</td>
                <td>16–64 sec</td>
              </tr>
              <tr>
                <th scope="row">Stake behind finality</th>
                <td className="is-orbit">60–90% of today, once stake consolidates</td>
                <td>As today</td>
                <td>As today</td>
              </tr>
              <tr>
                <th scope="row">Note’s estimate</th>
                <td className="is-orbit">~Q1 2027</td>
                <td>~Q2 2027</td>
                <td>~Q4 2027</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="orbit-note">
          From the Ethlabs note on Ethereum Magicians (Dec 10, 2026). Minimum finality
          leaves out the average waits for inclusion and for the next checkpoint. Dates
          are the authors’ estimates, not decisions. ACDC #193 ruled out PQ DC as the
          first step.
        </p>

        <ol className="orbit-timeline">
          {TIMELINE.map((event) => (
            <li key={event.date}>
              <time>{event.date}</time>
              <p>
                {event.text}{" "}
                <a href={event.href} rel="noreferrer" target="_blank">
                  Source <ExternalArrow />
                </a>
              </p>
            </li>
          ))}
        </ol>

        <div className="orbit-sources">
          <h3>Sources</h3>
          <ul>
            {SOURCES.map((source) => (
              <li key={source.href}>
                <a href={source.href} rel="noreferrer" target="_blank">
                  {source.label} <ExternalArrow />
                </a>
              </li>
            ))}
          </ul>
          <p>
            Values are provisional and change almost daily. This page follows the
            Izar specs as of {asOf}.
          </p>
        </div>
      </section>

      <SiteFooter tagline="How a post-quantum Ethereum would finalize." />
    </main>
  );
}
