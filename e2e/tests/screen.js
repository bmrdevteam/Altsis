/** 네 시험이 함께 쓰는 틀: 바깥으로 나가는 요청 막기, 화면 오류 잡기, 로그인한 화면 열기. */
import { test as base, expect } from "@playwright/test";

const API = "http://localhost:8080/api";
/** backend/scripts/seedLocalAgentDemo.js가 만드는 지어낸 계정 */
export const TEACHER = {
  academyId: "demo",
  userId: "teacher1",
  password: "Teacher1!",
};
export const OTHER_TEACHER = { ...TEACHER, userId: "teacher2" };
export const HOME = "/demo/demo/";

const watch = async (page, problems) => {
  await page.context().route(
    (url) => url.hostname !== "localhost",
    (route) => route.abort(),
  );
  page.on("pageerror", (error) => problems.push(`화면 오류: ${error.message}`));
};

export const test = base.extend({
  problems: async ({}, use) => {
    const problems = [];
    await use(problems);
    expect(problems, "화면에서 잡지 못한 오류가 없어야 한다").toEqual([]);
  },

  page: async ({ page, problems }, use) => {
    await watch(page, problems);
    await use(page);
  },

  /** 로그인한 새 화면. 로그인 화면 자체는 login 시험이 본다. */
  openAs: async ({ browser, problems }, use) => {
    const contexts = [];
    await use(async (account) => {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      await watch(page, problems);
      const login = await context.request.post(`${API}/users/login/local`, {
        data: account,
      });
      expect(login.ok()).toBe(true);
      return page;
    });
    await Promise.all(contexts.map((context) => context.close()));
  },
});

/** 다시 돌려도 앞에서 남긴 것과 섞이지 않는 이름 */
export const unique = (name) => `${name} ${Date.now().toString(36)}`;

export { expect };
