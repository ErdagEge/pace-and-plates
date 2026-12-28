import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/**
 * When this build started, as in 20261228130511123. It tells the versions of the app apart.
 * Next.js reads this file again in other processes, and they have to get the same answer.
 */
const version = (process.env.APP_VERSION ??= new Date().toISOString().replace(/\D/g, ""));

export default function config(phase: string): NextConfig {
  return {
    poweredByHeader: false,
    // Otherwise `next dev` writes an AGENTS.md. The notes for coding agents are in CLAUDE.md.
    agentRules: false,
    experimental: { agentUpgrade: false },
    // Without this, every build has the same ID when a host sets a deployment ID, as Vercel can.
    generateBuildId: () => version,
    env: { APP_VERSION: version },
    headers: () =>
      phase === PHASE_DEVELOPMENT_SERVER ? [] : [{ source: "/:path*", headers: securityHeaders() }],
  };
}

/** Tells the browser to load and send nothing outside of this app and its database. */
function securityHeaders() {
  const { NEXT_PUBLIC_SUPABASE_URL: database, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key } =
    process.env;
  if (!database || !key) throw new Error("The database is not set. See .env.example.");
  const policy = [
    "default-src 'self'",
    // Pages are written during the build and carry their content in inline scripts.
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    `connect-src 'self' ${database}`,
    "base-uri 'none'",
    // The app sends its forms itself. A browser that does it, because the app has not started
    // yet, would put the password into the address.
    "form-action 'none'",
    "frame-ancestors 'none'",
  ];
  return [
    { key: "Content-Security-Policy", value: policy.join("; ") },
    { key: "X-Content-Type-Options", value: "nosniff" },
  ];
}
