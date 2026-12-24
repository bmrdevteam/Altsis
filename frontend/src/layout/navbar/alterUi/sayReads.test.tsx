import i18n from "i18n";
import words from "./serverWords.json";
import { sayText } from "./say";
import { stepLineParts, stepLineText, storedStepViews, toolStepView } from "./stepView";

/**
 * 확인 카드 밖의 서버 글(읽기 도구의 결과 한 줄 — 서버 core/sayingReads.js·core/sayLine.js)을 화면 언어로 그린다.
 * 한국어 화면은 서버 글 그대로이고, 영어 화면은 덧붙인 종류(`alter:read.*`)나 대응표로 그린다. 종류가 없는 줄은 원문을 접어 둔다.
 */
// 한글이 섞였는지는 글자 종류로 본다(완성형 범위만 보면 자모를 놓친다).
const HANGUL = /\p{Script=Hangul}/u;
const tool = (summary: string, summaryI18n?: object) => toolStepView({ name: "get_my_students", label: "내 학생", status: "done", summary, ...(summaryI18n ? { summaryI18n } : {}) });

describe("읽기 도구의 결과 한 줄", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 종류가 붙어도 서버 글 그대로다", () => {
    const view = tool("학생 3명", { key: "read.students", params: { n: 3 } });
    expect(stepLineText("내 학생: 학생 3명", view)).toBe("내 학생: 학생 3명");
    expect(stepLineParts("내 학생: 학생 3명", view)).toEqual({ text: "내 학생: 학생 3명" });
  });

  test("영어 화면: 종류가 붙은 줄은 영어로, 종류가 없는 줄은 「완료」 줄에 원문을 접어 둔다", async () => {
    await i18n.changeLanguage("en");
    const said = stepLineText("내 학생: 학생 3명", tool("학생 3명", { key: "read.students", params: { n: 3 } }));
    expect(said).toMatch(/Students: 3$/);
    expect(HANGUL.test(said)).toBe(false);
    // 사용자 자료(보드·글 이름)는 그대로 끼운다
    expect(sayText({ key: "read.post", params: { board: "과학", title: "기말 범위" } })).toBe("Post “기말 범위” on the “과학” board");
    const plain = stepLineParts("내 학생: 학교 전체에서 본 학생 4명", tool("학교 전체에서 본 학생 4명"));
    expect(HANGUL.test(plain.text)).toBe(false);
    expect(plain.original).toBe("학교 전체에서 본 학생 4명");
  });

  test("수가 끼는 틀은 …One/…Many 짝이 있으면 수로 고른다(짝이 없으면 그 틀 그대로)", async () => {
    await i18n.changeLanguage("en");
    expect(sayText({ key: "read.guide", params: { query: "board", n: 1 } })).toBe("Searched “board”: 1 guide");
    expect(sayText({ key: "read.guide", params: { query: "board", n: 2 } })).toBe("Searched “board”: 2 guides");
    expect(sayText({ key: "read.libraryHits", params: { n: 1 } })).toBe("School materials: 1");
    await i18n.changeLanguage("ko");
    expect(sayText({ key: "read.guide", params: { query: "보드", n: 1 } })).toBe("‘보드’ 찾음: 안내 1건");
  });

  test("값이 끼지 않는 결과 줄은 대응표로 옮긴다(다시 연 옛 대화의 줄도 같다)", async () => {
    await i18n.changeLanguage("en");
    for (const [line, key] of Object.entries(words.stepSummary)) {
      const shown = stepLineText(`내 할 일: ${line}`, tool(line));
      expect([line, HANGUL.test(shown)]).toEqual([line, false]);
      expect([line, shown.endsWith(i18n.t(`alter:stepLine.summary.${key}` as "alter:stepLine.summary.checked"))]).toEqual([line, true]);
    }
    const stored = storedStepViews([{ text: "내 할 일: 할 일 없음", tool: "get_my_todos", status: "done", summary: "할 일 없음" }]);
    expect(stepLineText("내 할 일: 할 일 없음", stored?.[0].view)).toMatch(/No to-dos$/);
  });
});
