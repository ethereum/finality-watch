import type { Metadata } from "next";
import Link from "next/link";
import { UnderConstruction } from "../components/UnderConstruction";

export const metadata: Metadata = {
  title: "PQ DC",
  description:
    "PQ DC would combine decoupled consensus with post-quantum signatures. This explainer is under construction.",
};

export default function PqDcPage() {
  return (
    <UnderConstruction current="pq-dc" kicker="Post-quantum consensus" title="PQ DC">
      <p>
        PQ DC is decoupled consensus with post-quantum signatures: fast confirmation and finality
        run in separate lanes, so finality could take seconds instead of minutes.
      </p>
      <p>
        We are still writing this page. Until then, explore decoupled consensus with today’s
        signatures on <Link href="/bls-dc">BLS DC</Link>, or see how the post-quantum paths compare on{" "}
        <Link href="/pq-orbit#status">PQ Orbit</Link>.
      </p>
    </UnderConstruction>
  );
}
