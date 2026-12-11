import Stripe from "stripe";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import {
  checkoutInputSchema,
  quoteOrder,
  PRODUCT_NAMES,
  type PhysicalOrder,
} from "@/lib/orders";
import { orderSnapshot } from "@/lib/pricing";
import {
  attachCheckout,
  readOrder,
  reserveOrder,
  applyPayment,
  orderStorageReady,
} from "./order-store";
import { origin, ServiceError } from "./services";

export const ORDER_COOKIE = "pindou_order_guest";
export const hash = (text: string) =>
  createHash("sha256").update(text).digest("hex");
export function orderConfiguration() {
  const testMode = !!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_");
  return {
    testMode,
    enabled:
      testMode &&
      process.env.PINDOU_PHYSICAL_ORDERS_ENABLED === "true" &&
      !!process.env.STRIPE_ORDER_WEBHOOK_SECRET &&
      orderStorageReady(),
  };
}
export function orderPayments() {
  if (!orderConfiguration().enabled)
    throw new ServiceError(
      "Physical checkout is not configured yet. You can still download your production brief.",
      503,
    );
  return new Stripe(process.env.STRIPE_SECRET_KEY!);
}
export async function ownerHash() {
  const value = (await cookies()).get(ORDER_COOKIE)?.value;
  if (!value || !/^[a-f0-9]{64}$/.test(value))
    throw new ServiceError("Refresh this page before ordering.", 401);
  return hash(value);
}
const receiptChecks = new Map<string, number>();
function canCheckReceipt(id: string) {
  const now = Date.now();
  // Entries are inserted in expiry order. Bound repeated polls and work per worker.
  for (const [key, expires] of receiptChecks) {
    if (expires > now) break;
    receiptChecks.delete(key);
  }
  if (receiptChecks.has(id) || receiptChecks.size >= 1024) return false;
  receiptChecks.set(id, now + 15000);
  return true;
}
export async function ownedOrderReceipt(id: string) {
  const owner = await ownerHash();
  if (!/^[a-f0-9]{32}$/.test(id))
    throw new ServiceError("Order not found.", 404);
  const order = await readOrder(id);
  if (!order || order.owner_hash !== owner)
    throw new ServiceError("Order not found.", 404);
  if (
    order.status === "pending" &&
    order.stripe_session_id &&
    orderConfiguration().enabled &&
    canCheckReceipt(id)
  ) {
    try {
      const session = await orderPayments().checkout.sessions.retrieve(
        order.stripe_session_id,
        {},
        { timeout: 4000, maxNetworkRetries: 0 },
      );
      if (await applyVerifiedSession(order, session))
        return (await readOrder(id)) ?? order;
    } catch {
      // The saved receipt remains available during a provider or validation failure.
      console.warn("Physical order receipt verification deferred.");
    }
  }
  return order;
}
// Keep guest cookies on the same origin after Stripe returns. Only trust configured
// deployment URLs or the two equivalent loopback names on the configured port.
function checkoutOrigin(requestOrigin: string | null) {
  const canonical = new URL(origin());
  if (!requestOrigin || requestOrigin === canonical.origin)
    return canonical.origin;
  const visiting = new URL(requestOrigin);
  const loopback = ["localhost", "127.0.0.1"];
  if (
    loopback.includes(canonical.hostname) &&
    loopback.includes(visiting.hostname) &&
    visiting.port === canonical.port &&
    visiting.protocol === canonical.protocol
  )
    return visiting.origin;
  if (
    visiting.protocol === "https:" &&
    visiting.origin === process.env.RENDER_EXTERNAL_URL
  )
    return visiting.origin;
  throw new ServiceError(
    "Open the studio at its configured address to check out.",
    400,
  );
}

