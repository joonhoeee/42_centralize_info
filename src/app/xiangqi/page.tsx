import { redirect } from "next/navigation";
import { XiangqiHome } from "@/components/xiangqi/XiangqiHome";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function XiangqiPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <XiangqiHome login={session.login} />
    </>
  );
}
