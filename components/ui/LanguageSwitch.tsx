"use client";
import { useI18n } from "@/hooks/useI18n";

export function LanguageSwitch() {
  const { locale, setLocale } = useI18n();
  const chinese = locale === "zh-CN";
  return (
    <button
      className="language-switch"
      type="button"
      lang={chinese ? "en" : "zh-CN"}
      aria-label={chinese ? "Switch to English" : "切换到中文"}
      onClick={() => setLocale(chinese ? "en" : "zh-CN")}
    >
      {chinese ? "English" : "中文"}
    </button>
  );
}
