"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Download, Leaf, Link2, Magnet, Frame, ArrowRight } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { BeadArt } from "@/components/ui/BeadArt";
import { useI18n } from "@/hooks/useI18n";
import { useEditor } from "@/stores/editor";
import {
  calculatePrice,
  money,
  orderSnapshot,
  type ProductType,
} from "@/lib/pricing";
import { quoteOrder, PRODUCT_NAMES } from "@/lib/orders";
import { downloadFile } from "@/lib/storage";
import { newId } from "@/lib/id";

export function OrderPreview({ onClose }: { onClose: () => void }) {
  const { tr } = useI18n();
  const project = useEditor((s) => s.project);
  const [product, setProduct] = useState<ProductType>("art");
  const [quantity, setQuantity] = useState(1);
  const [config, setConfig] = useState<{
    enabled: boolean;
    testMode: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef({ fingerprint: "", id: "" });
  const price = calculatePrice(project, product);
  const quote = useMemo(() => {
    try {
      return quoteOrder({ project, product, quantity });
    } catch {
      return null;
    }
  }, [project, product, quantity]);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/orders/config", { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setConfig(data);
      })
      .catch((e) => {
        if (e.name !== "AbortError")
          setError(
            "Could not check checkout availability. Please reopen this dialog.",
          );
      });
    return () => controller.abort();
  }, []);
  async function checkout() {
    setBusy(true);
    setError("");
    const input = { project, product, quantity };
    const fingerprint = JSON.stringify(input);
    if (request.current.fingerprint !== fingerprint)
      request.current = { fingerprint, id: newId() };
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, requestId: request.current.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      window.location.assign(data.url);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Checkout is unavailable. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <Modal title={tr("Order physical copies")} onClose={onClose} wide>
      <div className="order-preview">
        <div className="physical-preview">
          {product === "keychain" && <span className="key-ring" />}
          <BeadArt
            cells={project.cells}
            width={project.width}
            name={project.name}
          />
          <strong>{project.name}</strong>
          <span>
            {project.width} × {project.height} · {tr("5 mm beads")}
          </span>
          <p>{tr("Design preview. Physical colours and finish may vary.")}</p>
        </div>
        <div className="order-details">
          <p className="modal-description">
            {tr(
              "Finished, fused bead pieces delivered to you. Your digital fusion preview does not place an order.",
            )}
          </p>
          <div className="product-options">
            {(
              [
                { id: "art", Icon: Leaf },
                { id: "keychain", Icon: Link2 },
                { id: "magnet", Icon: Magnet },
                { id: "frame", Icon: Frame },
              ] as const
            ).map(({ id, Icon }) => (
              <button
                key={id}
                className={product === id ? "selected" : ""}
                aria-pressed={product === id}
                disabled={busy}
                onClick={() => setProduct(id)}
              >
                <Icon size={20} />
                {tr(PRODUCT_NAMES[id])}
              </button>
            ))}
          </div>
          <div className="order-quantity">
            <label htmlFor="order-quantity">{tr("Quantity")}</label>
            <select
              id="order-quantity"
              value={quantity}
              disabled={busy}
              onChange={(e) => setQuantity(Number(e.target.value))}
            >
              {Array.from({ length: 20 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </div>
          {quote && (
            <div className="price-lines">
              <div>
                <span>{tr("Making & materials")}</span>
                <span>
                  {money(
                    (price.base +
                      price.materials +
                      price.complexity +
                      price.handling) *
                      quantity,
                  )}
                </span>
              </div>
              {!!price.accessory && (
                <div>
                  <span>{tr("Accessory")}</span>
                  <span>{money(price.accessory * quantity)}</span>
                </div>
              )}
              <div>
                <span>{tr("Packaging")}</span>
                <span>{money(price.packaging * quantity)}</span>
              </div>
              {price.subtotal >
                price.base +
                  price.materials +
                  price.complexity +
                  price.handling +
                  price.accessory +
                  price.packaging && (
                <div>
                  <span>{tr("Minimum order adjustment")}</span>
                  <span>
                    {money(
                      (price.subtotal -
                        price.base -
                        price.materials -
                        price.complexity -
                        price.handling -
                        price.accessory -
                        price.packaging) *
                        quantity,
                    )}
                  </span>
                </div>
              )}
              <div>
                <span>{tr("Singapore delivery")}</span>
                <span>{money(quote.shipping)}</span>
              </div>
              <div className="price-total">
                <strong>{tr("Total")}</strong>
                <strong>{money(quote.total)}</strong>
              </div>
            </div>
          )}
          {quote && quote.sections > 1 && (
            <p className="structure-note">
              {tr(
                "{count} separate sections per copy. Connect them in the editor if you want one piece.",
                { count: quote.sections },
              )}
            </p>
          )}
          <p className="order-test-notice">
            {tr("Test orders only. No real charge, production or delivery.")}
          </p>
          <p className="order-delivery-note">
            {tr(
              "Try Stripe with a fictional Singapore address and test card 4242 4242 4242 4242. Use any future expiry and any 3-digit CVC.",
            )}
          </p>
          {error && (
            <p className="error-copy" role="alert">
              {tr(error)}
            </p>
          )}
          {config && !config.enabled && (
            <p role="status">
              {tr(
                "Physical checkout is not configured yet. You can still download your production brief.",
              )}
            </p>
          )}
          <div className="order-checkout">
            <button
              className="primary full"
              onClick={() => void checkout()}
              disabled={busy || !config?.enabled || !quote}
            >
              {tr(busy ? "Opening checkout…" : "Continue to test checkout")}
              <ArrowRight size={16} />
            </button>
          </div>
          <button
            className="secondary full"
            onClick={() =>
              downloadFile(
                new Blob(
                  [
                    JSON.stringify(
                      {
                        ...orderSnapshot(project, product),
                        quantity,
                        orderQuote: quote,
                      },
                      null,
                      2,
                    ),
                  ],
                  { type: "application/json" },
                ),
                `${project.name}-production.json`,
              )
            }
          >
            <Download size={16} />
            {tr("Download production brief")}
          </button>
          <Link className="order-partner-link" href="/partner">
            {tr("Physical retail collaborator")}: Artisan’s Nest{" "}
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </Modal>
  );
}
