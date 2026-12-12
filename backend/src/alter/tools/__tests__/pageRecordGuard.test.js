import { pageRecordFirst, syllabusFieldNotSetting } from "../lib/pageRecordGuard.js";
import { pickSyllabusChoiceRequests } from "../../../services/aiPromptPolicy.js";
import { redoNote } from "../../../services/alterAgentProtocol.js";

const ctx = (message, pageType = "syllabus", turnFacts = {}) => ({ userMessage: message, pageContext: { pageType }, turnFacts });

describe("강의계획서 화면의 칸 고치기는 문서가 아니다 (#732)", () => {
  test("주차 학습내용을 바꾸라는 말은 한 번 계획서 저장 도구로 돌려보낸다", () => {
    const facts = {};
    const first = pageRecordFirst(ctx("3주차 학습내용을 '융해와 응고 실험'으로 바꿔줘. 저장 전에 확인 카드로 보여줘", "syllabus", facts));
    expect(first.redo).toBe(true);
    expect(first.summary).toContain("save_syllabus_info");
    expect(pageRecordFirst(ctx("3주차 학습내용을 바꿔줘", "syllabus", facts))).toBeNull();
  });

  test("문서·출력물을 말하거나 다른 화면이면 막지 않는다", () => {
    expect(pageRecordFirst(ctx("점검 문서에서 3주차 학습내용 줄을 고쳐줘"))).toBeNull();
    expect(pageRecordFirst(ctx("계획서를 A4 한 장 배포용으로 바꿔줘"))).toBeNull();
    expect(pageRecordFirst(ctx("3주차 학습내용을 바꿔줘", "board"))).toBeNull();
    expect(pageRecordFirst(ctx("3주차 학습내용이 뭐야?"))).toBeNull();
  });
});

describe("강의계획서 고르는 칸 바꾸기는 설정이 아니다 (#732)", () => {
  const form = {
    data: [
      {
        type: "table",
        data: {
          table: [
            [
              { type: "paragraph", data: { text: "가치분야" } },
              { type: "select", id: "v", options: [{ value: "1", text: "공동체" }, { value: "2", text: "샬롬" }] },
              { type: "paragraph", data: { text: "역량분야" } },
              { type: "select", id: "c", options: [{ value: "a", text: "사고력" }, { value: "b", text: "의사소통" }] },
            ],
            [{ type: "select", id: "g", name: "등급기준", options: [{ value: "AF", text: "A – 매우 뛰어남 … F" }, { value: "PF", text: "P/F" }] }],
          ],
        },
      },
    ],
  };
  const edit = (message, facts = {}) => ({ userMessage: message, pageContext: { pageType: "syllabus-edit", formSyllabus: form }, turnFacts: facts });

  test("수정 화면에서 칸 이름과 바꾸라는 말이면 설정 찾기를 한 번 강의계획서 초안으로 돌려보낸다", () => {
    const facts = {};
    const first = syllabusFieldNotSetting(edit("지금은 수정 화면이야. 이 계획서의 등급기준을 P/F 기준으로 바꿔서 화면 폼에 반영해줘.", facts));
    expect(first).toMatchObject({ redo: true, redoWith: "use_skill" });
    expect(first.summary).toContain("syllabus-draft");
    expect(syllabusFieldNotSetting(edit("등급기준을 P/F로 바꿔줘", facts))).toBeNull();
    // 양식의 칸 이름(왼쪽 제목 칸)으로도 알아본다.
    expect(syllabusFieldNotSetting(edit("역량분야를 의사소통으로 바꿔줘"))).not.toBeNull();
  });

  test("권한·설정을 말하거나 강의계획서 화면이 아니면 막지 않는다", () => {
    expect(syllabusFieldNotSetting(edit("수업 개설 권한을 교사에게 열어줘"))).toBeNull();
    expect(syllabusFieldNotSetting({ userMessage: "등급기준을 P/F로 바꿔줘", pageContext: { pageType: "board" }, turnFacts: {} })).toBeNull();
    const view = syllabusFieldNotSetting({ userMessage: "가치분야를 샬롬으로 바꿔줘", pageContext: { pageType: "syllabus" }, turnFacts: {} });
    expect(view).toMatchObject({ redoWith: "save_syllabus_info" });
  });

  test("말에서 고르는 칸과 선택지를 코드가 읽는다", () => {
    expect(pickSyllabusChoiceRequests(form, "가치분야를 '샬롬'으로, 역량분야를 '의사소통'으로 바꿔서 화면 폼에 반영해줘.").items).toEqual([
      { field: "가치분야", value: "샬롬" },
      { field: "역량분야", value: "의사소통" },
    ]);
    expect(pickSyllabusChoiceRequests(form, "이 계획서의 등급기준을 P/F 기준으로 바꿔줘").items).toEqual([{ field: "등급기준", value: "P/F" }]);
    expect(pickSyllabusChoiceRequests(form, "등급기준 알려줘")).toEqual({ items: [], problems: [] });
    expect(pickSyllabusChoiceRequests(form, "가치분야를 창의로 바꿔").problems[0]).toContain("고를 수 있는 값: 공동체 / 샬롬");
  });

  test("다른 도구로 가라고 돌려보낸 경우 되돌림 말도 그 도구를 가리킨다", () => {
    expect(redoNote("find_settings", "설정 찾기", "use_skill")).toContain("use_skill을(를) 부르세요");
    expect(redoNote("write_document", "문서")).toContain("write_document을(를) 다시 부르세요");
  });
});
