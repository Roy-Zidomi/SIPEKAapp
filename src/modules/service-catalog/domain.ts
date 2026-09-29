export const serviceDomainCodes = ["FACILITY", "IT_SUPPORT", "LEARNING_SUPPORT"] as const;

export type ServiceDomainCode = (typeof serviceDomainCodes)[number];

export const serviceDomainLabels: Record<ServiceDomainCode, string> = {
  FACILITY: "Fasilitas",
  IT_SUPPORT: "Teknologi Informasi",
  LEARNING_SUPPORT: "Teknologi Pembelajaran",
};

export function isHelpdeskDomain(code: ServiceDomainCode) {
  return code !== "FACILITY";
}
