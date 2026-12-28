"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalArrow } from "./SiteChrome";
import coreSnapshot from "../data/core-snapshot.json";
import { formatCompactCount, formatDuration } from "../lib/model";
import {
  CORE_SIZE,
  MAX_EFFECTIVE_BALANCE_ELECTRA_ETH,
  MAX_EFFECTIVE_BALANCE_IZAR_ETH,
  formatEth,
  slashableStake,
} from "../lib/pq-orbit";

const { today, steps } = coreSnapshot;

// Chart geometry in pixels: a flat strip for speed above a plot of stake. The
// slider uses the same left and right margins, so its thumb sits on the guide.
const CHART = { left: 46, right: 14, height: 276, speedY: 30, top: 70, bottom: 246 };
const STAKE_TICKS = [0, 10, 20, 30, 40];
const STAKE_MAX = today.stakeEth * 1.04;

const formatCount = (value: number) => value.toLocaleString("en-US");

const snapshotDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(coreSnapshot.observedAt));

const yFor = (eth: number) =>
  CHART.bottom - (eth / STAKE_MAX) * (CHART.bottom - CHART.top);

type Holders = {
  allocators: { stall: number; finalize: number };
  largest: { name: string; share: number }[];
};

function HolderRow({
  className,
  detail,
  holders,
  label,
  scale = false,
}: {
  className?: string;
  detail: string;
  holders: Holders;
  label: string;
  scale?: boolean;
}) {
  const { allocators, largest } = holders;
  return (
    <li className={className}>
      {scale ? (
        <span aria-hidden="true" className="orbit-holders-scale">
          <span>&gt;⅓ can stall</span>
          <span>≥⅔ can finalize</span>
        </span>
      ) : null}
      <span className="orbit-holders-label">
        <b>{label}</b>
        {detail}
      </span>
      <span aria-hidden="true" className="orbit-holders-bar">
        {largest.map(({ name, share }, index) => (
          <i
            className={index < allocators.stall ? "is-stalling" : undefined}
            key={name}
            style={{ width: `${share * 100}%` }}
          >
            <span>{name}</span>
          </i>
        ))}
      </span>
      <span className="orbit-holders-value">
        <span>
          <b>{allocators.stall}</b> to pass ⅓
        </span>
        <span>
          <b>{allocators.finalize}</b> to reach ⅔
        </span>
      </span>
      <small>
        {largest.map(({ name, share }) => `${name} ${Math.round(share * 100)}%`).join(", ")}
      </small>
    </li>
  );
}

