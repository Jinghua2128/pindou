import { createClient } from "@supabase/supabase-js";
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  link,
  unlink,
} from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { PhysicalOrder } from "@/lib/orders";
import { ServiceError } from "./services";

/** Local storage is explicitly opt-in, loopback-only, and restricted to Stripe test keys. */
function localDirectory() {
  const directory = process.env.PINDOU_TEST_ORDER_DIR;
  if (!directory) return null;
  const host = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost")
    .hostname;
  if (
    !process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_") ||
    !["localhost", "127.0.0.1"].includes(host)
  )
    throw new ServiceError(
      "Local order storage is only available for local test payments.",
      503,
    );
  return directory;
}
function database() {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  )
    throw new ServiceError("Order storage is not configured yet.", 503);
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export function orderStorageReady() {
  return !!(
    localDirectory() ||
    (process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}
function filename(directory: string, id: string) {
  if (!/^[a-f0-9]{32}$/.test(id))
    throw new ServiceError("Order not found.", 404);
  return join(directory, `${id}.json`);
}
export async function readOrder(id: string): Promise<PhysicalOrder | null> {
  const directory = localDirectory();
  if (directory) {
    try {
      return JSON.parse(await readFile(filename(directory, id), "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
  const { data, error } = await database()
    .from("physical_orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data as PhysicalOrder | null;
}
export async function reserveOrder(
  order: PhysicalOrder,
): Promise<PhysicalOrder> {
  const directory = localDirectory();
  if (directory) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const target = filename(directory, order.id),
      temporary = `${target}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(order), { mode: 0o600 });
    try {
      await link(temporary, target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    } finally {
      await unlink(temporary);
    }
  } else {
    const { error } = await database()
      .from("physical_orders")
      .upsert(order, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
  }
  const saved = await readOrder(order.id);
  if (!saved) throw new Error("Order reservation failed");
  return saved;
}
// The local test server is a single process. Serialize atomic file replacements per order.
const queues = new Map<string, Promise<void>>();
async function localUpdate(id: string, update: (order: PhysicalOrder) => void) {
  const previous = queues.get(id) || Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      const order = await readOrder(id);
      if (!order) throw new Error("Unknown order");
      update(order);
      const target = filename(localDirectory()!, id),
        temporary = `${target}.${randomUUID()}.tmp`;
      await writeFile(temporary, JSON.stringify(order), { mode: 0o600 });
      await rename(temporary, target);
    });
  queues.set(id, next);
  try {
    await next;
  } finally {
    if (queues.get(id) === next) queues.delete(id);
  }
}
export async function attachCheckout(id: string, session: string, url: string) {
  if (localDirectory())
    return localUpdate(id, (order) => {
      if (order.stripe_session_id && order.stripe_session_id !== session)
        throw new Error("Session mismatch");
      order.stripe_session_id = session;
      order.checkout_url = url;
    });
  const { error } = await database().rpc("attach_physical_checkout", {
    p_id: id,
    p_session: session,
    p_url: url,
  });
  if (error) throw error;
}
export async function applyPayment(
  id: string,
  eventId: string,
  session: string,
  state: PhysicalOrder["status"],
  delivery: PhysicalOrder["delivery"],
  email: string | null,
) {
  if (localDirectory())
    return localUpdate(id, (order) => {
      if (order.stripe_session_id && order.stripe_session_id !== session)
        throw new Error("Session mismatch");
      order.stripe_session_id = session;
      if (order.status === "paid") return;
      if (state !== "pending") order.status = state;
      if (state === "paid") {
        order.paid_at = new Date().toISOString();
        order.delivery = delivery;
        order.email = email;
      }
    });
  const { error } = await database().rpc("apply_physical_payment", {
    p_id: id,
    p_event: eventId,
    p_session: session,
    p_status: state,
    p_delivery: delivery,
    p_email: email,
  });
  if (error) throw error;
}
