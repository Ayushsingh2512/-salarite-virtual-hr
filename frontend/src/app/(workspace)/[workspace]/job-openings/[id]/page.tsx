import { notFound } from "next/navigation";
import { OpeningPage } from "@/components/recruitment/openings";
import { recordId } from "@/lib/display";

export default async function Page({ params }: PageProps<"/[workspace]/job-openings/[id]">) {
  const id = recordId((await params).id);
  if (id === null) notFound();
  return <OpeningPage id={id} />;
}
