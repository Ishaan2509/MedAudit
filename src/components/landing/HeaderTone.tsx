"use client";

import { useEffect } from "react";

/**
 * On pages that open with a dark hero (marked `data-header-dark`), the header starts transparent and
 * light-on-dark (pure CSS, so there is no flash). Once the hero has scrolled under the header, this flips
 * the header to its usual ivory style.
 */
export function HeaderTone() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const hero = document.querySelector<HTMLElement>("[data-header-dark]");
    if (!header || !hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        header.dataset.tone = entry.isIntersecting ? "dark" : "light";
      },
      { rootMargin: "-72px 0px -100% 0px" },
    );
    observer.observe(hero);
    return () => {
      observer.disconnect();
      delete header.dataset.tone;
    };
  }, []);
  return null;
}
