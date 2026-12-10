import { redirect } from "next/navigation";
import { PeersView } from "@/components/PeersView";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function PeersPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <PeersView />
    </>
  );
}
