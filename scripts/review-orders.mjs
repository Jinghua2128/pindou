// Owner-only review of paid sandbox orders, run from the project directory.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

async function main() {
  const [id, output, ...extra] = process.argv.slice(2);
  if (extra.length || (id && (!/^[a-f0-9]{32}$/.test(id) || !output))) {
    throw new Error(
      "Usage: node --env-file=.env.local scripts/review-orders.mjs [order-id new-output-file]",
    );
  }
  const directory = process.env.PINDOU_TEST_ORDER_DIR;
  let orders;
  if (directory) {
    const names = id
      ? [id + ".json"]
      : (await readdir(directory)).filter((name) =>
          /^[a-f0-9]{32}\.json$/.test(name),
        );
    orders = await Promise.all(
      names.map(async (name) =>
        JSON.parse(await readFile(join(directory, name), "utf8")),
      ),
    );
  } else {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key)
      throw new Error(
        "Set the server-side Supabase credentials or PINDOU_TEST_ORDER_DIR.",
      );
    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const fields = id
      ? "id,created_at,paid_at,status,test_mode,quote,snapshot,delivery,email"
      : "id,created_at,status,test_mode,quote";
    const query = db
      .from("physical_orders")
      .select(fields)
      .eq("status", "paid")
      .eq("test_mode", true);
    const { data, error } = await (id
      ? query.eq("id", id)
      : query.order("created_at", { ascending: false }).limit(100));
    if (error) throw new Error("Could not read private order storage.");
    orders = data;
  }
  const paid = orders.filter(
    (order) => order.status === "paid" && order.test_mode,
  );
  if (id) {
    const order = paid.find((row) => row.id === id);
    if (!order) throw new Error("Paid test order not found.");
    const brief = {
      id,
      testOrder: true,
      paidAt: order.paid_at,
      quote: order.quote,
      design: order.snapshot,
      delivery: order.delivery,
      email: order.email,
    };
    await writeFile(output, JSON.stringify(brief, null, 2), {
      mode: 0o600,
      flag: "wx",
    });
    console.log("Private test order brief saved.");
    return;
  }
  const rows = paid
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 100);
  if (!rows.length) console.log("No paid test orders.");
  else
    console.table(
      rows.map(({ id, created_at, quote }) => ({
        id,
        created: created_at,
        copies: quote.quantity,
        totalSGD: (quote.total / 100).toFixed(2),
      })),
    );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
