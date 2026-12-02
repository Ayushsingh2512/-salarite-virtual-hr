"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BriefcaseBusiness, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { api } from "@/lib/api";
import { workspacePath } from "@/lib/display";
import { employmentLabel, employmentTypes, type Opening, type OpeningFields } from "@/lib/recruitment";
import { useOpening, useOpenings } from "@/lib/recruitment-queries";
import { useAccount, useTasks, useWrite } from "@/lib/queries";
import { Empty, ErrorNotice, Field, PageHeading, Pagination, Panel, Skeleton, Submit, TextInput, Time } from "../common";
import { Confirm } from "../confirm";
import { TaskEditor } from "../tasks/editor";
import { TaskTable } from "../tasks/table";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";
import { CandidateEditor } from "./candidate-editor";
import { StageSummary } from "./shared";

const schema = z.object({
  title: z.string().trim().min(1, "Enter a job title.").max(160),
  department: z.string().trim().min(1, "Enter a department.").max(120),
  description: z.string().trim().min(1, "Describe the role.").max(5000),
  employment_type: z.enum(employmentTypes),
});

export function OpeningEditor({ opening }: { opening?: Opening }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const user = useAccount();
  if (user.role !== "employer" || (opening && opening.employer_id !== user.id)) return null;
  const title = opening ? "Edit opening" : "New job opening";
  return <Modal open={open} onOpenChange={setOpen} title={title} description="Set the requirements for this hiring role."
    trigger={<Button variant={opening ? "outline" : "primary"}>{!opening && <Plus size={17} />}{title}</Button>}>
    {open && <OpeningForm opening={opening} onSaved={(item) => {
      setOpen(false);
      if (!opening) router.push("/employer/job-openings/" + item.id);
    }} />}
  </Modal>;
}

function OpeningForm({ opening, onSaved }: { opening?: Opening; onSaved: (item: Opening) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<OpeningFields>({
    resolver: zodResolver(schema),
    defaultValues: { title: opening?.title ?? "", department: opening?.department ?? "",
      description: opening?.description ?? "", employment_type: opening?.employment_type ?? "full_time" },
  });
  const save = useWrite((data: OpeningFields) => opening ? api.editOpening(opening.id, data) : api.createOpening(data),
    "openings", opening ? "Job opening updated." : "Job opening created.");
  return <form className="form" noValidate onSubmit={handleSubmit((data) => save.mutate(data, { onSuccess: onSaved }))}>
    {save.error && <ErrorNotice error={save.error} />}
    <Field label="Job title" error={errors.title?.message}>{(props) => <TextInput {...props} {...register("title")} />}</Field>
    <div className="form-grid">
      <Field label="Department" error={errors.department?.message}>{(props) => <TextInput {...props} {...register("department")} />}</Field>
      <Field label="Employment type" error={errors.employment_type?.message}>{(props) =>
        <select {...props} {...register("employment_type")} className="input">
          {employmentTypes.map((type) => <option key={type} value={type}>{employmentLabel[type]}</option>)}
        </select>}</Field>
    </div>
    <Field label="Job description" error={errors.description?.message}>{(props) =>
      <textarea {...props} {...register("description")} className="input" rows={5} />}</Field>
    <Submit type="submit" pending={save.isPending}>{opening ? "Save opening" : "Create opening"}</Submit>
  </form>;
}

export function OpeningsPage() {
  const user = useAccount();
  const [offset, setOffset] = useState(0);
  const openings = useOpenings(10, offset);
  const base = workspacePath(user.role) + "/job-openings/";
  return <>
    <PageHeading title="Job openings" description="Organize hiring by role and follow its recruitment pipeline."
      action={user.role === "employer" && <OpeningEditor />} />
    <Panel>
      {openings.isPending && <Skeleton label="Loading job openings" />}
      {openings.error && <ErrorNotice error={openings.error} retry={() => void openings.refetch()} background={!!openings.data} />}
      {openings.data?.items.length ? <ul className="ats-records">
        {openings.data.items.map((opening) => <li key={opening.id}>
          <div><Link className="table-link" href={base + opening.id}>{opening.title}</Link>
            <p className="muted">{opening.department} · {employmentLabel[opening.employment_type]}</p></div>
          <span className={"ats-stage ats-" + (opening.status === "open" ? "selected" : "applied")}>
            {opening.status === "open" ? "Open" : "Closed"}
          </span>
          <span className="muted ats-record-date"><Time value={opening.updated_at} mode="date" /></span>
        </li>)}
      </ul> : openings.data && <Empty icon={<BriefcaseBusiness size={20} />} title="No job openings" description="Job openings will appear here as employers add them." />}
      {openings.data && <Pagination total={openings.data.total} limit={10} offset={offset} onChange={setOffset} busy={openings.isPlaceholderData} />}
    </Panel>
  </>;
}

function OpeningActions({ opening }: { opening: Opening }) {
  const close = useWrite(() => api.closeOpening(opening.id), "openings", "Job opening closed.");
  return <>
    <OpeningEditor opening={opening} />
    {opening.status === "open" && <Confirm title="Close this job opening?"
      description="Existing candidates stay on the opening. New applications will be blocked."
      label="Close opening" trigger={<Button variant="outline">Close opening</Button>}
      pending={close.isPending} error={close.error} onConfirm={() => close.mutateAsync()} dangerous />}
  </>;
}

function OpeningTasks({ id }: { id: number }) {
  const employer = useAccount().role === "employer";
  const [offset, setOffset] = useState(0);
  const tasks = useTasks({ job_opening_id: id, limit: 10, offset });
  return <Panel title="Recruitment tasks" action={employer ? <TaskEditor openingId={id} /> : undefined}>
    {tasks.isPending && <Skeleton rows={2} />}
    {tasks.error && <ErrorNotice error={tasks.error} retry={() => void tasks.refetch()} background={!!tasks.data} />}
    {tasks.data?.items.length ? <TaskTable tasks={tasks.data.items} /> :
      tasks.data && <Empty title="No related tasks" description="Tasks linked to this opening appear here when they are visible to you." />}
    {tasks.data && <Pagination total={tasks.data.total} limit={10} offset={offset} onChange={setOffset} busy={tasks.isPlaceholderData} />}
  </Panel>;
}

export function OpeningPage({ id }: { id: number }) {
  const user = useAccount();
  const opening = useOpening(id);
  return <>
    <Link className="back-link" href={workspacePath(user.role) + "/job-openings"}>Back to job openings</Link>
    <PageHeading title={opening.data?.title ?? "Job opening"}
      description={opening.data ? opening.data.department + " · " + employmentLabel[opening.data.employment_type] : "View opening details and hiring progress."}
      action={opening.data && user.role === "employer" && <OpeningActions opening={opening.data} />} />
    {opening.error && <ErrorNotice error={opening.error} retry={() => void opening.refetch()} background={!!opening.data} />}
    {opening.isPending && <Panel><Skeleton /></Panel>}
    {opening.data && <>
      <Panel title="Role details"><div className="panel-body"><p className="task-description">{opening.data.description}</p>
        {opening.data.status === "closed" && <p className="mt-3 muted">Closed to new applications</p>}
      </div></Panel>
      <Panel title="Candidate stages" action={opening.data.status === "open" ? <CandidateEditor openingId={id} /> : undefined}>
        <div className="panel-body"><StageSummary counts={opening.data.stage_counts} /></div>
      </Panel>
      <OpeningTasks id={id} />
    </>}
  </>;
}
