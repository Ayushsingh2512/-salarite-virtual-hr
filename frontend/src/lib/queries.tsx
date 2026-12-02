"use client";

import {
  MutationCache, QueryCache, QueryClient, QueryClientProvider, hashKey, keepPreviousData, onlineManager,
  useMutation, useQuery, useQueryClient,
} from "@tanstack/react-query";
import { CheckCircle2, X } from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { allPages, api, ApiError } from "./api";
import type { InterviewFilters, TaskFilters, User } from "./contracts";

const sessionKey = ["session"] as const;
const privateKey = ["private"] as const;
const dashboardKey = ["dashboard"] as const;
const channelName = "salarite-auth";
const interval = 5_000;

function clearPrivate(client: QueryClient) {
  void client.cancelQueries({ queryKey: privateKey });
  client.removeQueries({ queryKey: privateKey });
  for (const mutation of client.getMutationCache().findAll({ mutationKey: privateKey })) {
    client.getMutationCache().remove(mutation);
  }
}

function sendSessionChange() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(channelName);
  channel.postMessage("changed");
  channel.close();
}

function createClient() {
  const expire = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      client.setQueryData<User | null>(sessionKey, null);
      clearPrivate(client);
    }
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: expire }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (mutation.options.mutationKey?.[0] === privateKey[0]) expire(error);
      },
    }),
    defaultOptions: {
      queries: { staleTime: 4_000, retry: false, refetchIntervalInBackground: false },
    },
  });
  return client;
}

const Toast = createContext<(message: string) => void>(() => {});
const Account = createContext<User | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(createClient);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = () => {
      clearPrivate(client);
      void client.resetQueries({ queryKey: sessionKey, exact: true });
    };
    return () => channel.close();
  }, [client]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function notify(message: string) {
    if (timer.current) clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(null), 4_000);
  }

  return (
    <QueryClientProvider client={client}>
      <Toast.Provider value={notify}>
        {children}
        {toast && (
          <div className="toast" role="status">
            <CheckCircle2 size={18} aria-hidden="true" />
            <span>{toast}</span>
            <button className="icon-button" type="button" onClick={() => setToast(null)} aria-label="Dismiss notification">
              <X size={16} />
            </button>
          </div>
        )}
      </Toast.Provider>
    </QueryClientProvider>
  );
}

export function AccountProvider({ user, children }: { user: User; children: ReactNode }) {
  return <Account.Provider value={user}>{children}</Account.Provider>;
}

export function useAccount() {
  const user = useContext(Account);
  if (!user) throw new Error("A workspace session is required.");
  return user;
}

async function resolveSession(client: QueryClient, signal?: AbortSignal) {
  let current: User | null;
  try {
    current = await api.me(signal);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
    current = null;
  }
  const previous = client.getQueryData<User | null>(sessionKey);
  if (previous && (previous.id !== current?.id || previous.role !== current?.role)) clearPrivate(client);
  return current;
}

export function useSession() {
  const client = useQueryClient();
  return useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => resolveSession(client, signal),
    refetchOnWindowFocus: "always",
  });
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      await client.cancelQueries({ queryKey: sessionKey });
      await api.login(credentials);
      clearPrivate(client);
      const user = await resolveSession(client);
      if (!user) throw new Error("The session could not be established. Check your cookie settings.");
      client.setQueryData(sessionKey, user);
      sendSessionChange();
      return user;
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await api.logout();
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
      }
      await client.cancelQueries({ queryKey: sessionKey });
      client.setQueryData<User | null>(sessionKey, null);
      clearPrivate(client);
      sendSessionChange();
    },
  });
}

function scope(user: User) {
  return [...privateKey, user.role, user.id] as const;
}

export function useScopedQuery<T>(
  key: readonly unknown[],
  load: (signal: AbortSignal) => Promise<T>,
  { poll = false, keep = false, enabled = true, staleTime }: {
    poll?: boolean; keep?: boolean; enabled?: boolean; staleTime?: number;
  } = {},
) {
  const user = useAccount();
  return useQuery({
    queryKey: [...scope(user), ...key],
    queryFn: ({ signal }) => load(signal),
    refetchInterval: poll ? interval : false,
    placeholderData: keep ? keepPreviousData : undefined,
    enabled,
    staleTime,
  });
}

export function useDashboard(poll = false) {
  return useScopedQuery(dashboardKey, api.summary, { poll });
}

