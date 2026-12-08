import { redirect } from "next/navigation";
import { RunGame } from "@/components/RunGame";
import { requireSession } from "@/lib/session";

export default async function RunPage() {
  if (!(await requireSession())) redirect("/signin");
  return <RunGame />;
}
