import { redirect } from "next/navigation";
import { MapView } from "@/components/MapView";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function MapPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <MapView />
    </>
  );
}
