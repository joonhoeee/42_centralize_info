import { redirect } from "next/navigation";
import { LeaderboardView } from "@/components/LeaderboardView";
import { boardFromQuery } from "@/lib/games/boards";
import { requireSession } from "@/lib/session";

/** /leaderboard, or /leaderboard?game=stack to open on one game's tab. */
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  if (!(await requireSession())) redirect("/signin");
  return <LeaderboardView initial={boardFromQuery((await searchParams).game)} />;
}
