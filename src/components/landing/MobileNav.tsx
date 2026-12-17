"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { NAV_LINKS, ROUTES } from "./site";
import { InstallApp } from "@/components/pwa/InstallApp";

/** Mobile menu: a disclosure button that opens a panel below the header. Escape closes it and returns focus. */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div className="xl:hidden">
      <button
        ref={buttonRef}
        type="button"
        className="grid h-11 w-11 place-items-center rounded-full text-[var(--hdr-strong)] hover:bg-[var(--hdr-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hdr-strong)]"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute inset-x-0 top-[72px] max-h-[calc(100dvh-72px)] overflow-y-auto border-b border-forest/10 bg-ivory px-5 pb-6 pt-2 shadow-[0_18px_30px_rgba(22,78,64,0.08)] sm:px-8"
      >
        <nav aria-label="Mobile">
          <ul className="divide-y divide-forest/10">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} onClick={close} className="block py-3.5 text-base font-medium text-ink hover:text-forest">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link href={ROUTES.login} onClick={close} className="grid h-12 place-items-center rounded-full border border-forest/25 bg-white text-sm font-semibold text-forest">
            Login
          </Link>
          <Link href={ROUTES.signup} onClick={close} className="grid h-12 place-items-center rounded-full bg-forest text-sm font-semibold text-white">
            Get Started
          </Link>
        </div>
        <div className="mt-3 text-center"><InstallApp className="h-12 w-full justify-center !rounded-full !text-sm" /></div>
      </div>
    </div>
  );
}
