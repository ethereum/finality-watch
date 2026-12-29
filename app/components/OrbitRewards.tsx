"use client";

import { useState } from "react";
import { formatCompactCount } from "../lib/model";
import {
  CONSOLIDATION_SCENARIOS,
  EPOCH_SECONDS,
  formatEth,
  formatInterval,
  hoursBetweenOrbitDuties,
  orbitMultiplier,
  seededRandom,
  yearlyRewardSpread,
  type ConsolidationScenarioId,
} from "../lib/pq-orbit";

const WEEK_EPOCHS = Math.round((7 * 86_400) / EPOCH_SECONDS);
const CHART = { width: 700, height: 220 };
const DAYS = [0, 1, 2, 3, 4, 5, 6, 7];

// One week of orbit draws: each epoch the validator is in the orbit with
// probability 1 / multiplier, and is paid the multiplier when it is.
function sampleWeek(multiplier: number, seed: number) {
  const random = seededRandom(seed);
  const draws: number[] = [];
  for (let epoch = 0; epoch < WEEK_EPOCHS; epoch += 1) {
    if (random() < 1 / multiplier) draws.push(epoch);
  }
  return draws;
}

export function OrbitRewards() {
  const [scenarioId, setScenarioId] = useState<ConsolidationScenarioId>("low");
  const [sample, setSample] = useState(1);
  const scenario =
    CONSOLIDATION_SCENARIOS.find((candidate) => candidate.id === scenarioId) ??
    CONSOLIDATION_SCENARIOS[0];
  const multiplier = orbitMultiplier(scenario.validatorsOutsideCore);
  const draws = sampleWeek(multiplier, sample * 104_729 + scenario.validatorsOutsideCore);
  const expectedDraws = WEEK_EPOCHS / multiplier;
  const orbitTotal = draws.length * multiplier;
  const yMax = Math.max(WEEK_EPOCHS, orbitTotal) * 1.08;
  const x = (epoch: number) => (epoch / WEEK_EPOCHS) * CHART.width;
  const y = (units: number) => CHART.height - (units / yMax) * CHART.height;
  let orbitPath = `M 0 ${y(0)}`;
  draws.forEach((epoch, index) => {
    orbitPath += ` H ${x(epoch)} V ${y((index + 1) * multiplier)}`;
  });
  orbitPath += ` H ${CHART.width}`;

  return (
    <div className="orbit-rewards">
      <div className="orbit-rewards-controls">
        <div aria-label="Consolidation scenario" className="view-mode-toggle" role="group">
          {CONSOLIDATION_SCENARIOS.map((candidate) => (
            <button
              aria-pressed={candidate.id === scenario.id}
              key={candidate.id}
              onClick={() => setScenarioId(candidate.id)}
              type="button"
            >
              {candidate.label}
            </button>
          ))}
        </div>
        <p>
          <strong>{scenario.label} consolidation.</strong> {scenario.outlook}
        </p>
      </div>

      <dl className="orbit-rewards-stats" aria-live="polite">
        <div>
          <dt>Validators outside the core</dt>
          <dd>≈{formatCompactCount(scenario.validatorsOutsideCore)}</dd>
        </div>
        <div>
          <dt>Orbit duty, on average</dt>
          <dd>every {formatInterval(hoursBetweenOrbitDuties(scenario.validatorsOutsideCore))}</dd>
        </div>
        <div>
          <dt>Pay when drawn</dt>
          <dd>×{Math.round(multiplier)}</dd>
        </div>
        <div>
          <dt>Yearly spread, 1σ</dt>
          <dd>±{(yearlyRewardSpread(scenario.validatorsOutsideCore) * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt>Smallest core validator</dt>
          <dd>{formatEth(scenario.smallestCoreValidatorEth)}</dd>
        </div>
        <div>
          <dt>Core stake</dt>
          <dd>
            {formatEth(scenario.coreStakeEth)} · {Math.round(scenario.coreShare * 100)}%
          </dd>
        </div>
      </dl>

      <figure className="orbit-week">
        <figcaption>
          <span>Attestation rewards over one sampled week</span>
          <small>in epochs of a core validator’s pay</small>
        </figcaption>
        <svg
          aria-label={`Cumulative attestation rewards over one week. A core validator earns one unit every epoch, ${WEEK_EPOCHS.toLocaleString("en-US")} in total. A validator outside the core was drawn ${draws.length} times in this sample and earned ${Math.round(orbitTotal).toLocaleString("en-US")} units.`}
          className="orbit-week-chart"
          preserveAspectRatio="none"
          role="img"
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        >
          {DAYS.map((day) => (
            <line
              className="orbit-week-grid"
              key={day}
              vectorEffect="non-scaling-stroke"
              x1={x((day * WEEK_EPOCHS) / 7)}
              x2={x((day * WEEK_EPOCHS) / 7)}
              y1={0}
              y2={CHART.height}
            />
          ))}
          <line
            className="orbit-week-core"
            vectorEffect="non-scaling-stroke"
            x1={0}
            x2={CHART.width}
            y1={y(0)}
            y2={y(WEEK_EPOCHS)}
          />
          <path className="orbit-week-orbit" d={orbitPath} vectorEffect="non-scaling-stroke" />
        </svg>
        <div aria-hidden="true" className="orbit-week-days">
          {DAYS.map((day) => (
            <span key={day} style={{ left: `${(day / 7) * 100}%` }}>
              {day === 7 ? "7 days" : day}
            </span>
          ))}
        </div>
        <div className="orbit-week-legend">
          <span className="is-core">Core validator: paid every epoch</span>
          <span className="is-orbit">
            Validator outside the core: paid ×{Math.round(multiplier)} when drawn
          </span>
        </div>
      </figure>

      <div className="orbit-rewards-sample">
        <p>
          Drawn <strong>{draws.length}</strong> {draws.length === 1 ? "time" : "times"} this
          week, against {expectedDraws.toFixed(1)} expected.
        </p>
        <button
          className="motion-control-button"
          onClick={() => setSample((current) => current + 1)}
          type="button"
        >
          Draw another week
        </button>
      </div>
    </div>
  );
}
