"use client";

import { useState } from "react";
import { GitBranch } from "lucide-react";
import { api } from "@/lib/api";
import { stageLabel, stages, type Stage, type StageCounts } from "@/lib/recruitment";
import { useCandidate } from "@/lib/recruitment-queries";
import { useWrite } from "@/lib/queries";
import { ErrorNotice, Field, Skeleton, Submit } from "../common";
import { Button } from "../ui/button";
import { Modal } from "../ui/dialog";

export function StageBadge({ stage }: { stage: Stage }) {
  return <span className={"ats-stage ats-" + stage}>{stageLabel[stage]}</span>;
}

export function StageSummary({ counts }: { counts: StageCounts }) {
  return <dl className="ats-counts">{stages.map((stage) => <div key={stage}>
    <dt><StageBadge stage={stage} /></dt><dd>{counts[stage]}</dd>
  </div>)}</dl>;
}

export function StageEditor({ id, compact = false }: { id: number; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return <Modal open={open} onOpenChange={setOpen} title="Change recruitment stage"
    description="Record the next step in this candidate’s application."
    trigger={<Button variant="outline" size={compact ? "small" : "default"}>
      <GitBranch size={15} />Change stage
    </Button>}>
    {open && <StageForm id={id} close={() => setOpen(false)} />}
  </Modal>;
}

function StageForm({ id, close }: { id: number; close: () => void }) {
  const item = useCandidate(id);
  const [stage, setStage] = useState<Stage | "">("");
  const [note, setNote] = useState("");
  const final = stage === "selected" || stage === "rejected";
  const save = useWrite((target: Stage) => api.changeStage(id, { stage: target, note: note.trim() || null }),
    "candidates", "Recruitment stage updated.");
  if (item.isPending) return <Skeleton rows={2} label="Loading allowed stages" />;
  if (item.error && !item.data) return <ErrorNotice error={item.error} retry={() => void item.refetch()} />;
  const options = item.data?.allowed_stages ?? [];
  if (!options.length) return <p className="muted">This application has a final decision.</p>;
  return <form className="form" onSubmit={(event) => {
    event.preventDefault();
    if (stage && options.includes(stage) && (!final || note.trim())) save.mutate(stage, { onSuccess: close });
  }}>
    {save.error && <ErrorNotice error={save.error} />}
    <Field label="Next stage">{(props) => <select {...props} className="input" required value={stage}
      onChange={(event) => setStage(event.target.value as Stage | "")}>
      <option value="">Choose a stage</option>
      {options.map((option) => <option value={option} key={option}>{stageLabel[option]}</option>)}
    </select>}</Field>
    <Field label={final ? "Decision note" : "Stage note (optional)"}>{(props) => <textarea {...props}
      className="input" rows={3} maxLength={2000} value={note} required={final}
      onChange={(event) => setNote(event.target.value)} />}</Field>
    <Submit type="submit" pending={save.isPending} disabled={!stage || !options.includes(stage) || (final && !note.trim())}>
      Save stage
    </Submit>
  </form>;
}
