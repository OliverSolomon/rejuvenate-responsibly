"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Logo } from "@/components/ui/logo";
import { nav, site } from "@/lib/site";

/**
 * Routes whose first screen is a dark photograph. The header rides on top of
 * those transparently; everywhere else it carries its own bone surface.
 */
const OVERLAY_ROUTES = ["/", "/rmi"];

/** Widest viewport where the menu button is used instead of the full bar. */
const DESKTOP = "(min-width: 1024px)";

const EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";
const FRAME = `transition-[padding,background-color,border-color] duration-500 ${EASE} motion-reduce:transition-none`;

/**
 * Whether a respondent is signed in, read from the plain flag cookie the sign in
 * sets (the session itself is httpOnly). Cookies raise no event, so there is
 * nothing to subscribe to: it is read on every render, and navigating after
 * sign in or out renders again. The server and first client render say no, so
 * markup matches before hydration.
 */
const noSubscription = () => () => {};
const readFlag = () => document.cookie.split("; ").includes("rmi_signed_in=1");
const useSignedIn = () => useSyncExternalStore(noSubscription, readFlag, () => false);

export function SiteHeader({ whatsapp }: { whatsapp?: string }) {
  const pathname = usePathname();
  const signedIn = useSignedIn();
  const accountHref = signedIn ? "/rmi/account" : "/rmi/login";
  const accountLabel = signedIn ? "Dashboard" : "Log in";
  const [pastHero, setPastHero] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);

  // The menu is open only for the route it was opened on, so navigating closes
  // it without an effect reaching in to reset the flag.
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === pathname;
  const setOpen = (next: boolean) => setOpenFor(next ? pathname : null);

  const isOverlayRoute = OVERLAY_ROUTES.includes(pathname);
  const overlay = isOverlayRoute && !pastHero;
  // The open menu is dark, so the bar above it reads as it does over a photograph.
  const dark = overlay || open;

  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.72);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // While the menu is open: the page behind it neither scrolls nor takes focus,
  // Escape closes it and hands focus back to the button, and widening the window
  // past the menu breakpoint closes it rather than leaving the page locked.
  useEffect(() => {
    if (!open) return;

    document.body.style.overflow = "hidden";
    const behind = document.querySelectorAll<HTMLElement>("main, footer");
    behind.forEach((el) => el.setAttribute("inert", ""));

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenFor(null);
      burger.current?.focus();
    };
    const wide = window.matchMedia(DESKTOP);
    const onWide = () => wide.matches && setOpenFor(null);

    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.body.style.overflow = "";
      behind.forEach((el) => el.removeAttribute("inert"));
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const outline = dark
    ? "border-bone-50/25 text-bone-50 hover:border-bone-50/60"
    : "border-forest-900/15 text-forest-900 hover:border-forest-900/40";

  const whatsappHref = whatsapp || site.whatsapp;

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      {/* The bar sits above the menu panel so the logo and the close button stay
          reachable while it is open. */}
      <div
        className={`relative z-10 ${FRAME} ${
          overlay || open ? "px-2 pt-2 sm:px-3 sm:pt-3" : "px-0 pt-0"
        }`}
      >
        <div
          className={`${FRAME} border-b ${
            open
              ? "border-transparent bg-transparent"
              : overlay
                ? "border-transparent bg-transparent"
                : "border-forest-900/10 bg-bone-100"
          }`}
        >
          <div
            className={`${FRAME} ${
              overlay || open
                ? "px-5 sm:px-10 lg:px-14"
                : "mx-auto max-w-7xl px-5 sm:px-8"
            }`}
          >
            <div
              className={`flex items-center justify-between gap-4 ${FRAME} ${
                overlay || open ? "py-5 sm:py-6" : "py-3"
              }`}
            >
              <Link href="/" aria-label="Rejuvenate Responsibly, home" className="shrink-0">
                <Logo tone={dark ? "bone" : "forest"} />
              </Link>

              {/* Desktop: the links share one pill, the current page is the filled chip. */}
              <nav
                aria-label="Primary"
                className={`hidden items-center gap-0.5 rounded-full border p-1 backdrop-blur-md lg:flex ${FRAME} ${
                  dark
                    ? "border-bone-50/15 bg-bone-50/10"
                    : "border-forest-900/10 bg-forest-900/[0.04]"
                }`}
              >
                {nav.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-full px-3.5 py-1.5 text-[0.875rem] font-medium whitespace-nowrap transition-colors duration-200 motion-reduce:transition-none ${
                        dark
                          ? active
                            ? "bg-bone-50 text-forest-950"
                            : "text-bone-50/75 hover:bg-bone-50/10 hover:text-bone-50"
                          : active
                            ? "bg-forest-900 text-bone-50"
                            : "text-forest-900/70 hover:bg-forest-900/6 hover:text-forest-900"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label="Message us on WhatsApp"
                  className={`hidden h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 xl:flex ${outline}`}
                >
                  <WhatsAppIcon className="h-4.5 w-4.5" />
                </a>

                <Link
                  href={accountHref}
                  className={`hidden h-10 items-center rounded-full border px-5 text-[0.875rem] font-medium transition-colors duration-200 sm:inline-flex ${outline}`}
                >
                  {accountLabel}
                </Link>

                <Link
                  href="/rmi/assessment"
                  className={`group hidden h-10 items-center gap-2.5 rounded-full pl-5 pr-4 text-[0.875rem] font-medium text-bone-50 transition-[background-color,transform] duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] sm:inline-flex ${
                    dark ? "bg-forest-950 hover:bg-forest-900" : "bg-forest-900 hover:bg-forest-800"
                  } ${open ? "ring-1 ring-bone-50/20" : ""}`}
                >
                  Start assessment
                  <Arrow className="h-3.5 w-4 text-lime-400 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>

                <button
                  ref={burger}
                  type="button"
                  onClick={() => setOpen(!open)}
                  aria-expanded={open}
                  aria-controls="mobile-nav"
                  className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-200 lg:hidden ${
                    dark ? "border-bone-50/25" : "border-forest-900/15"
                  }`}
                >
                  <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
                  <span aria-hidden className="relative block h-3 w-4.5">
                    <span
                      className={`absolute left-0 h-px w-full transition-[top,transform,background-color] duration-300 motion-reduce:transition-none ${
                        dark ? "bg-bone-50" : "bg-forest-900"
                      } ${open ? "top-1.5 rotate-45" : "top-0"}`}
                    />
                    <span
                      className={`absolute left-0 h-px w-full transition-[top,transform,background-color] duration-300 motion-reduce:transition-none ${
                        dark ? "bg-bone-50" : "bg-forest-900"
                      } ${open ? "top-1.5 -rotate-45" : "top-3"}`}
                    />
                  </span>
                </button>
              </div>
            </div>

            {/* Hairline under the row, only while the header is on the photograph */}
            <div
              aria-hidden
              className={`h-px bg-bone-50/20 transition-opacity duration-500 ${
                overlay && !open ? "opacity-100" : "opacity-0"
              }`}
            />
          </div>
        </div>
      </div>

      {/* Menu panel. Always mounted so it can animate; inert and invisible when shut. */}
      <div
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        inert={!open}
        className={`fixed inset-0 flex flex-col overflow-y-auto overscroll-contain bg-forest-900 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-24 text-bone-100 transition-[clip-path,visibility] duration-[450ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none sm:px-8 lg:hidden ${
          open
            ? "visible [clip-path:inset(0_0_0_0)]"
            : "invisible [clip-path:inset(0_0_100%_0)] delay-0"
        }`}
      >
        <nav aria-label="Mobile" className="flex flex-col">
          {nav.map((item, i) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                style={{ transitionDelay: open ? `${120 + i * 45}ms` : "0ms" }}
                className={`flex items-baseline gap-4 border-b border-bone-50/10 py-4 transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none sm:py-5 ${
                  open ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
                }`}
              >
                <span className="w-6 shrink-0 text-[0.75rem] tabular-nums text-bone-50/35" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={`display text-[1.875rem] leading-tight sm:text-4xl ${
                    active ? "text-lime-400" : "text-bone-50"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-3 pt-10">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex h-12 items-center justify-center gap-2.5 rounded-full text-[0.9375rem] text-bone-50/75 transition-colors duration-200 hover:text-bone-50"
          >
            <WhatsAppIcon className="h-4.5 w-4.5" />
            Message us on WhatsApp
          </a>
          <Link
            href={accountHref}
            className="inline-flex h-13 items-center justify-center rounded-full border border-bone-50/30 px-6 font-medium text-bone-50 transition-[background-color,transform] duration-200 hover:bg-bone-50/8 active:scale-[0.98]"
          >
            {accountLabel}
          </Link>
          <Link
            href="/rmi/assessment"
            className="inline-flex h-13 items-center justify-center rounded-full bg-lime-500 px-6 font-medium text-forest-950 transition-[background-color,transform] duration-200 hover:bg-lime-400 active:scale-[0.98]"
          >
            Start your assessment
          </Link>
        </div>
      </div>
    </header>
  );
}

function Arrow({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d="M1 8h17M12 2l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.38a9.86 9.86 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.13-2.9-7A9.82 9.82 0 0 0 12.04 2zm0 1.82c2.16 0 4.19.84 5.72 2.37a8.03 8.03 0 0 1 2.37 5.72c0 4.46-3.63 8.08-8.09 8.08a8.05 8.05 0 0 1-4.11-1.13l-.3-.17-3.05.8.81-2.98-.19-.31a8.02 8.02 0 0 1-1.23-4.29c0-4.46 3.63-8.09 8.09-8.09zm-2.4 4.23c-.16 0-.42.06-.64.3-.22.24-.85.83-.85 2.02s.87 2.34.99 2.5c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.19 1.11.16 1.53.1.47-.07 1.43-.59 1.63-1.15.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28-.24-.12-1.43-.71-1.65-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.53-1.32-.75-1.8-.19-.44-.38-.38-.53-.39l-.45-.01z" />
    </svg>
  );
}
