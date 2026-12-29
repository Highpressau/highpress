// Server-side content loader for HIGHPRESS. Sanity Studio continues using
// the original client and is completely unaffected by the recovery snapshot.
import { client } from "./client";
import snapshot from "./content-snapshot.json";
import { createSnapshotReader, type ContentSnapshot, type SnapshotKey } from "./snapshot-reader";

const readSnapshot = createSnapshotReader(snapshot as unknown as ContentSnapshot);

// December's free quota resets at 00:00 UTC on 1 January (11am AEDT).
const RESET_AT = Date.UTC(2027, 0, 1);

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as {
    statusCode?: number;
    message?: string;
    response?: { statusCode?: number; body?: { error?: string } };
  };
  return (
    e.statusCode === 402 ||
    e.response?.statusCode === 402 ||
    e.response?.body?.error === "plan_limit_reached" ||
    (typeof e.message === "string" && e.message.includes("plan_limit_reached"))
  );
}

// The public site reads its frozen, published archive for the rest of
// December. After the reset it resumes the normal CMS, with cached requests.
// If Sanity still reports a quota error, keep the archive readable.
export async function websiteFetch<T = any>(
  key: SnapshotKey,
  query: string,
  params: Record<string, string> = {},
): Promise<T> {
  if (Date.now() < RESET_AT) {
    return readSnapshot(key, params.slug) as T;
  }

  try {
    return await client.fetch<T>(query, params, { next: { revalidate: 300 } });
  } catch (error) {
    if (!isQuotaError(error)) throw error;
    console.warn("HIGHPRESS: Sanity quota reached; serving saved published archive.");
    return readSnapshot(key, params.slug) as T;
  }
}
