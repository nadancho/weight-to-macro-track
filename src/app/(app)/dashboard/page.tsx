"use client";

import { useEffect, useState } from "react";
import { LogIn } from "lucide-react";
import Link from "next/link";

import { ADMIN_UUID } from "@/app/lib/constants";
import { useAuth, AuthLoadingSkeleton } from "@/components/auth-provider";
import { StatsView, type LogEntry } from "@/components/dashboard/stats-view";
import { useLogCache } from "@/components/log-cache-provider";

type Profile = { id: string; display_name: string | null };

export default function DashboardPage() {
  const { isAuthenticated, authResolved, userId } = useAuth();
  const { logs: cachedLogs, initialized } = useLogCache();
  const isAdmin = userId === ADMIN_UUID;

  // Own logs — read directly from unified cache
  const ownLogs: LogEntry[] = cachedLogs;
  const ownFetching = !initialized;

  // Admin state
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [adminLogs, setAdminLogs] = useState<LogEntry[]>([]);
  const [adminFetching, setAdminFetching] = useState(false);

  // Fetch profiles if admin
  useEffect(() => {
    if (!isAdmin) return;
    fetch("/api/admin/profiles")
      .then((response) => response.json())
      .then((data: Profile[]) => {
        setProfiles(data);
        if (data.length > 0) setSelectedUserId(data[0].id);
      });
  }, [isAdmin]);

  // Fetch selected user's logs (admin only — not cached)
  useEffect(() => {
    if (!isAdmin || !selectedUserId) return;
    setAdminFetching(true);
    fetch(`/api/admin/logs?userId=${selectedUserId}`)
      .then((response) => response.json())
      .then(setAdminLogs)
      .finally(() => setAdminFetching(false));
  }, [isAdmin, selectedUserId]);

  if (!authResolved) return <AuthLoadingSkeleton />;

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
        <p className="text-muted-foreground">Sign in to view your dashboard.</p>
        <Link
          href="/auth"
          className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          <LogIn className="h-4 w-4" />
          Sign in
        </Link>
      </div>
    );
  }

  if (isAdmin) {
    const selected = profiles.find((profile) => profile.id === selectedUserId);
    return (
      <div className="space-y-6">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-xs text-muted-foreground mt-1 uppercase tracking-widest">
              Admin view
            </p>
          </div>
          {/* Profile selector */}
          <div className="flex flex-col gap-1">
            <label htmlFor="profile-select" className="text-xs text-muted-foreground">
              Viewing profile
            </label>
            <select
              id="profile-select"
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring min-w-[180px]"
            >
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {profile.display_name ?? profile.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <StatsView
          logs={adminLogs}
          fetching={adminFetching}
          title={selected?.display_name ?? undefined}
        />
      </div>
    );
  }

  return <StatsView logs={ownLogs} fetching={ownFetching} title="Dashboard" />;
}
