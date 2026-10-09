export const loanStatuses = [
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "ON_LOAN",
  "RETURNED",
  "RETURNED_WITH_ISSUE",
  "EXPIRED",
] as const;

export type LoanStatus = (typeof loanStatuses)[number];

export const assetConditions = ["EXCELLENT", "GOOD", "FAIR", "DAMAGED"] as const;
export type AssetCondition = (typeof assetConditions)[number];

export function isFinalLoanStatus(status: LoanStatus) {
  return ["REJECTED", "CANCELLED", "RETURNED", "RETURNED_WITH_ISSUE", "EXPIRED"].includes(status);
}
