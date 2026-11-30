import type { Metadata } from "next";
import { Workspace } from "@/components/workspace/workspace";

export const metadata: Metadata = {
  title: "Workspace prototype",
  robots: { index: false, follow: false },
};

/**
 * A clickable prototype of the business workspace on mock data. The shell lives in the layout so
 * its state survives moving between pages; each page's URL says what the shell shows.
 */
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Workspace />
      {children}
    </>
  );
}
