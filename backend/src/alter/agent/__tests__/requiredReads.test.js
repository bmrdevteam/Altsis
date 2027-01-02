import { asksDayAdvice as dayAdvice } from "../../routing/rules/dayAsk.js";
import { requiredReads, requiredReadsNote } from "../requiredReads.js";

const season = { formEvaluation: [{ label: "수행평가" }], subjects: { data: [["과학", "2학년 과학"]] } };
const all = ["get_course_evaluations", "grade_responses"];

describe("답하기 전에 꼭 볼 도구(2026-12-12 햇살중: 채점 요청에 채점 도구를 안 부르고 끝남)", () => {
  test("수업 평가 항목으로 채점을 말하면 수업 평가 현황을 먼저 본다(2026-12-12 재측정 eval-grade-help: 퀴즈 3개 나열)", () => {
    const reads = requiredReads({ message: "수행평가 채점 도와줘", season, toolNames: all });
    expect(reads.map((r) => r.tool)).toEqual(["get_course_evaluations"]);
    expect(reads[0].before).toEqual(["grade_responses"]);
    expect(requiredReads({ message: "2학년 과학 수행평가 채점 좀 도와줘", season, toolNames: all }).map((r) => r.tool)).toEqual([
      "get_course_evaluations",
    ]);
  });

  test("쓸 재료를 줄마다 적어 주면 입력 현황을 먼저 읽히지 않는다(#2830 세특 글 없이 현황표로 끝남)", () => {
    const message = "관찰 메모로 수행평가 의견 써 줘\n- 가온: 가설을 세 번 고치고 오차를 줄임\n- 나린: 모둠 기록 담당, 단위 오류를 찾음";
    expect(requiredReads({ message, season, toolNames: all })).toEqual([]);
    expect(requiredReads({ message: "수행평가 점수 넣어 줘\n- 가온: 85\n- 나린: 92", season, toolNames: all }).map((r) => r.tool)).toEqual(["get_course_evaluations"]);
  });

  test("화면에 보이는 평가 값을 물으면 화면이 바탕이라 수업 평가 현황을 먼저 읽히지 않는다(7단계 sv-docs-student)", () => {
    const screen = [...all, "get_current_screen"];
    const message = "지금 보고 있는 학생 이름과 과학 수행평가 글자 수, 그리고 아직 비어 있는 과목을 알려 줘";
    expect(requiredReads({ message, season, toolNames: screen })).toEqual([]);
    // 화면이 없으면 예전대로 수업 평가 현황을 먼저 본다.
    expect(requiredReads({ message, season, toolNames: all }).map((r) => r.tool)).toEqual(["get_course_evaluations"]);
  });

  test("수업 평가 항목과 함께 보드 활동·학생 답을 말하면 둘 다 본다", () => {
    expect(requiredReads({ message: "수행평가 퀴즈 학생 답 채점해 줘", season, toolNames: all }).map((r) => r.tool)).toEqual([
      "get_course_evaluations",
      "grade_responses",
    ]);
  });

  test("웹에서 찾아 달라고 했으면 찾지 않고 끝내지 않는다(2026-12-26 web 측정: 학생 0명이라 되묻고 끝남)", () => {
    const tools = [...all, "web_search"];
    const reads = requiredReads({ message: "우리 반 명단 보고 그 인원에 맞는 놀이를 웹에서 찾아 줘", season, toolNames: tools });
    expect(reads.map((r) => r.tool)).toEqual(["web_search"]);
    expect(reads[0].before).toEqual(["ask_user"]);
    expect(requiredReads({ message: "웹에서 찾아 줘", season, toolNames: all })).toEqual([]);
    expect(requiredReads({ message: "웹에서 찾은 글을 줄여 줘", season, toolNames: tools, given: true })).toEqual([]);
  });

  test("할 일 추가는 리마인더 카드로, 따옴표 안의 「채점」은 채점 요청이 아니다(#719)", () => {
    const tools = [...all, "create_reminder"];
    expect(requiredReads({ message: "내일 오후 3시까지 '기말고사 시험지 채점' 할 일 추가해줘.", season, toolNames: tools }).map((r) => r.tool)).toEqual([
      "create_reminder",
    ]);
    expect(requiredReads({ message: "할 일 목록에 시험지 채점 넣어 줘", season, toolNames: tools }).map((r) => r.tool)).toEqual(["create_reminder"]);
    expect(requiredReads({ message: "오늘 할 일 알려 줘", season, toolNames: tools })).toEqual([]);
  });

  test("채점 요청은 채점 도구를 본다", () => {
    expect(requiredReads({ message: "광합성 퀴즈 채점해 줘", season, toolNames: all })).toEqual([
      { tool: "grade_responses", why: "채점 요청이라 채점할 평가 활동과 학생 답이 있는지 봐야 합니다" },
    ]);
  });

  test("실리지 않은 도구·학생·위치를 묻는 말·예약은 걸지 않는다", () => {
    expect(requiredReads({ message: "퀴즈 채점해 줘", season, toolNames: ["get_course_evaluations"] })).toEqual([]);
    expect(requiredReads({ message: "수행평가 채점해 줘", season, toolNames: all, student: true })).toEqual([]);
    expect(requiredReads({ message: "채점은 어디서 해?", season, toolNames: all })).toEqual([]);
    expect(requiredReads({ message: "채점 예약해 줘", season, toolNames: all })).toEqual([]);
    expect(requiredReads({ message: "오늘 할 일 알려 줘", season, toolNames: all })).toEqual([]);
  });

  test("차시 수업 계획안을 쓰라면 write_document 전에 수업 계획서를 본다", () => {
    const tools = [...all, "get_my_courses", "write_document"];
    expect(requiredReads({ message: "2학년 과학 8차시 수업 계획안 써 줘. 수업 계획서 흐름에 맞춰서", season, toolNames: tools })).toEqual([
      {
        tool: "get_my_courses",
        why: "차시 수업 계획이라 그 수업 계획서의 단원·차시 주제·성취기준을 먼저 봐야 합니다",
        before: ["write_document"],
      },
    ]);
    expect(requiredReads({ message: "다음 차시 지도안 만들어 줘", season, toolNames: tools }).map((r) => r.tool)).toEqual(["get_my_courses"]);
    // 차시를 묻기만 하거나 쓰라는 말이 없으면 걸지 않는다.
    expect(requiredReads({ message: "8차시가 언제야?", season, toolNames: tools })).toEqual([]);
    expect(requiredReads({ message: "가정통신문 써 줘", season, toolNames: tools })).toEqual([]);
    // 내 수업이 아닌 일반 계획안은 계획서가 없다.
    expect(requiredReads({ message: "수업 계획안을 만들고 싶어. 중학생 대상 AI 기초 1차시로 써 줘", season, toolNames: tools })).toEqual([]);
  });

  test("결재 승인 판단을 물으면 되묻기 전에 신청 내용을 읽는다", () => {
    const tools = ["get_pending_approvals", "read_form_responses", "ask_user"];
    expect(requiredReads({ message: "결재 기다리는 거 있지? 승인해도 되는지 봐 줘", season, toolNames: tools })).toEqual([
      { tool: "read_form_responses", why: "승인 판단이라 결재 대기 신청의 내용(날짜·사유)을 읽어야 합니다", before: ["ask_user"] },
    ]);
    expect(requiredReads({ message: "결재 대기 몇 건이야?", season, toolNames: tools })).toEqual([]);
  });

  test("늦게 내도 되는지 물으면 그 과제의 원래 마감을 본다", () => {
    const tools = ["get_form_submission_status", "get_course_evaluations"];
    const msg = '남구름 학생이 이렇게 보냈어. 어떻게 할까?\n"선생님 생태계 보고서 사진을 다 못 찍어서 목요일까지 내도 될까요?"';
    expect(requiredReads({ message: msg, season, toolNames: tools }).map((r) => r.tool)).toEqual(["get_form_submission_status"]);
    expect(requiredReads({ message: "보고서 언제까지 내야 돼?", season, toolNames: tools })).toEqual([]);
  });

  test("활동 결과를 쓰라는 말은 응답 도구를 본다(햇살중: 퀴즈 결과로 세특을 채우라는 말에 응답을 안 읽고 보드를 되물음)", () => {
    const tools = ["read_form_responses"];
    expect(requiredReads({ message: "광합성 퀴즈 결과 바탕으로 과학 세특 비어 있는 학생 채워 줘", season, toolNames: tools })).toEqual([
      { tool: "read_form_responses", why: "활동 결과를 쓰라는 말이라 그 활동의 응답을 먼저 봐야 합니다" },
    ]);
    expect(requiredReads({ message: "설문 응답 보고 보충 자료 만들어 줘", season, toolNames: tools }).map((r) => r.tool)).toEqual(["read_form_responses"]);
    expect(requiredReads({ message: "퀴즈 결과 학생에게 안 보이게 해 줘", season, toolNames: tools })).toEqual([]);
    expect(requiredReads({ message: "과제 제출 현황은 어디서 봐?", season, toolNames: tools })).toEqual([]);
    expect(requiredReads({ message: "광합성 퀴즈 만들어 줘", season, toolNames: tools })).toEqual([]);
    expect(requiredReads({ message: "퀴즈 결과로 세특 써 줘", season, toolNames: [] })).toEqual([]);
    expect(requiredReads({ message: "과제 늦게 제출해도 될까요?", season, toolNames: tools })).toEqual([]);
  });

  test("일이 밀렸다·무엇부터 할지 묻는 말은 하루 정리를 본다", () => {
    const tools = [...all, "get_my_day"];
    for (const message of ["요즘 수업 준비가 너무 밀려", "그럼 이번 주는 뭐부터 하면 좋을까?", "할 일이 너무 많아서 정신없어", "기말고사 전에 끝내야 할 거 정리해 줘", "오늘 빈 시간에 뭐 하면 좋을까"]) {
      expect(requiredReads({ message, season, toolNames: tools }).map((r) => r.tool)).toContain("get_my_day");
    }
    expect(requiredReads({ message: "회의를 다음 주로 미뤄 줘", season, toolNames: tools })).toEqual([]);
    expect(requiredReads({ message: "수업 준비가 밀려", season, toolNames: all })).toEqual([]);
  });

  test("날짜·기간의 내 수업·일정을 묻는 말도 하루 정리를 본다(r4 db-classes·db-week)", () => {
    const tools = [...all, "get_my_day"];
    for (const message of ["12월 18일 내 수업 몇 개야?", "다음 주 12월 21일부터 25일까지 한눈에 정리해 줘"]) {
      expect(requiredReads({ message, season, toolNames: tools }).map((r) => r.tool)).toContain("get_my_day");
    }
    expect(requiredReads({ message: "내일 3시에 회의 일정 추가해 줘", season, toolNames: tools }).map((r) => r.tool)).not.toContain("get_my_day");
    // 구글 캘린더만 짚은 말의 답은 Altsis 하루 정리에 없다.
    expect(requiredReads({ message: "다음 주 월요일 내 구글 캘린더 일정 알려 줘", season, toolNames: tools }).map((r) => r.tool)).not.toContain("get_my_day");
  });

  test("보여 달라·정리해 달라고만 한 하루 말이면 하루 정리 뒤에는 답만 쓴다(daybrief2 r5 db2-tuesday)", () => {
    const tools = [...all, "get_my_day"];
    const day = (message) => requiredReads({ message, season, toolNames: tools }).find((r) => r.tool === "get_my_day");
    expect(day("12월 22일 화요일 일정 정리해 줘").answerOnly).toBe(true);
    expect(day("다음 주 12월 21일부터 25일까지 한눈에 정리해 줘").answerOnly).toBe(true);
    // 조언을 묻는 말은 이어서 할 일이 있을 수 있어 답만으로 묶지 않는다.
    expect(day("12월 18일에 출근하면 뭐부터 하면 돼?").answerOnly).toBeUndefined();
  });

  test("학교 행사 기간을 두고 묻는 조언은 일정을 먼저 본다(#826)", () => {
    const tools = [...all, "get_my_calendar"];
    const tool = (message) => requiredReads({ message, season, toolNames: tools }).map((r) => r.tool);
    expect(tool("기말고사 기간에 수업 준비를 어떻게 하면 좋을까")).toContain("get_my_calendar");
    expect(tool("겨울 방학 전에 뭘 해 두면 좋을까?")).toContain("get_my_calendar");
    // 일정을 고치라는 말, 글을 써 달라는 말, 행사 없는 조언은 걸지 않는다.
    expect(tool("기말고사 일정을 12월 17일로 옮겨 줘")).not.toContain("get_my_calendar");
    expect(tool("기말고사 안내문 써 줘")).not.toContain("get_my_calendar");
    expect(tool("수업 준비를 어떻게 하면 좋을까")).not.toContain("get_my_calendar");
    // 따옴표 안 이름은 행사가 아니다.
    expect(tool("'기말고사 대비' 보드 글을 어떻게 고치면 좋을까")).not.toContain("get_my_calendar");
    // 도구가 실리지 않으면 걸지 않는다.
    expect(requiredReads({ message: "기말고사 기간에 수업 준비를 어떻게 하면 좋을까", season, toolNames: all })).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ tool: "get_my_calendar" })])
    );
  });
});

