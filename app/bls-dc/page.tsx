import type { Metadata } from "next";
import { FinalityExplorer } from "../components/FinalityExplorer";

export const metadata: Metadata = { title: "BLS DC" };

export default function BlsDcPage() {
  return <FinalityExplorer />;
}
