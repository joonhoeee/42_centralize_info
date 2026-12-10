import { redirect } from "next/navigation";
import { ProjectsView } from "@/components/ProjectsView";
import { SiteHeader } from "@/components/SiteHeader";
import { requireSession } from "@/lib/session";

export default async function ProjectsPage() {
  const session = await requireSession();
  if (!session) redirect("/signin");
  return (
    <>
      <SiteHeader login={session.login} />
      <ProjectsView />
    </>
  );
}
