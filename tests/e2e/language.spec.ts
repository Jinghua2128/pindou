import { test, expect, type Page } from "@playwright/test";

async function artwork(page: Page) {
  return page.evaluate(() => {
    const projects = JSON.parse(
      localStorage.getItem("pindou.projects.v1") || "[]",
    );
    return projects.map(
      (p: { id: string; name: string; cells: unknown[] }) => ({
        id: p.id,
        name: p.name,
        cells: p.cells,
      }),
    );
  });
}

test("language persists across reloads and navigation without changing artwork", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await expect
    .poll(async () => (await artwork(page)).length)
    .toBeGreaterThan(0);
  const before = await artwork(page);
  await page.getByRole("button", { name: "切换到中文" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  await expect(page.getByRole("heading", { name: "工作室" })).toBeVisible();
  await expect(page.getByText("已保存到本机")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "交互式 3D 拼豆板" }),
  ).toBeVisible();
  expect(await artwork(page)).toEqual(before);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Switch to English" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "模板", exact: true }).click();
  await page.getByLabel("搜索模板").fill("青蛙");
  await expect(page.locator(".preset-card")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "口袋小青蛙" })).toBeVisible();
  await page.getByRole("button", { name: "自由创作", exact: true }).click();
  await expect(page).toHaveURL(/\/create\//);
  await page.getByRole("button", { name: "导出", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: /^保存作品文件/ }).click();
  expect((await downloaded).suggestedFilename()).toBe("口袋小青蛙.pindou.json");
  await page.getByRole("button", { name: "关闭对话框" }).click();
  const afterCreation = await artwork(page);
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(
    page.getByRole("button", { name: "New creation", exact: true }),
  ).toBeVisible();
  expect(await artwork(page)).toEqual(afterCreation);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(errors).toEqual([]);
});

test("language switch stays usable on mobile and when storage is blocked", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Blocked", "SecurityError");
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "切换到中文" }).click();
  await expect(page.getByText("保存失败，请导出保存作品")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByText("保存失败，请导出保存作品")).toBeVisible();
    await expect(page.getByRole("button", { name: "下载备份" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Switch to English" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "新建作品", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "新建作品" })).toBeVisible();
  await page.getByRole("button", { name: "关闭对话框" }).click();
  await page.getByRole("button", { name: "Switch to English" }).click();
  await expect(
    page.getByRole("button", { name: "New creation", exact: true }),
  ).toBeVisible();
});

test("makers can share a room using different languages", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "切换到中文" }).click();
  await page.getByRole("button", { name: "一起创作" }).click();
  await page.getByLabel("你的名字", { exact: true }).fill("小林");
  await page.getByRole("button", { name: "创建共享拼豆桌" }).click();
  await expect(page).toHaveURL(/\/room\//);
  const invite = await page
    .getByLabel("邀请链接", { exact: true })
    .inputValue();
  await page.getByRole("button", { name: "关闭对话框" }).click();
  const guestContext = await browser.newContext();
  try {
    const guest = await guestContext.newPage();
    await guest.goto(invite);
    await guest.getByLabel("Your name", { exact: true }).fill("Alex");
    await guest
      .getByRole("dialog", { name: "Your chair is waiting." })
      .getByRole("button", { name: "Join table", exact: true })
      .click();
    await expect(page.getByText("2 人在桌旁", { exact: true })).toBeVisible();
    await expect(
      guest.getByText("2 at the table", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("已连接 · 所有人已同步")).toBeVisible();
    await expect(guest.getByText("Live · everyone is in sync")).toBeVisible();
  } finally {
    await guestContext.close();
  }
});
