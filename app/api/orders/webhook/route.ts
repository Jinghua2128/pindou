import { boundedText } from "@/lib/room-request";
import { orderPayments, recordOrderEvent } from "@/lib/server/order-payments";
import { json, replyError, ServiceError } from "@/lib/server/services";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const signature = request.headers.get("stripe-signature");
    if (!signature) throw new ServiceError("Missing webhook signature.");
    let event;
    try {
      event = orderPayments().webhooks.constructEvent(
        await boundedText(request),
        signature,
        process.env.STRIPE_ORDER_WEBHOOK_SECRET!,
      );
    } catch {
      throw new ServiceError("Invalid webhook signature.");
    }
    await recordOrderEvent(event);
    return json({ received: true });
  } catch (error) {
    return replyError(error);
  }
}
