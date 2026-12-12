import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { ORDER_COOKIE, orderConfiguration } from "@/lib/server/order-payments";
import { json, replyError } from "@/lib/server/services";
export const runtime = "nodejs";
export async function GET() {
  try {
    const jar = await cookies();
    if (!/^[a-f0-9]{64}$/.test(jar.get(ORDER_COOKIE)?.value || ""))
      jar.set(ORDER_COOKIE, randomBytes(32).toString("hex"), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NEXT_PUBLIC_APP_URL?.startsWith("https:"),
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    return json(orderConfiguration());
  } catch (error) {
    return replyError(error);
  }
}
