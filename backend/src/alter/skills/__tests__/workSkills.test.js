import { familiesOnPage, spokenWorkSkills, WORK_SKILLS, workFlowNote, workSkillsHere } from "../work/index.js";
import { boardWorkFamilies } from "../../routing/rules/intent.js";
import { notForNote } from "../../routing/rules/notFor.js";
import { listTools } from "../../tools/registry.js";
import { listSkills } from "../registry.js";

// 업무 절차 하나가 그 업무의 말·화면·흐름·도구·못 하는 일을 갖는다. 흩어진 표를 다시 만들지 않게 계약으로 본다.
describe("업무 절차 목록", () => {
  test("스킬이 적은 도구는 모두 등록되어 있다", () => {
    const names = new Set(listTools().map((tool) => tool.name));
    const missing = WORK_SKILLS.flatMap((skill) => skill.tools.filter((name) => !names.has(name)).map((name) => `${skill.id}:${name}`));
    expect(missing).toEqual([]);
  });

  test("도구 이름은 스킬·업무 절차의 이름과 겹치지 않는다(tool-scopes.md 「이름 넷」)", () => {
    const names = new Set([...WORK_SKILLS, ...listSkills()].map((skill) => skill.name));
    expect(listTools().filter((tool) => names.has(tool.label)).map((tool) => `${tool.name}:${tool.label}`)).toEqual([]);
  });

  test("양식 이름·복사 말은 양식 관리 스킬이, 댓글 지우기는 보드 글 스킬이 맡는다", () => {
    expect(spokenWorkSkills("Muse 시험 신청 양식 이름을 바꿔줘").map((skill) => skill.id)).toContain("form-admin");
    expect(spokenWorkSkills("[Muse 시험] 시험 댓글을 삭제해줘").map((skill) => skill.id)).toContain("board-posts");
    expect(familiesOnPage({ pageType: "form-editor" })).toContain("formAdmin");
  });

  test("열린 업무의 흐름 한 줄과 못 하는 일이 턴 사실로 들어간다", () => {
    const note = workFlowNote(["formAdmin"], "이 양식 복사해 줘");
    expect(note).toContain("[업무 흐름]");
    // 못 하는 일은 말이 그 스킬을 부르지 않아도 모든 업무 절차에서 본다(asks가 거른다).
    // #1159: 보드 지우기는 이제 delete_board 카드로 한다(못 하는 일이 아님). 판정은 routing/rules/writeAsk.js asksBoardDelete.
    expect(notForNote(WORK_SKILLS, "이 보드 「[피클 시험] 14R 활동 보드」를 글·활동까지 모두 포함해 완전히 삭제해 줘.")).not.toContain("보드 삭제는");
    const cannot = notForNote(WORK_SKILLS, "Muse 시험 신청 양식 삭제해 줘");
    expect(cannot).toContain("관리자 양식 삭제는 Alter가 하지 않습니다");
    expect(notForNote(WORK_SKILLS, "내일 회의 일정 알려 줘")).toBe("");
  });

  test("#1317 18R 활동 공개 전환은 활동 흐름 줄이 설정 도구(activity.visibility)로 이끈다", () => {
    for (const said of ["방금 만든 활동을 게시해 줘.", "지금 열어 둔 이 활동을 공개 상태로 전환해 줘."]) {
      const note = workFlowNote(["form", "board", "approval"], said);
      expect(note).toContain("change_setting");
      expect(note).toContain("activity.visibility");
    }
  });

  test("학기 준비: 강의실·교과목 더하기와 점검은 도구로, 학기 만들기·지우기는 못 한다고 말한다", () => {
    const ids = (text) => spokenWorkSkills(text).map((skill) => skill.id);
    expect(ids("이번 학기 강의실에 '[Muse 시험] 실험실' 추가해 줘")).toContain("admin-setup");
    expect(ids("다음 학기 준비 다 됐는지 점검해 줘")).toContain("admin-setup");
    expect(workFlowNote([], "교과목에 국어/공통국어 넣어 줘")).toContain("manage_season");
    expect(notForNote(WORK_SKILLS, "강의실 302호 넣어 줘")).toBe("");
    // #1159 P1 10: 강의실·교과목 지우기는 manage_season이 쓰는 수업 수를 카드에 적고 한다.
    expect(notForNote(WORK_SKILLS, "강의실 302호 지워 줘")).not.toContain("지우기는 Alter가 하지 않습니다");
    expect(ids("강의실 302호 지워 줘")).toContain("admin-setup");
    // 수업 개설 요청에 강의실·교과목이 값으로 나오면 학기 준비 도구를 싣지 않는다(측정 nc-unknown-room: 학기 상태를 먼저 읽어 비용 6.5 Alt).
    expect(ids("'[측정] 코딩 기초' 수업 개설해 줘. 과학 과목, 화요일 3교시, 정원 20명, 강의실은 우주정거장으로.")).not.toContain("admin-setup");
    expect(ids("과학 교과목으로 새 수업 열어 줘, 강의실은 과학실")).not.toContain("admin-setup");
    expect(ids("이번 학기 강의실 목록 보여 줘")).toContain("admin-setup");
    expect(notForNote(WORK_SKILLS, "새 학기 만들어 줘")).toBe("");
    expect(notForNote(WORK_SKILLS, "김하늘 학생 이번 학기 1학년 2반으로 등록해 줘")).toBe("");
    expect(ids("김하늘 학생 이번 학기 1학년 2반으로 등록해 줘")).toContain("admin-setup");
    expect(notForNote(WORK_SKILLS, "새 계정 만들어서 초대 메일 보내 줘")).toContain("새 계정 만들기와 초대 메일은 Alter가 하지 않습니다");
    expect(notForNote(WORK_SKILLS, "다음 학기 평가 항목 정해 줘")).toBe("");
    expect(ids("다음 학기 평가 항목에 자기평가 더해 줘")).toContain("admin-setup");
    // #904: 방금 만든 학기가 있는지 물어도 학기 도구를 싣는다. 학기 수업·시간표를 묻는 말에는 싣지 않는다.
    expect(ids("방금 만든 학기 잘 들어갔어?")).toContain("admin-setup");
    expect(ids("2027 1학기 만들어졌어?")).toContain("admin-setup");
    expect(ids("이번 학기 수업 있어?")).not.toContain("admin-setup");
    // #1159 P1: 사람·학년별 학기 권한 예외는 학기 준비 갈래에서 manage_permission_exceptions로.
    expect(ids("3학년만 수강신청 열어 줘")).toContain("admin-setup");
    expect(ids("김하늘 학생 수강신청 권한 예외로 허용해 줘")).toContain("admin-setup");
    expect(ids("수강신청 권한 예외 누구야?")).toContain("admin-setup");
    expect(workFlowNote([], "2학년 1반만 수업 개설 가능하게 해 줘")).toContain("manage_permission_exceptions");
    expect(ids("이번 주 AI 사용량 알려 줘")).toContain("admin-setup");
    expect(ids("학교 링크에 학교 홈페이지 추가해 줘")).toContain("admin-setup");
    expect(ids("사이드바 목표에서 학생 기록 섹션 숨겨 줘")).toContain("admin-setup");
    expect(ids("목표 표시에서 교사 총 학점 목표 20으로")).toContain("admin-setup");
    expect(ids("학교 대시보드 요약해 줘")).toContain("admin-setup");
    // #1159 P1-5: 학교 AI 탭(역할·사람별 AI 허용, 스킬 자료 연결)은 학교 AI 갈래(school-ai)의 manage_school_ai로(newtools r9 뒤 학기 준비에서 떼어 냄).
    expect(ids("학생도 AI 쓰게 해 줘")).not.toContain("admin-setup");
    expect(ids("학생도 AI 쓰게 해 줘")).toContain("school-ai");
    expect(ids("김하늘 학생 AI 사용 권한 예외로 막아 줘")).toContain("school-ai");
    expect(ids("수업 스킬에 수업 설계 지침 연결해 줘")).toContain("school-ai");
    expect(workFlowNote([], "학생도 AI 쓰게 해 줘")).toContain("manage_school_ai");
    // #1159 P1-6: 학교 공식 지침·학습정보 항목은 manage_ai_library로.
    expect(ids("학교 공식 지침 하나 추가해 줘: 평가 문장은 학생 이름 대신 학생으로")).toContain("school-ai");
    expect(ids("라이브러리에 과학 실험 안전 수칙 올려 줘")).toContain("school-ai");
    expect(ids("라이브러리 목록 보여 줘")).toContain("school-ai");
    // newtools 7회차: 「공식 AI 지침」과 「Alter 쓸 수 있게」가 갈래를 열지 않아 다른 도구로 찾거나 open_work를 한 번 더 불렀다.
    expect(ids("우리 학교 공식 AI 지침이랑 학습 정보 뭐 있는지 보여 줘")).toContain("school-ai");
    expect(ids("우리 학교 학생들도 Alter 쓸 수 있게 해 줘")).toContain("school-ai");
    expect(workFlowNote([], "학교 공식 지침 하나 추가해 줘")).toContain("manage_ai_library");
  });
});

