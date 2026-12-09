import { redirect } from "next/navigation";
import { StackGame } from "@/components/StackGame";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function StackPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <StackGame />
    </>
  );
}
