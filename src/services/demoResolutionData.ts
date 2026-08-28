import type { PollutionReport } from "../types";

const demoResolutionFlag = import.meta.env.VITE_ENABLE_DEMO_RESOLUTION_DATA;
// Local development should always exercise the shared role workflow unless a
// developer explicitly turns demo records off. Production stays opt-in.
export const demoResolutionEnabled = demoResolutionFlag === "true" || (import.meta.env.DEV && demoResolutionFlag !== "false");
type DemoStatus = "Cleanup Proof Submitted" | "Resolved";

const base = (id: string, before: string, after: string, locality: string, percent: number, distance: number, confidence: number, summary: string, status: DemoStatus = "Cleanup Proof Submitted") => ({
  id, isDemo: true, status, createdAt: "2026-07-15T09:00:00.000Z", updatedAt: status === "Resolved" ? "2026-07-16T14:00:00.000Z" : "2026-07-16T11:30:00.000Z", resolvedAt: status === "Resolved" ? "2026-07-16T14:00:00.000Z" : undefined, areaText: locality, lat: 18.6298, lng: 73.7997, evidenceStatus: "verified", evidenceScore: 92, trustLevel: "Trusted", hotspotScore: 78, priority: "high",
  imageUrl: before, media: [], userId: "demo-citizen", actionLog: [], nearby: { similarReportCount: 0, nearbyReportIds: [] }, imageHash: id, userDescription: "Demo roadside garbage report", authenticityScore: 92, authenticityFlags: [], evidenceReasons: [],
  gemini: { pollution_type: "garbage", severity: "high", public_summary: "Visible roadside garbage." }, airQuality: {},
  ngoAssignment: { ngoName: "Demo Municipal Team", assignedAt: "2026-07-15T10:00:00.000Z", status },
  cleanupProof: { afterMedia: { displayUrl: after, publicUrl: after }, submittedAt: "2026-07-16T11:30:00.000Z", uploaderId: "Demo Municipal Team", locality, lat: 18.6299, lng: 73.7996, gpsAccuracy: 14, note: "Roadside waste removed and area cleaned.", cleanupPercentage: percent, locationMatch: true, aiConfidence: confidence, remainingPollution: percent < 90 ? "Small scattered waste remains." : "No material roadside waste visible.", summary },
  statusHistory: [
    { status: "submitted", label: "Report Submitted", timestamp: "2026-07-15T09:00:00.000Z", updatedByRole: "citizen" },
    { status: "verified", label: "Evidence Verified", timestamp: "2026-07-15T09:05:00.000Z", updatedByRole: "system" },
    { status: "acknowledged", label: "Officer Acknowledged", timestamp: "2026-07-15T09:30:00.000Z", updatedByRole: "officer" },
    { status: "assigned", label: "Assigned to Municipal Team", timestamp: "2026-07-15T10:00:00.000Z", updatedByRole: "officer" },
    { status: "cleanup_in_progress", label: "Cleanup In Progress", timestamp: "2026-07-16T09:00:00.000Z", updatedByRole: "municipal" },
    { status: "cleanup_proof_submitted", label: "Cleanup Proof Submitted", timestamp: "2026-07-16T11:30:00.000Z", updatedByRole: "municipal" },
    ...(status === "Resolved" ? [{ status: "resolved", label: "Resolved", timestamp: "2026-07-16T14:00:00.000Z", updatedByRole: "officer" as const }] : [])
  ],
  ...(status === "Resolved" ? { resolutionProof: { afterMedia: { displayUrl: after, publicUrl: after }, actionTaken: "Roadside waste removed and cleanup proof approved.", resolvedBy: "Officer", resolvedAt: "2026-07-16T14:00:00.000Z", notes: "Municipal cleanup proof approved." } } : {})
} as unknown as PollutionReport);
export const demoResolutionReports = [
  base("demo-report-001", "/demo/resolution/garbage-before-1.jpg", "/demo/resolution/garbage-after-1.jpg", "Pimpri, Pune", 95, 18, .92, "The visible roadside garbage has been removed and the location appears cleaned."),
  base("demo-report-002", "/demo/resolution/garbage-before-2.jpg", "/demo/resolution/garbage-after-2.jpg", "Pimpri, Pune", 85, 24, .88, "Most visible waste has been removed and the area appears substantially cleaner.", "Resolved"),
  base("demo-report-003", "/demo/resolution/garbage-before-1.jpg", "/demo/resolution/garbage-after-1.jpg", "Demo Cleanup Site, Pune", 90, 20, .9, "Temporary demo: the roadside litter was cleared and the footpath is usable again.")
];

