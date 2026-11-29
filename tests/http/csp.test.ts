import { describe, expect, it } from "vitest";

import nextConfig from "../../next.config";
import { contentSecurityPolicy, createNonce } from "@/lib/security/csp";

function directives(policy: string) {
  return new Map(policy.split("; ").map((directive) => {
    const [name, ...values] = directive.split(" ");
    return [name, values] as const;
  }));
}

describe("Content-Security-Policy", () => {
  it("menjalankan script hanya dengan nonce permintaan itu, tanpa unsafe-inline atau eval di produksi", () => {
    const policy = directives(contentSecurityPolicy({ nonce: "abc123", supabaseUrl: "https://project.supabase.co", development: false }));
    expect(policy.get("script-src")).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(policy.get("worker-src")).toEqual(["'self'"]);
    expect(policy.get("object-src")).toEqual(["'none'"]);
    expect(policy.get("frame-ancestors")).toEqual(["'none'"]);
    expect(policy.get("base-uri")).toEqual(["'self'"]);
    expect(policy.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
  });

  it("mengizinkan eval hanya di mode pengembangan", () => {
    const policy = directives(contentSecurityPolicy({ nonce: "n", development: true }));
    expect(policy.get("script-src")).toContain("'unsafe-eval'");
    expect(policy.get("script-src")).not.toContain("'unsafe-inline'");
  });

  it("membuka Supabase HTTPS beserta realtime, dan meminta upgrade ke HTTPS", () => {
    const policy = directives(contentSecurityPolicy({ nonce: "n", supabaseUrl: "https://project.supabase.co/rest/v1", development: false }));
    expect(policy.get("connect-src")).toEqual(["'self'", "https://project.supabase.co", "wss://project.supabase.co"]);
    expect(policy.get("img-src")).toEqual(["'self'", "data:", "blob:", "https://project.supabase.co"]);
    expect(policy.has("upgrade-insecure-requests")).toBe(true);
  });

  it("tidak meminta upgrade untuk Supabase lokal lewat HTTP, dan mengabaikan alamat yang rusak", () => {
    const local = directives(contentSecurityPolicy({ nonce: "n", supabaseUrl: "http://127.0.0.1:54321", development: true }));
    expect(local.get("connect-src")).toEqual(["'self'", "http://127.0.0.1:54321"]);
    expect(local.has("upgrade-insecure-requests")).toBe(false);
    const broken = directives(contentSecurityPolicy({ nonce: "n", supabaseUrl: "bukan url", development: false }));
    expect(broken.get("connect-src")).toEqual(["'self'"]);
  });

  it("membuat nonce acak yang berbeda untuk setiap permintaan", () => {
    const nonces = new Set(Array.from({ length: 50 }, createNonce));
    expect(nonces.size).toBe(50);
    for (const nonce of nonces) expect(nonce).toMatch(/^[A-Za-z0-9+/]{24}$/);
  });

  it("tidak lagi mengirim kebijakan statis dari next.config, yang dulu mengizinkan unsafe-inline", async () => {
    const rules = await nextConfig.headers!();
    const keys = rules.flatMap((rule) => rule.headers.map((header) => header.key));
    expect(keys).not.toContain("Content-Security-Policy");
    expect(keys).toContain("X-Content-Type-Options");
  });
});
