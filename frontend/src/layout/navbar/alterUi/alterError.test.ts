import i18n from "i18n";
import { alterErrorText, friendlyAlterError } from "./alterError";
import { formSaveErrorNotice, formSaveErrorText } from "./formSaveError";
import { notice, noticeHistory, noticeScreen } from "./localNotice";

/**
 * 오류 줄 한 통로(alterError.ts).
 * - 한국어 화면: 서버 문장 그대로(없으면 자리별 문구) — 전과 같은 글자.
 * - 영어 화면: 한국어 문장은 보이지 않는다. 코드의 사전 글, 없으면 자리별 문구.
 */
const HANGUL = /[가-힣]/;
const CASES: { data: any; scope?: "confirm" }[] = [
  { data: { code: "CONSUMED", message: "이미 사용한 확인입니다. 다시 요청해 주세요." }, scope: "confirm" },
  { data: { code: "EXPIRED", message: "확인 시간이 지났습니다. 다시 확인해 주세요." }, scope: "confirm" },
  { data: { code: "NOT_FOUND", message: "확인을 찾을 수 없습니다." }, scope: "confirm" },
  { data: { code: "STAGE", message: "반영 전 확인이 아닙니다." }, scope: "confirm" },
  { data: { code: "NOT_FOUND", message: "대화를 찾을 수 없습니다." } },
  { data: { code: "SOME_NEW_CODE", message: "새로 생긴 한국어 문장입니다." } },
  { data: { message: "코드 없는 한국어 문장입니다." } },
  { data: { message: "서버 오류가 발생했습니다." } },
  { data: { message: "SEASON_NOT_FOUND" } },
  { data: {} },
];

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

test("한국어 화면은 서버 문장 그대로, 없으면 자리별 문구다", () => {
  for (const { data, scope } of CASES) expect(alterErrorText(data, "자리 문구", scope)).toBe(data.message || "자리 문구");
});

test("영어 화면에는 한국어 문장이 보이지 않는다", async () => {
  await i18n.changeLanguage("en");
  for (const { data, scope } of CASES) {
    const text = alterErrorText(data, "Couldn't delete the chat.", scope);
    expect([data, HANGUL.test(text), Boolean(text)]).toEqual([data, false, true]);
    expect(HANGUL.test(friendlyAlterError(data, "Couldn't delete the chat."))).toBe(false);
  }
  expect(alterErrorText(CASES[0].data, "x", "confirm")).toBe(i18n.t("alter:confirm.error.CONSUMED"));
  expect(alterErrorText(CASES[1].data, "x", "confirm")).toBe(i18n.t("alter:confirm.error.EXPIRED"));
  // 같은 코드라도 카드가 아니면 일반 문구
  expect(alterErrorText(CASES[4].data, "x")).toBe(i18n.t("alter:error.NOT_FOUND"));
  // 모르는 코드·코드 없는 문장은 무엇을 하다 실패했는지 드러나는 자리별 문구
  expect(alterErrorText(CASES[5].data, "Couldn't delete the chat.")).toBe("Couldn't delete the chat.");
  expect(alterErrorText(CASES[6].data, "Couldn't delete the chat.")).toBe("Couldn't delete the chat.");
  expect(alterErrorText(CASES[9].data, "Couldn't delete the chat.")).toBe("Couldn't delete the chat.");
  // 한국어가 아닌 글(브라우저 오류 등)은 그대로
  expect(alterErrorText({ message: "Failed to fetch" }, "x")).toBe("Failed to fetch");
});

test("기록(Alter에 가는 글)은 화면 언어와 상관없이 서버 문장 그대로다", async () => {
  const err = { response: { status: 400, data: { message: "양식 이름이 너무 깁니다." } } };
  const attach = [notice("attachFailedReason", { name: "a.pdf", reason: "파일을 읽지 못했습니다.", code: "X" })];
  const ko = [formSaveErrorText(err, "제목"), noticeHistory(attach), noticeScreen(attach), noticeScreen([formSaveErrorNotice(err, "제목")])];
  expect(ko).toEqual(["양식 이름이 너무 깁니다.", "「a.pdf」 첨부를 넣지 못했습니다: 파일을 읽지 못했습니다.", "「a.pdf」 첨부를 넣지 못했습니다: 파일을 읽지 못했습니다.", "양식 이름이 너무 깁니다."]);
  await i18n.changeLanguage("en");
  expect([formSaveErrorText(err, "제목"), noticeHistory(attach)]).toEqual(ko.slice(0, 2));
  expect(noticeScreen(attach)).toBe(i18n.t("alter:local.attachFailedRetry", { name: "a.pdf" }));
  expect(noticeScreen([formSaveErrorNotice(err, "제목")])).toBe(i18n.t("alter:local.formSaveFailed"));
  const spent = [notice("text", { text: "이미 사용한 확인입니다. 다시 요청해 주세요.", shown: "This confirmation was already used. Ask again." })];
  expect(noticeHistory(spent)).toBe("이미 사용한 확인입니다. 다시 요청해 주세요.");
  expect(HANGUL.test(noticeScreen(spent))).toBe(false);
});
