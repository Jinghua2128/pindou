import {
  test,
  expect,
  type Page,
  type Locator,
  type TestInfo,
} from "@playwright/test";
import { createProject, PRESETS } from "../../lib/presets";
import { quoteOrder } from "../../lib/orders";

const sizes = [
  [320, 568],
  [390, 844],
  [430, 932],
  [768, 1024],
  [820, 1180],
  [1024, 1366],
  [1024, 768],
  [1366, 1024],
  [1180, 820],
  [844, 390],
  [568, 320],
] as const;
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  deviceScaleFactor: 2,
  isMobile: true,
  reducedMotion: "reduce",
});

async function fitsPage(page: Page) {
  // innerWidth can expand along with overflowing content in a mobile browser.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}
async function reachable(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 1 });
  expect(
    await control.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width >= 44 &&
        r.height >= 44 &&
        el.contains(
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        )
      );
    }),
  ).toBe(true);
}
async function photo(
  page: Page,
  info: TestInfo,
  name: string,
  fullPage = false,
) {
  await page.screenshot({
    path: info.outputPath(name + ".png"),
    scale: "css",
    fullPage:
      fullPage &&
      (await page.evaluate(
        () => document.documentElement.scrollHeight > innerHeight,
      )),
  });
}

test("touch studio keeps navigation, tools and color controls reachable after resizing", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page).toHaveTitle(/PinDou/);
  await expect(page.locator("canvas")).toBeVisible();
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    // The WebGL canvas follows the grid through ResizeObserver after a rotation.
    await expect
      .poll(() =>
        page.locator("canvas").evaluate((el) => {
          const frame = el.closest(".scene-container")!.getBoundingClientRect();
          return (
            Math.abs(el.clientWidth - frame.width) +
            Math.abs(el.clientHeight - frame.height)
          );
        }),
      )
      .toBeLessThan(2);
    await expect
      .poll(() =>
        page
          .locator("canvas")
          .evaluate((el) => (el as HTMLCanvasElement).width / el.clientWidth),
      )
      .toBeLessThanOrEqual(1.26);
    await fitsPage(page);
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    if (await menu.isVisible()) {
      await reachable(menu);
      await menu.tap();
    }
    for (const name of ["Studio", "Templates", "My creations", "Partner"]) {
      await reachable(
        page.getByRole("navigation").getByRole("link", { name, exact: true }),
      );
    }
    if (await menu.isVisible()) await page.keyboard.press("Escape");
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const canvas = document
              .querySelector("canvas")!
              .getBoundingClientRect();
            const controls = [
              ".tool-rail",
              ".canvas-bottom",
              ".table-controls",
            ];
            return controls.filter((selector) => {
              const r = document
                .querySelector(selector)!
                .getBoundingClientRect();
              return (
                Math.min(canvas.right, r.right) -
                  Math.max(canvas.left, r.left) >
                  1 &&
                Math.min(canvas.bottom, r.bottom) -
                  Math.max(canvas.top, r.top) >
                  1
              );
            });
          }),
        { message: `Canvas clearance at ${width} × ${height}` },
      )
      .toEqual([]);
    expect(
      (await page.locator("canvas").boundingBox())!.height,
    ).toBeGreaterThan(180);
    await reachable(page.getByRole("button", { name: "Zoom in", exact: true }));
    await photo(page, info, `studio-${width}x${height}`);
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: /Drawing tools/ }).tap();
  await page.getByRole("button", { name: "Line (L)" }).tap();
  await expect(
    page.getByRole("button", { name: /Drawing tools/ }),
  ).toContainText("Line");
  await page.getByRole("button", { name: "Colors & details" }).tap();
  await page
    .getByRole("tab", { name: "Colors", exact: true })
    .scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "All 36 colors" }).tap();
  await expect(page.locator(".swatch-grid button")).toHaveCount(36);
  const lastColors = (await page.locator(".recent-colors").boundingBox())!;
  expect(
    (await page.locator(".fuse-card").boundingBox())!.y,
  ).toBeGreaterThanOrEqual(lastColors.y + lastColors.height);
  await page
    .locator(".palette-panel")
    .screenshot({ path: info.outputPath("colors-320.png"), scale: "css" });
  await page
    .getByRole("button", { name: "Select Bubblegum", exact: true })
    .first()
    .tap();
  await expect(page.locator("canvas")).toBeInViewport({ ratio: 0.9 });
  await page.getByRole("button", { name: "切换到中文" }).tap();
  await page.getByRole("button", { name: "菜单" }).tap();
  await photo(page, info, "navigation-zh-320");
  await page.getByRole("link", { name: "合作门店", exact: true }).tap();
  await expect(page).toHaveURL(/\/partner$/);
  for (const [width, height] of [
    [320, 568],
    [820, 1180],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await fitsPage(page);
    await photo(page, info, `partner-zh-${width}`, true);
  }
  expect(errors).toEqual([]);
});

