"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { api } from "@/lib/api";
import { priorities, type Task } from "@/lib/contracts";
import { isLocalDateTime, labels, localInput, recordId, utcFromLocal, workspacePath } from "@/lib/display";
import { useAccount, useMembers, useWrite } from "@/lib/queries";
import { useOpeningOptions } from "@/lib/recruitment-queries";
import { ErrorNotice, Field, Submit, TextInput } from "../common";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";

function taskSchema(creating: boolean) {
  return z.object({
    title: z.string().trim().min(1, "Enter a task title.").max(160),
    description: z.string().trim().min(1, "Describe what needs to be done.").max(5_000),
    priority: z.enum(priorities),
    due_at: z.string().refine((value) => value === "" || isLocalDateTime(value), "Enter a valid local date and time."),
    assignee_id: z.string().refine((value) => !creating || recordId(value) !== null, "Select a Virtual HR assignee."),
    job_opening_id: z.string(),
  });
}

type TaskData = z.infer<ReturnType<typeof taskSchema>>;

export function TaskEditor({ task, openingId, overview = false }: { task?: Task; openingId?: number; overview?: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const user = useAccount();
  if (user.role !== "employer" || (task && task.employer_id !== user.id)) return null;
  const title = task ? "Edit task" : overview ? "Assign task" : "New task";
  return (
    <Modal open={open} onOpenChange={setOpen} title={title}
      description={task ? "Update the details of this task." : "Describe the work and assign it to Virtual HR."}
      trigger={<Button variant={task || overview ? "outline" : "primary"}>
        {task ? <Pencil size={16} /> : <Plus size={17} />}{title}
      </Button>}>
      {open && <TaskForm task={task} openingId={openingId} close={() => setOpen(false)} onSaved={(saved) => {
        setOpen(false);
        if (!task) router.push(workspacePath(user.role) + "/tasks/" + saved.id);
      }} />}
    </Modal>
  );
}

function TaskForm({ task, openingId, close, onSaved }: { task?: Task; openingId?: number; close: () => void; onSaved: (task: Task) => void }) {
  const assignees = useMembers("assignees", !task);
  const openings = useOpeningOptions();
  const { register, control, handleSubmit, formState: { errors } } = useForm<TaskData>({
    resolver: zodResolver(taskSchema(!task)),
    defaultValues: {
      title: task?.title ?? "", description: task?.description ?? "", priority: task?.priority ?? "medium",
      assignee_id: task ? String(task.assignee_id) : "", due_at: task?.due_at ? localInput(task.due_at) : "",
      job_opening_id: String(task?.job_opening_id ?? openingId ?? ""),
    },
  });
  const currentOpening = useWatch({ control, name: "job_opening_id" });
  const mutation = useWrite(async (data: TaskData) => {
    const { assignee_id, due_at, job_opening_id, ...updates } = data;
    const metadata = { ...updates, job_opening_id: recordId(job_opening_id), due_at: due_at ? utcFromLocal(due_at, task?.due_at) : null };
    return task ? api.editTask(task.id, metadata) : api.createTask({ ...metadata, assignee_id: Number(assignee_id) });
  }, "tasks", task ? "Task details saved." : "Task created and assigned.");

  return (
    <form className="form" noValidate onSubmit={handleSubmit((data) => mutation.mutate(data, { onSuccess: onSaved }))}>
      {mutation.error && <ErrorNotice error={mutation.error} />}
      {openings.error && <ErrorNotice error={openings.error} retry={() => void openings.refetch()} />}
      <Field label="Task title" error={errors.title?.message}>
        {(props) => <TextInput {...props} {...register("title")} maxLength={160} placeholder="e.g. Shortlist customer support applicants" />}
      </Field>
      <Field label="Related job opening (optional)">{(props) =>
        <select {...props} {...register("job_opening_id")} className="input" value={currentOpening}>
          <option value="">No job opening</option>
          {openings.data?.map((opening) => <option key={opening.id} value={opening.id}>{opening.title} #{opening.id}</option>)}
        </select>}</Field>
      <Field label="Description" error={errors.description?.message}>
        {(props) => <textarea {...props} {...register("description")} className="input" rows={4} maxLength={5000} placeholder="Describe the deliverable or next step." />}
      </Field>
      {!task && <>
        {assignees.error && <ErrorNotice error={assignees.error} retry={() => void assignees.refetch()} />}
        <Field label="Assignee" error={errors.assignee_id?.message}
          hint={assignees.data?.length === 0 ? "This workspace has no eligible assignees." : undefined}>
          {(props) => <select {...props} {...register("assignee_id")} className="input" disabled={!assignees.data?.length}>
            <option value="">{assignees.isPending ? "Loading assignees…" : "Select Virtual HR"}</option>
            {assignees.data?.map((account) => <option value={account.id} key={account.id}>{account.name} ({account.email})</option>)}
          </select>}
        </Field>
      </>}
      <div className="form-grid">
        <Field label="Priority" error={errors.priority?.message}>
          {(props) => <select {...props} {...register("priority")} className="input">
            {priorities.map((priority) => <option key={priority} value={priority}>{labels[priority]}</option>)}
          </select>}
        </Field>
        <Field label="Due date and time (optional)" error={errors.due_at?.message}>
          {(props) => <TextInput {...props} {...register("due_at")} type="datetime-local" />}
        </Field>
      </div>
      <div className="form-actions">
        <Button onClick={close} disabled={mutation.isPending} variant="outline">Cancel</Button>
        <Submit type="submit" pending={mutation.isPending} disabled={!task && !assignees.data?.length}>{task ? "Save changes" : "Create task"}</Submit>
      </div>
    </form>
  );
}
