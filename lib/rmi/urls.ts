import { baseUrl } from "@/lib/seo";

/**
 * Absolute base URL for links that travel by email. On Vercel it is the address
 * of the deployment that is sending, so a survey or report link opens the build
 * that created it, not an older server on the public domain. A custom domain,
 * once attached to the project, takes over by itself. Anywhere else it is
 * NEXT_PUBLIC_SITE_URL.
 */
export function siteUrl(): string {
  return baseUrl();
}

/** A respondent's own dashboard. The id and the secret token are what open it. */
export function dashboardUrl(id: string, token: string): string {
  return `${siteUrl()}/rmi/dashboard?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;
}
