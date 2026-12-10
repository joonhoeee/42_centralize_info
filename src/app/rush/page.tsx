import { redirect } from "next/navigation";
import { RushGame } from "@/components/RushGame";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function RushPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <RushGame />
    </>
  );
}
