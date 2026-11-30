import type { Metadata } from "next";
import { Workspace } from "@/components/workspace/workspace";

export const metadata: Metadata = {
  title: "Workspace prototype",
  robots: { index: false, follow: false },
};

/** A clickable prototype of the business workspace on mock data. Nothing here reads a real business. */
export default function WorkspacePage() {
  return <Workspace />;
}
