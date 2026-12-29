import type { Metadata } from "next";
import Link from "next/link";
import { UnderConstruction } from "../components/UnderConstruction";

export const metadata: Metadata = {
  title: "PQ Gasper",
  description:
    "PQ Gasper would keep Ethereum’s consensus protocol and aggregate post-quantum signatures with leanVM. This explainer is under construction.",
};

export default function PqGasperPage() {
  return (
    <UnderConstruction current="pq-gasper" kicker="Post-quantum consensus" title="PQ Gasper">
      <p>
        PQ Gasper keeps today’s consensus protocol and lets every validator keep voting. It
        aggregates their post-quantum signatures into proofs with leanVM.
      </p>
      <p>
        We are still writing this page. Until then, <Link href="/pq-orbit#status">PQ Orbit</Link>{" "}
        compares the two paths.
      </p>
    </UnderConstruction>
  );
}
