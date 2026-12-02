import type { Candidate, CandidateActivity, StageCounts } from "./recruitment";

export const roles = ["employer", "virtual_hr"] as const;
export const taskStatuses = ["pending", "in_progress", "completed", "cancelled"] as const;
export const priorities = ["low", "medium", "high", "urgent"] as const;
export const interviewStatuses = ["scheduled", "in_progress", "completed", "cancelled"] as const;
export const modes = ["voice", "video", "chat"] as const;

export type Role = (typeof roles)[number];
export type TaskStatus = (typeof taskStatuses)[number];
export type Priority = (typeof priorities)[number];
export type InterviewStatus = (typeof interviewStatuses)[number];
export type Mode = (typeof modes)[number];

export interface Account {
  id: number;
  email: string;
  name: string;
  role: Role;
}

export interface User extends Account {
  created_at: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  employer_id: number;
  assignee_id: number;
  job_opening_id: number | null;
  priority: Priority;
  status: TaskStatus;
  progress: number;
  due_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskUpdate {
  id: number;
  task_id: number;
  author_id: number;
  previous_status: TaskStatus | null;
  previous_progress: number | null;
  status: TaskStatus;
  progress: number;
  note: string | null;
  created_at: string;
}

export interface Interview {
  id: number;
  employer_id: number;
  scheduled_by_id: number;
  task_id: number | null;
  candidate_id: number | null;
  feedback: string | null;
  candidate_name: string;
  candidate_email: string;
  job_title: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  mode: Mode;
  status: InterviewStatus;
  created_at: string;
  updated_at: string;
}

export interface RecentActivity extends TaskUpdate {
  task_title: string;
  author_name?: string;
}

export type OverviewCandidate = Pick<Candidate, "id" | "full_name" | "job_title" | "stage" | "updated_at">;
export type DecisionCandidate = OverviewCandidate & { interview_completed: boolean };
export type QueueTask = Task & { overdue: boolean };

export interface Dashboard {
  role: Role;
  total_tasks: number;
  pending_tasks: number;
  in_progress_tasks: number;
  completed_tasks: number;
  cancelled_tasks: number;
  upcoming_interviews: number;
  next_interviews: Interview[];
  recent_task_activity: RecentActivity[];
  candidate_counts: StageCounts;
  recent_candidate_activity: CandidateActivity[];
  employer_overview?: {
    open_openings: number;
    decision_candidates: DecisionCandidate[];
    recent_hr_activity: RecentActivity[];
  } | null;
  hr_overview?: {
    overdue_tasks: number;
    task_queue: QueueTask[];
    screening_candidates: OverviewCandidate[];
    pending_feedback: number;
    feedback_queue: Interview[];
  } | null;
}

export interface TaskFilters {
  limit?: number;
  offset?: number;
  q?: string;
  status?: TaskStatus;
  priority?: Priority;
  job_opening_id?: number;
}

export interface InterviewFilters {
  limit?: number;
  offset?: number;
  status?: InterviewStatus;
}

export interface TaskMetadata {
  title: string;
  description: string;
  priority: Priority;
  due_at: string | null;
  job_opening_id?: number | null;
}

export type NewTask = TaskMetadata & { assignee_id: number };
export type TaskProgress = { progress: number; note?: string } | { status: "in_progress" | "completed" };

export interface InterviewSlot {
  starts_at: string;
  duration_minutes: number;
  mode: Mode;
}

export interface NewInterview extends InterviewSlot {
  employer_id: number;
  task_id: number | null;
  candidate_id?: number | null;
  candidate_name: string;
  candidate_email: string;
  job_title: string;
}

export type InterviewAction = "start" | "complete" | "cancel";
