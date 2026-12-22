"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/ui/logo";

/**
 * The frame around a signed in respondent's dashboard: a fixed left sidebar on
 * wide screens, the same sidebar as a drawer on phones, and a slim top bar.
 * The marketing header and footer are left out of these routes (see SiteChrome),
 * so this is the only navigation on the page.
 */

export type IconName =
  | "overview"
  | "gaps"
  | "audit"
  | "climate"
  | "cbk"
  | "people"
  | "edit"
  | "report"
  | "export"
  | "logout"
  | "login"
  | "switch"
  | "website";

const ICONS: Record<IconName, string> = {
  overview: "M3 3h6v6H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 11h6v6H3z",
  gaps: "M10 2v16M2 10h16M10 6a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  audit: "M5 2h7l4 4v12H5zM12 2v4h4M8 12l2 2 3-4",
  climate: "M4 16c0-7 4-12 12-12 0 8-5 12-12 12zM4 16l7-7",
  cbk: "M3 8l7-5 7 5M5 8v7M9 8v7M13 8v7M3 17h14",
  people: "M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1 17c0-3 3-5 6-5s6 2 6 5M14 4a3 3 0 0 1 0 5M15 12c2 .5 4 2 4 5",
  edit: "M3 17l1-4L14 3l3 3L7 16zM12 5l3 3",
  report: "M5 2h10v16H5zM8 6h4M8 10h4M8 14h2",
  export: "M10 3v10M6 9l4 4 4-4M3 17h14",
  logout: "M8 3H4v14h4M13 6l4 4-4 4M17 10H8",
  login: "M12 3h4v14h-4M7 6l-4 4 4 4M3 10h9",
  switch: "M4 7h11l-3-3M16 13H5l3 3",
  website: "M12 4l-6 6 6 6",
};

