import { redirect } from "next/navigation";
import { BOARDS, LeaderboardView } from "@/components/LeaderboardView";
import { requireSession } from "@/lib/session";

/** /leaderboard, or /leaderboard?game=stack to open on one game's tab. */
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ game?: string }> }) {
  if (!(await requireSession())) redirect("/signin");
  const asked = (await searchParams).game;
  return <LeaderboardView initial={BOARDS.find((b) => b.id === asked)?.id} />;
}
