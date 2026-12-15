"use client";

import { usePathname } from "next/navigation";

/** Routes with their own application frame, where the website chrome stays out. */
const APP_ROUTES = ["/dashboard", "/rmi/dashboard", "/rmi/account"];

/**
 * The public header and footer belong to the website. The team dashboard and
 * the respondent dashboard have their own navigation, so inside them these are
 * left out rather than stacked on top.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (APP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;
  // The wrapper adds no box. It exists so a page with its own frame, such as the
  // assessment for someone signed in, can hide the website chrome from the very
  // first paint without waiting for the browser to run any script.
  return (
    <div data-site-chrome className="contents">
      {children}
    </div>
  );
}