test("two fingers zoom and pan without painting or scrolling, and one finger paints", async ({
  page,
}) => {
  await page.goto("/create");
  await page.getByRole("button", { name: "Start creating", exact: true }).tap();
  await expect(page).toHaveURL(/\/create\//);
  await page.getByRole("button", { name: "Top", exact: true }).tap();
  const canvas = page.locator("canvas");
  const c = (await canvas.boundingBox())!;
  const x = c.x + c.width / 2,
    y = c.y + c.height * 0.44;
  const session = await page.context().newCDPSession(page);
  const scroll = await page.evaluate(() => scrollY);
  const before = (await page.locator(".tray-take").first().boundingBox())!;
  const fingers = (span: number, dy = 0) => [
    { x: x - span, y: y + dy, id: 1 },
    { x: x + span, y: y + dy, id: 2 },
  ];
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: fingers(18),
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: fingers(28, 8),
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: fingers(37, 18),
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(page.locator(".zoom-value")).not.toHaveText("100%");
  await expect(page.locator(".workspace-status")).toContainText("0 beads");
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  const after = (await page.locator(".tray-take").first().boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeGreaterThan(5);
  await page.locator(".zoom-value").tap();
  await page.getByRole("button", { name: "Pan / orbit (H)" }).tap();
  const tray = page.locator(".tray-take").first();
  const initialX = (await tray.boundingBox())!.x;
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: x + 24, y, id: 1 }],
  });
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(async () => Math.abs((await tray.boundingBox())!.x - initialX))
    .toBeGreaterThan(4);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await expect(page.locator(".workspace-status")).toContainText("0 beads");
  await page.getByRole("button", { name: "Pencil (B)" }).tap();
  await page.touchscreen.tap(x, y);
  await expect(page.locator(".workspace-status")).toContainText("1 beads");
  await page.getByRole("button", { name: "Undo", exact: true }).tap();
  await expect(page.locator(".workspace-status")).toContainText("0 beads");
  await page.getByRole("button", { name: "Redo", exact: true }).tap();
  await expect(page.locator(".workspace-status")).toContainText("1 beads");
});

