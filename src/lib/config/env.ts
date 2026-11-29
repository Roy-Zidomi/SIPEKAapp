import { z } from "zod";

// The browser bundle reads the public Supabase settings through this module. Zod
// speeds up object parsing with code built by new Function(), and probes for it
// first; under the strict Content-Security-Policy the browser reports that probe
// as a violation even though Zod falls back. In the browser it parses without it.
if (typeof window !== "undefined") z.config({ jitless: true });

const optionalString = (schema: z.ZodString) => z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  schema.optional(),
);

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

const serverSchema = publicSchema.extend({
  SUPABASE_SECRET_KEY: z.string().min(20),
  DATABASE_URL: z.string().min(20),
  APP_ORIGIN: z.url(),
  IDEMPOTENCY_HASH_SECRET: z.string().min(32),
  RATE_LIMIT_HASH_SECRET: z.string().min(32),
  CRON_SECRET: optionalString(z.string().min(32)),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(10).default(3),
  VAPID_PUBLIC_KEY: optionalString(z.string().min(40)),
  VAPID_PRIVATE_KEY: optionalString(z.string().min(20)),
  VAPID_SUBJECT: optionalString(z.string().min(5).refine(
    (value) => value.startsWith("mailto:") || value.startsWith("https://"),
    "VAPID_SUBJECT must use mailto: or https://",
  )),
});

export type PublicEnv = z.infer<typeof publicSchema>;
export type ServerEnv = z.infer<typeof serverSchema>;

let publicCache: PublicEnv | undefined;
let serverCache: ServerEnv | undefined;

// Throws a plain Error rather than a ZodError: request validation turns a
// ZodError into a 422 whose field errors would echo variable names to clients.
function parseEnv<S extends z.ZodType>(schema: S, input: Record<string, unknown>): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))].join(", ");
  throw new Error(`Invalid environment configuration: ${names}`);
}

export function isSupabaseConfigured(): boolean {
  return publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  }).success;
}

export function publicEnv(): PublicEnv {
  publicCache ??= parseEnv(publicSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return publicCache;
}

export function serverEnv(): ServerEnv {
  serverCache ??= parseEnv(serverSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
    DATABASE_URL: process.env.DATABASE_URL,
    APP_ORIGIN: process.env.APP_ORIGIN,
    IDEMPOTENCY_HASH_SECRET: process.env.IDEMPOTENCY_HASH_SECRET,
    RATE_LIMIT_HASH_SECRET: process.env.RATE_LIMIT_HASH_SECRET,
    CRON_SECRET: process.env.CRON_SECRET,
    DB_POOL_MAX: process.env.DB_POOL_MAX,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
    VAPID_SUBJECT: process.env.VAPID_SUBJECT,
  });
  return serverCache;
}
