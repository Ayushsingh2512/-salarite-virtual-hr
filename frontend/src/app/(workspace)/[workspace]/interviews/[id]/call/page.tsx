import { notFound } from "next/navigation";
import { InterviewRoom } from "@/components/interviews/room";
import { recordId } from "@/lib/display";

export default async function CallPage({ params }: PageProps<"/[workspace]/interviews/[id]/call">) {
  const { workspace, id: raw } = await params;
  const id = recordId(raw);
  if (workspace !== "hr" || id === null) notFound();
  return <InterviewRoom id={id} />;
}
