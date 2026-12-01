"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { translate, type Locale, type Translator } from "@/lib/i18n";

const key = "pindou.language.v1";
let selected: Locale = "en";
let loaded = false;
const listeners = new Set<() => void>();
const serverLocale = (): Locale => "en";
function snapshot(): Locale {
  if (!loaded) {
    loaded = true;
    try {
      selected = localStorage.getItem(key) === "zh-CN" ? "zh-CN" : "en";
    } catch {}
  }
  return selected;
}
function setLocale(locale: Locale) {
  selected = locale;
  loaded = true;
  try {
    localStorage.setItem(key, locale);
  } catch {}
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const sync = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      loaded = false;
      listener();
    }
  };
  window.addEventListener("storage", sync);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", sync);
  };
}
const LanguageContext = createContext<{
  locale: Locale;
  tr: Translator;
  setLocale: typeof setLocale;
}>({
  locale: "en",
  tr: (text, values) => translate("en", text, values),
  setLocale,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, snapshot, serverLocale);
  const value = useMemo(
    () => ({
      locale,
      tr: ((text, values) => translate(locale, text, values)) as Translator,
      setLocale,
    }),
    [locale],
  );
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useI18n = () => useContext(LanguageContext);
