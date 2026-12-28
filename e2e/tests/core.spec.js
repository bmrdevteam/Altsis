/** 핵심 화면 네 가지. 저장은 화면에 보이는 것으로 끝내지 않고, 새로 고쳐 서버에서 다시 읽어 본다. */
import {
  expect,
  HOME,
  OTHER_TEACHER,
  TEACHER,
  test,
  unique,
} from "./screen.js";

test("로그인하면 학교 첫 화면이 열린다", async ({ page }) => {
  // 느린 학교 인터넷처럼 답을 늦추고, 칸이 보이자마자 쓴다. 그 뒤에 화면이 새로 그려져 쓴 글을 지우면 안 된다.
  await page.route(/\/api\/(users\/current|academies)\b/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto("/demo/login");
  const userId = page.getByPlaceholder("아이디 입력");
  const password = page.getByPlaceholder("비밀번호 입력");
  await userId.fill(TEACHER.userId);
  await password.fill(TEACHER.password);
  await expect(page.getByText("데모학원")).toBeVisible();
  await expect(userId).toHaveValue(TEACHER.userId);
  await expect(password).toHaveValue(TEACHER.password);
  await page.getByRole("button", { name: "로그인", exact: true }).click();

  await expect(page).toHaveURL(HOME);
  await expect(page.getByRole("button", { name: "내 정보" })).toBeVisible();
  // 로그인한 사람의 자료까지 읽어 왔는지 본다. 시드가 이 교사에게 할 일을 남겨 둔다.
  await expect(
    page.getByRole("status", { name: /^할 일 \d+건$/ }).first(),
  ).toBeVisible();
});

test("보드에 쓴 글이 저장된다", async ({ openAs }) => {
  const page = await openAs(TEACHER);
  const title = unique("화면 시험 문서");
  await page.goto(`${HOME}boards`);
  await page.getByRole("button", { name: /^교무보드/ }).click();
  await page.locator("#content").getByText("문서", { exact: true }).click();
  await page.getByRole("button", { name: "새 문서" }).click();
  await page.getByRole("menuitem", { name: "문서", exact: true }).click();
  await page.getByRole("textbox", { name: "제목" }).fill(title);
  await page.locator('#content [contenteditable="true"]').click();
  await page.keyboard.type("첫 줄입니다.");
  await page.getByRole("button", { name: "공개", exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("첫 줄입니다.")).toBeVisible();
});

test("두 교사가 같은 학생 기록을 함께 고쳐도 둘 다 남는다", async ({
  openAs,
}) => {
  const openRecords = async (account) => {
    const page = await openAs(account);
    await page.goto(`${HOME}archive/독서기록`);
    await page.getByRole("button", { name: "학생 선택" }).click();
    await page
      .getByRole("row", { name: /이학생/ })
      .getByRole("cell")
      .first()
      .click();
    await page.getByRole("button", { name: "선택", exact: true }).click();
    await expect(
      page.getByRole("textbox", { name: "이학생 책 제목" }).first(),
    ).toHaveValue("어린 왕자");
    return page;
  };
  const [first, second] = await Promise.all([
    openRecords(TEACHER),
    openRecords(OTHER_TEACHER),
  ]);
  const edited = unique("고친 느낌");
  const added = unique("새로 읽은 책");

  // 둘 다 저장하지 않은 채로 써 두고 차례로 저장한다.
  await first
    .getByRole("textbox", { name: "이학생 느낀 점" })
    .first()
    .fill(edited);
  await second.getByRole("textbox", { name: "새 줄 책 제목" }).fill(added);
  await first.getByRole("button", { name: /^저장/ }).click();
  await expect(
    first.getByRole("button", { name: "저장", exact: true }),
  ).toBeDisabled();
  await second.getByRole("button", { name: "추가", exact: true }).click();
  await expect(
    second.getByRole("textbox", { name: "이학생 책 제목" }).last(),
  ).toHaveValue(added);
  await expect(
    second.getByRole("button", { name: "저장", exact: true }),
  ).toBeDisabled();

  for (const page of [first, second]) {
    await page.reload();
    await expect(
      page.getByRole("textbox", { name: "이학생 느낀 점" }).first(),
    ).toHaveValue(edited);
    await expect(
      page.getByRole("textbox", { name: "이학생 책 제목" }).last(),
    ).toHaveValue(added);
  }
});

test("Alter 확인 카드를 눌러야 일정이 저장된다", async ({ openAs }) => {
  const page = await openAs(TEACHER);
  const title = unique("화면 시험 일정");
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
  }).format(new Date());
  const onCalendar = page.locator("#content").getByText(title, { exact: true });
  await page.goto(HOME);
  await page.getByRole("button", { name: "Alter 열기" }).click();
  await page.getByRole("button", { name: /^챗봇/ }).click();
  await page.getByRole("menuitemradio", { name: "에이전트" }).click();
  // 데모 학원은 AI를 부르지 않는다. 이 문장이면 서버의 스크립트 응답이 그 도구를 부른다(alter/providers/scriptedDemo.js).
  const args = JSON.stringify({
    title,
    date,
    startTime: "11:00",
    endTime: "12:00",
  });
  await page
    .getByRole("textbox", { name: "Alter에게 보낼 말" })
    .fill(`도구 create_calendar_event ${args}`);
  await page.getByRole("button", { name: "보내기", exact: true }).click();
  const proceed = page.getByRole("button", { name: "일정 추가 진행" });
  await expect(proceed).toBeVisible();
  await expect(onCalendar).toHaveCount(0);

  await proceed.click();
  await expect(proceed).toHaveCount(0);
  await page.reload();
  await expect(onCalendar).toBeVisible();
});
