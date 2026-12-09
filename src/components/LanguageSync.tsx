"use client";
import { useEffect } from "react";
import { useLanguage } from "@/lib/i18n-store";
import { isTranslatable, translate } from "@/lib/i18n/translate";

/**
 * Switches the whole interface between English and Hindi without touching each page: it rewrites visible text and a few
 * attributes in place (and keeps doing so as pages change), remembering the English so switching back is exact.
 * Text inside <textarea>, <code>, or anything marked data-no-translate (for example letters drafted for a hospital) is left alone.
 */
const ATTRS = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "NOSCRIPT", "CODE", "PRE"]);

type Original = { orig: string; out: string };
// Module-level so switching back to English can restore what an earlier run translated.
const texts = new WeakMap<Node, Original>();
const attrs = new WeakMap<Element, { [name: string]: Original }>();

export function LanguageSync() {
  const language = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language === "Hindi" ? "hi" : "en";
    const debug = typeof window !== "undefined" && window.localStorage.getItem("medaudit-i18n-debug") === "1";
    const missing = new Set<string>();
    if (debug) (window as unknown as { __untranslated?: Set<string> }).__untranslated = missing;

    const apply = (value: string) => {
      const out = translate(value, language);
      if (debug && language === "Hindi" && out === value && isTranslatable(value)) missing.add(value.replace(/\s+/g, " ").trim());
      return out;
    };
    const doText = (node: Node) => {
      const value = node.nodeValue ?? "";
      const known = texts.get(node);
      if (known && value === known.out) {
        if (language !== "Hindi") { node.nodeValue = known.orig; texts.delete(node); }
        return;
      }
      if (known) texts.delete(node);
      if (!isTranslatable(value)) return;
      const out = apply(value);
      if (out !== value) { texts.set(node, { orig: value, out }); node.nodeValue = out; }
    };
    const doAttr = (el: Element, name: string) => {
      const value = el.getAttribute(name);
      if (value === null) return;
      const known = attrs.get(el)?.[name];
      if (known && value === known.out) {
        if (language !== "Hindi") { el.setAttribute(name, known.orig); delete attrs.get(el)![name]; }
        return;
      }
      if (!isTranslatable(value)) return;
      const out = apply(value);
      if (out !== value) { const bag = attrs.get(el) ?? {}; bag[name] = { orig: value, out }; attrs.set(el, bag); el.setAttribute(name, out); }
    };
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) { doText(node); return; }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const el = node as Element;
      if (SKIP_TAGS.has(el.tagName) || el.hasAttribute("data-no-translate")) return;
      for (const name of ATTRS) if (el.hasAttribute(name)) doAttr(el, name);
      el.childNodes.forEach(walk);
    };

    walk(document.body);
    if (debug && language === "Hindi") window.setTimeout(() => { try { const all = new Set<string>(JSON.parse(window.localStorage.getItem("medaudit-i18n-missing") ?? "[]")); missing.forEach((text) => all.add(text)); window.localStorage.setItem("medaudit-i18n-missing", JSON.stringify([...all])); } catch { /* ignore */ } }, 1500);
    if (language === "English" && !debug) {
      // Nothing was translated before, so there is nothing to keep in sync.
      return;
    }
    const queue = new Set<Node>();
    let frame = 0;
    const flush = () => {
      frame = 0; const batch = [...queue]; queue.clear(); for (const node of batch) if (node.isConnected) walk(node);
      if (debug) { // developer aid: keep a running list of text that has no Hindi yet, across page loads
        try { const all = new Set<string>(JSON.parse(window.localStorage.getItem("medaudit-i18n-missing") ?? "[]")); missing.forEach((text) => all.add(text)); window.localStorage.setItem("medaudit-i18n-missing", JSON.stringify([...all])); } catch { /* ignore */ }
      }
    };
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") queue.add(record.target);
        else if (record.type === "attributes") queue.add(record.target);
        else record.addedNodes.forEach((added) => queue.add(added));
      }
      if (!frame) frame = window.setTimeout(flush, 30);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    return () => { observer.disconnect(); if (frame) window.clearTimeout(frame); };
  }, [language]);
  return null;
}
