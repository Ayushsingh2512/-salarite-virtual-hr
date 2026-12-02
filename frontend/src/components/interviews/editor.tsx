"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus, Pencil } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { api } from "@/lib/api";
import { modes, type Interview } from "@/lib/contracts";
import { isLocalDateTime, labels, localInput, recordId, utcFromLocal } from "@/lib/display";
import { useAccount, useMembers, useTaskOptions, useWrite } from "@/lib/queries";
import type { Candidate } from "@/lib/recruitment";
import { useCandidateOptions } from "@/lib/recruitment-queries";
import { ErrorNotice, Field, Submit, TextInput } from "../common";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";

function interviewSchema(creating: boolean) {
  return z.object({
    employer_id: z.string().refine((id) => !creating || recordId(id) !== null, "Select an employer."),
    task_id: z.string().refine((id) => id === "" || recordId(id) !== null, "Select a related task."),
    candidate_id: z.string(),
    candidate_name: z.string().trim().min(1, "Enter the candidate’s name.").max(120),
    candidate_email: z.string().trim().pipe(z.email({ error: "Enter a valid candidate email." }).max(254)),
    job_title: z.string().trim().min(1, "Enter the job title.").max(160),
    starts_at: z.string().refine(isLocalDateTime, "Enter a valid local date and time.")
      .refine((value) => new Date(value).getTime() > Date.now(), "Choose a start time in the future."),
    duration_minutes: z.number({ error: "Enter a duration in minutes." }).int().min(1, "Use at least 1 minute.").max(480, "Use 480 minutes or fewer."),
    mode: z.enum(modes),
  });
}
type InterviewData = z.infer<ReturnType<typeof interviewSchema>>;

export function InterviewEditor({ interview, candidate }: { interview?: Interview; candidate?: Candidate }) {
  const [open, setOpen] = useState(false);
  const user = useAccount();
  if (user.role !== "virtual_hr" || (interview && interview.scheduled_by_id !== user.id)) return null;
  const title = interview ? "Reschedule interview" : "Schedule interview";
  return (
    <Modal title={title} description={interview ? "Update the time, duration, or simulated mode." : "Book a simulated interview for an authorized employer."}
      open={open} onOpenChange={setOpen}
      trigger={<Button variant={interview ? "ghost" : "primary"} size={interview ? "small" : "default"}>
        {interview ? <Pencil size={15} /> : <CalendarPlus size={17} />}{interview ? "Reschedule" : title}
      </Button>}>
      {open && <InterviewForm interview={interview} candidate={candidate} close={() => setOpen(false)} />}
    </Modal>
  );
}