test("mobile invitation shares the same room and a second phone sees a touch cursor and placement", async ({
  page,
  browser,
}, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        document.body.dataset.sharedUrl = data.url;
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Create together" }).tap();
  await page.getByLabel("Your name", { exact: true }).fill("Host");
  await page.getByRole("button", { name: "Open shared table" }).tap();
  await expect(page).toHaveURL(/\/room\//);
  const invite = await page
    .getByLabel("Invitation link", { exact: true })
    .inputValue();
  expect(["0.0.0.0", "[::]"]).not.toContain(new URL(invite).hostname);
  await page.getByRole("button", { name: "Share invitation" }).tap();
  await expect(page.locator("body")).toHaveAttribute("data-shared-url", invite);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: new URL(page.url()).origin,
  });
  await page.getByRole("button", { name: "Copy invitation" }).tap();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    invite,
  );
  await photo(page, info, "invitation-390");
  await page.getByRole("button", { name: "Close dialog" }).tap();
  const guest = await browser.newContext({
    viewport: { width: 430, height: 932 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  try {
    const friend = await guest.newPage();
    await friend.goto(invite);
    await friend.getByLabel("Your name", { exact: true }).fill("Guest");
    await friend
      .getByRole("dialog")
      .getByRole("button", { name: "Join table", exact: true })
      .tap();
    for (const p of [friend, page]) {
      await expect(
        p.getByText("2 at the table", { exact: true }),
      ).toBeInViewport();
      await p.getByRole("button", { name: "Top", exact: true }).tap();
      await fitsPage(p);
    }
    await friend
      .getByRole("button", { name: "Take Bubblegum bead", exact: true })
      .tap();
    const c = (await friend.locator("canvas").boundingBox())!;
    // A tap may replace a bead in the frog. Compare the actual saved design on both phones.
    const artwork = (p: Page) =>
      p.evaluate(() => {
        const id = localStorage.getItem("pindou.active");
        const projects = JSON.parse(
          localStorage.getItem("pindou.projects.v1") || "[]",
        );
        return projects.find((entry: { id: string }) => entry.id === id)
          ?.cells as (string | null)[];
      });
    const before = await artwork(page);
    await friend.touchscreen.tap(c.x + c.width * 0.37, c.y + c.height * 0.28);
    await expect(page.locator(".peer-cursor")).toContainText("Guest");
    await expect
      .poll(
        async () =>
          (await artwork(page))?.filter(
            (color, i) => color === "pink" && color !== before[i],
          ).length,
      )
      .toBe(1);
    await expect.poll(() => artwork(friend)).toEqual(await artwork(page));
    await photo(page, info, "two-at-table-390");
    await photo(friend, info, "two-at-table-430");
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(
      page.getByText("2 at the table", { exact: true }),
    ).toBeInViewport();
    await reachable(page.getByRole("button", { name: "Zoom in", exact: true }));
    await fitsPage(page);
    await photo(page, info, "two-at-table-landscape");
  } finally {
    await guest.close();
  }
});

test("mobile checkout controls, confirmation address and receipt fit both orientations", async ({
  page,
}, info) => {
  const id = "2".repeat(32);
  const project = createProject(29, PRESETS[0]);
  await page.route("**/api/orders/config", (r) =>
    r.fulfill({ json: { testMode: true, enabled: true } }),
  );
  await page.route(`**/api/orders/${id}`, (r) =>
    r.fulfill({
      json: {
        id,
        project,
        status: "paid",
        product: "art",
        quote: quoteOrder({ project, product: "art", quantity: 2 }),
        delivery: {
          name: "Test Maker",
          line1: "10 Example Road",
          line2: "Unit 01-01",
          city: "Singapore",
          postal_code: "123456",
        },
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Colors & details" }).tap();
  await page.getByRole("button", { name: "Fuse creation", exact: true }).tap();
  await page
    .getByRole("button", { name: "Order physical copies", exact: true })
    .tap();
  const dialog = page.getByRole("dialog");
  const checkout = dialog.getByRole("button", {
    name: "Continue to test checkout",
  });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [820, 1180],
  ]) {
    await page.setViewportSize({ width, height });
    await dialog.evaluate((el) => el.scrollTo(0, 0));
    await fitsPage(page);
    if (width < 768 || height < 550) await reachable(checkout);
    const quantity = page.getByLabel("Quantity", { exact: true });
    expect(
      await quantity.evaluate((el) =>
        parseFloat(getComputedStyle(el).fontSize),
      ),
    ).toBeGreaterThanOrEqual(16);
    await quantity.selectOption("2");
    await quantity.scrollIntoViewIfNeeded();
    await photo(page, info, `order-sheet-${width}`);
    await checkout.scrollIntoViewIfNeeded();
    await reachable(checkout);
  }
  await page.route("**/api/orders", (route) => {
    expect(route.request().postDataJSON().quantity).toBe(2);
    return route.fulfill({ json: { url: `/orders/${id}` } });
  });
  await checkout.tap();
  await expect(
    page.getByRole("heading", { name: "Test order confirmed" }),
  ).toBeVisible();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [820, 1180],
  ]) {
    await page.setViewportSize({ width, height });
    await fitsPage(page);
    await expect(page.locator("address")).toContainText("Unit 01-01");
    const receipt = page.getByRole("button", {
      name: "Download order confirmation",
    });
    await receipt.scrollIntoViewIfNeeded();
    await reachable(receipt);
    await photo(page, info, `confirmation-${width}`, true);
  }
});

test("notched viewports, focus and split-view library controls stay usable", async ({
  page,
}, info) => {
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { top: 47, bottom: 34 },
  });
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  expect(
    (await page.locator("header").boundingBox())!.y,
  ).toBeGreaterThanOrEqual(47);
  await page.getByRole("button", { name: "Menu", exact: true }).focus();
  await page.keyboard.press("Space");
  await expect(page.locator("#mobile-navigation")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(":focus-visible")).toHaveCSS(
    "outline-style",
    "solid",
  );
  await photo(page, info, "studio-with-safe-area");
  await page.getByRole("button", { name: "New creation", exact: true }).tap();
  const start = page.getByRole("button", {
    name: "Start creating",
    exact: true,
  });
  await reachable(start);
  await page.getByLabel("Project name", { exact: true }).focus();
  // A shorter visual viewport must still expose the form and its action.
  await page.setViewportSize({ width: 390, height: 540 });
  await reachable(start);
  expect(
    (await start.boundingBox())!.y + (await start.boundingBox())!.height,
  ).toBeLessThanOrEqual(540 - 34);
  await page.getByRole("button", { name: "Close dialog" }).tap();
  await session.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { left: 44, right: 44, bottom: 21 },
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await fitsPage(page);
  const board = (await page.locator(".board-column").boundingBox())!;
  expect(board.x).toBeGreaterThanOrEqual(44);
  expect(board.x + board.width).toBeLessThanOrEqual(800);
  await session.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
  for (const route of [
    "/presets",
    "/account/projects",
    "/account/plus",
    "/partner",
  ]) {
    await page.goto(route);
    for (const width of [320, 375, 500, 600, 700, 768, 820, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await fitsPage(page);
      const clipped = await page
        .locator(".preset-card button, .preset-card a")
        .evaluateAll((controls) =>
          controls.some((el) => {
            const r = el.getBoundingClientRect(),
              card = el.closest(".preset-card")!.getBoundingClientRect();
            return (
              r.width > 0 &&
              (r.left < card.left - 1 || r.right > card.right + 1)
            );
          }),
        );
      expect(clipped, route + " at " + width).toBe(false);
    }
  }
});
