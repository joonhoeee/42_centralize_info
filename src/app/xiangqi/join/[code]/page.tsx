import { redirect } from "next/navigation";
import { XqJoinByCode } from "@/components/xiangqi/XiangqiHome";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function JoinXiangqiPage({ params }: { params: Promise<{ code: string }> }) {
  const session = await requireSession();
  if (!session) redirect("/signin");
  const { code } = await params;
  return (
    <>
      <SiteHeader login={session.login} />
      <XqJoinByCode code={code} login={session.login} />
    </>
  );
}
