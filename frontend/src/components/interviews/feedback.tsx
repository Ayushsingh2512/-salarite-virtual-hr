"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { Interview } from "@/lib/contracts";
import { useAccount, useWrite } from "@/lib/queries";
import { ErrorNotice, Field, Submit } from "../common";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";

export function InterviewFeedback({ interview }: { interview: Interview }) {
  const user = useAccount();
  const [open, setOpen] = useState(false);
  if (interview.status !== "completed" || user.role !== "virtual_hr" || interview.scheduled_by_id !== user.id) return null;
  const title = interview.feedback ? "Edit feedback" : "Record feedback";
  return <Modal title={title} description="Summarize the interview for the employer’s review."
    open={open} onOpenChange={setOpen} trigger={<Button variant="outline">{title}</Button>}>
    {open && <FeedbackForm interview={interview} close={() => setOpen(false)} />}
  </Modal>;
}

function FeedbackForm({ interview, close }: { interview: Interview; close: () => void }) {
  const [value, setValue] = useState(interview.feedback ?? "");
  const save = useWrite((feedback: string) => api.feedback(interview.id, feedback), "interviews", "Interview feedback saved.");
  return <form className="form" onSubmit={(event) => {
    event.preventDefault();
    if (value.trim()) save.mutate(value.trim(), { onSuccess: close });
  }}>
    {save.error && <ErrorNotice error={save.error} />}
    <Field label="Interview feedback">{(props) => <textarea {...props} className="input"
      value={value} maxLength={2000} required rows={5} onChange={(event) => setValue(event.target.value)} />}</Field>
    <Submit type="submit" pending={save.isPending} disabled={!value.trim()}>Save feedback</Submit>
  </form>;
}
