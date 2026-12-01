"use client";
import { useI18n } from "@/hooks/useI18n";

/* eslint-disable react-hooks/set-state-in-effect -- Hydrate account and return link from external browser storage. */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authClient, authHeaders } from "@/lib/auth-client";
import { invitationPath } from "@/lib/invitations";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
type Status = {
  configured: boolean;
  active: boolean;
  testMode?: boolean;
  email?: string;
  remaining?: number;
  pricing?: { amount: number; currency: string };
};
export default function PlusPage() {
  const { tr, locale } = useI18n();
  const [status, setStatus] = useState<Status | null>(null),
    [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirming, setConfirming] = useState(false),
    [back, setBack] = useState("/");
  const refresh = useCallback(async () => {
    try {
      let headers: Record<string, string> = {};
      if (
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      )
        headers = await authHeaders();
      const r = await fetch("/api/billing/status", { headers });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setStatus(data);
      if (data.active) setConfirming(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    setConfirming(
      new URLSearchParams(window.location.search).get("checkout") ===
        "complete",
    );
    void refresh();
    try {
      const path = invitationPath(
        sessionStorage.getItem("pindou.returnRoom") || "",
      );
      if (path) setBack(path);
    } catch {}
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    )
      return;
    const { data } = authClient().auth.onAuthStateChange(() => {
      setTimeout(() => {
        void refresh();
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);
  useEffect(() => {
    if (!confirming || !status?.configured || !status.email || status.active)
      return;
    const poll = setInterval(() => void refresh(), 3000);
    const timeout = setTimeout(() => setConfirming(false), 60000);
    return () => {
      clearInterval(poll);
      clearTimeout(timeout);
    };
  }, [confirming, status?.configured, status?.email, status?.active, refresh]);
  async function login() {
    setBusy(true);
    setError("");
    try {
      const result = sent
        ? await authClient().auth.verifyOtp({
            email,
            token: code,
            type: "email",
          })
        : await authClient().auth.signInWithOtp({ email });
      if (result.error) throw result.error;
      if (!sent) setSent(true);
      else await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function billing(kind: "checkout" | "portal") {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/billing/${kind}`, {
        method: "POST",
        headers: {
          ...(await authHeaders()),
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error);
      window.location.assign(result.url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="plus-page">
      <LanguageSwitch />
      <Link href={back} className="secondary">
        {tr("← Back to the table")}
      </Link>
      <section className="plus-card">
        <span className="eyebrow">PINDOU PLUS</span>
        <h1>
          {tr("A little company.")}
          <br />
          {tr("A little closer.")}
        </h1>
        <p>
          {tr(
            "Host a voice or video call while you make. Your friends join free.",
          )}
        </p>
        <ul>
          <li>{tr("Up to 4 people, including you")}</li>
          <li>{tr("5 hosted sessions each calendar month (UTC)")}</li>
          <li>
            {tr(
              "Up to 30 minutes per session, starting when the host opens it",
            )}
          </li>
          <li>
            {tr("Private invitations, with microphone and camera off at entry")}
          </li>
        </ul>
        <p>
          {tr(
            "Free co-op includes all shared bead and box play. Plus adds calls.",
          )}
        </p>
        {status?.pricing && (
          <p className="plus-price">
            {new Intl.NumberFormat(locale === "zh-CN" ? "zh-SG" : "en-SG", {
              style: "currency",
              currency: status.pricing.currency,
            }).format(status.pricing.amount / 100)}{" "}
            <small>{tr("/ month · renews until canceled")}</small>
          </p>
        )}
        {status?.testMode && (
          <p className="call-note">
            {tr("Test payments only — use a Stripe test card.")}
          </p>
        )}
        {!status ? (
          <p>{tr("Checking availability…")}</p>
        ) : !status.configured ? (
          <p className="call-note">
            {tr(
              "Subscriptions and calls aren’t enabled on this studio yet. There’s nothing to buy right now.",
            )}
          </p>
        ) : !status.email ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void login();
            }}
          >
            <label>
              {tr("Email")}
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                disabled={sent}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {sent && (
              <label>
                {tr("Email verification code")}
                <input
                  required
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? tr("Please wait…")
                : sent
                  ? tr("Verify code")
                  : tr("Email me a sign-in code")}
            </button>
            {sent && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setSent(false);
                  setCode("");
                }}
              >
                {tr("Use another email / resend")}
              </button>
            )}
          </form>
        ) : (
          <>
            <p>
              {tr("Signed in as ")}
              {status.email}
            </p>
            {status.active ? (
              <p className="call-note">
                {tr(
                  "Plus is active. {count} hosted sessions remain this month.",
                  { count: status.remaining ?? 0 },
                )}
              </p>
            ) : confirming ? (
              <p className="call-note" role="status">
                {tr("Confirming your subscription…")}
              </p>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() => billing("checkout")}
              >
                {tr("Subscribe with Stripe")}
              </button>
            )}
            <div className="call-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => billing("portal")}
              >
                {tr("Manage subscription")}
              </button>
              <button
                className="secondary"
                onClick={() => {
                  void authClient().auth.signOut().then(refresh);
                }}
              >
                {tr("Sign out")}
              </button>
            </div>
          </>
        )}
        {status?.configured && (
          <button
            className="secondary"
            onClick={() => {
              setError("");
              void refresh();
            }}
          >
            {tr("Refresh subscription status")}
          </button>
        )}
        {error && (
          <p role="alert" className="error-copy">
            {tr(error)}
          </p>
        )}
        <small>
          {tr(
            "Rejoining an active session uses the same allowance. Closing your call window leaves the call; its 30-minute timer keeps running. No recording is provided.",
          )}
        </small>
      </section>
    </main>
  );
}
