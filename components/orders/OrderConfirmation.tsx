"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, RefreshCw, Download } from "lucide-react";
import { Header } from "@/components/ui/Header";
import { BeadArt } from "@/components/ui/BeadArt";
import { useI18n } from "@/hooks/useI18n";
import { type CustomerOrder, PRODUCT_NAMES } from "@/lib/orders";
import { money } from "@/lib/pricing";
import { downloadFile } from "@/lib/storage";

export function OrderConfirmation({
  id,
  cancelled,
}: {
  id: string;
  cancelled: boolean;
}) {
  const { tr } = useI18n();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  function refresh() {
    setLoading(true);
    setAttempt((previous) => previous + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    const deadline = Date.now() + 60000;
    let timer: ReturnType<typeof setTimeout>;
    async function checkStatus() {
      try {
        const response = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(data.error);
        setOrder(data);
        setError("");
        if (data.status === "pending" && Date.now() < deadline)
          timer = setTimeout(checkStatus, 3000);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Could not load the order.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void checkStatus();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, attempt]);
  const titles = {
    paid: "Test order confirmed",
    expired: "Checkout expired",
    failed: "Payment unsuccessful",
    pending: cancelled ? "You left checkout" : "Payment not confirmed yet",
  };
  const descriptions = {
    paid: "Your test payment was verified. No physical items will be made or shipped.",
    expired:
      "Return to the studio to start a new checkout with your saved design.",
    failed:
      "Return to the studio to start a new checkout with your saved design.",
    pending: cancelled
      ? "You can return to Stripe to finish this test order."
      : "An order is confirmed only after the payment provider verifies payment.",
  };
  return (
    <>
      <Header />
      <main className="order-confirmation">
        {error ? (
          <div role="alert">
            <h1>{tr("Could not load the order.")}</h1>
            <p>{tr(error)}</p>
            <button className="secondary" disabled={loading} onClick={refresh}>
              <RefreshCw size={16} /> {tr("Refresh status")}
            </button>
            <Link className="secondary" href="/">
              {tr("Back to the studio")}
            </Link>
          </div>
        ) : !order ? (
          <p role="status">{tr("Loading your order…")}</p>
        ) : (
          <>
            <div className="confirmation-heading">
              {order.status === "paid" && <CheckCircle2 size={32} />}
              <h1>{tr(titles[order.status])}</h1>
              <p>{tr(descriptions[order.status])}</p>
              <span>
                {tr("Order")} #{id.slice(0, 10).toUpperCase()}
              </span>
            </div>
            <div className="confirmation-layout">
              <section className="confirmation-art">
                <BeadArt
                  cells={order.project.cells}
                  width={order.project.width}
                  name={order.project.name}
                />
                <h2>{order.project.name}</h2>
                <p>
                  {tr(PRODUCT_NAMES[order.product])} ·{" "}
                  {tr("{count} copies", { count: order.quote.quantity })}
                </p>
              </section>
              <section className="confirmation-details">
                <h2>{tr("Order summary")}</h2>
                <div className="price-lines">
                  <div>
                    <span>{tr("Physical copies")}</span>
                    <span>{money(order.quote.subtotal)}</span>
                  </div>
                  <div>
                    <span>{tr("Singapore delivery")}</span>
                    <span>{money(order.quote.shipping)}</span>
                  </div>
                  <div className="price-total">
                    <strong>{tr("Total")}</strong>
                    <strong>{money(order.quote.total)}</strong>
                  </div>
                </div>
                {order.delivery && (
                  <>
                    <h2>{tr("Shipping address")}</h2>
                    <address>
                      {order.delivery.name}
                      <br />
                      {order.delivery.line1}
                      {order.delivery.line2 && (
                        <>
                          <br />
                          {order.delivery.line2}
                        </>
                      )}
                      <br />
                      {order.delivery.city} {order.delivery.postal_code}
                      <br />
                      Singapore
                    </address>
                  </>
                )}
                <p>
                  {tr(
                    "Test orders are currently handled by PinDou. They are not sent to the shop for production.",
                  )}
                </p>
                <Link className="order-partner-link" href="/partner">
                  {tr("Physical retail collaborator")}: Artisan’s Nest
                </Link>
              </section>
            </div>
            <div className="confirmation-actions">
              {order.status === "pending" && (
                <button
                  className="secondary"
                  disabled={loading}
                  onClick={refresh}
                >
                  <RefreshCw size={16} />
                  {tr("Refresh status")}
                </button>
              )}
              {order.status === "pending" && order.checkoutUrl && (
                <a className="primary" href={order.checkoutUrl}>
                  {tr("Continue to test checkout")}
                </a>
              )}
              {order.status === "paid" && (
                <button
                  className="secondary"
                  onClick={() =>
                    downloadFile(
                      new Blob([JSON.stringify(order, null, 2)], {
                        type: "application/json",
                      }),
                      `pindou-test-order-${id.slice(0, 10)}.json`,
                    )
                  }
                >
                  <Download size={16} />
                  {tr("Download order confirmation")}
                </button>
              )}
              <Link className="primary" href="/">
                {tr("Back to the studio")}
              </Link>
            </div>
          </>
        )}
      </main>
    </>
  );
}