export function OrbitSecurity({ finalitySeconds }: { finalitySeconds: number }) {
  const [percent, setPercent] = useState(0);
  const [width, setWidth] = useState(1_060);
  const chartRef = useRef<HTMLDivElement>(null);

  // The chart is drawn at the width of its container.
  useEffect(() => {
    const element = chartRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const step = steps[percent];
  const coreShare = Math.round((step.coreEth / today.stakeEth) * 100);
  const finality = formatDuration(finalitySeconds);
  const compact = width < 600;
  const validatorTicks = compact ? [0, 50, 100] : [0, 25, 50, 75, 100];

  const right = width - CHART.right;
  const xFor = (value: number) => CHART.left + (value / 100) * (right - CHART.left);
  const curve = (stake: (coreEth: number) => number) =>
    steps
      .map(({ coreEth }, index) => `${xFor(index).toFixed(1)} ${yFor(stake(coreEth)).toFixed(1)}`)
      .join(" L ");
  const coreCurve = curve((coreEth) => coreEth);
  const area = (line: string) =>
    `M ${line} L ${right} ${CHART.bottom} L ${CHART.left} ${CHART.bottom} Z`;
  const selectedX = xFor(percent);
  const selectedY = yFor(step.coreEth);
  const labelOnRight = percent < 20;
  // Close to today's line, the value moves below the curve.
  const labelBelow = selectedY - yFor(today.stakeEth) < 28;
  const lastCoreEth = steps[steps.length - 1].coreEth;

  return (
    <div className="orbit-security">
      <dl className="orbit-figures">
        <div className="is-speed">
          <dt>Expected finality</dt>
          <dd>
            <span className="approximate-value">
              <span className="sr-only">approximately </span>
              <span aria-hidden="true" className="approximation-mark">≈</span>
              <span>{finality}</span>
            </span>
          </dd>
          <small>The same at every step</small>
        </div>
        <div>
          <dt>Stake behind finality</dt>
          <dd>{formatEth(step.coreEth)}</dd>
          <small>{coreShare}% of all stake</small>
        </div>
        <div>
          <dt>Slashable if finality reverts</dt>
          <dd>≈{formatEth(slashableStake(step.coreEth))}</dd>
          <small>≈{formatEth(slashableStake(today.stakeEth))} today</small>
        </div>
        <div className="is-accent">
          <dt>Allocators to pass ⅓ of votes</dt>
          <dd>{step.allocators.stall}</dd>
          <small>{today.allocators.stall} today</small>
        </div>
      </dl>

      <div className="orbit-security-chart">
        <p>
          Merge more of today’s validators and see the core that Izar would start with. A scenario,
          not a forecast.
        </p>
        <div className="range-control chart-axis-control">
          <div className="range-labels">
            <label htmlFor="orbit-consolidation">Consolidation progress</label>
            <output htmlFor="orbit-consolidation">
              {formatCount(step.validators)} validators remain
            </output>
          </div>
          <input
            aria-valuetext={`${percent}% of modelled merges: ${formatCount(step.validators)} validators remain, the core holds ${formatEth(step.coreEth)}, or ${coreShare}% of all stake`}
            className="scenario-range"
            id="orbit-consolidation"
            max={steps.length - 1}
            min="0"
            onChange={(event) => setPercent(Number(event.target.value))}
            step="1"
            type="range"
            value={percent}
          />
          <div className="range-bounds">
            <span>Today’s balances</span>
            <span>Drag or use arrow keys</span>
            <span>All modelled merges</span>
          </div>
        </div>

        <div ref={chartRef}>
          <svg
            aria-label={`Expected finality stays at about ${finality} while the core’s stake rises from ${formatEth(steps[0].coreEth)} with today’s balances to ${formatEth(lastCoreEth)} after all modelled merges. All ${formatEth(today.stakeEth)} of stake votes today.`}
            className="capacity-chart finality-time-chart"
            role="img"
            viewBox={`0 0 ${width} ${CHART.height}`}
          >
            <text className="orbit-speed-label" x={CHART.left + 8} y={CHART.speedY - 12}>
              Expected finality ≈{finality}
            </text>
            <line
              className="orbit-speed-line"
              x1={CHART.left}
              x2={right}
              y1={CHART.speedY}
              y2={CHART.speedY}
            />

            {STAKE_TICKS.map((millions) => (
              <g className="chart-grid" key={millions}>
                <line
                  x1={CHART.left}
                  x2={right}
                  y1={yFor(millions * 1e6)}
                  y2={yFor(millions * 1e6)}
                />
                <text textAnchor="end" x={CHART.left - 10} y={yFor(millions * 1e6) + 4}>
                  {millions === 0 ? "0" : `${millions}M`}
                </text>
              </g>
            ))}
            <path className="orbit-core-area" d={area(coreCurve)} />
            <path className="orbit-slashable-area" d={area(curve(slashableStake))} />
            <path className="orbit-core-line" d={`M ${coreCurve}`} />
            <text
              className="orbit-area-label"
              textAnchor="end"
              x={right - 12}
              y={(yFor(lastCoreEth) + yFor(slashableStake(lastCoreEth))) / 2 + 4}
            >
              {compact ? "Core stake" : "Core stake behind finality, in ETH"}
            </text>
            <text
              className="orbit-area-label"
              textAnchor="end"
              x={right - 12}
              y={(CHART.bottom + yFor(slashableStake(lastCoreEth))) / 2 + 4}
            >
              {compact ? "A third: slashable" : "A third of it, slashable if finality is reverted"}
            </text>
            <line
              className="orbit-today-line"
              x1={CHART.left}
              x2={right}
              y1={yFor(today.stakeEth)}
              y2={yFor(today.stakeEth)}
            />
            <text className="current-label" x={CHART.left + 8} y={yFor(today.stakeEth) - 8}>
              Today all stake votes: {formatEth(today.stakeEth)}
            </text>

            <line
              className="selection-guide"
              x1={selectedX}
              x2={selectedX}
              y1={CHART.speedY}
              y2={CHART.bottom}
            />
            <circle className="orbit-speed-point" cx={selectedX} cy={CHART.speedY} r="5" />
            <circle className="selected-halo" cx={selectedX} cy={selectedY} r="13" />
            <circle className="selected-point" cx={selectedX} cy={selectedY} r="5" />
            {/* Narrow charts have no room for it; the figure above says the same. */}
            {compact ? null : (
              <text
                aria-hidden="true"
                className={labelBelow ? "selected-label is-on-area" : "selected-label"}
                textAnchor={labelOnRight ? "start" : "end"}
                x={selectedX + (labelOnRight ? 14 : -14)}
                y={selectedY + (labelBelow ? 26 : labelOnRight ? -30 : -12)}
              >
                {formatEth(step.coreEth)}
              </text>
            )}

            {validatorTicks.map((tick) => (
              <g className="x-tick" key={tick}>
                <line x1={xFor(tick)} x2={xFor(tick)} y1={CHART.bottom} y2={CHART.bottom + 6} />
                <text
                  textAnchor={tick === 0 ? "start" : tick === 100 ? "end" : "middle"}
                  x={xFor(tick)}
                  y={CHART.bottom + 24}
                >
                  {formatCompactCount(steps[tick].validators)}
                  {tick === 0 ? " validators" : ""}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>

      <div className="orbit-holders">
        <h3>How concentrated are the votes?</h3>
        <p>
          An allocator is the pool, exchange or company that chooses who runs its validators. Its
          operators can vote independently, so these counts show concentration, not control. Some
          labels are estimates.
        </p>
        <ul>
          <HolderRow
            className="is-today"
            detail="every validator votes"
            holders={today}
            label="Today"
            scale
          />
          <HolderRow
            detail={`${formatEth(step.coreEth)} votes`}
            holders={step}
            label="PQ Orbit core"
          />
        </ul>
        <p>
          By operator, it takes {step.operators.stall} to pass ⅓ and {step.operators.finalize} to
          reach ⅔, against {today.operators.stall} and {today.operators.finalize} today. If more
          than ⅓ of votes go missing, finality stalls while blocks continue.
        </p>
      </div>

      <p className="orbit-credit">
        Based on Ladislaus’s{" "}
        <a href="https://ladidan.github.io/pq-orbit-diversity-sim/" rel="noreferrer" target="_blank">
          core attester diversity simulator <ExternalArrow />
        </a>
        , which also covers fork choice, the pace of consolidation and a 2,048 ETH cap. Balances
        and labels adapted from{" "}
        <a href="https://pintail.xyz/staking/treemap/" rel="noreferrer" target="_blank">
          Stakalytics (pintail.xyz/staking) <ExternalArrow />
        </a>
        ,{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" rel="noreferrer" target="_blank">
          CC BY 4.0 <ExternalArrow />
        </a>
        , epoch {formatCount(coreSnapshot.epoch)} ({snapshotDate}).
      </p>

      <details className="orbit-detail">
        <summary>
          How this is modelled
          <i aria-hidden="true">+</i>
        </summary>
        <ul>
          <li>
            Validators merge if they share a withdrawal address, an operator and an allocator, the
            smallest into the largest, up to {formatCount(MAX_EFFECTIVE_BALANCE_IZAR_ETH)} ETH. That
            is the highest maximum balance an owner can pick when registering a post-quantum key
            (EIP-8561). The slider moves all these groups forward together.
          </li>
          <li>
            Validators with a missing label stay as they are, because one address can serve hundreds
            of operators. {Math.round(today.unattributed.allocators * 100)}% of today’s stake has no
            known allocator and {Math.round(today.unattributed.operators * 100)}% no known operator.
            That stake counts in the totals but toward no one.
          </li>
          <li>
            The higher maximum matters. At today’s{" "}
            {formatCount(MAX_EFFECTIVE_BALANCE_ELECTRA_ETH)} ETH the core could never hold more
            than {formatEth(CORE_SIZE * MAX_EFFECTIVE_BALANCE_ELECTRA_ETH)}.
          </li>
          <li>
            The core is the {formatCount(CORE_SIZE)} largest validators at each step, assuming all
            of them register a post-quantum key in time. Queues and later changes to the core are
            left out. Validators tied for the last seats count by their chance of getting one, so an
            actual draw can shift a count.
          </li>
          <li>
            Reverting finality takes two conflicting finalized checkpoints. They expose at least a
            third of the core’s stake to slashing, less whatever entered or left the core in
            between. Attester slashings are due to pause on Jan 7, 2027 (EIP-8560) and to return at
            Izar.
          </li>
          <li>
            Ladislaus’s simulator sets dates and a pace for consolidation instead of moving all
            groups together. On the same balances, its code gives the same core today and almost the
            same after all modelled merges.
          </li>
          <li>
            The incentives below use the Ethlabs note’s scenarios. They leave fewer validators for
            the same core stake, and the highest goes further than this slider.
          </li>
        </ul>
      </details>
    </div>
  );
}
