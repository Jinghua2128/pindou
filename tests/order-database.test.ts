import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const id = "c".repeat(32);
const session = "cs_test_fixture";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    "create role anon; create role authenticated; create role service_role bypassrls;",
  );
  await db.exec(
    await readFile(
      new URL(
        "../supabase/migrations/20261210144808_physical_orders.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
}, 20000);

afterAll(async () => {
  await db?.close();
});

describe("private physical orders", () => {
  it("limits order reads and payment updates to the server", async () => {
    for (const role of ["anon", "authenticated", "service_role"]) {
      const { rows } = await db.query(
        "select has_table_privilege($1,'public.physical_orders','SELECT') as can_read, has_table_privilege($1,'public.physical_orders','INSERT') as can_insert, has_function_privilege($1,'public.apply_physical_payment(text,text,text,text,jsonb,text)','EXECUTE') as can_update",
        [role],
      );
      const allowed = role === "service_role";
      expect(rows[0]).toEqual({
        can_read: allowed,
        can_insert: allowed,
        can_update: allowed,
      });
    }
  });
  it("preserves confirmed delivery details across repeated and out-of-order events", async () => {
    await db.query(
      "insert into public.physical_orders(id, owner_hash, request_hash, test_mode, snapshot, quote, checkout_params) values ($1,'owner','request',true,'{}','{}','{}')",
      [id],
    );
    const pay = (event: string, state: string, name: string) =>
      db.query("select public.apply_physical_payment($1,$2,$3,$4,$5,null)", [
        id,
        event,
        session,
        state,
        JSON.stringify({ name }),
      ]);
    await pay("evt_1", "paid", "First recipient");
    await db.query("select public.attach_physical_checkout($1,$2,$3)", [
      id,
      session,
      "https://checkout.stripe.com/example",
    ]);
    await pay("evt_1", "paid", "Duplicate");
    await pay("evt_2", "paid", "Later event");
    await pay("evt_3", "expired", "Late expiration");
    await expect(
      db.query(
        "select public.attach_physical_checkout($1,'other_session','other_url')",
        [id],
      ),
    ).rejects.toThrow("Session mismatch");
    expect(
      (
        await db.query(
          "select status,delivery->>'name' as name from public.physical_orders where id=$1",
          [id],
        )
      ).rows[0],
    ).toEqual({ status: "paid", name: "First recipient" });
    expect(
      (
        await db.query(
          "select count(*)::int as count from public.physical_order_events",
        )
      ).rows[0],
    ).toEqual({ count: 3 });
  });
});
