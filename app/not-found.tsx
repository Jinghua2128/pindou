"use client";
import { useI18n } from "@/hooks/useI18n";
import Link from "next/link";
import { Header } from "@/components/ui/Header";
export default function NotFound() {
  const { tr } = useI18n();
  return (
    <>
      <Header />
      <main className="empty-page">
        <h1>{tr("This little path leads nowhere.")}</h1>
        <p>{tr("Let’s get you back to your craft table.")}</p>
        <Link className="primary" href="/">
          {tr("Back to the studio")}
        </Link>
      </main>
    </>
  );
}
