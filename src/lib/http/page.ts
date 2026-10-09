import "server-only";

import { notFound } from "next/navigation";

import { normalizeError } from "@/lib/http/api-error";

/** Renders the 404 page when a page's data lookup reports missing data or a malformed id. */
export async function orNotFound<T>(load: Promise<T>): Promise<T> {
  try {
    return await load;
  } catch (error) {
    if (normalizeError(error).status === 404) notFound();
    throw error;
  }
}
