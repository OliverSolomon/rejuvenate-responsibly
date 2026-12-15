"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/**
 * Ends the respondent's sign in. By default a ghost button; with `bare` it is a
 * plain button that takes its look from `className` and shows `children`, so the
 * dashboard sidebar can style it as one of its own rows.
 */
export function RespondentLogoutButton({
  className,
  bare = false,
  children,
}: {
  className?: string;
  bare?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch("/api/rmi/login/logout", { method: "POST" }).catch(() => undefined);
    router.push("/rmi/login");
    router.refresh();
  }

  if (bare) {
    return (
      <button type="button" className={className} disabled={busy} onClick={logout}>
        {children ?? (busy ? "Logging out…" : "Log out")}
      </button>
    );
  }

  return (
    <Button variant="ghost" size="sm" className={className} disabled={busy} onClick={logout}>
      {busy ? "Logging out…" : "Log out"}
    </Button>
  );
}
