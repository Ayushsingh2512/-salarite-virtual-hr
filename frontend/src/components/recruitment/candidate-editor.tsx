"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { api } from "@/lib/api";
import { recordId, workspacePath } from "@/lib/display";
import type { Candidate, CandidateFields } from "@/lib/recruitment";
import { useOpeningOptions } from "@/lib/recruitment-queries";
import { useAccount, useWrite } from "@/lib/queries";
import { ErrorNotice, Field, Submit, TextInput } from "../common";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";

const schema = z.object({
  job_opening_id: z.string().refine((value) => recordId(value) !== null, "Select a job opening."),
  full_name: z.string().trim().min(1, "Enter the candidate name.").max(120),
  email: z.string().trim().pipe(z.email({ error: "Enter a valid email address." }).max(254)),
  phone: z.string().trim().max(32),
  experience: z.string().trim().max(120),
  skills: z.string().trim().max(500),
  source: z.string().trim().max(120),
  recruitment_notes: z.string().trim().max(2000),
});
type FormData = z.infer<typeof schema>;

export function CandidateEditor({ candidate, openingId }: { candidate?: Candidate; openingId?: number }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const user = useAccount();
  const title = candidate ? "Edit candidate" : "Add candidate";
  return <Modal open={open} onOpenChange={setOpen} title={title} description="Capture the application and contact information."
    trigger={<Button variant={candidate ? "outline" : "primary"}>
      {candidate ? <Pencil size={16} /> : <Plus size={17} />}{title}
    </Button>}>
    {open && <CandidateForm candidate={candidate} openingId={openingId} onSaved={(saved) => {
      setOpen(false);
      if (!candidate) router.push(workspacePath(user.role) + "/candidates/" + saved.id);
    }} />}
  </Modal>;
}

function CandidateForm({ candidate, openingId, onSaved }: {
  candidate?: Candidate; openingId?: number; onSaved: (saved: Candidate) => void;
}) {
  const openings = useOpeningOptions("open", !candidate);
  const { register, control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      job_opening_id: candidate || openingId ? String(candidate?.job_opening_id ?? openingId) : "",
      full_name: candidate?.full_name ?? "", email: candidate?.email ?? "",
      phone: candidate?.phone ?? "", experience: candidate?.experience ?? "", skills: candidate?.skills ?? "",
      source: candidate?.source ?? "", recruitment_notes: candidate?.recruitment_notes ?? "",
    },
  });
  const currentOpening = useWatch({ control, name: "job_opening_id" });
  const save = useWrite((data: FormData) => {
    const fields: CandidateFields = {
      full_name: data.full_name, email: data.email, phone: data.phone || null, experience: data.experience || null,
      skills: data.skills || null, source: data.source || null, recruitment_notes: data.recruitment_notes || null,
    };
    return candidate ? api.editCandidate(candidate.id, fields) : api.createCandidate({ ...fields, job_opening_id: Number(data.job_opening_id) });
  }, "candidates", candidate ? "Candidate details saved." : "Candidate added.");
  return <form className="form" noValidate onSubmit={handleSubmit((data) => save.mutate(data, { onSuccess: onSaved }))}>
    {save.error && <ErrorNotice error={save.error} />}
    {!candidate && <>
      {openings.error && <ErrorNotice error={openings.error} retry={() => void openings.refetch()} />}
      <Field label="Job opening" error={errors.job_opening_id?.message}
        hint={openings.data?.length === 0 ? "There are no open roles accepting applications." : undefined}>{(props) =>
        <select {...props} {...register("job_opening_id")} className="input" value={currentOpening} disabled={!openings.data?.length}>
          <option value="">Select a job opening</option>
          {openings.data?.map((opening) => <option key={opening.id} value={opening.id}>{opening.title} · {opening.department} #{opening.id}</option>)}
        </select>}</Field>
    </>}
    <div className="form-grid">
      <Field label="Full name" error={errors.full_name?.message}>{(props) => <TextInput {...props} {...register("full_name")} />}</Field>
      <Field label="Email" error={errors.email?.message}>{(props) => <TextInput {...props} type="email" {...register("email")} />}</Field>
      <Field label="Phone (optional)" error={errors.phone?.message}>{(props) => <TextInput {...props} type="tel" {...register("phone")} />}</Field>
      <Field label="Experience (optional)" error={errors.experience?.message}>{(props) => <TextInput {...props} {...register("experience")} />}</Field>
      <Field label="Skills (optional)" error={errors.skills?.message}>{(props) => <TextInput {...props} {...register("skills")} />}</Field>
      <Field label="Source (optional)" error={errors.source?.message}>{(props) => <TextInput {...props} {...register("source")} />}</Field>
    </div>
    <Field label="Recruitment notes (optional)" error={errors.recruitment_notes?.message}>{(props) =>
      <textarea {...props} {...register("recruitment_notes")} className="input" rows={3} />}</Field>
    <Submit type="submit" pending={save.isPending} disabled={!candidate && !openings.data?.length}>
      {candidate ? "Save candidate" : "Create candidate"}
    </Submit>
  </form>;
}
