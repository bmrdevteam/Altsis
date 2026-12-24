import i18n from "i18n";
import { confirmLabel, confirmNote, confirmSummary, confirmTitle, confirmValue } from "./confirmLabels";

/**
 * #2728 — 확인 카드(쓰기 도구)의 요약·주석·값: 서버가 덧붙인 종류와 값(backend core/say.js)을 영어 화면이 영어로 그린다.
 * 한국어 화면은 서버 글 그대로다(사전을 거치지 않는다). 사용자 글(이름·제목)은 값 그대로 끼운다.
 */
// 시험 글에 한글이 남았는지만 본다(뜻을 가르는 판별이 아니다)
const HANGUL = /\p{Script=Hangul}/u;
const en = () => i18n.changeLanguage("en");

afterEach(async () => {
  await i18n.changeLanguage("ko");
});

describe("확인 카드의 종류와 값(영어 화면)", () => {
  it("「N명」은 1일 때 단수, 그 밖은 복수다. 한국어 화면은 서버 글 그대로", async () => {
    const one = { key: "say.value.people", params: { n: 1 } };
    expect(confirmValue("1명", one)).toBe("1명");
    await en();
    expect(confirmValue("1명", one)).toBe("1 person");
    expect(confirmValue("0명", { key: "say.value.people", params: { n: 0 } })).toBe("0 people");
    expect(confirmValue("학생 1명", { key: "say.value.students", params: { n: 1 } })).toBe("1 student");
    expect(confirmValue("2명 → 3명", { key: "say.value.peopleChange", params: { n: 2, to: 3 } })).toBe("2 → 3");
  });

  it("수업 정원 카드: 맨 윗줄 「수업」 이름표와 요약이 영어로, 수업 이름은 그대로", async () => {
    await en();
    expect(confirmLabel("수업", { skillId: "manage_course" })).toBe(i18n.t("alter:confirm.label.course"));
    const summary = { key: "say.summary.courseLimit", params: { course: "과학 탐구", beforeSay: { key: "say.value.people", params: { n: 3 } }, afterSay: "say.word.noLimit", n: 1 } };
    const shown = confirmSummary("「과학 탐구」의 수강정원을 3명 → 제한 없음으로 바꿉니다(지금 수강생 1명). 이 카드는 수강정원만 바꿉니다.", summary);
    expect(shown).toEqual({ text: "Change the capacity of “과학 탐구”: 3 people → No limit (enrolled now: 1). This card changes only the capacity." });
  });

  it("조각 목록 요약(보드에 사람 넣기·기록 항목 권한)은 조각을 이어 그리고, 옮기지 못한 조각이 있으면 원문을 접어 둔다", async () => {
    await en();
    const add = { parts: [{ key: "say.summary.boardAddMembers", params: { board: "2학년 과학", n: 1, names: "이바다 (lee01)" } }, { key: "say.note.boardInviteOff", params: {} }] };
    const shown = confirmSummary("원문", add);
    expect(shown.original).toBeUndefined();
    expect(shown.text).toContain("Add 1 to the “2학년 과학” board as members: 이바다 (lee01).");
    const access = { parts: [{ key: "say.summary.recordAccessChange", params: { item: "진로 희망" } }, { key: "say.part.accessChange.student", params: { beforeSay: "say.word.access.student.undefined", afterSay: "say.word.access.student.view" } }] };
    expect(confirmSummary("원문", access).text).toBe("Change access to the record item “진로 희망”: Students: none → view own record.");
    const partial = confirmSummary("한국어 원문", { parts: [{ key: "say.summary.postEditDraft", params: { board: "가", title: "나" } }], more: true });
    expect(partial).toEqual({ text: "Edit the private draft “나” on the “가” board:", original: "한국어 원문" });
  });

  it("구글 캘린더 일정: 일시는 값(ISO)으로 받아 화면 언어로 그린다", async () => {
    await en();
    const said = { parts: [{ key: "say.summary.googleEventAdd", params: { account: "t@example.test", title: "상담", whenSay: { key: "say.value.allDay", params: { day: "2026-12-10" } } } }, { key: "say.part.location", params: { place: "상담실" } }] };
    const shown = confirmSummary("구글 캘린더(t@example.test)에 「상담」 (2026년 12월 10일 (목) 종일) 일정을 추가합니다. 장소: 상담실", said);
    expect(shown.original).toBeUndefined();
    expect(shown.text).toContain("Dec 10, 2026");
    expect(HANGUL.test(shown.text.replace("상담실", "").replace("상담", ""))).toBe(false);
  });

  it("제목·주석·값의 낱말: 권한 예외 제목, 스킬 이름이 낀 주석, 기록 항목 값", async () => {
    await en();
    expect(confirmTitle("수강신청 권한 예외", { i18n: { title: { key: "say.title.permException.enrollment", params: {} } }, skillId: "manage_permission_exceptions" })).toBe("Enrollment permission exceptions");
    const note = confirmNote("원문", { key: "say.note.skillLibraryLinked", params: { labelSay: "say.word.skill.syllabus_draft" } });
    expect(note.original).toBeUndefined();
    expect(note.text).toContain("the Course skill");
    expect(confirmValue("독서(누적, 칸 1개)", { key: "say.value.recordItem", params: { name: "독서", dataSay: "say.word.recordData.array", n: 1 } })).toBe("독서 (cumulative, fields: 1)");
    expect(confirmLabel("김하늘 1번째 줄", { skillId: "save_student_records" }, undefined, { key: "say.label.studentRow", params: { name: "김하늘", n: 1 } })).toBe("김하늘, row 1");
  });
});
