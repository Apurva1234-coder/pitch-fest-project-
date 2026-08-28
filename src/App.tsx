import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Camera, ClipboardList, MapPinned, ShieldCheck, HandHeart, Trophy } from "lucide-react";
import { AppShell } from "./components/AppShell";
import type { PollutionReport, PollutionSituation } from "./types";
import { listReports } from "./services/reportService";
import { apiClient } from "./services/apiClient";
import { demoResolutionEnabled, demoResolutionReports } from "./services/demoResolutionData";
import { useRouteAccessibility } from "./hooks/useRouteAccessibility";
import { isDemoBrowserStorage } from "./services/env";
import { clearLocalDemoData, DEMO_REPORTS_CHANGED_EVENT, revokeDemoObjectUrls } from "./services/demoBrowserStorage";
import { buildRankedSituationsClient } from "./utils/situationClient";

export type Route = "map" | "capture" | "my-reports" | "leaderboard" | "ngo" | "result" | "admin";

const NearbyPage = lazy(() => import("./pages/NearbyPage").then(({ NearbyPage }) => ({ default: NearbyPage })));
const ReportPage = lazy(() => import("./pages/ReportPage").then(({ ReportPage }) => ({ default: ReportPage })));
const ResultPage = lazy(() => import("./pages/ResultPage").then(({ ResultPage }) => ({ default: ResultPage })));
const MyReportsPage = lazy(() => import("./pages/MyReportsPage").then(({ MyReportsPage }) => ({ default: MyReportsPage })));
const LeaderboardPage = lazy(() => import("./pages/LeaderboardPage").then(({ LeaderboardPage }) => ({ default: LeaderboardPage })));
const NgoPage = lazy(() => import("./pages/NgoPage").then(({ NgoPage }) => ({ default: NgoPage })));
const AdminPage = lazy(() => import("./pages/AdminPage").then(({ AdminPage }) => ({ default: AdminPage })));

function RouteLoading() {
  return <div className="flex h-full min-h-[160px] items-center justify-center p-6" role="status" aria-live="polite"><span className="h-7 w-7 animate-spin rounded-full border-2 border-white/10 border-t-[var(--accent)]" /><span className="sr-only">Loading page</span></div>;
}

const navItems = [
  { route: "map"        as const, label: "Situation Map",    icon: MapPinned,    i18nKey: "nav.map" },
  { route: "capture"    as const, label: "Report Pollution", icon: Camera,       i18nKey: "nav.capture" },
  { route: "my-reports" as const, label: "My Reports",       icon: ClipboardList,i18nKey: "nav.myReports" },
  { route: "leaderboard" as const, label: "Leaderboard",     icon: Trophy },
  { route: "ngo"        as const, label: "Municipal",        icon: HandHeart },
  { route: "admin"      as const, label: "Officer",          icon: ShieldCheck,  i18nKey: "nav.officer" },
];

function routeFromLocation(): Route {
  const path = window.location.pathname;
  if (path.startsWith("/admin")) return "admin";
  const hash = window.location.hash.replace("#", "");
  if (["map", "capture", "my-reports", "leaderboard", "ngo", "result", "admin"].includes(hash)) return hash as Route;
  return "map";
}

export default function App() {
  const [route, setRoute] = useState<Route>(routeFromLocation);
  const [reports, setReports] = useState<PollutionReport[]>([]);
  const [situations, setSituations] = useState<PollutionSituation[]>([]);
  const [activeReport, setActiveReport] = useState<PollutionReport | null>(null);
  useRouteAccessibility(route);

  const refreshReports = async () => {
    try {
      const nextReports = await listReports();
      const situationResponse = isDemoBrowserStorage ? { situations: buildRankedSituationsClient(nextReports) } : await apiClient.getSituations({ limit: 20 });

      setReports(nextReports);
      setSituations(situationResponse.situations);

      return nextReports;
    } catch {
      setReports([]);
      setSituations([]);
      return [];
    }
  };

  useEffect(() => {
    if (!isDemoBrowserStorage) void import("./services/firebase").then(({ ensureAnonymousSession }) => ensureAnonymousSession()).catch(() => undefined);
    refreshReports();
    const onPop = () => setRoute(routeFromLocation());
    const onDemoReportsChanged = () => { void refreshReports(); };
    window.addEventListener("popstate", onPop);
    window.addEventListener(DEMO_REPORTS_CHANGED_EVENT, onDemoReportsChanged);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener(DEMO_REPORTS_CHANGED_EVENT, onDemoReportsChanged); revokeDemoObjectUrls(); };
  }, []);

  const navigate = (next: Route) => {
    setRoute(next);
    const target = next === "admin" ? "/admin" : `/#${next === "map" ? "" : next}`;
    window.history.pushState({}, "", target);
  };

  const stats = useMemo(() => {
    const open = reports.filter((r) => r.status !== "Resolved").length;
    const high = reports.filter((r) => ["high", "severe"].includes(r.priority)).length;
    return { open, high, total: reports.length };
  }, [reports]);

  const clearDemoData = async () => {
    if (!isDemoBrowserStorage) return;
    await clearLocalDemoData();
    setReports([]);
    setSituations([]);
    setActiveReport(null);
  };

  return (
  <AppShell navItems={navItems} activeRoute={route} onNavigate={navigate} stats={stats} onClearLocalDemoData={isDemoBrowserStorage ? clearDemoData : undefined}>
      <Suspense fallback={<RouteLoading />}>
        {route === "map" && (
          <NearbyPage reports={reports} situations={situations} focusReport={activeReport} onNavigate={navigate} />
        )}
        {route === "capture" && (
          <ReportPage
            onSubmitted={async (report) => {
              setActiveReport(report);
              setReports((cur) => [report, ...cur.filter((r) => r.id !== report.id)]);
            navigate("my-reports");
            if (!isDemoBrowserStorage) {
              const { logSafeEvent } = await import("./services/firebase");
              logSafeEvent("report_submitted", {
                  pollution_type: report.gemini?.pollution_type,
                  status: report.status,
                  priority: report.priority
                });
            }
              await refreshReports();
            }}
          />
        )}
        {route === "result" && <ResultPage report={activeReport || reports[0]} onNavigate={navigate} />}
        {route === "my-reports" && <MyReportsPage situations={situations} onNavigate={navigate} />}
        {route === "leaderboard" && <LeaderboardPage />}
        {route === "ngo" && <NgoPage reports={reports} onReportsChanged={refreshReports} onNavigate={navigate} />}
        {route === "admin" && (
          <AdminPage reports={demoResolutionEnabled && !isDemoBrowserStorage ? [...demoResolutionReports, ...reports] : reports} onReportsChanged={async () => { await refreshReports(); }} />
        )}
      </Suspense>
    </AppShell>
  );
}
