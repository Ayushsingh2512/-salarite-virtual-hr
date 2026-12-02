"use client";

import Link from "next/link";
import { useState } from "react";
import { labels, workspacePath } from "@/lib/display";
import type { CandidateActivity, StageEvent } from "@/lib/recruitment";
import { useCandidate, useCandidateHistory, useCandidateInterviews } from "@/lib/recruitment-queries";
import { useAccount } from "@/lib/queries";
import { Empty, ErrorNotice, PageHeading, Pagination, Panel, Skeleton, Status, Time } from "../common";
import { InterviewEditor } from "../interviews/editor";
import { InterviewFeedback } from "../interviews/feedback";
import { CandidateEditor } from "./candidate-editor";
import { StageBadge, StageEditor } from "./shared";

export function CandidateTimeline({ items }: { items: Array<StageEvent | CandidateActivity> }) {
  const base = workspacePath(useAccount().role);
  if (!items.length) return <Empty title="No stage changes" description="Recruitment updates appear here when candidates are added or moved." />;
  return <ol className="activity-list">{items.map((event) => <li className="activity-item" key={event.id}>
    <div className="activity-body">
      {"candidate_name" in event && <Link className="sub-link" href={base + "/candidates/" + event.candidate_id}>{event.candidate_name}</Link>}
      <div className="ats-transition">{event.previous_stage && <><StageBadge stage={event.previous_stage} /><span aria-hidden="true">→</span></>}
        <StageBadge stage={event.new_stage} /></div>
      {event.note && <p className="activity-note">{event.note}</p>}
    </div>
    <Time value={event.created_at} />
  </li>)}</ol>;
}

function History({ id }: { id: number }) {
  const [offset, setOffset] = useState(0);
  const history = useCandidateHistory(id, offset);
  return <Panel title="Stage history">
    {history.isPending && <Skeleton label="Loading stage history" />}
    {history.error && <ErrorNotice error={history.error} retry={() => void history.refetch()} background={!!history.data} />}
    {history.data && <><CandidateTimeline items={history.data.items} />
      <Pagination total={history.data.total} offset={offset} limit={10} onChange={setOffset} busy={history.isPlaceholderData} /></>}
  </Panel>;
}

function Interviews({ id }: { id: number }) {
  const [offset, setOffset] = useState(0);
  const items = useCandidateInterviews(id, offset);
  const hr = useAccount().role === "virtual_hr";
  return <Panel title="Candidate interviews">
    {items.isPending && <Skeleton label="Loading interviews" />}
    {items.error && <ErrorNotice error={items.error} retry={() => void items.refetch()} background={!!items.data} />}
    {items.data?.items.length ? <ul className="activity-list">{items.data.items.map((item) => <li className="activity-item" key={item.id}>
      <div className="activity-body">
        <div className="activity-title"><strong>{labels[item.mode]} interview</strong><Status value={item.status} /></div>
        <p className="muted"><Time value={item.starts_at} /> · {item.duration_minutes} min</p>
        {item.feedback && <p className="activity-note"><strong>Feedback</strong> · {item.feedback}</p>}
        <div className="ats-interview-actions">
          {hr && (item.status === "scheduled" || item.status === "in_progress") &&
            <Link className="sub-link" href={"/hr/interviews/" + item.id + "/call"}>Open room</Link>}
          <InterviewFeedback interview={item} />
        </div>
      </div>
    </li>)}</ul> : items.data && <Empty title="No linked interviews" description="Interviews for this candidate appear here when booked with their application." />}
    {items.data && <Pagination total={items.data.total} offset={offset} limit={10} onChange={setOffset} busy={items.isPlaceholderData} />}
  </Panel>;
}

export function CandidatePage({ id }: { id: number }) {
  const user = useAccount();
  const base = workspacePath(user.role);
  const query = useCandidate(id);
  const candidate = query.data;
  const canSchedule = user.role === "virtual_hr" && (candidate?.stage === "shortlisted" || candidate?.stage === "interviewing");
  return <>
    <Link className="back-link" href={base + "/candidates"}>Back to candidates</Link>
    <PageHeading title={candidate?.full_name ?? "Candidate"} description={candidate?.job_title ?? "View recruitment details and activity."}
      action={candidate && <>
        <CandidateEditor candidate={candidate} />
        {!!candidate.allowed_stages.length && <StageEditor id={id} />}
        {canSchedule && <InterviewEditor candidate={candidate} />}
      </>} />
    {query.isPending && <Panel><Skeleton /></Panel>}
    {query.error && <ErrorNotice error={query.error} retry={() => void query.refetch()} background={!!candidate} />}
    {candidate && <>
      <Panel title="Candidate information" action={<StageBadge stage={candidate.stage} />}>
        <div className="panel-body">
          <dl className="details ats-details">
            <div><dt>Email</dt><dd>{candidate.email}</dd></div>
            <div><dt>Job opening</dt><dd><Link className="sub-link" href={base + "/job-openings/" + candidate.job_opening_id}>{candidate.job_title}</Link></dd></div>
            <div><dt>Phone</dt><dd>{candidate.phone ?? "—"}</dd></div>
            <div><dt>Experience</dt><dd>{candidate.experience ?? "—"}</dd></div>
            <div><dt>Skills</dt><dd>{candidate.skills ?? "—"}</dd></div>
            <div><dt>Source</dt><dd>{candidate.source ?? "—"}</dd></div>
          </dl>
          <h3 className="mt-5 font-semibold">Recruitment notes</h3>
          <p className="task-description">{candidate.recruitment_notes ?? "No recruitment notes yet."}</p>
        </div>
      </Panel>
      <History id={id} />
      <Interviews id={id} />
    </>}
  </>;
}
