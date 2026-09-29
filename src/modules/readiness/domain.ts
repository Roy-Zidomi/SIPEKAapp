export const readinessStatuses = ["READY", "LIMITED", "NOT_READY", "NOT_CHECKED"] as const;
export type ReadinessStatus = (typeof readinessStatuses)[number];

export type ReadinessResultValue = "PASS" | "FAIL" | "NOT_APPLICABLE";

export function deriveReadinessStatus(
  results: Array<{ result: ReadinessResultValue; isCritical: boolean }>,
): Exclude<ReadinessStatus, "NOT_CHECKED"> {
  if (results.some((item) => item.result === "FAIL" && item.isCritical)) return "NOT_READY";
  if (results.some((item) => item.result === "FAIL")) return "LIMITED";
  return "READY";
}

export const readinessStatusLabels: Record<ReadinessStatus, string> = {
  READY: "Siap digunakan",
  LIMITED: "Siap dengan keterbatasan",
  NOT_READY: "Belum siap",
  NOT_CHECKED: "Belum diperiksa",
};
