import { redirect } from "next/navigation";
import { ProfileView } from "@/components/ProfileView";
import { cleanLogin } from "@/lib/profile";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function ProfilePage({ params }: { params: Promise<{ login: string }> }) {
  const session = await requireSession();
  if (!session) redirect("/signin");
  const given = (await params).login;
  let raw = given;
  try {
    raw = decodeURIComponent(given);
  } catch {
    // a broken %-sequence in the address: treat it as typed, it will show "No student with the login…"
  }
  return (
    <>
      <SiteHeader login={session.login} />
      <ProfileView login={cleanLogin(raw)} raw={raw} />
    </>
  );
}
