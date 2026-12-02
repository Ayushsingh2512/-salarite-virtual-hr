"use client";

import { ClipboardList, Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { priorities, taskStatuses, type Priority, type TaskStatus } from "@/lib/contracts";
import { labels } from "@/lib/display";
import { useAccount, useTasks } from "@/lib/queries";
import { Empty, ErrorNotice, PageHeading, Pagination, Panel, Skeleton, TextInput } from "../common";
import { Button } from "../ui/button";
import { TaskEditor } from "./editor";
import { TaskTable } from "./table";

const limit = 10;

export function TaskList() {
  const employer = useAccount().role === "employer";
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<TaskStatus | "">("");
  const [priority, setPriority] = useState<Priority | "">("");
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => { setQ(search.trim()); setOffset(0); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const tasks = useTasks({ limit, offset, q, status: status || undefined, priority: priority || undefined });
  const filtered = !!(search || status || priority);
  function reset() { setSearch(""); setQ(""); setPriority(""); setStatus(""); setOffset(0); }

  return <>
    <PageHeading title={employer ? "Tasks" : "Assigned tasks"}
      description={employer ? "Assign hiring tasks and track progress with Virtual HR." : "Manage your hiring assignments and keep the employer updated."}
      action={employer && <TaskEditor />} />
    <Panel>
      <div className="table-filters">
        <div className="search-field"><Search size={17} aria-hidden="true" />
          <TextInput aria-label="Search tasks" placeholder="Search tasks…" type="search" value={search} maxLength={160}
            onChange={(event) => setSearch(event.target.value)} />
        </div>
        <select className="input" aria-label="Filter tasks by status" value={status}
          onChange={(event) => { setStatus(event.target.value as TaskStatus | ""); setOffset(0); }}>
          <option value="">All statuses</option>{taskStatuses.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
        <select className="input" aria-label="Filter tasks by priority" value={priority}
          onChange={(event) => { setPriority(event.target.value as Priority | ""); setOffset(0); }}>
          <option value="">All priorities</option>{priorities.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
        {filtered && <Button variant="ghost" onClick={reset}><X size={15} /> Clear</Button>}
        {tasks.data && <span className="result-count">{tasks.data.total} {tasks.data.total === 1 ? "task" : "tasks"}</span>}
      </div>
      {tasks.isPending && <Skeleton label="Loading tasks" />}
      {tasks.error && <ErrorNotice error={tasks.error} retry={() => void tasks.refetch()} background={!!tasks.data} />}
      {tasks.data && <>
        {tasks.data.items.length ? <TaskTable tasks={tasks.data.items} /> :
          <Empty icon={<ClipboardList size={21} />} title={filtered ? "No matching tasks" : "No tasks yet"}
            description={filtered ? "Try another search or clear your filters." : employer ? "Create a task to get your recruitment work started." : "Tasks will appear here when an employer assigns them."}
            action={filtered && <Button variant="outline" onClick={reset}>Clear filters</Button>} />}
        <Pagination total={tasks.data.total} limit={limit} offset={offset} onChange={setOffset} busy={tasks.isPlaceholderData} />
      </>}
    </Panel>
  </>;
}