const DEMO_RESOLUTION_STATE_KEY = "cleanair-demo-resolution-state";
if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(window.localStorage.getItem(DEMO_RESOLUTION_STATE_KEY) || "{}");
    for (const report of demoResolutionReports) if (saved[report.id]) Object.assign(report, saved[report.id]);
  } catch { /* A malformed optional demo cache must never block the dashboard. */ }
}

/** Keeps the temporary demo workflow synchronized between Municipal, Officer and Citizen views. */
export function approveDemoResolution(report: PollutionReport) {
  const now = new Date().toISOString();
  const demo = demoResolutionReports.find((item) => item.id === report.id);
  if (!demo || demo.status === "Resolved") return demo || report;
  const resolved = {
    ...demo,
    status: "Resolved",
    priority: "resolved",
    resolvedAt: now,
    resolutionProof: { beforeMediaId: demo.primaryMediaId, afterMedia: demo.cleanupProof?.afterMedia, actionTaken: demo.cleanupProof?.actionTaken || demo.cleanupProof?.note || "Municipal cleanup proof approved", resolvedBy: "Officer", resolvedAt: now, notes: demo.cleanupProof?.note },
    statusHistory: [...(demo.statusHistory || []), { status: "resolved", label: "Resolved", timestamp: now, updatedByRole: "officer" as const }],
    actionLog: [...(demo.actionLog || []), { type: "resolved" as const, at: now, note: "Officer approved municipal cleanup proof" }]
  } as PollutionReport;
  Object.assign(demo, resolved);
  if (typeof window !== "undefined") {
    try {
      const saved = JSON.parse(window.localStorage.getItem(DEMO_RESOLUTION_STATE_KEY) || "{}");
      saved[demo.id] = demo;
      window.localStorage.setItem(DEMO_RESOLUTION_STATE_KEY, JSON.stringify(saved));
    } catch { /* Demo persistence is best-effort; real reports use the report store. */ }
  }
  return demo;
}

export function updateDemoMunicipalProgress(report: PollutionReport, status: "Accepted" | "Cleanup In Progress") {
  const now = new Date().toISOString();
  const demo = demoResolutionReports.find((item) => item.id === report.id);
  if (!demo || demo.status === "Resolved" || demo.cleanupProof) return demo || report;
  const next = {
    ...demo,
    status: status === "Accepted" ? "Accepted" : "In Progress",
    ngoAssignment: { ngoName: demo.ngoAssignment?.ngoName || "Demo Municipal Team", assignedAt: demo.ngoAssignment?.assignedAt || now, status },
    statusHistory: [...(demo.statusHistory || []), { status: status === "Accepted" ? "accepted" : "cleanup_in_progress", label: status, timestamp: now, updatedByRole: "municipal" as const }],
    actionLog: [...(demo.actionLog || []), { type: "ngo_progress_updated" as const, at: now, note: status }]
  } as PollutionReport;
  Object.assign(demo, next);
  if (typeof window !== "undefined") {
    try { const saved = JSON.parse(window.localStorage.getItem(DEMO_RESOLUTION_STATE_KEY) || "{}"); saved[demo.id] = demo; window.localStorage.setItem(DEMO_RESOLUTION_STATE_KEY, JSON.stringify(saved)); } catch { /* Demo persistence is best-effort. */ }
  }
  return demo;
}
