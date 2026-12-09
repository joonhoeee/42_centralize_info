import { redirect } from "next/navigation";
import { RunGame } from "@/components/RunGame";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function RunPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <RunGame />
    </>
  );
}
