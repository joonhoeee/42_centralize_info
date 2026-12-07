import Link from "next/link";

export default function DeniedPage() {
  return (
    <main className="center">
      <h1>42KL accounts only</h1>
      <p className="muted">This page is for 42 Kuala Lumpur students.</p>
      <Link href="/signin">Back to sign in</Link>
    </main>
  );
}
