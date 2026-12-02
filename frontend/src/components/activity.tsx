"use client";

import { Activity, CircleCheck, ClipboardPlus, MessageSquare, RotateCw } from "lucide-react";
import Link from "next/link";

import type { RecentActivity, TaskUpdate } from "@/lib/contracts";
import { labels, workspacePath } from "@/lib/display";
import { useAccount, useDashboard } from "@/lib/queries";
import { Empty, ErrorNotice, PageHeading, Panel, Skeleton, Time } from "./common";
import { CandidateTimeline } from "./recruitment/candidate-detail";

function eventName(update: TaskUpdate) {
  if (update.previous_status === null) return "Task assigned";
  if (update.previous_status !== update.status) {
    return update.status === "completed" ? "Task completed" : "Status changed to " + labels[update.status].toLowerCase();
  }
  if (update.previous_progress !== update.progress) return "Progress updated to " + update.progress + "%";
  return "Note added";
}

export function ActivityList({ entries }: { entries: (TaskUpdate | RecentActivity)[] }) {
  const user = useAccount();
  if (!entries.length) return <Empty icon={<Activity size={20} />} title="No activity yet" description="Task changes and notes will appear here." />;
  return <ol className="activity-list">{entries.map((entry) => {
    const Icon = entry.previous_status === null ? ClipboardPlus : entry.status === "completed" ? CircleCheck :
      entry.note && entry.previous_progress === entry.progress && entry.previous_status === entry.status ? MessageSquare : RotateCw;
    return <li key={entry.id} className="activity-item">
      <span className="activity-icon"><Icon size={16} aria-hidden="true" /></span>
      <div className="activity-body">
        <div className="activity-title"><strong>{eventName(entry)}</strong>
          {"task_title" in entry && <Link href={workspacePath(user.role) + "/tasks/" + entry.task_id}>{entry.task_title}</Link>}
        </div>
        {"author_name" in entry && entry.author_name && <p className="activity-note">{entry.author_name}</p>}
        {entry.note && <p className="activity-note">{entry.note}</p>}
      </div>
      <Time value={entry.created_at} />
    </li>;
  })}</ol>;
}

export function ActivityPage() {
  const dashboard = useDashboard();
  return <>
    <PageHeading title="Activity" description="Follow task updates and candidate stage changes in your workspace." />
    <Panel title="Recent candidate activity" description="Five newest recruitment updates.">
      {dashboard.isPending && <Skeleton label="Loading candidate activity" />}
      {dashboard.error && <ErrorNotice error={dashboard.error} retry={() => void dashboard.refetch()} background={!!dashboard.data} />}
      {dashboard.data && <CandidateTimeline items={dashboard.data.recent_candidate_activity} />}
    </Panel>
    <Panel title="Recent task activity" description="Up to 10 updates, newest first.">
      {dashboard.isPending && <Skeleton label="Loading activity" />}
      {dashboard.error && <ErrorNotice error={dashboard.error} retry={() => void dashboard.refetch()} background={!!dashboard.data} />}
      {dashboard.data && <ActivityList entries={dashboard.data.recent_task_activity} />}
    </Panel>
  </>;
}
