import { notFound } from "next/navigation";
import { TaskDetail } from "@/components/tasks/detail";
import { recordId } from "@/lib/display";

export default async function TaskPage({ params }: PageProps<"/[workspace]/tasks/[id]">) {
  const id = recordId((await params).id);
  if (id === null) notFound();
  return <TaskDetail id={id} />;
}
