"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import type { Task } from "@/lib/contracts";
import { workspacePath } from "@/lib/display";
import { useAccount, useMembers } from "@/lib/queries";
import { PriorityBadge, Progress, Status, Time } from "../common";

export function TaskTable({ tasks, compact = false }: { tasks: Task[]; compact?: boolean }) {
  const user = useAccount();
  const employer = user.role === "employer";
  const members = useMembers(employer ? "assignees" : "employers", !compact);
  const names = new Map(members.data?.map((account) => [account.id, account.name]));
  const base = workspacePath(user.role) + "/tasks/";
  return <div className="table-scroll">
    <table className={compact ? "data-table compact-task-table" : "data-table task-table"}>
      <caption className="sr-only">{compact ? "Recent tasks" : "Tasks"}</caption>
      <thead><tr>
        <th scope="col">Task</th><th scope="col">Status</th>
        {!compact && <th scope="col">{employer ? "Assignee" : "Employer"}</th>}
        <th scope="col" className="task-priority-column">Priority</th><th scope="col">Progress</th>
        <th scope="col" className="task-due-column">Due date</th>
        <th scope="col" className="table-action"><span className="sr-only">Open</span></th>
      </tr></thead>
      <tbody>{tasks.map((task) => {
        const counterpart = employer ? task.assignee_id : task.employer_id;
        return <tr key={task.id}>
          <td className="task-cell" data-label="Task">
            <Link className="table-link" href={base + task.id}>{task.title}</Link>
            {!compact && <span>{task.description}</span>}
          </td>
          <td data-label="Status"><Status value={task.status} /></td>
          {!compact && <td data-label={employer ? "Assignee" : "Employer"}><span>{names.get(counterpart) ?? "#" + counterpart}</span></td>}
          <td className="task-priority-column" data-label="Priority"><PriorityBadge value={task.priority} /></td>
          <td data-label="Progress"><Progress value={task.progress} /></td>
          <td className="task-due-column" data-label="Due date">{task.due_at ? <Time value={task.due_at} mode="date" /> : <span className="muted">—</span>}</td>
          <td className="table-action"><Link className="icon-button" href={base + task.id} aria-label={"Open " + task.title}><ChevronRight size={16} /></Link></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}
