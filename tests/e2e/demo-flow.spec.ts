import { expect, test, type Page } from "@playwright/test";

// README demo order (subset): free first save → sample +1 → first open −1 (confirm dialog) → free re-open → paid change.
const A = "영화로 읽는 인문학";
const B = "행복의 심리학";

async function favorite(page: Page, name: string) {
  await page.getByPlaceholder("과목명·교수명·영역으로 찾아 즐겨찾기할 수 있어요").fill(name);
  await page.getByRole("button", { name: `${name} 즐겨찾기 추가` }).first().click();
  await expect(page.getByRole("button", { name: `${name} 즐겨찾기 해제` }).first()).toBeVisible();
}

test("demo flow: save, earn, open, re-open", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "가입 없이 시연 시작하기" }).click();
  await expect(page).not.toHaveURL(/login/);

  await page.goto("/explore");
  await page.getByRole("button", { name: "직접 검색" }).click();
  await favorite(page, A);
  await favorite(page, B);

  // First save is free.
  await page.goto("/my-report");
  await page.getByRole("button", { name: `${A} 지망에 담기` }).click();
  await page.getByRole("menuitem", { name: "1지망" }).click();
  await page.getByRole("button", { name: "무료로 저장" }).click();
  await expect(page.getByText("첫 지망을 무료로 저장했어요.")).toBeVisible();
  await expect(page.getByText("저장됨")).toBeVisible();

  // Sample gives the first jelly.
  await page.goto("/jelly");
  await page.getByRole("button", { name: "지망 후보 입력하기" }).click();
  const dialog = page.getByRole("dialog", { name: "모의수강신청 표본" });
  await dialog.getByLabel("1지망").selectOption("course-1"); // = A
  await dialog.getByRole("button", { name: "제출하고 젤리 1개 받기" }).click();
  await expect(page.getByText("표본을 제출하고 무료 젤리 1개를 받았어요.")).toBeVisible();
  await expect(page.getByRole("button", { name: "이번 학기 보상 받음 ✓" })).toBeVisible();

  // First open costs the jelly, re-open is free.
  await page.goto("/my-report");
  await page.getByRole("button", { name: "리포트 열기 · 젤리 1개" }).click();
  await page.getByRole("dialog", { name: "리포트를 열까요?" }).getByRole("button", { name: "젤리를 사용해서 리포트 열기" }).click();
  const report = page.getByRole("dialog");
  await expect(report).toContainText(A);
  await report.getByRole("button", { name: "닫기" }).click();
  await expect(page.getByRole("button", { name: "다시 보기 · 무료" })).toBeVisible();

  // Changing the course now needs a jelly the account no longer has.
  await page.getByRole("button", { name: `${B} 지망에 담기` }).click();
  await page.getByRole("menuitem", { name: "1지망" }).click();
  await expect(page.getByRole("button", { name: "지망 저장 · 젤리 1개" })).toBeVisible();
});