// #1353 #1412: 보드·활동 화면의 「양식」은 화면의 활동이다. 관리자 양식 업무는 관리자 양식을 분명히 말할 때만 연다.
describe("보드 화면에서 「양식」은 활동", () => {
  const activityScreen = { pageType: "activity", boardId: "e".repeat(24), formId: "f".repeat(24) };
  const boardScreen = { pageType: "board", boardId: "e".repeat(24) };
  const copyAsk = "지금 연 '밤 점검 신청 양식 (복사)' 양식을 복사해서 복사본 이름을 '새 복사본'으로 해 줘. 원본은 바꾸지 마.";

  test("활동 편집 화면의 양식 복사는 관리자 양식 갈래를 열지 않는다", () => {
    const spoken = spokenWorkSkills(copyAsk, activityScreen).map((skill) => skill.id);
    expect(spoken).toContain("activity");
    expect(spoken).not.toContain("form-admin");
    expect(boardWorkFamilies({ message: copyAsk, pageContext: activityScreen })).not.toContain("formAdmin");
    expect(boardWorkFamilies({ message: copyAsk, pageContext: activityScreen })).toContain("form");
  });

  test("관리자 양식을 분명히 말하거나 다른 화면이면 관리자 양식 갈래를 연다", () => {
    expect(spokenWorkSkills("관리자 양식 「시간표 틀」 복사해 줘", boardScreen).map((skill) => skill.id)).toContain("form-admin");
    expect(spokenWorkSkills(copyAsk, { pageType: "form-editor" }).map((skill) => skill.id)).toContain("form-admin");
    expect(spokenWorkSkills(copyAsk).map((skill) => skill.id)).toContain("form-admin");
  });

  test("보드 화면의 「그 양식 삭제해 줘」는 관리자 양식 안내 대신 활동을 묻는다", () => {
    const note = notForNote(workSkillsHere("그 양식 삭제해 줘", boardScreen), "그 양식 삭제해 줘", boardScreen);
    expect(note).toContain("보드 활동");
    expect(note).toContain("어느 것인지 물으세요");
    expect(note).not.toContain("관리자 양식 삭제는");
    const admin = notForNote(workSkillsHere("이 양식 삭제해 줘", { pageType: "form-editor" }), "이 양식 삭제해 줘", { pageType: "form-editor" });
    expect(admin).toContain("관리자 양식 삭제는");
    expect(admin).not.toContain("이 화면의 「양식」은 보드 활동");
  });
});
