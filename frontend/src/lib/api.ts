import type {
  Account, Dashboard, Interview, InterviewAction, InterviewFilters, InterviewSlot,
  NewInterview, NewTask, Page, Task, TaskFilters, TaskMetadata, TaskProgress, TaskUpdate, User,
} from "./contracts";
import type { Candidate, CandidateDetail, CandidateFields, CandidateFilters, Opening, OpeningDetail, OpeningFields, OpeningStatus, Stage, StageEvent } from "./recruitment";

interface Issue {
  loc: Array<string | number>;
  msg: string;
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string, public readonly issues: Issue[] = []) {
    super(message);
    this.name = "ApiError";
  }
}

export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/v1" + path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(init.body == null ? {} : { "Content-Type": "application/json" }),
      },
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(0, "Unable to reach the workspace. Check your connection and try again.");
  }
  if (!response.ok) {
    const body: { detail?: string | Issue[] } | null = await response.json().catch(() => null);
    const detail = body?.detail;
    throw new ApiError(
      response.status,
      typeof detail === "string" ? detail : detail?.[0]?.msg ?? "Request failed. Try again.",
      Array.isArray(detail) ? detail : [],
    );
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function query(params: object) {
  const url = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.set(key, String(value));
  }
  return "?" + url.toString();
}

function write<T>(path: string, method: "POST" | "PATCH", body?: object) {
  return request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
}

export const api = {
  openings: (filters: { limit: number; offset: number; status?: OpeningStatus }, signal: AbortSignal) =>
    request<Page<Opening>>("/job-openings" + query(filters), { signal }),
  opening: (id: number, signal: AbortSignal) => request<OpeningDetail>("/job-openings/" + id, { signal }),
  createOpening: (data: OpeningFields) => write<Opening>("/job-openings", "POST", data),
  editOpening: (id: number, data: OpeningFields) => write<Opening>("/job-openings/" + id, "PATCH", data),
  closeOpening: (id: number) => write<Opening>("/job-openings/" + id + "/close", "POST"),
  candidates: (filters: CandidateFilters, signal: AbortSignal) => request<Page<Candidate>>("/candidates" + query(filters), { signal }),
  candidate: (id: number, signal: AbortSignal) => request<CandidateDetail>("/candidates/" + id, { signal }),
  createCandidate: (data: CandidateFields & { job_opening_id: number }) => write<Candidate>("/candidates", "POST", data),
  editCandidate: (id: number, data: CandidateFields) => write<Candidate>("/candidates/" + id, "PATCH", data),
  changeStage: (id: number, data: { stage: Stage; note: string | null }) => write<Candidate>("/candidates/" + id + "/stage", "POST", data),
  candidateHistory: (id: number, offset: number, signal: AbortSignal) =>
    request<Page<StageEvent>>("/candidates/" + id + "/history" + query({ limit: 10, offset }), { signal }),
  candidateInterviews: (id: number, offset: number, signal: AbortSignal) =>
    request<Page<Interview>>("/candidates/" + id + "/interviews" + query({ limit: 10, offset }), { signal }),
  feedback: (id: number, feedback: string) => write<Interview>("/interviews/" + id + "/feedback", "PATCH", { feedback }),
  me: (signal?: AbortSignal) => request<User>("/auth/me", { signal }),
  login: (data: { email: string; password: string }) => write<User>("/auth/login", "POST", data),
  logout: () => write<void>("/auth/logout", "POST"),
  summary: (signal: AbortSignal) => request<Dashboard>("/dashboard/summary", { signal }),
  tasks: (filters: TaskFilters, signal: AbortSignal) => request<Page<Task>>("/tasks" + query(filters), { signal }),
  task: (id: number, signal: AbortSignal) => request<Task>("/tasks/" + id, { signal }),
  updates: (id: number, limit: number, offset: number, signal: AbortSignal) =>
    request<Page<TaskUpdate>>("/tasks/" + id + "/updates" + query({ limit, offset }), { signal }),
  createTask: (data: NewTask) => write<Task>("/tasks", "POST", data),
  editTask: (id: number, data: TaskMetadata) => write<Task>("/tasks/" + id + "/metadata", "PATCH", data),
  updateTask: (id: number, data: TaskProgress) => write<Task>("/tasks/" + id, "PATCH", data),
  cancelTask: (id: number) => write<Task>("/tasks/" + id + "/cancel", "POST"),
  accounts: (kind: "assignees" | "employers", offset: number, signal: AbortSignal) =>
    request<Page<Account>>("/" + kind + query({ limit: 100, offset }), { signal }),
  interviews: (filters: InterviewFilters, signal: AbortSignal) =>
    request<Page<Interview>>("/interviews" + query(filters), { signal }),
  interview: (id: number, signal: AbortSignal) => request<Interview>("/interviews/" + id, { signal }),
  schedule: (data: NewInterview) => write<Interview>("/interviews", "POST", data),
  reschedule: (id: number, data: InterviewSlot) => write<Interview>("/interviews/" + id, "PATCH", data),
  interviewAction: (id: number, action: InterviewAction) => write<Interview>("/interviews/" + id + "/" + action, "POST"),
};

export async function allPages<T>(load: (offset: number) => Promise<Page<T>>) {
  const items: T[] = [];
  let offset = 0;
  while (true) {
    const page = await load(offset);
    items.push(...page.items);
    offset += page.items.length;
    if (page.items.length === 0 || offset >= page.total) return items;
  }
}
