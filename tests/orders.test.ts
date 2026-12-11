import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Stripe from "stripe";
import { POST as checkout } from "@/app/api/orders/route";
import { POST as webhook } from "@/app/api/orders/webhook/route";
import { GET as status } from "@/app/api/orders/[id]/route";
import { quoteOrder } from "@/lib/orders";
import { readOrder } from "@/lib/server/order-store";
import { createProject, PRESETS } from "@/lib/presets";

const cookie = vi.hoisted(() => ({ value: "a".repeat(64) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: cookie.value }) }),
}));
vi.mock("stripe", async (original) => {
  const { default: Original } = await original<typeof import("stripe")>();
  return {
    default: class extends Original {
      constructor(key: string) {
        super(key, {
          httpClient: Original.createFetchHttpClient(),
          maxNetworkRetries: 0,
        });
      }
    },
  };
});
const transport = vi.fn<typeof fetch>();
let directory: string;
const input = {
  project: createProject(29, PRESETS[0]),
  product: "art" as const,
  quantity: 2,
  requestId: "c4c4e734-12a5-41ac-8786-2e74e742a1da",
};
function request(body: unknown = input, origin = "http://localhost:3001") {
  return new Request("http://localhost:3001/api/orders", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
}
async function makeOrder() {
  transport.mockResolvedValueOnce(
    Response.json({
      id: "cs_test_order",
      url: "https://checkout.stripe.com/test-order",
    }),
  );
  const response = await checkout(request());
  expect(response.status).toBe(200);
  return (await response.json()).id as string;
}
async function session(id: string, paid = true) {
  const order = (await readOrder(id))!;
  return {
    id: "cs_test_order",
    mode: "payment",
    livemode: false,
    client_reference_id: id,
    metadata: { pindou_order: id, pindou_product: "physical_beads" },
    payment_status: paid ? "paid" : "unpaid",
    status: paid ? "complete" : "open",
    amount_total: order.quote.total,
    currency: "sgd",
    total_details: { amount_shipping: order.quote.shipping },
    collected_information: {
      shipping_details: {
        name: "Demo Maker",
        address: {
          line1: "Test street",
          line2: "",
          city: "Singapore",
          postal_code: "238858",
          country: "SG",
        },
      },
    },
    customer_details: { email: "demo@example.com" },
  };
}
function eventRequest(
  object: unknown,
  id = "evt_test",
  type = "checkout.session.completed",
  valid = true,
) {
  const payload = JSON.stringify({ id, type, data: { object } });
  return new Request("http://localhost:3001/api/orders/webhook", {
    method: "POST",
    body: payload,
    headers: {
      "stripe-signature": valid
        ? new Stripe("sk_test_fixture").webhooks.generateTestHeaderString({
            payload,
            secret: "whsec_orders",
          })
        : "bad",
    },
  });
}
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "pindou-orders-test-"));
  cookie.value = "a".repeat(64);
  transport.mockReset();
  vi.stubGlobal("fetch", transport);
  for (const [key, value] of Object.entries({
    NEXT_PUBLIC_APP_URL: "http://localhost:3001",
    PINDOU_TEST_ORDER_DIR: directory,
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_ORDER_WEBHOOK_SECRET: "whsec_orders",
    PINDOU_PHYSICAL_ORDERS_ENABLED: "true",
  }))
    vi.stubEnv(key, value);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

