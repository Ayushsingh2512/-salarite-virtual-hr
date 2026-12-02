import type { Role, Task } from "./contracts";

export const roleName: Record<Role, string> = { employer: "Employer", virtual_hr: "Virtual HR" };
export const labels: Record<string, string> = {
  pending: "Pending", in_progress: "In progress", completed: "Completed", cancelled: "Cancelled",
  scheduled: "Scheduled", low: "Low", medium: "Medium", high: "High", urgent: "Urgent",
  voice: "Voice", video: "Video", chat: "Chat",
};

export const workspacePath = (role: Role) => role === "employer" ? "/employer" : "/hr";

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
}

export function dateLabel(value: string, mode: "date" | "dateTime" | "time" = "date") {
  const options: Intl.DateTimeFormatOptions =
    mode === "time" ? { hour: "numeric", minute: "2-digit", second: "2-digit" } :
    mode === "dateTime" ? { dateStyle: "medium", timeStyle: "short" } :
    { month: "short", day: "numeric", year: "numeric" };
  return new Intl.DateTimeFormat(undefined, options).format(new Date(value));
}

export function localInput(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  const pad = (number: number) => String(number).padStart(2, "0");
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-")
    + "T" + [pad(date.getHours()), pad(date.getMinutes())].join(":");
}

export function isLocalDateTime(value: string) {
  const date = new Date(value);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && Number.isFinite(date.getTime()) && localInput(date) === value;
}

export function utcFromLocal(value: string, original?: string | null) {
  return original && localInput(original) === value ? original : new Date(value).toISOString();
}

export const activeTask = (task: Task) => task.status === "pending" || task.status === "in_progress";

export function recordId(value: string) {
  const id = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(id) && id > 0 ? id : null;
}
