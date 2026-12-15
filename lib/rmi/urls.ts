import { site } from "@/lib/site";

/** Absolute base URL for links that travel by email. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? site.url).replace(/\/$/, "");
}

/** A respondent's own dashboard. The id and the secret token are what open it. */
export function dashboardUrl(id: string, token: string): string {
  return `${siteUrl()}/rmi/dashboard?id=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;
}
