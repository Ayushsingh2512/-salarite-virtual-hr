"use client";

import {
  ArrowRight, BriefcaseBusiness, CalendarDays, CircleCheck, ClipboardList,
  ClockAlert, Gavel, Loader, MessageSquareText, UsersRound, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import type { Dashboard, DecisionCandidate, OverviewCandidate, QueueTask } from "@/lib/contracts";
import { labels } from "@/lib/display";
import { useAccount, useDashboard, useTasks } from "@/lib/queries";
import { ActivityList } from "./activity";
import { Empty, ErrorNotice, Panel, PriorityBadge, Progress, Skeleton, Status, Time } from "./common";
import { InterviewEditor } from "./interviews/editor";
import { InterviewFeedback } from "./interviews/feedback";
import { modeIcons } from "./interviews/mode-icons";
import { OpeningEditor } from "./recruitment/openings";
import { StageBadge, StageSummary } from "./recruitment/shared";
import { TaskEditor } from "./tasks/editor";
import { TaskTable } from "./tasks/table";
import { Button } from "./ui/button";

type Metric = { label: string; count: number; icon: LucideIcon; tone: string };
type OverviewProps = { summary: Dashboard | undefined; status: ReactNode };

const welcomeDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function WelcomeBanner({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const { name } = useAccount();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const localDate = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");

  return <header className="welcome-banner">
    <div className="welcome-copy">
      <h1>{title}</h1>
      <time dateTime={localDate} className="welcome-date"><CalendarDays size={15} aria-hidden="true" />{welcomeDate.format(now)}</time>
      <h2>{greeting}, {name}</h2>
      <p>{description}</p>
      <div className="welcome-actions">{children}</div>
    </div>
  </header>;
}

function Metrics({ stats }: { stats: Metric[] }) {
  return <dl className="metrics">{stats.map(({ label, count, icon: Icon, tone }) => (
    <div className="metric" key={label}>
      <span className={"metric-icon metric-" + tone}><Icon size={18} aria-hidden="true" /></span>
      <dt>{label}</dt><dd><span className="metric-value" key={count}>{count.toLocaleString()}</span></dd>
    </div>
  ))}</dl>;
}

function ViewLink({ href, label }: { href: string; label: string }) {
  return <Button size="small" variant="outline" asChild>
    <Link href={href}>{label}<ArrowRight size={14} aria-hidden="true" /></Link>
  </Button>;
}

function CandidateRows({ items, base }: { items: (OverviewCandidate | DecisionCandidate)[]; base: string }) {
  return <ul className="activity-list">{items.map((candidate) => <li key={candidate.id} className="activity-item">
    <div className="activity-body">
      <Link className="table-link" href={base + "/candidates/" + candidate.id}>{candidate.full_name}</Link>
      <p className="activity-note">{candidate.job_title}</p>
      {"interview_completed" in candidate && candidate.interview_completed && <p className="activity-note">Interview completed</p>}
    </div>
    <StageBadge stage={candidate.stage} />
  </li>)}</ul>;
}

function EmployerTasks() {
  const tasks = useTasks({ limit: 5, offset: 0 });
  return <Panel title="Assigned task progress" description="Most recently updated assignments."
    action={<ViewLink href="/employer/tasks" label="View tasks" />}>
    {tasks.isPending && <Skeleton label="Loading assigned tasks" />}
    {tasks.error && <ErrorNotice error={tasks.error} retry={() => void tasks.refetch()} background={!!tasks.data} />}
    {tasks.data && (tasks.data.items.length ? <TaskTable tasks={tasks.data.items} compact /> :
      <Empty icon={<ClipboardList size={22} />} title="No assigned tasks" description="Assign a task to Virtual HR to start tracking its progress." />)}
  </Panel>;
}

function EmployerDashboard({ summary, status }: OverviewProps) {
  const oversight = summary?.employer_overview;
  const stats: Metric[] = summary ? [
    ...(oversight ? [{ label: "Active openings", count: oversight.open_openings, icon: BriefcaseBusiness, tone: "brand" }] : []),
    { label: "Assigned tasks", count: summary.total_tasks, icon: ClipboardList, tone: "slate" },
    { label: "Tasks in progress", count: summary.in_progress_tasks, icon: Loader, tone: "blue" },
    { label: "Tasks completed", count: summary.completed_tasks, icon: CircleCheck, tone: "emerald" },
    { label: "Hiring decisions", count: summary.candidate_counts.interviewing, icon: Gavel, tone: "amber" },
  ] : [];
  return <>
    <WelcomeBanner title="Hiring overview" description="Here's what's happening with your recruitment team today.">
      <OpeningEditor /><TaskEditor overview />
    </WelcomeBanner>
    {status}
    {summary && <Metrics stats={stats} />}
    <div className="overview-grid">
      <EmployerTasks />
      {oversight && <Panel title="Hiring decisions" description="Candidates in Interviewing, with completed interviews first."
        action={<ViewLink href="/employer/pipeline" label="View pipeline" />}>
        {oversight.decision_candidates.length ?
          <CandidateRows items={oversight.decision_candidates} base="/employer" /> :
          <Empty icon={<Gavel size={21} />} title="No decisions waiting" description="Candidates appear here when they reach Interviewing." />}
      </Panel>}
    </div>
    {summary && <Panel title="Recruitment pipeline"
      action={<ViewLink href="/employer/job-openings" label="View openings" />}>
      <div className="panel-body"><StageSummary counts={summary.candidate_counts} /></div>
    </Panel>}
    {oversight && <Panel title="Recent Virtual HR activity" description="Progress updates and notes on your assigned tasks."
      action={<ViewLink href="/employer/activity" label="View activity" />}>
      <ActivityList entries={oversight.recent_hr_activity} />
    </Panel>}
  </>;
}

function TaskQueue({ tasks }: { tasks: QueueTask[] }) {
  return <Panel title="Prioritized task queue" description="Overdue tasks first, then priority and due date."
    action={<ViewLink href="/hr/tasks" label="View tasks" />}>
    {tasks.length ? <ol className="activity-list">{tasks.map((task) => (
      <li key={task.id} className="activity-item">
        <div className="activity-body">
          <div className="activity-title">
            <Link className="table-link" href={"/hr/tasks/" + task.id}>{task.title}</Link>
            <PriorityBadge value={task.priority} /><Status value={task.status} />
          </div>
          <p className={task.overdue ? "activity-note queue-overdue" : "activity-note"}>
            {task.due_at ? <>{task.overdue ? "Overdue · " : "Due · "}<Time value={task.due_at} /></> : "No due date"}
          </p>
        </div>
        <Progress value={task.progress} />
      </li>
    ))}</ol> :
      <Empty icon={<ClipboardList size={22} />} title="No open assignments" description="New tasks will appear here when an employer assigns them." />}
  </Panel>;
}

function Upcoming({ summary }: { summary: Dashboard }) {
  return <Panel title="Upcoming interviews" action={<span className="count-pill">{summary.upcoming_interviews}</span>}>
    {summary.next_interviews.length === 0 ?
      <Empty icon={<CalendarDays size={21} />} title="No upcoming interviews" description="Your scheduled interviews will appear here." /> :
      <ul className="upcoming-list">{summary.next_interviews.map((interview) => {
        const Icon = modeIcons[interview.mode];
        return <li key={interview.id}>
          <span className="upcoming-icon"><Icon size={17} aria-hidden="true" /></span>
          <div><Link className="table-link" href={"/hr/interviews/" + interview.id + "/call"}>{interview.candidate_name}</Link>
            <p>{interview.job_title} · {labels[interview.mode]}</p><Time value={interview.starts_at} /></div>
        </li>;
      })}</ul>}
    <div className="panel-footer"><Link href="/hr/interviews">View interviews <ArrowRight size={14} aria-hidden="true" /></Link></div>
  </Panel>;
}

function HRDashboard({ summary, status }: OverviewProps) {
  const work = summary?.hr_overview;
  const next = work?.task_queue.find((task) => task.status === "in_progress") ?? work?.task_queue[0];
  const stats: Metric[] = summary ? [
    { label: "Open assignments", count: summary.pending_tasks + summary.in_progress_tasks, icon: ClipboardList, tone: "brand" },
    ...(work ? [{ label: "Overdue tasks", count: work.overdue_tasks, icon: ClockAlert, tone: "amber" }] : []),
    { label: "Upcoming interviews", count: summary.upcoming_interviews, icon: CalendarDays, tone: "blue" },
    { label: "Candidates to screen", count: summary.candidate_counts.applied + summary.candidate_counts.screening, icon: UsersRound, tone: "brand" },
    ...(work ? [{ label: "Feedback pending", count: work.pending_feedback, icon: MessageSquareText, tone: "amber" }] : []),
  ] : [];
  return <>
    <WelcomeBanner title="Your work queue" description="Manage your assigned tasks, connect with candidates and keep hiring moving forward.">
      <InterviewEditor /><Button asChild variant="outline">
        <Link href={next ? "/hr/tasks/" + next.id : "/hr/tasks"}>
          {next ? (next.status === "pending" ? "Open next task" : "Update task progress") : "View assigned tasks"}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </Button>
    </WelcomeBanner>
    {status}
    {summary && <Metrics stats={stats} />}
    {summary && <div className="overview-grid">
      {work && <TaskQueue tasks={work.task_queue} />}
      <Upcoming summary={summary} />
    </div>}
    {work && <div className="overview-grid">
      <Panel title="Candidates to screen" description="Applied and screening candidates, oldest updates first."
        action={<ViewLink href="/hr/candidates" label="View candidates" />}>
        {work.screening_candidates.length ? <CandidateRows items={work.screening_candidates} base="/hr" /> :
          <Empty icon={<UsersRound size={21} />} title="Screening queue is clear" description="New applications will appear here." />}
      </Panel>
      <Panel title="Interview feedback" description="Your completed sessions awaiting feedback.">
        {work.feedback_queue.length ? <ul className="activity-list">{work.feedback_queue.map((interview) => (
          <li key={interview.id} className="activity-item">
            <div className="activity-body">
              <Link className="table-link" href={"/hr/interviews/" + interview.id + "/call"}>{interview.candidate_name}</Link>
              <p className="activity-note">{interview.job_title}</p>
              <div className="ats-interview-actions"><InterviewFeedback interview={interview} /></div>
            </div>
          </li>
        ))}</ul> :
          <Empty icon={<MessageSquareText size={21} />} title="No feedback pending" description="Completed sessions without feedback will appear here." />}
      </Panel>
    </div>}
  </>;
}

export function Overview() {
  const user = useAccount();
  const dashboard = useDashboard();
  const status = <>
    {dashboard.error && <ErrorNotice error={dashboard.error} retry={() => void dashboard.refetch()} background={!!dashboard.data} />}
    {dashboard.isPending && <Panel><Skeleton label="Loading dashboard statistics" rows={2} /></Panel>}
  </>;
  const DashboardView = user.role === "employer" ? EmployerDashboard : HRDashboard;
  return <div className="overview-page"><DashboardView summary={dashboard.data} status={status} /></div>;
}
