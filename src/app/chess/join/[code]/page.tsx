import { redirect } from "next/navigation";
import { JoinByCode } from "@/components/chess/Lobbies";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function JoinChessPage({ params }: { params: Promise<{ code: string }> }) {
  const session = await requireSession();
  if (!session) redirect("/signin");
  const { code } = await params;
  return (
    <>
      <SiteHeader login={session.login} />
      <JoinByCode code={code} login={session.login} />
    </>
  );
}
