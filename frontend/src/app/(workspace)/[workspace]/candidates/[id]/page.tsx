import { notFound } from "next/navigation";
import { CandidatePage } from "@/components/recruitment/candidate-detail";
import { recordId } from "@/lib/display";

export default async function Page({ params }: PageProps<"/[workspace]/candidates/[id]">) {
  const id = recordId((await params).id);
  if (id === null) notFound();
  return <CandidatePage id={id} />;
}
