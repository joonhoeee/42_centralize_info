import { signIn } from "@/auth";

export default function SignInPage() {
  return (
    <main className="center">
      <h1>42KL Dashboard</h1>
      <p className="muted">Sign in with your 42 intra account to continue.</p>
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
