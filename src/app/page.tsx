import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { requireSession } from "@/lib/session";

export default async function Home() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <main className="center">
      <p>Signed in as {session.login}</p>
      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/signin" });
        }}
      >
        <button type="submit">Sign out</button>
      </form>
    </main>
  );
}
