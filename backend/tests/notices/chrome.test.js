/**
 * 푸시·메일 틀의 고정 문구: 키 표와 ko·en 사전이 맞고, 한국어 글은 옮기기 전 코드의 글과 같은 글자다.
 */
import { CHROME_KEYS, chromeText } from "../../src/notices/chrome.js";
import { NOTICE_LOCALES } from "../../src/data/noticeLocales.generated.js";

const flatKeys = (node, prefix = "") =>
  Object.entries(node).flatMap(([name, value]) =>
    typeof value === "string" ? [`${prefix}${name}`] : flatKeys(value, `${prefix}${name}.`)
  );
const varsOf = (template) => [...template.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();

/** 옮기기 전 코드에 있던 글(글자 그대로). */
const KO_BEFORE = {
  "push.tapToOpen": "알림을 확인하려면 탭하세요.",
  "push.chatTitle": "새 메시지",
  "push.chatBody": "새 채팅 메시지가 있습니다.",
  "push.groupChat": "그룹 채팅",
  "push.boardChat": "보드 채팅",
  "push.board": "보드",
  "push.teamRoom": "팀방",
  "push.mention": "{{sender}}님이 회원님을 언급했어요 · {{room}}",
  "push.threadReply": "{{sender}}님의 스레드 답글 · {{room}}",
  "push.testTitle": "Altsis 테스트 알림",
  "push.testBody": "잠금화면 알림이 정상적으로 설정되었습니다.",
  "mail.school": "학교",
  "mail.board": "보드",
  "mail.form": "양식",
  "mail.notice": "알림",
  "mail.open": "앱에서 열기",
  "mail.footer": "이 메일은 Altsis 알림입니다. 수신은 앱 설정에서 바꿀 수 있습니다.",
  "mail.testTitle": "[Altsis] 이메일 알림 테스트",
  "mail.testBody": "아카데미 이메일 알림이 정상적으로 설정되었습니다. 이 메일은 테스트 발송입니다.",
  "mail.testCategory": "테스트",
  "mail.platformTestTitle": "[Altsis] 기본 메일 테스트",
  "mail.platformTestBody": "소유자 기본 메일 서버가 정상적으로 설정되었습니다. 이 메일은 테스트 발송입니다.",
  "reset.subject": "[{{academyName}}] 비밀번호 다시 정하기",
  "reset.intro": "{{userName}}님, 아래 주소에서 새 비밀번호를 정할 수 있습니다.",
  "reset.link": "새 비밀번호 정하기",
  "reset.note": "주소는 30분 동안 한 번만 쓸 수 있습니다. 요청한 적이 없다면 이 메일을 무시하세요.",
};

describe("고정 문구 사전(chrome)", () => {
  const keys = Object.keys(CHROME_KEYS).sort();

  test("키 표와 ko·en 사전의 키가 같다", () => {
    expect(flatKeys(NOTICE_LOCALES.ko.chrome).sort()).toEqual(keys);
    expect(flatKeys(NOTICE_LOCALES.en.chrome).sort()).toEqual(keys);
    expect(Object.keys(KO_BEFORE).sort()).toEqual(keys);
  });

  test.each(keys)("%s: 한국어는 옮기기 전 글자 그대로이고, ko·en의 값 이름이 표와 같다", (key) => {
    expect(chromeText("ko", key)).toBe(KO_BEFORE[key]);
    expect(varsOf(chromeText("ko", key))).toEqual([...CHROME_KEYS[key]].sort());
    expect(varsOf(chromeText("en", key))).toEqual([...CHROME_KEYS[key]].sort());
    expect(chromeText("en", key)).not.toMatch(/[가-힣]/);
  });

  test("값을 끼우고, 그 언어에 없으면 한국어 글을 쓴다", () => {
    expect(chromeText("en", "reset.subject", { academyName: "별무리" })).toBe("[별무리] Reset your password");
    const onlyKo = { ko: { chrome: { push: { chatTitle: "새 메시지" } } }, en: {} };
    expect(chromeText("en", "push.chatTitle", undefined, onlyKo)).toBe("새 메시지");
    expect(() => chromeText("ko", "push.nope")).toThrow();
  });
});
