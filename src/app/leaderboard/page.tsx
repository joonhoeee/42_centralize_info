import { redirect } from "next/navigation";
import { LeaderboardView } from "@/components/LeaderboardView";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function LeaderboardPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <LeaderboardView />
    </>
  );
}