describe("physical orders", () => {
  it("prices copies on the server with one delivery charge and refuses empty designs", () => {
    const one = quoteOrder({ ...input, quantity: 1 }),
      two = quoteOrder(input);
    expect(two.total).toBe(one.subtotal * 2 + one.shipping);
    expect(() => quoteOrder({ ...input, quantity: 0 })).toThrow();
    expect(() =>
      quoteOrder({
        ...input,
        project: {
          ...input.project,
          cells: input.project.cells.map(() => null),
        },
      }),
    ).toThrow();
  });
  it("ignores client totals, restricts shipping, and freezes the submitted design", async () => {
    transport.mockResolvedValueOnce(
      Response.json({
        id: "cs_test_order",
        url: "https://checkout.stripe.com/test-order",
      }),
    );
    const response = await checkout(
      request({ ...input, total: 1, shipping: 0 }),
    );
    const { id } = await response.json();
    const saved = (await readOrder(id))!;
    expect(saved.quote).toEqual(quoteOrder(input));
    const body = String(transport.mock.calls[0][1]?.body);
    expect(body).toContain(
      "shipping_address_collection[allowed_countries][0]=SG",
    );
    expect(body).toContain(
      `line_items[0][price_data][unit_amount]=${saved.quote.unit}`,
    );
    expect(saved.snapshot.project.cells).toEqual(input.project.cells);
    expect(saved.status).toBe("pending");
  });
  it("returns the browser to the same trusted checkout origin for its private receipt", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://127.0.0.1:3001");
    const id = await makeOrder();
    const { checkout_params } = (await readOrder(id))!;
    expect(checkout_params.success_url).toBe(
      `http://localhost:3001/orders/${id}`,
    );
    expect(checkout_params.cancel_url).toBe(
      `http://localhost:3001/orders/${id}?cancelled=1`,
    );
  });
  it("reuses retries, rejects changed payloads and denies other guests", async () => {
    const id = await makeOrder();
    expect((await checkout(request())).status).toBe(200);
    expect(transport).toHaveBeenCalledTimes(1);
    expect((await checkout(request({ ...input, quantity: 3 }))).status).toBe(
      409,
    );
    cookie.value = "b".repeat(64);
    expect(
      (
        await status(new Request("http://localhost:3001"), {
          params: Promise.resolve({ id }),
        })
      ).status,
    ).toBe(404);
  });
  it("keeps identical Stripe parameters and idempotency keys after an uncertain response", async () => {
    transport.mockRejectedValueOnce(new Error("connection lost"));
    expect((await checkout(request())).status).toBe(503);
    transport.mockResolvedValueOnce(
      Response.json({
        id: "cs_test_order",
        url: "https://checkout.stripe.com/test-order",
      }),
    );
    expect((await checkout(request())).status).toBe(200);
    expect(transport.mock.calls[0][1]?.body).toEqual(
      transport.mock.calls[1][1]?.body,
    );
    expect(
      new Headers(transport.mock.calls[0][1]?.headers).get("idempotency-key"),
    ).toEqual(
      new Headers(transport.mock.calls[1][1]?.headers).get("idempotency-key"),
    );
  });
  it("requires a signed, matching paid event; duplicate and older events do not regress payment", async () => {
    const id = await makeOrder(),
      unpaid = await session(id, false),
      paid = await session(id);
    transport.mockResolvedValueOnce(Response.json(unpaid));
    expect((await webhook(eventRequest(unpaid))).status).toBe(200);
    expect((await readOrder(id))!.status).toBe("pending");
    transport.mockResolvedValueOnce(Response.json(paid));
    expect(
      (
        await webhook(
          eventRequest(
            paid,
            "evt_paid",
            "checkout.session.async_payment_succeeded",
          ),
        )
      ).status,
    ).toBe(200);
    transport.mockResolvedValueOnce(Response.json(paid));
    await webhook(
      eventRequest(
        paid,
        "evt_paid",
        "checkout.session.async_payment_succeeded",
      ),
    );
    transport.mockResolvedValueOnce(Response.json(unpaid));
    await webhook(eventRequest(unpaid, "evt_old"));
    expect((await readOrder(id))!.status).toBe("paid");
    const repeat = await checkout(request());
    expect((await repeat.json()).url).toBe(
      `http://localhost:3001/orders/${id}`,
    );
  });
  it("rejects invalid signatures, mismatched amounts and unsupported delivery", async () => {
    const id = await makeOrder(),
      paid = await session(id);
    expect(
      (await webhook(eventRequest(paid, "evt_bad", undefined, false))).status,
    ).toBe(400);
    transport.mockResolvedValueOnce(
      Response.json({ ...paid, amount_total: 1 }),
    );
    expect((await webhook(eventRequest(paid))).status).toBe(503);
    transport.mockResolvedValueOnce(
      Response.json({
        ...paid,
        collected_information: {
          shipping_details: {
            name: "Demo",
            address: { line1: "Test", country: "US", postal_code: "10000" },
          },
        },
      }),
    );
    expect((await webhook(eventRequest(paid))).status).toBe(503);
    expect((await readOrder(id))!.status).toBe("pending");
  });
  it("handles a webhook arriving before the session-create response is saved", async () => {
    transport.mockImplementationOnce(async (_url, options) => {
      const params = new URLSearchParams(String(options?.body));
      const id = params.get("client_reference_id")!;
      const paid = await session(id);
      transport.mockResolvedValueOnce(Response.json(paid));
      expect((await webhook(eventRequest(paid))).status).toBe(200);
      return Response.json({
        id: paid.id,
        url: "https://checkout.stripe.com/test-order",
      });
    });
    const response = await checkout(request());
    expect(response.status).toBe(200);
    expect((await readOrder((await response.json()).id))!.status).toBe("paid");
  });
  it("blocks foreign origins and live keys in the approved test-only release", async () => {
    expect(
      (await checkout(request(input, "https://other.example"))).status,
    ).toBe(400);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_fixture");
    expect((await checkout(request())).status).toBe(503);
    expect(transport).not.toHaveBeenCalled();
  });
});