const subscribeOnline = (notify: () => void) => onlineManager.subscribe(notify);
const isOnline = () => onlineManager.isOnline();
const isServerOnline = () => true;

export function useDashboardSync() {
  const client = useQueryClient();
  const user = useAccount();
  const summary = useDashboard(true);
  const queryHash = hashKey([...scope(user), ...dashboardKey]);
  const online = useSyncExternalStore(subscribeOnline, isOnline, isServerOnline);
  const [connectionFailures, setConnectionFailures] = useState(0);

  useEffect(() => client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.query.queryHash !== queryHash) return;
    if (event.action.type === "success") setConnectionFailures(0);
    if (event.action.type === "error") {
      const error = event.action.error;
      const connectionError = error instanceof ApiError && [0, 502, 503, 504].includes(error.status);
      setConnectionFailures((count) => connectionError ? count + 1 : 0);
    }
  }), [client, queryHash]);

  const errorStatus = summary.error instanceof ApiError ? summary.error.status : undefined;
  const paused = !online || summary.fetchStatus === "paused";
  let status: string;
  let tone: "working" | "good" | "warning" | "error";
  if (paused) {
    status = "Disconnected";
    tone = "error";
  } else if (summary.isFetching) {
    status = "Syncing";
    tone = "working";
  } else if (errorStatus === 401 || errorStatus === 403) {
    status = errorStatus === 401 ? "Sign-in required" : "Access restricted";
    tone = "error";
  } else if (summary.isError) {
    status = connectionFailures >= 2 ? "Disconnected" : summary.data ? "Stale" : "Sync unavailable";
    tone = connectionFailures >= 2 ? "error" : "warning";
  } else if (summary.data) {
    status = "Synced";
    tone = "good";
  } else {
    status = "Syncing";
    tone = "working";
  }

  return {
    status, tone, updatedAt: summary.dataUpdatedAt,
    canRetry: !paused && summary.isError && !summary.isFetching && errorStatus !== 401 && errorStatus !== 403,
    refetch: summary.refetch,
  };
}

export function useTasks(filters: TaskFilters) {
  const user = useAccount();
  return useScopedQuery(["tasks", "list", filters], (signal) => api.tasks(filters, signal), {
    poll: user.role === "employer",
    keep: true,
  });
}

export function useTask(id: number) {
  const user = useAccount();
  return useScopedQuery(["tasks", "detail", id], (signal) => api.task(id, signal), {
    poll: user.role === "employer",
  });
}

export function useTaskUpdates(id: number, limit: number, offset: number) {
  const user = useAccount();
  return useScopedQuery(["tasks", "updates", id, limit, offset], (signal) => api.updates(id, limit, offset, signal), {
    poll: user.role === "employer",
    keep: true,
  });
}

export function useMembers(kind: "assignees" | "employers", enabled = true) {
  return useScopedQuery(
    ["members", kind], (signal) => allPages((offset) => api.accounts(kind, offset, signal)),
    { enabled, staleTime: 60_000 },
  );
}

export function useTaskOptions(enabled = true) {
  return useScopedQuery(["tasks", "options"], (signal) => allPages((offset) => api.tasks({ limit: 100, offset }, signal)), {
    enabled,
    staleTime: 15_000,
  });
}

export function useInterviews(filters: InterviewFilters) {
  return useScopedQuery(["interviews", "list", filters], (signal) => api.interviews(filters, signal), {
    poll: true, keep: true,
  });
}

export function useInterview(id: number) {
  return useScopedQuery(["interviews", "detail", id], (signal) => api.interview(id, signal), { poll: true });
}

export function useWrite<T, P>(
  action: (payload: P) => Promise<T>,
  entity: "tasks" | "interviews" | "candidates" | "openings",
  success: string,
) {
  const user = useAccount();
  const client = useQueryClient();
  const notify = useContext(Toast);
  return useMutation({
    mutationKey: [...scope(user), entity],
    mutationFn: action,
    onSuccess: async () => {
      const keys = [entity, "dashboard"];
      if (entity === "interviews" || entity === "openings") keys.push("candidates");
      if (entity === "candidates") keys.push("openings");
      await Promise.all(keys.map((key) => client.invalidateQueries({ queryKey: [...scope(user), key] })));
      if (client.getQueryData<User>(sessionKey)?.id === user.id) notify(success);
    },
  });
}
