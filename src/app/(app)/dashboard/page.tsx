"use client";

import { useCallback, useEffect, useState } from "react";
import { LogIn } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { ADMIN_UUID } from "@/app/lib/constants";
import { useAuth, AuthLoadingSkeleton } from "@/components/auth-provider";
import {
  DashboardTabs,
  getDashboardTabId,
  getDashboardTabPanelId,
  isDashboardTab,
  type DashboardTab,
} from "@/components/dashboard/dashboard-tabs";
import { DietQualityView } from "@/components/dashboard/diet-quality-view";
import { MaintenanceView } from "@/components/dashboard/maintenance-view";
import { StatsView, type LogEntry } from "@/components/dashboard/stats-view";
import { useLogCache } from "@/components/log-cache-provider";

type Profile = { id: string; display_name: string | null };

const TAB_SUBTITLES: Record<DashboardTab, string> = {
  overview: "Track weight, macro, and calorie trends over time.",
  maintenance:
    "Estimate the daily calories where your weight trend stays stable.",
  "diet-quality":
    "Compare weekly macro calories and average daily protein grams.",
};

export default function DashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchTab = searchParams.get("tab");
  const tab: DashboardTab = isDashboardTab(searchTab) ? searchTab : "overview";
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

  const setTab = useCallback(
    (newTab: DashboardTab) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", newTab);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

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
      .then((data: LogEntry[]) => setAdminLogs(data))
      .finally(() => setAdminFetching(false));
  }, [isAdmin, selectedUserId]);

  const usingAdminProfile = isAdmin && selectedUserId !== "";
  const logs = usingAdminProfile ? adminLogs : ownLogs;
  const fetching = usingAdminProfile ? adminFetching : ownFetching;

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

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {TAB_SUBTITLES[tab]}
          </p>
          {isAdmin && (
            <p className="text-xs text-muted-foreground mt-1 uppercase tracking-widest">
              Admin view
            </p>
          )}
        </div>
        {isAdmin && (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="profile-select"
              className="text-xs text-muted-foreground"
            >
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
        )}
      </div>

      <DashboardTabs value={tab} onChange={setTab} />

      <section
        id={getDashboardTabPanelId(tab)}
        role="tabpanel"
        aria-labelledby={getDashboardTabId(tab)}
      >
        {tab === "overview" ? (
          <StatsView logs={logs} fetching={fetching} />
        ) : tab === "maintenance" ? (
          <MaintenanceView logs={logs} fetching={fetching} />
        ) : (
          <DietQualityView logs={logs} fetching={fetching} />
        )}
      </section>
    </div>
  );
}
