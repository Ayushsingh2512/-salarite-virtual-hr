"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CalendarDays, Check, CirclePlay, Flag, Save, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { api } from "@/lib/api";
import type { Task } from "@/lib/contracts";
import { activeTask, workspacePath } from "@/lib/display";
import { useAccount, useMembers, useTask, useTaskUpdates, useWrite } from "@/lib/queries";
import { ActivityList } from "../activity";
import { ErrorNotice, Field, PageHeading, Pagination, Panel, PriorityBadge, Progress, Skeleton, Status, Submit, TextInput, Time } from "../common";
import { Confirm } from "../confirm";
import { Button } from "../ui/button";
import { TaskEditor } from "./editor";

const historyLimit = 10;
const progressSchema = z.object({
  progress: z.number({ error: "Enter a whole number from 0 to 100." }).int().min(0).max(100),
  note: z.string().trim().max(2_000, "Use 2,000 characters or fewer."),
});
type ProgressData = z.infer<typeof progressSchema>;

function EmployerActions({ task }: { task: Task }) {
  const cancel = useWrite(() => api.cancelTask(task.id), "tasks", "Task cancelled.");
  if (!activeTask(task)) return null;
  return <>
    <TaskEditor task={task} />
    <Confirm title="Cancel task?" description="This task will be closed. Its progress and update history will remain visible."
      label="Cancel task" dangerous pending={cancel.isPending} error={cancel.error}
      trigger={<Button variant="outline" className="button-danger-text"><XCircle size={16} />Cancel task</Button>}
      onConfirm={() => cancel.mutateAsync()} />
  </>;
}

function ProgressForm({ task }: { task: Task }) {
  const { register, handleSubmit, resetField, formState: { errors } } = useForm<ProgressData>({
    resolver: zodResolver(progressSchema), defaultValues: { progress: task.progress, note: "" },
  });
  const save = useWrite(({ progress, note }: ProgressData) =>
    api.updateTask(task.id, { progress, ...(note ? { note } : {}) }), "tasks", "Progress saved.");
  return <form className="form" noValidate onSubmit={handleSubmit((data) => save.mutate(data, {
    onSuccess: () => resetField("note"),
  }))}>
    {save.error && <ErrorNotice error={save.error} />}
    <Field label="Progress (%)" error={errors.progress?.message} hint="Enter a percentage from 0 to 100.">
      {(props) => <TextInput {...props} {...register("progress", { valueAsNumber: true })} type="number" min={0} max={100} step={1} />}
    </Field>
    <Field label="Progress note (optional)" error={errors.note?.message}>
      {(props) => <textarea {...props} {...register("note")} className="input" rows={4} maxLength={2000} placeholder="Share what changed or what comes next." />}
    </Field>
    <Submit type="submit" pending={save.isPending}><Save size={16} />Save progress</Submit>
  </form>;
}

function HrActions({ task }: { task: Task }) {
  const start = useWrite(() => api.updateTask(task.id, { status: "in_progress" }), "tasks", "Task started.");
  const complete = useWrite(() => api.updateTask(task.id, { status: "completed" }), "tasks", "Task completed.");
  if (!activeTask(task)) return null;
  return <Panel title="Update task">
    <div className="panel-body">
      {task.status === "pending" ? <>
        <p className="muted">Start this task to record progress and add updates.</p>
        {start.error && <ErrorNotice error={start.error} />}
        <Submit pending={start.isPending} onClick={() => start.mutate()}><CirclePlay size={16} />Start task</Submit>
      </> : <>
        <ProgressForm task={task} />
        <div className="complete-section">
          <Confirm title="Complete task?" description="This sets progress to 100% and closes the task."
            label="Complete task" pending={complete.isPending} error={complete.error}
            trigger={<Button variant="outline"><Check size={17} />Complete task</Button>}
            onConfirm={() => complete.mutateAsync()} />
        </div>
      </>}
    </div>
  </Panel>;
}

function History({ id }: { id: number }) {
  const [offset, setOffset] = useState(0);
  const history = useTaskUpdates(id, historyLimit, offset);
  return <Panel title="Task history" description="Status, progress, and notes, newest first.">
    {history.isPending && <Skeleton label="Loading task history" rows={3} />}
    {history.error && <ErrorNotice error={history.error} retry={() => void history.refetch()} background={!!history.data} />}
    {history.data && <>
      <ActivityList entries={history.data.items} />
      <Pagination total={history.data.total} offset={offset} limit={historyLimit} onChange={setOffset} busy={history.isPlaceholderData} />
    </>}
  </Panel>;
}

export function TaskDetail({ id }: { id: number }) {
  const user = useAccount();
  const employer = user.role === "employer";
  const task = useTask(id);
  const members = useMembers(employer ? "assignees" : "employers");
  const data = task.data;
  const counterpart = data && (employer ? data.assignee_id : data.employer_id);
  const name = members.data?.find((account) => account.id === counterpart)?.name;

  return <>
    <Link href={workspacePath(user.role) + "/tasks"} className="back-link"><ArrowLeft size={15} />Back to tasks</Link>
    <PageHeading title={data?.title ?? "Task details"} description="Review the assignment and follow its progress."
      action={data && employer && <EmployerActions task={data} />} />
    {task.isPending && <Panel><Skeleton label="Loading task details" /></Panel>}
    {task.error && <ErrorNotice error={task.error} retry={() => void task.refetch()} background={!!data} />}
    {data && <div className="detail-grid">
      <div className="stack">
        <Panel title="Task information" action={<Status value={data.status} />}>
          <div className="panel-body">
            <p className="task-description">{data.description}</p>
            <dl className="details">
              <div><dt><Flag size={15} />Priority</dt><dd><PriorityBadge value={data.priority} /></dd></div>
              <div><dt><CalendarDays size={15} />Due date</dt><dd>{data.due_at ? <Time value={data.due_at} /> : "No due date"}</dd></div>
              <div><dt>{employer ? "Assigned to" : "Employer"}</dt><dd>{name ?? "#" + counterpart}</dd></div>
              {data.job_opening_id !== null && <div><dt>Job opening</dt><dd>
                <Link className="sub-link" href={workspacePath(user.role) + "/job-openings/" + data.job_opening_id}>View opening</Link>
              </dd></div>}
              <div><dt>Last updated</dt><dd><Time value={data.updated_at} /></dd></div>
            </dl>
            <div className="detail-progress"><strong>Progress</strong><Progress value={data.progress} /></div>
          </div>
        </Panel>
        <History id={id} />
      </div>
      {!employer && <HrActions task={data} />}
    </div>}
  </>;
}
