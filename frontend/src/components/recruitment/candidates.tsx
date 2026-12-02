"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search, UsersRound } from "lucide-react";
import { recordId, workspacePath } from "@/lib/display";
import type { Candidate, Stage } from "@/lib/recruitment";
import { stageLabel, stages } from "@/lib/recruitment";
import { useCandidates, useOpeningOptions } from "@/lib/recruitment-queries";
import { useAccount } from "@/lib/queries";
import { Empty, ErrorNotice, PageHeading, Pagination, Panel, Skeleton, TextInput, Time } from "../common";
import { CandidateEditor } from "./candidate-editor";
import { StageBadge, StageEditor } from "./shared";

function OpeningFilter({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const openings = useOpeningOptions();
  return <>
    <select className="input" value={value} aria-label="Filter by job opening" onChange={(event) => onChange(event.target.value)}>
      <option value="">All job openings</option>
      {openings.data?.map((opening) => <option key={opening.id} value={opening.id}>{opening.title} · {opening.department} #{opening.id}</option>)}
    </select>
    {openings.error && <ErrorNotice error={openings.error} retry={() => void openings.refetch()} />}
  </>;
}

function CandidateTable({ items }: { items: Candidate[] }) {
  const base = workspacePath(useAccount().role);
  return <div className="table-scroll"><table className="data-table ats-table">
    <caption className="sr-only">Candidates</caption>
    <thead><tr>{["Candidate", "Email", "Job opening", "Stage", "Experience", "Last updated", "Actions"].map((label) =>
      <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{items.map((item) => <tr key={item.id}>
      <td data-label="Candidate"><Link className="table-link" href={base + "/candidates/" + item.id}>{item.full_name}</Link></td>
      <td data-label="Email">{item.email}</td>
      <td data-label="Job opening"><Link className="sub-link" href={base + "/job-openings/" + item.job_opening_id}>{item.job_title}</Link></td>
      <td data-label="Stage"><StageBadge stage={item.stage} /></td>
      <td data-label="Experience">{item.experience ?? "—"}</td>
      <td data-label="Last updated"><Time value={item.updated_at} mode="date" /></td>
      <td data-label="Actions"><Link className="sub-link" href={base + "/candidates/" + item.id}>View candidate</Link></td>
    </tr>)}</tbody>
  </table></div>;
}

export function CandidatesPage() {
  const [opening, setOpening] = useState("");
  const [stage, setStage] = useState<Stage | "">("");
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => { setQ(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(timer);
  }, [input]);
  const candidates = useCandidates({ limit: 10, offset, q, stage: stage || undefined, job_opening_id: recordId(opening) ?? undefined });
  return <>
    <PageHeading title="Candidates" description="Track applications across your authorized job openings." action={<CandidateEditor />} />
    <Panel>
      <div className="table-filters">
        <div className="search-field"><Search size={17} aria-hidden="true" /><TextInput type="search" aria-label="Search candidates"
          placeholder="Search name, email, or job…" value={input} maxLength={160} onChange={(event) => setInput(event.target.value)} /></div>
        <OpeningFilter value={opening} onChange={(value) => { setOpening(value); setOffset(0); }} />
        <select className="input" aria-label="Filter by recruitment stage" value={stage}
          onChange={(event) => { setStage(event.target.value as Stage | ""); setOffset(0); }}>
          <option value="">All stages</option>
          {stages.map((value) => <option value={value} key={value}>{stageLabel[value]}</option>)}
        </select>
      </div>
      {candidates.isPending && <Skeleton label="Loading candidates" />}
      {candidates.error && <ErrorNotice error={candidates.error} retry={() => void candidates.refetch()} background={!!candidates.data} />}
      {candidates.data?.items.length ? <CandidateTable items={candidates.data.items} /> :
        candidates.data && <Empty icon={<UsersRound size={20} />} title="No matching candidates" description="Add a candidate or adjust your filters." />}
      {candidates.data && <Pagination total={candidates.data.total} offset={offset} limit={10} onChange={setOffset} busy={candidates.isPlaceholderData} />}
    </Panel>
  </>;
}

function PipelineColumn({ stage, openingId }: { stage: Stage; openingId: number | undefined }) {
  const base = workspacePath(useAccount().role);
  const [offset, setOffset] = useState(0);
  const results = useCandidates({ stage, job_opening_id: openingId, offset, limit: 8 });
  return <section className="ats-lane" aria-label={stageLabel[stage]}>
    <h2><StageBadge stage={stage} />{results.data && <span className="count-pill">{results.data.total}</span>}</h2>
    {results.isPending && <Skeleton label={"Loading " + stageLabel[stage]} rows={2} />}
    {results.error && <ErrorNotice error={results.error} retry={() => void results.refetch()} background={!!results.data} />}
    {results.data && <>
      {results.data.items.length ? <ul>{results.data.items.map((item) => <li className="ats-card" key={item.id}>
        <Link className="table-link" href={base + "/candidates/" + item.id}>{item.full_name}</Link>
        <p>{item.job_title}</p><p>{item.experience ?? "Experience not provided"}</p>
        <p className="muted"><Time value={item.updated_at} mode="date" /></p>
        {item.stage !== "selected" && item.stage !== "rejected" && <StageEditor id={item.id} compact />}
      </li>)}</ul> : <p className="ats-lane-empty muted">No candidates on this page</p>}
      {results.data.total > 8 && <Pagination total={results.data.total} limit={8} offset={offset}
        onChange={setOffset} busy={results.isPlaceholderData} />}
    </>}
  </section>;
}

export function PipelinePage() {
  const [opening, setOpening] = useState("");
  return <>
    <PageHeading title="Recruitment pipeline" description="Follow candidates through six hiring stages." />
    <div className="ats-board-filter"><OpeningFilter value={opening} onChange={setOpening} /></div>
    <div className="ats-board" role="region" aria-label="Recruitment pipeline board" tabIndex={0}>
      {stages.map((stage) => <PipelineColumn key={opening + ":" + stage} stage={stage} openingId={recordId(opening) ?? undefined} />)}
    </div>
  </>;
}
