import { z } from "zod";
import { projectSchema } from "@/types/project";
import { calculatePrice, orderSnapshot, type ProductType } from "./pricing";
import { structuralCheck } from "./grid";

export const orderInputSchema = z.object({
  project: projectSchema,
  product: z.enum(["art", "keychain", "magnet", "frame"]),
  quantity: z.number().int().min(1).max(20),
});
export const checkoutInputSchema = orderInputSchema.extend({
  requestId: z.uuid(),
});
export type OrderInput = z.infer<typeof orderInputSchema>;
export const PRODUCT_NAMES: Record<ProductType, string> = {
  art: "Fused bead art",
  keychain: "Keychain",
  magnet: "Magnet",
  frame: "Framed bead art",
};

export function quoteOrder(input: OrderInput) {
  const { project, product, quantity } = orderInputSchema.parse(input);
  const price = calculatePrice(project, product);
  if (!price.beads)
    throw new Error("Add beads before ordering a physical copy.");
  const structure = structuralCheck(
    project.cells,
    project.width,
    project.height,
  );
  return {
    unit: price.subtotal,
    quantity,
    subtotal: price.subtotal * quantity,
    shipping: price.shipping,
    total: price.subtotal * quantity + price.shipping,
    currency: "SGD" as const,
    beads: price.beads,
    sections: structure.groups.length,
  };
}

export type PhysicalOrder = {
  id: string;
  owner_hash: string;
  request_hash: string;
  created_at: string;
  status: "pending" | "paid" | "failed" | "expired";
  test_mode: boolean;
  snapshot: ReturnType<typeof orderSnapshot>;
  quote: ReturnType<typeof quoteOrder>;
  checkout_params: Record<string, unknown>;
  stripe_session_id: string | null;
  checkout_url: string | null;
  paid_at: string | null;
  delivery: {
    name: string;
    line1: string;
    line2: string;
    city: string;
    postal_code: string;
    country: string;
  } | null;
  email: string | null;
};

export function customerOrder(order: PhysicalOrder) {
  return {
    id: order.id,
    createdAt: order.created_at,
    status: order.status,
    testMode: order.test_mode,
    project: order.snapshot.project,
    product: order.snapshot.productType,
    quote: order.quote,
    checkoutUrl: order.status === "pending" ? order.checkout_url : null,
    delivery: order.delivery,
    paidAt: order.paid_at,
  };
}
export type CustomerOrder = ReturnType<typeof customerOrder>;
