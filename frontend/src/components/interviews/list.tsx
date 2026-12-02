"use client";

import { ArrowUpRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { api } from "@/lib/api";
import { interviewStatuses, type Interview, type InterviewStatus } from "@/lib/contracts";
import { initials, labels, workspacePath } from "@/lib/display";
import { useAccount, useInterviews, useWrite } from "@/lib/queries";
import { Empty, ErrorNotice, PageHeading, Pagination, Panel, Skeleton, Status, Time } from "../common";
import { Confirm } from "../confirm";
import { Button } from "../ui/button";
import { InterviewEditor } from "./editor";
import { modeIcons } from "./mode-icons";

const limit = 10;

function InterviewActions({ interview }: { interview: Interview }) {
  const cancel = useWrite(() => api.interviewAction(interview.id, "cancel"), "interviews", "Interview cancelled.");
  if (interview.status !== "scheduled" && interview.status !== "in_progress") return <span className="muted">—</span>;
  return <div className="interview-actions">
    {interview.status === "scheduled" && <InterviewEditor interview={interview} />}
    <Confirm title="Cancel interview?" description={"The interview with " + interview.candidate_name + " will be marked as cancelled."}
      label="Cancel interview" dangerous pending={cancel.isPending} error={cancel.error} onConfirm={() => cancel.mutateAsync()}
      trigger={<Button size="small" variant="ghost" className="button-danger-text">Cancel</Button>} />
    <Button asChild size="small" variant="outline"><Link href={"/hr/interviews/" + interview.id + "/call"}>Open room<ArrowUpRight size={14} /></Link></Button>
  </div>;
}

function InterviewTable({ interviews }: { interviews: Interview[] }) {
  const user = useAccount();
  const hr = user.role === "virtual_hr";
  const base = workspacePath(user.role);
  return <div className="table-scroll"><table className="data-table interview-table">
    <caption className="sr-only">Interviews</caption>
    <thead><tr>
      <th scope="col">Candidate</th><th scope="col">Job &amp; task</th><th scope="col">Scheduled for</th>
      <th scope="col">Mode</th><th scope="col">Status</th>{hr && <th scope="col">Actions</th>}
    </tr></thead>
    <tbody>{interviews.map((interview) => {
      const Icon = modeIcons[interview.mode];
      return <tr key={interview.id}>
        <td data-label="Candidate"><div className="candidate-cell">
          <span className="avatar" aria-hidden="true">{initials(interview.candidate_name)}</span>
          <div>{interview.candidate_id === null ? <strong>{interview.candidate_name}</strong> :
            <Link className="table-link" href={base + "/candidates/" + interview.candidate_id}>{interview.candidate_name}</Link>}
            <span>{interview.candidate_email}</span></div>
        </div></td>
        <td className="task-cell" data-label="Job & task"><strong>{interview.job_title}</strong>
          {interview.task_id !== null && <Link className="sub-link" href={base + "/tasks/" + interview.task_id}>Task #{interview.task_id}</Link>}
        </td>
        <td className="task-cell" data-label="Scheduled for"><strong><Time value={interview.starts_at} /></strong><span>{interview.duration_minutes} min</span></td>
        <td data-label="Mode"><span className="mode"><Icon size={16} aria-hidden="true" />{labels[interview.mode]}</span></td>
        <td data-label="Status"><Status value={interview.status} /></td>
        {hr && <td data-label="Actions"><InterviewActions interview={interview} /></td>}
      </tr>;
    })}</tbody>
  </table></div>;
}

export function InterviewList() {
  const hr = useAccount().role === "virtual_hr";
  const [status, setStatus] = useState<InterviewStatus | "">("");
  const [offset, setOffset] = useState(0);
  const interviews = useInterviews({ status: status || undefined, limit, offset });
  return <>
    <PageHeading title="Interviews"
      description={hr ? "Schedule interviews and run simulated voice, video, or chat sessions." : "View your team’s interview schedule and session status."}
      action={hr && <InterviewEditor />} />
    <Panel>
      <div className="table-filters">
        <select className="input" aria-label="Filter interviews by status" value={status}
          onChange={(event) => { setStatus(event.target.value as InterviewStatus | ""); setOffset(0); }}>
          <option value="">All statuses</option>{interviewStatuses.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
        <span className="filter-hint">Times shown in your local timezone</span>
        {interviews.data && <span className="result-count">{interviews.data.total} {interviews.data.total === 1 ? "interview" : "interviews"}</span>}
      </div>
      {interviews.isPending && <Skeleton label="Loading interviews" />}
      {interviews.error && <ErrorNotice error={interviews.error} retry={() => void interviews.refetch()} background={!!interviews.data} />}
      {interviews.data && <>
        {interviews.data.items.length ? <InterviewTable interviews={interviews.data.items} /> :
          <Empty icon={<CalendarDays size={21} />} title={status ? "No matching interviews" : "No interviews yet"}
            description={status ? "Choose a different status to see other interviews." : hr ? "Schedule an interview to get started." : "Interviews scheduled by Virtual HR will appear here."} />}
        <Pagination total={interviews.data.total} limit={limit} offset={offset} onChange={setOffset} busy={interviews.isPlaceholderData} />
      </>}
    </Panel>
  </>;
}
