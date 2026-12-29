/**
 * 서버가 붙이는 기본 이름(#2687): 한국어는 전과 같은 글자, 영어는 프런트 사전과 같은 낱말,
 * 학원 스위치가 꺼져 있으면 늘 한국어.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import { DEFAULT_NAMES, defaultName } from "../../src/utils/defaultNames.js";
import { localeOfUser, localesOfUsers } from "../../src/services/creatorLocale.js";
import { validateManifest } from "../../src/services/altAppPackage.js";
import { isCopyTitle, stripCopyMarks } from "../../src/alter/tools/lib/copyTitles.js";

const dict = (locale, ns) =>
  JSON.parse(readFileSync(resolve(process.cwd(), `../frontend/src/i18n/locales/${locale}/${ns}.json`), "utf8"));
const at = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const fill = (template, params) => template.replace(/\{\{(\w+)\}\}/g, (_, k) => String(params[k] ?? ""));

const on = { i18nEnabled: true, defaultLocale: "ko" };
const off = { i18nEnabled: false, defaultLocale: "en" };
const manifest = { sdkVersion: "1", policyTemplate: "submission", collections: [] };

describe("defaultName", () => {
  test("한국어는 전과 같은 글자", () => {
    expect(defaultName("copy", "ko", { title: "광합성 퀴즈" })).toBe("광합성 퀴즈 (복사)");
    expect(defaultName("formCopy", "ko", { title: "시간표" })).toBe("시간표의 사본");
    expect(defaultName("importedForm", "ko")).toBe("가져온 양식");
    expect(defaultName("webApp", "ko")).toBe("웹앱");
    expect(defaultName("memo", "ko")).toBe("메모");
    expect(defaultName("formDeadline", "ko", { title: "독서 기록" })).toBe("독서 기록 마감");
  });

  test("영어", () => {
    expect(defaultName("copy", "en", { title: "Quiz" })).toBe("Quiz (copy)");
    expect(defaultName("formCopy", "en", { title: "Timetable" })).toBe("Copy of Timetable");
    expect(defaultName("importedForm", "en")).toBe("Imported form");
    expect(defaultName("webApp", "en")).toBe("Web app");
    expect(defaultName("memo", "en")).toBe("Memo");
    expect(defaultName("formDeadline", "en", { title: "Reading log" })).toBe("Reading log due");
  });

  test("모르는 언어·빈 언어는 한국어, 모르는 종류는 던진다", () => {
    expect(defaultName("webApp", "fr")).toBe("웹앱");
    expect(defaultName("webApp")).toBe("웹앱");
    expect(() => defaultName("nope", "ko")).toThrow();
  });

  test("값에 든 자리 표시는 다시 끼우지 않는다", () => {
    expect(defaultName("copy", "ko", { title: "{{title}} 연습" })).toBe("{{title}} 연습 (복사)");
  });

  test("종류마다 ko·en이 있고 자리 이름이 같다", () => {
    const slots = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
    for (const [kind, texts] of Object.entries(DEFAULT_NAMES)) {
      expect(Object.keys(texts).sort()).toEqual(["en", "ko"]);
      expect([kind, slots(texts.en)]).toEqual([kind, slots(texts.ko)]);
    }
  });
});

describe("프런트 사전과 같은 낱말", () => {
  const same = (kind, ns, path, params = {}, rename = (p) => p) => {
    for (const locale of ["ko", "en"]) {
      expect([locale, defaultName(kind, locale, params)]).toEqual([locale, fill(at(dict(locale, ns), path), rename(params))]);
    }
  };
  test("복사본·가져온 양식·웹앱·메모", () => {
    same("copy", "boards", "duplicate.copyName", { title: "A" }, (p) => ({ name: p.title }));
    same("copy", "boards", "survey.copyTitle", { title: "A" });
    same("copy", "forms", "builder.rubric.copyTitle", { title: "A" });
    same("importedForm", "common", "defaultName.importedForm");
    same("webApp", "forms", "app.fallback");
    same("memo", "courses", "att.note.memo");
  });
});

describe("Alter가 복사본을 알아본다(alter/tools/lib/copyTitles.js)", () => {
  test.each(["ko", "en"])("%s", (locale) => {
    const title = defaultName("copy", locale, { title: "광합성 퀴즈" });
    expect(isCopyTitle(title)).toBe(true);
    expect(stripCopyMarks(title)).toBe("광합성 퀴즈");
  });
});

describe("누구의 언어인가", () => {
  const deps = (academy) => ({ findAcademy: async () => academy });

  test("만든 사람의 화면 언어를 따른다", async () => {
    expect(await localeOfUser({ academyId: "a", locale: "ko" }, deps(on))).toBe("ko");
    expect(await localeOfUser({ academyId: "a", locale: "en" }, deps(on))).toBe("en");
    expect(await localeOfUser({ academyId: "a" }, deps({ ...on, defaultLocale: "en" }))).toBe("en");
  });

  test("스위치가 꺼진 학원은 영어 사용자도 한국어", async () => {
    expect(await localeOfUser({ academyId: "a", locale: "en" }, deps(off))).toBe("ko");
    expect(defaultName("copy", await localeOfUser({ academyId: "a", locale: "en" }, deps(off)), { title: "Quiz" })).toBe("Quiz (복사)");
  });

  test("학원을 못 찾거나 찾다 실패해도 한국어로 저장은 된다", async () => {
    expect(await localeOfUser({ academyId: "a", locale: "en" }, deps(null))).toBe("ko");
    expect(await localeOfUser({ academyId: "a", locale: "en" }, { findAcademy: async () => { throw new Error("db"); } })).toBe("ko");
    expect(await localeOfUser(null)).toBe("ko");
  });

  test("여러 사람: 사람마다 자기 언어, 스위치가 꺼져 있으면 사용자를 찾지 않는다", async () => {
    const users = [{ _id: "u1", locale: "en" }, { _id: "u2", locale: "ko" }, { _id: "u3" }];
    const localeOf = await localesOfUsers("a", ["u1", "u2", "u3", "u4"], { ...deps(on), findUsers: async () => users });
    expect(["u1", "u2", "u3", "u4"].map(localeOf)).toEqual(["en", "ko", "ko", "ko"]);
    expect(defaultName("formDeadline", localeOf("u1"), { title: "Log" })).toBe("Log due");
    expect(defaultName("formDeadline", localeOf("u2"), { title: "독서 기록" })).toBe("독서 기록 마감");

    let asked = 0;
    const offOf = await localesOfUsers("a", ["u1"], { ...deps(off), findUsers: async () => { asked += 1; return users; } });
    expect(offOf("u1")).toBe("ko");
    expect(asked).toBe(0);
  });
});

describe("웹앱 패키지의 이름 없는 매니페스트", () => {
  test("언어를 주지 않으면 전과 같이 한국어", () => {
    expect(validateManifest(manifest).title).toBe("웹앱");
    expect(validateManifest(manifest, "ko").title).toBe("웹앱");
  });
  test("영어 사용자는 영어, 이름이 있으면 그 이름", () => {
    expect(validateManifest(manifest, "en").title).toBe("Web app");
    expect(validateManifest({ ...manifest, title: "예약" }, "en").title).toBe("예약");
  });
});

describe("defaultNameFor: 만든 사람의 언어로 붙인 이름", () => {
  test("학원을 읽지 못하는 환경(시험)에서는 한국어", async () => {
    const { defaultNameFor, defaultNameForOwner } = await import("../../src/services/creatorLocale.js");
    expect(await defaultNameFor({ academyId: "a", locale: "en" }, "copy", { title: "Quiz" })).toBe("Quiz (복사)");
    expect(await defaultNameFor(null, "webApp")).toBe("웹앱");
    expect(await defaultNameForOwner("a", "u1", "memo")).toBe("메모");
  });
});
