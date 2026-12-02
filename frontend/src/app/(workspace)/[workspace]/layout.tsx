import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";

export default async function WorkspaceLayout({ children, params }: LayoutProps<"/[workspace]">) {
  const { workspace } = await params;
  if (workspace !== "employer" && workspace !== "hr") notFound();
  return <Workspace workspace={workspace}>{children}</Workspace>;
}
