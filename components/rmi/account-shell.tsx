"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { DashboardShell, Icon, SIDEBAR_ROW, type NavGroup, type SideAction } from "./dashboard/shell";
import { RespondentLogoutButton } from "./respondent-logout-button";

/**
 * The frame for a signed in respondent who is not inside one assessment: the
 * same sidebar and top bar as the dashboard, with their contact in place of an
 * organisation, and starting an assessment always one press away.
 */
export function AccountShell({
  contact,
  count,
  mode = "account",
  adminSwitch = null,
  children,
}: {
  /** The masked email or number they signed in with. */
  contact: string;
  count: number;
  /** "assessment" is the form itself: starting another from here would be circular. */
  mode?: "account" | "assessment";
  /** Set when the signed-in contact also has a dashboard account: the way to the admin side. */
  adminSwitch?: { href: string; live: boolean } | null;
  children: ReactNode;
}) {
  const groups: NavGroup[] = [
    {
      label: "Account",
      items: [
        {
          id: "assessments",
          label: "Assessments",
          icon: "overview",
          meta: count > 0 ? String(count) : undefined,
        },
      ],
    },
  ];

  const actions: SideAction[] =
    mode === "assessment"
      ? []
      : [{ kind: "link", label: "Start an assessment", icon: "edit", href: "/rmi/assessment" }];

  return (
    <DashboardShell
      groups={groups}
      active="assessments"
      onSelect={() => {}}
      hrefFor={() => "/rmi/account"}
      organisation="Your account"
      reference={contact}
      statusLabel={count === 0 ? "None yet" : `${count} assessment${count === 1 ? "" : "s"}`}
      actions={actions}
      exitHref={mode === "assessment" ? "/rmi/account" : undefined}
      account={
        <div>
          <p className="truncate px-3 pb-1 text-[0.75rem] text-bone-50/45">
            Signed in as <span className="text-bone-50/70">{contact}</span>
          </p>
          {adminSwitch && (
            <Link href={adminSwitch.href} className={SIDEBAR_ROW}>
              <Icon name="switch" className="h-[1.125rem] w-[1.125rem] shrink-0" />
              <span>Switch to admin side</span>
            </Link>
          )}
          <RespondentLogoutButton bare className={`${SIDEBAR_ROW} cursor-pointer`}>
            <Icon name="logout" className="h-[1.125rem] w-[1.125rem] shrink-0" />
            <span>Log out</span>
          </RespondentLogoutButton>
        </div>
      }
      topRight={
        <Link
          href={mode === "assessment" ? "/rmi/account" : "/rmi/assessment"}
          className="inline-flex h-9 items-center rounded-full bg-forest-900 px-5 text-[0.875rem] font-medium text-bone-50 transition-[background-color,transform] duration-150 hover:bg-forest-800 active:scale-[0.97]"
        >
          {mode === "assessment" ? "Save and exit" : "Start assessment"}
        </Link>
      }
    >
      {children}
    </DashboardShell>
  );
}
