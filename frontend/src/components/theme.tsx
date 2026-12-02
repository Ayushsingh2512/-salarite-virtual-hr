"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

export function AppThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem
      storageKey="salarite-theme" disableTransitionOnChange>
      {children}
    </ThemeProvider>
  );
}

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  // Storage is only available after hydration. Keep the server markup stable.
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);

  return (
    <select className="theme-select" aria-label="Color theme"
      value={mounted ? theme ?? "system" : "system"} disabled={!mounted}
      onChange={(event) => setTheme(event.target.value)}>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
      <option value="system">System</option>
    </select>
  );
}