function InterviewForm({ interview, candidate, close }: { interview?: Interview; candidate?: Candidate; close: () => void }) {
  const employers = useMembers("employers", !interview);
  const options = useTaskOptions(!interview);
  const { register, handleSubmit, setValue, control, formState: { errors } } = useForm<InterviewData>({
    resolver: zodResolver(interviewSchema(!interview)),
    defaultValues: {
      employer_id: String(interview?.employer_id ?? candidate?.employer_id ?? ""),
      task_id: interview?.task_id ? String(interview.task_id) : "",
      candidate_id: String(candidate?.id ?? ""),
      candidate_name: interview?.candidate_name ?? candidate?.full_name ?? "", candidate_email: interview?.candidate_email ?? candidate?.email ?? "",
      job_title: interview?.job_title ?? candidate?.job_title ?? "", starts_at: interview ? localInput(interview.starts_at) : "",
      duration_minutes: interview?.duration_minutes ?? 30, mode: interview?.mode ?? "video",
    },
  });
  const employerId = useWatch({ control, name: "employer_id" });
  const candidateId = useWatch({ control, name: "candidate_id" });
  const candidates = useCandidateOptions(interview || candidate ? null : recordId(employerId));
  const employerField = register("employer_id");
  const linked = candidate ?? candidates.data?.find((item) => item.id === recordId(candidateId));
  const eligibleTasks = options.data?.filter((task) => task.employer_id === Number(employerId) &&
    (!linked || task.job_opening_id === null || task.job_opening_id === linked.job_opening_id)) ?? [];

  function chooseCandidate(id: string) {
    const item = candidates.data?.find((entry) => entry.id === recordId(id));
    setValue("candidate_id", id);
    setValue("candidate_name", item?.full_name ?? "");
    setValue("candidate_email", item?.email ?? "");
    setValue("job_title", item?.job_title ?? "");
    setValue("task_id", "");
  }

  const save = useWrite((data: InterviewData) => {
    const slot = { starts_at: utcFromLocal(data.starts_at, interview?.starts_at), duration_minutes: data.duration_minutes, mode: data.mode };
    return interview ? api.reschedule(interview.id, slot) : api.schedule({
      ...slot, employer_id: Number(data.employer_id), task_id: recordId(data.task_id),
      candidate_id: recordId(data.candidate_id),
      candidate_name: data.candidate_name, candidate_email: data.candidate_email, job_title: data.job_title,
    });
  }, "interviews", interview ? "Interview rescheduled." : "Interview scheduled.");

  return (
    <form className="form" noValidate onSubmit={handleSubmit((data) => save.mutate(data, { onSuccess: close }))}>
      {save.error && <ErrorNotice error={save.error} />}
      {interview && <p className="existing-candidate"><strong>{interview.candidate_name}</strong> · {interview.job_title}</p>}
      {!interview && <>
        {employers.error && <ErrorNotice error={employers.error} retry={() => void employers.refetch()} />}
        <div className="form-grid">
          <Field label="Employer" error={errors.employer_id?.message}
            hint={employers.data?.length === 0 ? "No authorized employers are available." : undefined}>
            {(props) => <select {...props} {...employerField} className="input" value={employerId} disabled={!!candidate || !employers.data?.length}
              onChange={(event) => { void employerField.onChange(event); chooseCandidate(""); }}>
              <option value="">{employers.isPending ? "Loading employers…" : "Select an employer"}</option>
              {employers.data?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>}
          </Field>
          <Field label="Related task (optional)" error={errors.task_id?.message}>
            {(props) => <select {...props} {...register("task_id")} className="input" disabled={!employerId || !eligibleTasks.length}>
              <option value="">{options.isPending ? "Loading tasks…" : "No related task"}</option>
              {eligibleTasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
            </select>}
          </Field>
        </div>
        {options.error && <ErrorNotice error={options.error} retry={() => void options.refetch()} />}
        {candidates.error && <ErrorNotice error={candidates.error} retry={() => void candidates.refetch()} />}
        {!candidate && <Field label="Link candidate (optional)" hint="Choose a shortlisted or interviewing candidate, or enter details manually.">
          {(props) => <select {...props} className="input" value={candidateId} disabled={!employerId}
            onChange={(event) => chooseCandidate(event.target.value)}>
            <option value="">Enter candidate manually</option>
            {candidates.data?.map((item) => <option key={item.id} value={item.id}>{item.full_name} · {item.job_title}</option>)}
          </select>}</Field>}
        <div className="form-grid">
          <Field label="Candidate name" error={errors.candidate_name?.message}>
            {(props) => <TextInput {...props} {...register("candidate_name")} readOnly={!!candidateId} placeholder="e.g. Maya Rao" maxLength={120} />}
          </Field>
          <Field label="Candidate email" error={errors.candidate_email?.message}>
            {(props) => <TextInput {...props} {...register("candidate_email")} readOnly={!!candidateId} placeholder="candidate@example.com" type="email" maxLength={254} />}
          </Field>
        </div>
        <Field label="Job title" error={errors.job_title?.message}>
          {(props) => <TextInput {...props} {...register("job_title")} readOnly={!!candidateId} placeholder="e.g. Frontend Engineer" maxLength={160} />}
        </Field>
      </>}
      <Field label="Start date and time" error={errors.starts_at?.message} hint="Times are shown in your local timezone.">
        {(props) => <TextInput {...props} {...register("starts_at")} type="datetime-local" min={localInput(new Date())} />}
      </Field>
      <div className="form-grid">
        <Field label="Duration (minutes)" error={errors.duration_minutes?.message}>
          {(props) => <TextInput {...props} {...register("duration_minutes", { valueAsNumber: true })} type="number" min={1} max={480} />}
        </Field>
        <Field label="Interview mode" error={errors.mode?.message}>
          {(props) => <select {...props} {...register("mode")} className="input">
            {modes.map((mode) => <option key={mode} value={mode}>{labels[mode]}</option>)}
          </select>}
        </Field>
      </div>
      <div className="form-actions">
        <Button variant="outline" onClick={close} disabled={save.isPending}>Cancel</Button>
        <Submit type="submit" pending={save.isPending} disabled={!interview && !employers.data?.length}>{interview ? "Save schedule" : "Schedule interview"}</Submit>
      </div>
    </form>
  );
}
