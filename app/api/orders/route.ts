import { roomBody } from "@/lib/room-request";
import { createOrder, ownerHash } from "@/lib/server/order-payments";
import { json, replyError, ServiceError } from "@/lib/server/services";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    let input;
    try {
      input = await roomBody(request);
    } catch {
      throw new ServiceError("Invalid order request.", 400);
    }
    return json(
      await createOrder(
        input,
        await ownerHash(),
        request.headers.get("origin"),
      ),
    );
  } catch (error) {
    return replyError(error);
  }
}
