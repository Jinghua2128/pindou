"use client";
import { useI18n } from "@/hooks/useI18n";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flower2, Menu, SlidersHorizontal } from "lucide-react";
import { LanguageSwitch } from "./LanguageSwitch";
export function Header({ onSettings }: { onSettings?: () => void }) {
  const { tr } = useI18n();
  const path = usePathname();
  const links = [
    {
      href: "/",
      label: "Studio",
      active:
        path === "/" || path.startsWith("/create") || path.startsWith("/room/"),
    },
    { href: "/presets", label: "Templates", active: path === "/presets" },
    {
      href: "/account/projects",
      label: "My creations",
      active: path === "/account/projects",
    },
    { href: "/partner", label: "Partner", active: path === "/partner" },
  ].map(({ href, label, active }) => (
    <Link
      key={href}
      href={href}
      className={active ? "active" : ""}
      aria-current={active ? "page" : undefined}
      onClick={() =>
        document.getElementById("mobile-navigation")?.hidePopover?.()
      }
    >
      {tr(label)}
    </Link>
  ));
  return (
    <header className="site-header">
      <Link href="/" className="brand" aria-label={tr("PinDou studio")}>
        <span className="brand-flower" aria-hidden="true">
          <Flower2 size={14} strokeWidth={3} />
        </span>
        pindou<span className="brand-dot">.</span>
      </Link>
      <nav className="desktop-nav" aria-label={tr("Main navigation")}>
        {links}
      </nav>
      <div className="header-actions">
        <button
          className="menu-trigger secondary"
          aria-label={tr("Menu")}
          popoverTarget="mobile-navigation"
        >
          <Menu size={17} /> <span>{tr("Menu")}</span>
        </button>
        <nav
          popover="auto"
          id="mobile-navigation"
          aria-label={tr("Main navigation")}
        >
          {links}
        </nav>
        <LanguageSwitch />
        {onSettings && (
          <button
            className="profile-button"
            onClick={onSettings}
            aria-label={tr("Studio settings")}
            title={tr("Studio settings")}
          >
            <SlidersHorizontal size={18} />
          </button>
        )}
      </div>
    </header>
  );
}
