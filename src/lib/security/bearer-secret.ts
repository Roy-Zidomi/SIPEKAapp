import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string) {
  return createHash("sha256").update(value, "utf8").digest();
}

export function matchesBearerSecret(authorization: string | null, expectedSecret: string) {
  if (!authorization || !expectedSecret) return false;
  return timingSafeEqual(digest(authorization), digest(`Bearer ${expectedSecret}`));
}
