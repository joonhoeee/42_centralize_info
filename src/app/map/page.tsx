import { redirect } from "next/navigation";
import { MapView } from "@/components/MapView";
import { requireSession } from "@/lib/session";

export default async function MapPage() {
  if (!(await requireSession())) redirect("/signin");
  return <MapView />;
}
