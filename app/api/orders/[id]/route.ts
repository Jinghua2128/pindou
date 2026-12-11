import { ownedOrder } from "@/lib/server/order-payments";
import { customerOrder } from "@/lib/orders";
import { json, replyError } from "@/lib/server/services";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    return json(customerOrder(await ownedOrder((await context.params).id)));
  } catch (error) {
    return replyError(error);
  }
}