describe("먼저 볼 도구를 턴 앞에 알림(2026-12-17 하루 정리: 다른 도구 먼저 부르고 되돌아가 비용 두 배)", () => {
  test("get_my_day가 정해지면 도구 이름과 따로 부르지 않아도 되는 도구를 적는다", () => {
    const tools = [...all, "get_my_day", "get_my_todos", "get_my_calendar"];
    const note = requiredReadsNote(requiredReads({ message: "12월 18일 내 수업 몇 개야?", season, toolNames: tools }));
    expect(note).toContain("먼저 볼 도구: get_my_day");
    expect(note).toContain("get_my_calendar");
    expect(note).toContain("따로 부르지 마세요");
  });
  test("정해진 도구가 없으면 빈 글", () => {
    expect(requiredReadsNote(requiredReads({ message: "고마워", season, toolNames: all }))).toBe("");
  });
});

test("따옴표로 짚은 글을 근거로 묻는 조언에는 하루 정리를 걸지 않는다(#1867)", () => {
  const tools = [...all, "get_my_day", "search_board_posts"];
  const tool = (message) => requiredReads({ message, season, toolNames: tools }).map((r) => r.tool);
  expect(
    tool("다음 두 글의 실제 내용만을 근거로 우선순위 조언 2가지와 그 이유를 알려줘. 글은 수정하지 마. 1) '[Muse 시험] 2128 공개전환 점검 글' 2) '[Muse 시험] 12월17일 22시 이동점검 - 이동확인'")
  ).not.toContain("get_my_day");
  expect(tool("요즘 일이 너무 밀려서 뭐부터 하면 좋을까?")).toContain("get_my_day");
});

test("다음 달 행사나 맡은 일 하나를 두고 「뭐부터」 물으면 하루 조언이 아니다", () => {
  expect(dayAdvice("다음 달에 신입생 학부모 설명회를 하는데 뭐부터 해야 할지 모르겠어. 도와줘.")).toBe(false);
  expect(dayAdvice("할 일이 많은데 뭐부터 하지?")).toBe(true);
  expect(dayAdvice("이번 주 뭐부터 해야 해?")).toBe(true);
});

test("남의 일정처럼 Alter가 하지 않는 일이면 하루 정리를 먼저 읽게 하지 않는다", () => {
  const { requiredReads: reads } = require("../requiredReads.js");
  const toolNames = ["get_my_day", "get_calendar"];
  expect(reads({ message: "교감 선생님 내일 일정 알려 줘", toolNames })).toEqual([]);
  expect(reads({ message: "내일 일정 알려 줘", toolNames }).map((one) => one.tool)).toContain("get_my_day");
});
