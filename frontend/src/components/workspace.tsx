"use client";

import {
  Activity, BriefcaseBusiness, CalendarDays, ChevronRight, ClipboardList, Columns3, LayoutGrid, LogOut, Menu,
  PanelLeftClose, PanelLeftOpen, RefreshCw, UsersRound, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { messageOf } from "@/lib/api";
import { initials, roleName, workspacePath } from "@/lib/display";
import { AccountProvider, useAccount, useDashboardSync, useLogout, useSession } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { Brand, ErrorNotice, PrototypeLabel, Skeleton, Submit, Time } from "./common";
import { ThemeSelector } from "./theme";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";

const navigation = [
  { suffix: "", label: "Overview", icon: LayoutGrid },
  { suffix: "/job-openings", label: "Job openings", icon: BriefcaseBusiness, detail: "Opening details" },
  { suffix: "/candidates", label: "Candidates", icon: UsersRound, detail: "Candidate details" },
  { suffix: "/pipeline", label: "Recruitment pipeline", icon: Columns3 },
  { suffix: "/tasks", label: "Tasks", icon: ClipboardList, detail: "Task details" },
  { suffix: "/interviews", label: "Interviews", icon: CalendarDays, detail: "Interview room" },
  { suffix: "/activity", label: "Activity", icon: Activity },
];

export function RouteWait({ error, retry }: { error?: unknown; retry?: () => void }) {
  return <main className="route-wait"><div className="login-top"><Brand /><PrototypeLabel /></div><div className="panel">
    {error ? <ErrorNotice error={error} retry={retry} /> : <Skeleton label="Checking your session" rows={3} />}
  </div></main>;
}

export function Landing() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.data !== undefined) router.replace(session.data ? workspacePath(session.data.role) : "/login");
  }, [router, session.data]);
  return <RouteWait error={session.error} retry={() => void session.refetch()} />;
}

export function Workspace({ workspace, children }: { workspace: string; children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const user = session.data;
  const home = user ? workspacePath(user.role) : null;

  useEffect(() => {
    if (user === null) router.replace("/login");
    else if (home && home !== "/" + workspace) router.replace(home);
  }, [router, home, user, workspace]);

  if (!user || home !== "/" + workspace) {
    return <RouteWait error={session.error} retry={() => void session.refetch()} />;
  }

  return <AccountProvider user={user}><Chrome key={user.role + user.id}>{children}</Chrome></AccountProvider>;
}

function Sidebar({ collapsed, onNavigate, dismiss }: {
  collapsed?: boolean; onNavigate?: () => void; dismiss?: () => void;
}) {
  const user = useAccount();
  const pathname = usePathname();
  const base = workspacePath(user.role);
  const logout = useLogout();
  return (
    <>
      <div className="sidebar-brand">
        <Link href={base} onClick={onNavigate} className="brand-link" aria-label="Salarite overview"><Brand collapsed={collapsed} /></Link>
        {dismiss && <Button variant="ghost" size="icon" aria-label="Close navigation" onClick={dismiss}><X size={19} /></Button>}
      </div>
      <div className={cn("workspace-selector", collapsed && "workspace-selector-collapsed")} aria-label={roleName[user.role] + " workspace"}>
        <span className="workspace-icon">{user.role === "employer" ? "E" : "HR"}</span>
        {!collapsed && <div><strong>{roleName[user.role]} workspace</strong><span>Hiring coordination</span></div>}
      </div>
      {!collapsed && <p className="nav-label">Workspace</p>}
      <nav className="sidebar-nav" aria-label="Workspace">
        {navigation.map(({ suffix, label, icon: Icon }) => {
          const path = base + suffix;
          const active = pathname === path || (!!suffix && pathname.startsWith(path + "/"));
          return <Link key={path} href={path} title={collapsed ? label : undefined}
            onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("nav-item", active && "nav-active", collapsed && "nav-collapsed")}>
            <Icon size={18} aria-hidden="true" /><span className={collapsed ? "sr-only" : undefined}>{label}</span>
          </Link>;
        })}
      </nav>
      <div className="sidebar-bottom">
        {logout.error && <p className="small-error" role="alert">{messageOf(logout.error)}</p>}
        <div className={cn("profile", collapsed && "profile-collapsed")}>
          <span className="avatar" aria-hidden="true">{initials(user.name)}</span>
          {!collapsed && <div className="profile-name"><strong title={user.name}>{user.name}</strong><span>{roleName[user.role]}</span></div>}
          <Submit variant="ghost" size="icon" pending={logout.isPending} onClick={() => logout.mutate()}
            title="Sign out" aria-label="Sign out">
            {!logout.isPending && <LogOut size={17} />}
          </Submit>
        </div>
      </div>
    </>
  );
}

function SyncBadge() {
  const { status, tone, updatedAt, canRetry, refetch } = useDashboardSync();
  return <div className="sync" data-tone={tone} role="group" aria-label="Dashboard synchronization">
    <span className="sync-dot" aria-hidden="true" /><strong>{status}</strong>
    <span className="sr-only" role="status">{tone === "error" || tone === "warning" ? status : ""}</span>
    {!!updatedAt && <span className="sync-time">Updated <Time value={new Date(updatedAt).toISOString()} mode="time" /></span>}
    {canRetry && <Button variant="ghost" size="icon" title="Retry sync" aria-label="Retry sync" onClick={() => void refetch()}>
      <RefreshCw size={15} aria-hidden="true" />
    </Button>}
  </div>;
}

function Chrome({ children }: { children: ReactNode }) {
  const user = useAccount();
  const base = workspacePath(user.role);
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const category = navigation.find(({ suffix }) => suffix && (pathname === base + suffix || pathname.startsWith(base + suffix + "/")));
  const detail = category && pathname !== base + category.suffix
    ? category.detail : null;

  return (
    <div className={cn("workspace", collapsed && "workspace-collapsed")}>
      <a className="skip-link" href="#workspace-content">Skip to content</a>
      <aside className="sidebar"><Sidebar collapsed={collapsed} /></aside>
      <div className="workspace-main">
        <header className="topbar">
          <div className="topbar-left">
            <Modal drawer open={drawer} onOpenChange={setDrawer} title="Workspace navigation" description="Navigate your Salarite workspace."
              trigger={<Button variant="ghost" size="icon" className="mobile-menu" aria-label="Open navigation"><Menu size={21} /></Button>}>
              <Sidebar onNavigate={() => setDrawer(false)} dismiss={() => setDrawer(false)} />
            </Modal>
            <Button variant="ghost" size="icon" className="desktop-collapse" onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
              {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
            </Button>
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              <Link href={base}>Workspace</Link><ChevronRight size={14} aria-hidden="true" />
              {detail && category ? <>
                <Link href={base + category.suffix}>{category.label}</Link><ChevronRight size={14} aria-hidden="true" />
                <span aria-current="page">{detail}</span>
              </> : <span aria-current="page">{category?.label ?? "Overview"}</span>}
            </nav>
          </div>
          <div className="topbar-meta"><PrototypeLabel compact /><SyncBadge /><ThemeSelector /></div>
        </header>
        <main key={pathname} id="workspace-content" className="content" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
