import { expect, test } from "@playwright/test";
import { createProject, PRESETS } from "../../lib/presets";
import { quoteOrder } from "../../lib/orders";

test("checkout return waits for verified access and clearly labels test payments", async ({
  page,
}) => {
  let paid = false;
  await page.route("**/api/billing/status", (route) =>
    route.fulfill({
      json: {
        configured: true,
        active: paid,
        email: "maker@example.test",
        remaining: 5,
        testMode: true,
        pricing: { amount: 490, currency: "sgd" },
      },
    }),
  );
  await page.goto("/account/plus?checkout=complete");
  await expect(
    page.getByText("Test payments only — use a Stripe test card."),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(
    "Confirming your subscription…",
  );
  await expect(
    page.getByRole("button", { name: "Subscribe with Stripe" }),
  ).toHaveCount(0);
  paid = true;
  await expect(page.getByText("Plus is active.", { exact: false })).toBeVisible(
    { timeout: 10000 },
  );
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("physical checkout return can recover, resume or show a verified order", async ({
  page,
}) => {
  const id = "1".repeat(32);
  const project = createProject(29, PRESETS[0]);
  const quote = quoteOrder({ project, product: "art", quantity: 2 });
  let state: "error" | "pending" | "paid" = "error";
  await page.route(`**/api/orders/${id}`, (route) => {
    if (state === "error")
      return route.fulfill({
        status: 503,
        json: { error: "Could not load the order." },
      });
    return route.fulfill({
      json: {
        id,
        project,
        quote,
        status: state,
        product: "art",
        checkoutUrl:
          state === "pending" ? "https://checkout.stripe.com/test-order" : null,
      },
    });
  });
  await page.goto(`/orders/${id}?cancelled=1`);
  await expect(
    page.getByRole("heading", { name: "Could not load the order." }),
  ).toBeVisible();
  state = "pending";
  await page.getByRole("button", { name: "Refresh status" }).click();
  await expect(
    page.getByRole("heading", { name: "You left checkout" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Continue to test checkout" }),
  ).toHaveAttribute("href", "https://checkout.stripe.com/test-order");
  state = "paid";
  await expect(
    page.getByRole("heading", { name: "Test order confirmed" }),
  ).toBeVisible({ timeout: 10000 });
  await expect(
    page.getByRole("link", { name: "Continue to test checkout" }),
  ).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download order confirmation" })
    .click();
  expect((await download).suggestedFilename()).toBe(
    `pindou-test-order-${id.slice(0, 10)}.json`,
  );
});