export async function createOrder(
  raw: unknown,
  owner: string,
  requestOrigin: string | null = null,
) {
  const parsed = checkoutInputSchema.safeParse(raw);
  if (!parsed.success)
    throw new ServiceError("Check your design and choose 1–20 copies.");
  const input = parsed.data;
  let quote;
  try {
    quote = quoteOrder(input);
  } catch {
    throw new ServiceError("Add beads before ordering a physical copy.");
  }
  const payments = orderPayments();
  const returnOrigin = checkoutOrigin(requestOrigin);
  const id = hash(`${owner}:${input.requestId}`).slice(0, 32);
  const requestHash = hash(
    JSON.stringify({
      project: input.project,
      product: input.product,
      quantity: input.quantity,
    }),
  );
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "payment",
    origin_context: "web",
    integration_identifier: "pindou_physical_qmzvteka",
    locale: "auto",
    client_reference_id: id,
    metadata: {
      pindou_order: id,
      pindou_product: "physical_beads",
      pindou_origin: origin(),
    },
    line_items: [
      {
        quantity: input.quantity,
        price_data: {
          currency: "sgd",
          unit_amount: quote.unit,
          product_data: {
            name: `PinDou · ${PRODUCT_NAMES[input.product]}`,
            description: `${input.project.name} · ${quote.beads} beads per copy · TEST ORDER — no production or delivery`,
          },
        },
      },
    ],
    shipping_address_collection: { allowed_countries: ["SG"] },
    shipping_options: [
      {
        shipping_rate_data: {
          display_name: "Singapore delivery (test)",
          type: "fixed_amount",
          fixed_amount: { amount: quote.shipping, currency: "sgd" },
        },
      },
    ],
    success_url: `${returnOrigin}/orders/${id}`,
    cancel_url: `${returnOrigin}/orders/${id}?cancelled=1`,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  };
  const order = await reserveOrder({
    id,
    owner_hash: owner,
    request_hash: requestHash,
    created_at: new Date().toISOString(),
    status: "pending",
    test_mode: true,
    snapshot: orderSnapshot(input.project, input.product),
    quote,
    checkout_params: params as unknown as Record<string, unknown>,
    stripe_session_id: null,
    checkout_url: null,
    paid_at: null,
    delivery: null,
    email: null,
  });
  if (order.request_hash !== requestHash)
    throw new ServiceError(
      "This checkout has changed. Close the dialog and try again.",
      409,
    );
  if (order.status !== "pending")
    return { id, url: `${returnOrigin}/orders/${id}` };
  if (order.checkout_url) return { id, url: order.checkout_url };
  if (Date.now() - Date.parse(order.created_at) > 30 * 60 * 1000)
    throw new ServiceError(
      "This checkout has expired. Close the dialog and start again.",
      409,
    );
  const session = await payments.checkout.sessions.create(
    order.checkout_params as Stripe.Checkout.SessionCreateParams,
    { idempotencyKey: `physical-order-${id}` },
  );
  if (!session.url)
    throw new ServiceError("Checkout is unavailable. Please try again.", 503);
  await attachCheckout(id, session.id, session.url);
  return { id, url: session.url };
}

/** Called only after verifying the raw webhook signature. */
export async function recordOrderEvent(event: Stripe.Event) {
  if (
    ![
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
    ].includes(event.type)
  )
    return;
  const eventSession = event.data.object as Stripe.Checkout.Session;
  if (eventSession.metadata?.pindou_product !== "physical_beads") return;
  if (
    eventSession.metadata.pindou_origin &&
    eventSession.metadata.pindou_origin !== origin()
  )
    return;
  const session = await orderPayments().checkout.sessions.retrieve(
    eventSession.id,
  );
  const id = session.metadata?.pindou_order;
  if (session.id !== eventSession.id || !id || !/^[a-f0-9]{32}$/.test(id))
    throw new Error("Invalid order reference");
  const order = await readOrder(id);
  if (!order) throw new Error("Unknown order");
  await applyVerifiedSession(order, session, event);
}

async function applyVerifiedSession(
  order: PhysicalOrder,
  session: Stripe.Checkout.Session,
  event?: Stripe.Event,
) {
  if (
    session.mode !== "payment" ||
    session.client_reference_id !== order.id ||
    session.metadata?.pindou_order !== order.id ||
    session.metadata?.pindou_product !== "physical_beads" ||
    (session.metadata.pindou_origin &&
      session.metadata.pindou_origin !== origin()) ||
    session.livemode !== !order.test_mode ||
    (order.stripe_session_id && order.stripe_session_id !== session.id) ||
    session.amount_total !== order.quote.total ||
    session.currency !== "sgd" ||
    session.total_details?.amount_shipping !== order.quote.shipping
  )
    throw new Error("Payment does not match the order");
  let state: PhysicalOrder["status"] = "pending";
  if (session.payment_status === "paid") state = "paid";
  else if (session.status === "expired") state = "expired";
  else if (event?.type === "checkout.session.async_payment_failed")
    state = "failed";
  if (!event && state === "pending") return false;
  const shipping = session.collected_information?.shipping_details;
  if (
    state === "paid" &&
    (!shipping?.name ||
      !shipping.address?.line1 ||
      !shipping.address.postal_code ||
      shipping.address.country !== "SG")
  )
    throw new Error("Missing Singapore shipping address");
  const delivery = shipping?.address
    ? {
        name: shipping.name,
        line1: shipping.address.line1 || "",
        line2: shipping.address.line2 || "",
        city: shipping.address.city || "",
        postal_code: shipping.address.postal_code || "",
        country: shipping.address.country || "",
      }
    : null;
  await applyPayment(
    order.id,
    event?.id ?? `receipt:${session.id}:${state}`,
    session.id,
    state,
    delivery,
    session.customer_details?.email || null,
  );
  return true;
}
