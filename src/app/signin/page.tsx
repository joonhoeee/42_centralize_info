import { signIn } from "@/auth";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const failed = Boolean((await searchParams).error);
  return (
    <main className="center">
      <h1>42KL Dashboard</h1>
      <p className="muted">Sign in with your 42 intra account to continue.</p>
      {failed && (
        <p className="error">
          Sign-in did not complete. Try again. If it keeps failing, the 42 app secret may have expired: update FT_SECRET in .env and restart.
        </p>
      )}
      <form
        action={async () => {
          "use server";
          await signIn("42-school", { redirectTo: "/" });
        }}
      >
        <button className="primary" type="submit">
          Sign in with 42
        </button>
      </form>
    </main>
  );
}
