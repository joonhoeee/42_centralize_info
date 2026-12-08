import { redirect } from "next/navigation";
import { LeaderboardView } from "@/components/LeaderboardView";
import { requireSession } from "@/lib/session";

export default async function LeaderboardPage() {
  if (!(await requireSession())) redirect("/signin");
  return <LeaderboardView />;
}
