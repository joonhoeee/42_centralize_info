import { redirect } from "next/navigation";
import { StackGame } from "@/components/StackGame";
import { requireSession } from "@/lib/session";

export default async function StackPage() {
  if (!(await requireSession())) redirect("/signin");
  return <StackGame />;
}
