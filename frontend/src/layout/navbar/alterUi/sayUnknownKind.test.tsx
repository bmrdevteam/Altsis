import i18n from "i18n";
import { confirmNote, confirmSummary, confirmValue } from "./confirmLabels";
import { sayPartial, sayText } from "./say";
import { stepLineParts } from "./stepView";

/**
 * 서버와 화면은 따로 배포된다. 서버가 새 종류(문장 표에 막 더한 열쇠)를 보내는데 화면의 사전이 아직 옛것이면
 * 화면은 그 글을 감추거나 열쇠를 내보이지 않고 서버의 한국어 원문으로 물러선다(사전은 문장 표에서 만든다 — backend `npm run sync-sayings`).
 */
describe("화면이 아직 모르는 종류(서버가 먼저 배포된 때)", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });
  const unknown = { key: "say.note.notDeployedYet", params: { n: 2 } };
  const known = { key: "say.note.eventDeleted", params: {} };

  it("한국어 화면은 종류와 상관없이 서버 글 그대로다", () => {
    expect(confirmSummary("새 문장입니다.", unknown)).toEqual({ text: "새 문장입니다." });
    expect(confirmNote("새 문장입니다.", { parts: [known, unknown] })).toEqual({ text: "새 문장입니다." });
    expect(confirmValue("새 값", unknown)).toBe("새 값");
    expect(stepLineParts("새 단계 글", { tool: "", status: "done", i18n: unknown })).toEqual({ text: "새 단계 글" });
  });

  it("영어 화면은 모르는 종류를 빈 글로 두지 않고 안내 글과 펼쳐 볼 원문을 준다", async () => {
    await i18n.changeLanguage("en");
    expect(sayText(unknown)).toBe("");
    expect(sayPartial(unknown)).toBe(true);
    expect(confirmSummary("새 문장입니다.", unknown)).toEqual({ text: i18n.t("alter:confirm.genericSummary"), original: "새 문장입니다.", open: true });
    // 조각 가운데 아는 것만 옮기고, 모르는 조각이 있으니 원문을 함께 준다
    expect(confirmNote("지운 일정은 되살릴 수 없습니다. 새 문장입니다.", { parts: [known, unknown] })).toEqual({ text: i18n.t("alter:say.note.eventDeleted"), original: "지운 일정은 되살릴 수 없습니다. 새 문장입니다." });
    expect(confirmValue("새 값", unknown)).toBe("새 값");
    expect(stepLineParts("새 단계 글", { tool: "", status: "done", i18n: unknown })).toEqual({ text: i18n.t("alter:stepLine.koreanOnly"), original: "새 단계 글" });
  });
});
