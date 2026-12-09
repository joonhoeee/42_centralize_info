import { redirect } from "next/navigation";
import { Dashboard } from "@/components/Dashboard";
import { QuickLinks } from "@/components/QuickLinks";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function Home() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <main className="with-links">
        <div className="page-body">
          <QuickLinks />
          <Dashboard />
        </div>
      </main>
    </>
  );
}
