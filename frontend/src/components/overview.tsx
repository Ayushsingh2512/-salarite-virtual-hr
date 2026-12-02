"use client";

import {
  ArrowRight, CalendarDays, CircleCheck, CircleDashed, CircleX, ClipboardList, Loader,
} from "lucide-react";
import Link from "next/link";

import type { Dashboard } from "@/lib/contracts";
import { labels, workspacePath } from "@/lib/display";
import { useAccount, useDashboard, useTasks } from "@/lib/queries";
import { ActivityList } from "./activity";
import { Empty, ErrorNotice, PageHeading, Panel, Skeleton, Time } from "./common";
import { modeIcons } from "./interviews/mode-icons";
import { TaskEditor } from "./tasks/editor";
import { TaskTable } from "./tasks/table";
import { StageSummary } from "./recruitment/shared";
import { Button } from "./ui/button";

function Metrics({ summary }: { summary: Dashboard }) {
  const stats = [
    { label: "Total tasks", count: summary.total_tasks, icon: ClipboardList, tone: "brand" },
    { label: "Pending", count: summary.pending_tasks, icon: CircleDashed, tone: "amber" },
    { label: "In progress", count: summary.in_progress_tasks, icon: Loader, tone: "blue" },
    { label: "Completed", count: summary.completed_tasks, icon: CircleCheck, tone: "emerald" },
    { label: "Cancelled", count: summary.cancelled_tasks, icon: CircleX, tone: "slate" },
  ];
  return <dl className="metrics">
    {stats.map(({ label, count, icon: Icon, tone }) => (
      <div className="metric" key={label}>
        <span className={"metric-icon metric-" + tone}><Icon size={18} aria-hidden="true" /></span>
        <dt>{label}</dt><dd>{count.toLocaleString()}</dd>
      </div>
    ))}
  </dl>;
}

function Upcoming({ summary }: { summary: Dashboard }) {
  const base = workspacePath(useAccount().role);
  return <Panel title="Upcoming interviews" action={<span className="count-pill">{summary.upcoming_interviews}</span>}>
    {summary.next_interviews.length === 0 ?
      <Empty icon={<CalendarDays size={21} />} title="No upcoming interviews" description="Scheduled interviews will appear here." /> :
      <ul className="upcoming-list">{summary.next_interviews.map((interview) => {
        const Icon = modeIcons[interview.mode];
        return <li key={interview.id}>
          <span className="upcoming-icon"><Icon size={17} aria-hidden="true" /></span>
          <div><strong>{interview.candidate_name}</strong><p>{interview.job_title} <span aria-hidden="true">·</span> {labels[interview.mode]}</p>
          <Time value={interview.starts_at} /></div>
        </li>;
      })}</ul>}
    <div className="panel-footer"><Link href={base + "/interviews"}>View interviews <ArrowRight size={14} /></Link></div>
  </Panel>;
}

export function Overview() {
  const user = useAccount();
  const employer = user.role === "employer";
  const dashboard = useDashboard();
  const tasks = useTasks({ limit: 5, offset: 0 });
  const base = workspacePath(user.role);
  const summary = dashboard.data;
  return <>
    <PageHeading title="Overview"
      description={employer ? "Track hiring tasks, candidate interviews, and updates from Virtual HR." : "See your hiring assignments, upcoming interviews, and recent updates."}
      action={employer ? <TaskEditor /> : <Button asChild variant="outline"><Link href={base + "/tasks"}>View assigned tasks<ArrowRight size={16} /></Link></Button>} />
    {dashboard.error && <ErrorNotice error={dashboard.error} retry={() => void dashboard.refetch()} background={!!summary} />}
    {dashboard.isPending && <Panel><Skeleton label="Loading dashboard statistics" rows={2} /></Panel>}
    {summary && <Metrics summary={summary} />}
    {summary && <Panel title="Recruitment pipeline"
      action={<Button size="small" variant="outline" asChild><Link href={base + "/pipeline"}>View pipeline<ArrowRight size={14} /></Link></Button>}>
      <div className="panel-body"><StageSummary counts={summary.candidate_counts} /></div>
    </Panel>}
    <div className="overview-grid">
      <Panel title={employer ? "Recent tasks" : "Recent assignments"} description="Most recently updated first."
        action={<Button size="small" variant="outline" asChild><Link href={base + "/tasks"}>View all<ArrowRight size={14} /></Link></Button>}>
        {tasks.isPending && <Skeleton label="Loading recent tasks" />}
        {tasks.error && <ErrorNotice error={tasks.error} retry={() => void tasks.refetch()} background={!!tasks.data} />}
        {tasks.data && (tasks.data.items.length ? <TaskTable tasks={tasks.data.items} compact /> :
          <Empty icon={<ClipboardList size={22} />} title="No tasks yet" description={employer ? "Assign your first task to get started." : "Your assignments will appear here."} />)}
      </Panel>
      {summary ? <Upcoming summary={summary} /> : dashboard.isPending && <Panel title="Upcoming interviews"><Skeleton rows={3} /></Panel>}
    </div>
    <Panel title="Recent activity" description="Task changes and progress notes."
      action={<Button size="small" variant="outline" asChild><Link href={base + "/activity"}>View activity<ArrowRight size={14} /></Link></Button>}>
      {dashboard.isPending && <Skeleton label="Loading recent activity" rows={3} />}
      {summary && <ActivityList entries={summary.recent_task_activity.slice(0, 5)} />}
      {dashboard.error && !summary && <ErrorNotice error={dashboard.error} retry={() => void dashboard.refetch()} />}
    </Panel>
  </>;
}