export function Icon({ name, className = "h-[1.125rem] w-[1.125rem]" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export type NavItem = {
  id: string;
  label: string;
  icon: IconName;
  /** A short figure on the right: a count, a percentage. */
  meta?: string;
  /** A dot instead of a figure, for "there is something in here". */
  dot?: boolean;
  disabled?: boolean;
};

export type NavGroup = { label: string; items: NavItem[] };

export type SideAction =
  | { kind: "link"; label: string; icon: IconName; href: string }
  | { kind: "button"; label: string; icon: IconName; onClick: () => void };

/**
 * What a page inside the shell can ask of it. A long form can take the top bar
 * away on wide screens to give the questions the height, and offer a way out
 * from wherever it keeps its own controls.
 */
type ShellControls = { setBare: (bare: boolean) => void; exitHref?: string };
const ShellContext = createContext<ShellControls | null>(null);

/** The link a form inside the shell should offer to leave and come back later, if the shell has one. */
export function useShellExit(): string | undefined {
  return useContext(ShellContext)?.exitHref;
}

/** While `bare` is true the top bar is hidden at desktop width. Phones keep it for the menu. */
export function useBareShellBar(bare: boolean) {
  const controls = useContext(ShellContext);
  const set = controls?.setBare;
  useEffect(() => {
    if (!set || !bare) return;
    set(true);
    return () => set(false);
  }, [set, bare]);
}

type ShellProps = {
  /** Where "save and exit" goes for a form inside the shell. */
  exitHref?: string;
  groups: NavGroup[];
  active: string;
  onSelect: (id: string) => void;
  hrefFor: (id: string) => string;
  organisation: string;
  reference: string;
  statusLabel: string;
  actions: SideAction[];
  /** Whoever is signed in, for the foot of the sidebar; null when they came in by link. */
  account: ReactNode;
  /** Right side of the top bar. */
  topRight?: ReactNode;
  children: ReactNode;
};

const ITEM =
  "group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[0.875rem] transition-colors duration-150 motion-reduce:transition-none";

export function DashboardShell({
  groups,
  active,
  onSelect,
  hrefFor,
  organisation,
  reference,
  statusLabel,
  actions,
  account,
  topRight,
  exitHref,
  children,
}: ShellProps) {
  const [open, setOpen] = useState(false);
  const [bare, setBare] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  // The drawer is modal: the page behind it neither scrolls nor takes focus, and
  // Escape (or widening the window past the sidebar breakpoint) closes it.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const behind = document.querySelectorAll<HTMLElement>("[data-shell-main]");
    behind.forEach((el) => el.setAttribute("inert", ""));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      // After the page behind has been made live again, or the focus is refused.
      setTimeout(() => menuButton.current?.focus(), 0);
    };
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.body.style.overflow = "";
      behind.forEach((el) => el.removeAttribute("inert"));
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const sidebar = (
    <SidebarBody
      groups={groups}
      active={active}
      hrefFor={hrefFor}
      onSelect={(id) => {
        setOpen(false);
        onSelect(id);
      }}
      organisation={organisation}
      reference={reference}
      statusLabel={statusLabel}
      actions={actions}
      account={account}
      onAction={() => setOpen(false)}
    />
  );

  return (
    <ShellContext.Provider value={{ setBare, exitHref }}>
    <div className="min-h-screen bg-bone-100">
      {/* Desktop sidebar */}
      <aside
        aria-label="Dashboard"
        className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-forest-900 text-bone-100 lg:flex"
      >
        {sidebar}
      </aside>

      {/* Phone drawer. Always mounted so it can slide, inert while shut. */}
      <div
        className={`fixed inset-0 z-50 lg:hidden ${open ? "" : "pointer-events-none"}`}
        aria-hidden={!open}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close menu"
          onClick={() => {
            setOpen(false);
            setTimeout(() => menuButton.current?.focus(), 0);
          }}
          className={`absolute inset-0 bg-forest-950/55 transition-opacity duration-300 motion-reduce:transition-none ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <aside
          id="dashboard-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Dashboard menu"
          inert={!open}
          className={`absolute inset-y-0 left-0 flex w-[min(18rem,86vw)] flex-col overscroll-contain bg-forest-900 text-bone-100 transition-transform duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {sidebar}
        </aside>
      </div>

      <div data-shell-main className="lg:pl-64">
        <div
          className={`sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-forest-900/8 bg-bone-100/90 px-4 backdrop-blur-md sm:px-8 ${
            bare ? "lg:hidden" : ""
          }`}
        >
          <button
            ref={menuButton}
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="dashboard-drawer"
            className="-ml-1 flex h-11 w-11 items-center justify-center rounded-full text-forest-900 transition-colors hover:bg-forest-900/6 lg:hidden"
          >
            <span className="sr-only">Open menu</span>
            <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M3 6h14M3 10h14M3 14h14" />
            </svg>
          </button>
          <Link href="/" aria-label="Rejuvenate Responsibly website" className="lg:hidden">
            <LogoMark className="h-7 w-7" />
          </Link>
          <p className="min-w-0 flex-1 truncate text-[0.875rem] font-medium text-forest-900/70 lg:text-forest-900/55">
            <span className="hidden lg:inline">Rate My Impact · </span>
            {organisation}
          </p>
          <div className="flex shrink-0 items-center gap-2">{topRight}</div>
        </div>

        <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-8 sm:pt-10">{children}</div>
      </div>
    </div>
    </ShellContext.Provider>
  );
}

function SidebarBody({
  groups,
  active,
  hrefFor,
  onSelect,
  organisation,
  reference,
  statusLabel,
  actions,
  account,
  onAction,
}: Omit<ShellProps, "topRight" | "children"> & { onAction: () => void }) {
  return (
    <>
      <div className="flex h-14 shrink-0 items-center px-5">
        <Link href="/" aria-label="Rejuvenate Responsibly website" className="rounded-lg">
          <Logo tone="bone" className="[&_svg]:h-8 [&_svg]:w-8" />
        </Link>
      </div>

      <div className="mx-3 mt-2 rounded-xl bg-bone-50/6 px-3.5 py-3">
        <p className="truncate text-[0.9375rem] font-medium text-bone-50">{organisation}</p>
        <p className="mt-1 flex items-center gap-2 text-[0.75rem] text-bone-50/55">
          <span className="font-[family-name:var(--font-serif)] tracking-wide">{reference}</span>
          <span aria-hidden>·</span>
          <span>{statusLabel}</span>
        </p>
      </div>

      <nav
        aria-label="Dashboard sections"
        className="mt-5 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-width:thin]"
      >
        {groups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="px-3 pb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-bone-50/40">
              {group.label}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const current = item.id === active;
                const body = (
                  <>
                    <Icon name={item.icon} className="h-[1.125rem] w-[1.125rem] shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.meta && (
                      <span className="text-[0.75rem] tabular-nums text-bone-50/45">{item.meta}</span>
                    )}
                    {item.dot && (
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-lime-400" />
                    )}
                  </>
                );
                return (
                  <li key={item.id} className="relative">
                    {item.disabled ? (
                      <span
                        aria-disabled="true"
                        title="Available once you submit your assessment"
                        className={`${ITEM} cursor-not-allowed text-bone-50/30`}
                      >
                        {body}
                      </span>
                    ) : (
                      <a
                        href={hrefFor(item.id)}
                        aria-current={current ? "page" : undefined}
                        onClick={(e) => {
                          // Plain clicks switch in place; modified clicks still open a new tab.
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                          e.preventDefault();
                          onSelect(item.id);
                        }}
                        className={`${ITEM} ${
                          current
                            ? "bg-bone-50/12 text-bone-50"
                            : "text-bone-50/70 hover:bg-bone-50/7 hover:text-bone-50"
                        }`}
                      >
                        {body}
                      </a>
                    )}
                    {current && (
                      <span
                        aria-hidden
                        className="absolute left-0 top-2.5 bottom-2.5 w-0.5 rounded-full bg-lime-400"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {actions.length > 0 && (
          <div className="mb-2">
            <p className="px-3 pb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-bone-50/40">
              Your assessment
            </p>
            <ul className="flex flex-col gap-0.5">
              {actions.map((a) => (
                <li key={a.label}>
                  {a.kind === "link" ? (
                    <Link
                      href={a.href}
                      onClick={onAction}
                      className={`${ITEM} text-bone-50/70 hover:bg-bone-50/7 hover:text-bone-50`}
                    >
                      <Icon name={a.icon} className="h-[1.125rem] w-[1.125rem] shrink-0" />
                      <span className="truncate">{a.label}</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onAction();
                        a.onClick();
                      }}
                      className={`${ITEM} text-bone-50/70 hover:bg-bone-50/7 hover:text-bone-50`}
                    >
                      <Icon name={a.icon} className="h-[1.125rem] w-[1.125rem] shrink-0" />
                      <span className="truncate">{a.label}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-bone-50/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {account}
      </div>
    </>
  );
}

/** Row styling the sidebar foot shares with its own buttons and links. */
export const SIDEBAR_ROW = `${ITEM} text-bone-50/70 hover:bg-bone-50/7 hover:text-bone-50`;
