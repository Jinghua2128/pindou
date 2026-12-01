"use client";
import { useI18n } from "@/hooks/useI18n";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Flower2, SlidersHorizontal } from "lucide-react";
import { LanguageSwitch } from "./LanguageSwitch";
export function Header({ onSettings }: { onSettings?: () => void }) {
  const { tr } = useI18n();
  const path = usePathname(),
    router = useRouter();
  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label={tr("PinDou studio")}>
        <span className="brand-flower">
          <Flower2 size={14} strokeWidth={3} />
        </span>
        pindou<span className="brand-dot">.</span>
      </Link>
      <span className="brand-caption">
        {tr("Small beads.")}
        <br />
        {tr("Big good days.")}
      </span>
      <nav aria-label={tr("Main navigation")}>
        <Link
          href="/"
          className={path === "/" || path.startsWith("/create") ? "active" : ""}
        >
          {tr("Studio")}
        </Link>
        <Link
          href="/presets"
          className={path.startsWith("/preset") ? "active" : ""}
        >
          {tr("Templates")}
        </Link>
        <Link
          href="/account/projects"
          className={path.startsWith("/account") ? "active" : ""}
        >
          {tr("My creations")}
        </Link>
      </nav>
      <div className="header-actions">
        <LanguageSwitch />
        <button
          className="profile-button"
          onClick={onSettings || (() => router.push("/"))}
          aria-label={tr("Studio settings")}
          title={tr("Studio settings")}
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>
    </header>
  );
}
