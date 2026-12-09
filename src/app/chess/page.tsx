import { redirect } from "next/navigation";
import { ChessHome } from "@/components/chess/ChessHome";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function ChessPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <ChessHome login={session.login} />
    </>
  );
}
