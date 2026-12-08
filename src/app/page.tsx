import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { Dashboard } from "@/components/Dashboard";
import { QuickLinks } from "@/components/QuickLinks";
import { requireSession } from "@/lib/session";

export default async function Home() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <main className="with-links">
      <header className="top">
        <h1>42KL</h1>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/signin" });
          }}
        >
          <span className="muted">{session.login} · </span>
          <button className="link" type="submit">
            Sign out
          </button>
        </form>
      </header>
      <div className="page-body">
        <QuickLinks />
        <Dashboard />
      </div>
    </main>
  );
}
