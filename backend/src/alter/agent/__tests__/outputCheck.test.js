import { plainWords, polishAnswer, polishDraft, toolLabelMap } from "../outputCheck.js";
import { toolNamesWithDigits } from "../../core/quotedName.js";
import { mustSayLines, stated } from "../../core/counts.js";

const NOW = new Date("2026-12-10T23:30:00Z");
const labels = toolLabelMap([
  { name: "get_my_courses", label: "내 수업" },
  { name: "write_document", label: "문서 작성" },
  { name: "remember" },
]);

describe("사용자에게 나가는 글 손질", () => {
  test("도구 이름은 라벨로, 내부 말은 사용자 말로 바꾼다(2026-12-11 실측: 표 칸에 '도구 결과에 강의실 정보가 없습니다')", () => {
    expect(plainWords("`get_my_courses`로 보니 도구 결과에 강의실 정보가 없습니다.", labels)).toBe(
      "내 수업으로 보니 조회 결과에 강의실 정보가 없습니다."
    );
    expect(plainWords("remember 해 둘게요", labels)).toBe("remember 해 둘게요");
    expect(plainWords("도구에서 마감일은 확인되지 않아", labels)).toBe("조회한 자료에서 마감일은 확인되지 않아");
    // #772 조회 결과의 다시 부를 id는 답에서 지운다. 링크 주소 안의 id는 그대로 둔다.
    const id = "6a1f0c2b9e8d7f6a5b4c3d2e";
    expect(plainWords(`「기말고사 범위 안내」(댓글 5개) (id ${id})와 「범위 안내」 · id ${id}`)).toBe(
      "「기말고사 범위 안내」(댓글 5개)와 「범위 안내」"
    );
    expect(plainWords(`[열기](/boards/${id}/post/${id})`)).toBe(`[열기](/boards/${id}/post/${id})`);
    // 괄호 속 도구 입력 칸은 지우고, 괄호 없는 코드 글은 둔다.
    expect(plainWords("공개 글(`publish: true`)로 올리려면")).toBe("공개 글로 올리려면");
    expect(plainWords("설정은 `a: 1`처럼 씁니다")).toBe("설정은 `a: 1`처럼 씁니다");
    // 답 글로 쓴 호출 꼴은 지우고, 보통 꺾쇠 글은 둔다.
    expect(plainWords('카드를 누르면 저장됩니다. <default_api:일정 추가 date="2026-12-18" title="확인">일정 추가</default_api:일정 추가>')).toBe(
      "카드를 누르면 저장됩니다."
    );
    expect(plainWords("저장됩니다. <functions:create_calendar_event title=\"a\"/>")).toBe("저장됩니다.");
    expect(plainWords("1 < 2 이고 <b>굵게</b>")).toBe("1 < 2 이고 <b>굵게</b>");
  });

  test("도구가 적어 준 제목 안의 날짜는 요일을 붙이지도 고치지도 않는다(#791)", () => {
    const keep = ["기말고사 최종 점검(12/15 업데이트)", "12/14(일) 보강"];
    expect(
      polishAnswer("1. 기말고사 최종 점검(12/15 업데이트) · 댓글 2개\n2. 「12/14(일) 보강」\n12/15 시험", { now: NOW, labels, keep })
    ).toBe("1. 기말고사 최종 점검(12/15 업데이트) · 댓글 2개\n2. 「12/14(일) 보강」\n12/15(화) 시험");
  });

  test("검토 뒤에도 한글 금액을 숫자에 맞추고 빈 줄이 이어진 것을 줄인다", () => {
    const out = polishDraft({ kind: "document", title: "체험학습 계획", content: "합계: 금1,191,000원(금일백구십일만원)\n\n  \n\n\n끝." }, { now: NOW });
    expect(out.content).toBe("합계: 금1,191,000원(금일백일십구만일천원)\n\n끝.");
  });

  test("답과 초안 모두 요일을 맞추고 붙인다. 초안만 '내일'에 날짜를 붙인다", () => {
    expect(polishAnswer("내일은 12/12(금)입니다. 12월 15일 회의, 다음 주 금요일 공개수업", { now: NOW, labels })).toBe(
      "내일은 12/12(토)입니다. 12월 15일(화) 회의, 다음 주 금요일(12월 18일) 공개수업"
    );
    const notice = { kind: "document", title: "문자", content: "일시: 다음 주 금요일 오전 10시\n내일까지 회신" };
    expect(polishDraft(notice, { now: NOW, labels, request: "내일까지 회신받는 문자 써 줘" }).content).toBe(
      "일시: 다음 주 금요일(12월 18일) 오전 10시\n내일(12월 12일 토요일)까지 회신"
    );
    const draft = { kind: "document", title: "안내", content: "12월 15일 회의" };
    expect(polishDraft(draft, { now: NOW, labels }).content).toBe("12월 15일(화) 회의");
    const same = { kind: "document", title: "안내", content: "날짜 없음" };
    expect(polishDraft(same, { now: NOW, labels })).toBe(same);
    expect(polishDraft({ kind: "form", content: "12월 15일" }, { now: NOW })).toEqual({ kind: "form", content: "12월 15일" });
  });

  test("여러 번 쓰는 자료의 '오늘'에는 날짜를 붙이지 않는다(2026-12-11 실측: 계획안 출구표)", () => {
    const plan = { kind: "document", title: "물질의 상태 변화 수업 계획안", content: "출구표: 오늘 알게 된 점, 다음 주 금요일까지 제출" };
    expect(polishDraft(plan, { now: NOW, labels })).toBe(plan);
    const activity = { kind: "activity", description: "오늘 배운 내용을 정리해요" };
    expect(polishDraft(activity, { now: NOW, labels })).toBe(activity);
    const fixedDate = { kind: "document", title: "독서 활동지", content: "12월 15일 제출" };
    expect(polishDraft(fixedDate, { now: NOW, labels }).content).toBe("12월 15일(화) 제출");
  });
});

test("사용자가 말하지 않은 '오늘'은 읽는 사람의 날이라 문서를 쓴 날짜를 붙이지 않는다", () => {
  const doc = { kind: "document", title: "중3 국어 토론의 논증 구조 (2차시)", content: "1. 오늘 토론의 목표는 주장과 근거를 짝지어 말하는 것입니다.\n2. 다음 주 금요일까지 냅니다." };
  const request = "학생에게 줄 안내 문구 3줄을 더해 줘";
  expect(polishDraft(doc, { now: NOW, request }).content).toBe(
    "1. 오늘 토론의 목표는 주장과 근거를 짝지어 말하는 것입니다.\n2. 다음 주 금요일(12월 18일)까지 냅니다."
  );
  const english = { kind: "document", title: "Welcome", content: "Today we practice debating." };
  expect(polishDraft(english, { now: NOW, request })).toBe(english);
  // 앞 말에서라도 사용자가 말했으면 그날이다.
  expect(polishDraft({ kind: "document", title: "문자", content: "내일 등교합니다." }, { now: NOW, request: "더 짧게", heard: "내일 등교 안내 문자 써 줘" }).content).toBe(
    "내일(12월 12일 토요일) 등교합니다."
  );
});

test("한 번 쓰는 문서는 다음 해 날짜에 해를 적고, 여러 번 쓰는 자료는 그대로 둔다", () => {
  const minutes = { kind: "document", title: "교무회의 회의록", content: "졸업식 1/30 10시 강당" };
  expect(polishDraft(minutes, { now: NOW }).content).toBe("졸업식 2027년 1월 30일(토) 10시 강당");
  const notice = { kind: "document", title: "졸업식 안내", content: "졸업식 1/30 10시 강당" };
  expect(polishDraft(notice, { now: NOW }).content).toBe("졸업식 2027. 1. 30.(토) 10시 강당");
  const plan = { kind: "document", title: "수업 계획안", content: "1월 30일(토) 실험" };
  expect(polishDraft(plan, { now: NOW }).content).toBe("1월 30일(토) 실험");
});

describe("사용자가 자기를 가리킨 말은 답에서도 사용자로(2026-12-11 6차 측정: '제가 담임이거나 가르치는 학생')", () => {
  const { userAsSubject } = require("../outputCheck.js");
  const message = "내가 담임이거나 가르치는 학생 몇 명이야? 학년별로";

  test("사용자 말을 이은 1인칭만 사용자로 바꾸고, Alter가 한 일은 그대로 둔다", () => {
    expect(userAsSubject("**제가** 담임이거나 가르치는 학생은 총 49명입니다. 제가 학년별로 정리했어요.", { message })).toBe(
      "**선생님이** 담임이거나 가르치는 학생은 총 49명입니다. 제가 학년별로 정리했어요."
    );
    expect(userAsSubject("제 수업은 3개입니다.", { message: "내 수업 뭐 있어?" })).toBe("선생님의 수업은 3개입니다.");
    // 동료에게 보낼 답장 초안 속 "제 수업"은 선생님의 말이라 그대로 둔다(2026-12-12 하루 평가 8번).
    const advice = "바꾸지 않는 쪽을 권해요. 제 수업이 연강이라서요.\n\n**답장 초안** “화요일 5교시는 제 수업이 5·6교시 연속이라 어렵습니다.”";
    expect(userAsSubject(advice, { message: "선생님01 선생님이 물어보셨어" })).toBe(
      "바꾸지 않는 쪽을 권해요. 선생님의 수업이 연강이라서요.\n\n**답장 초안** “화요일 5교시는 제 수업이 5·6교시 연속이라 어렵습니다.”"
    );
    expect(userAsSubject("설명 제 수업은 2개.\n\n답장 초안:\n선생님, 제 수업이 겹쳐서요.", { message: "x" })).toBe(
      "설명 선생님의 수업은 2개.\n\n답장 초안:\n선생님, 제 수업이 겹쳐서요."
    );
    expect(userAsSubject("> 제 수업이 연강이라 어렵습니다.", { message: "x" })).toBe("> 제 수업이 연강이라 어렵습니다.");
    expect(userAsSubject("제가 듣는 수업은 국어입니다.", { message: "내가 듣는 수업 알려줘", student: true })).toBe(
      "본인이 듣는 수업은 국어입니다."
    );
  });

  test("사용자가 자기를 말하지 않았으면 손대지 않는다", () => {
    expect(userAsSubject("제가 담임 명단을 확인했어요.", { message: "2학년 담임 누구야?" })).toBe("제가 담임 명단을 확인했어요.");
  });
});

test("회의록 날짜는 해까지 한 꼴로, 상대 말은 날짜로(2026-12-11 8차: 해가 빠지고 꼴이 섞임)", () => {
  const now = new Date("2026-12-11T03:00:00Z");
  const minutes = {
    kind: "document",
    title: "12월 교과협의회 회의록",
    content: "일시: 12/9(수) 15:00\n다음 회의: 다음 주 수요일 15:00\n기한: 12월 18일",
  };
  expect(polishDraft(minutes, { now }).content).toBe(
    "일시: 2026년 12월 9일(수) 15:00\n다음 회의: 2026년 12월 16일(수) 15:00\n기한: 2026년 12월 18일(금)"
  );
  const notice = { kind: "document", title: "안내", content: "12/9(수) 회의" };
  expect(polishDraft(notice, { now }).content).toBe("12/9(수) 회의");
});

test("답 말풍선이 초안 본문을 다시 적으면 그 줄을 지운다(2026-12-11 9차: 영어 공지 본문이 두 번)", () => {
  const { dropDraftEcho } = require("../outputCheck.js");
  const draft = "Dear Parents and Guardians,\n\nPlease note that school will close early at 1:00 p.m. this Friday due to teacher training.\n\nThank you for your understanding.";
  const answer = `I drafted the notice for parents.\n\nDear Parents and Guardians,\nPlease note that school will close early at 1:00 p.m. this Friday due to teacher training.\nThank you for your understanding.`;
  expect(dropDraftEcho(answer, draft)).toBe("I drafted the notice for parents.");
  const titleOnly = "「Thank you for your understanding.」 문서를 만들었습니다.";
  expect(dropDraftEcho(titleOnly, draft)).toBe(titleOnly);
  // 핵심 몇 줄을 뽑아 알린 답은 그대로 둔다(#2830: 세 가지 가운데 하나만 남음).
  const plan = "## 먼저 할 것\n1. 12/28(월) 시험 감독 배정 확인: 시간과 장소 확인\n2. 12/29(화) 겨울철 안전 점검 준비: 점검 항목 확인\n3. 수업 배정 확인\n\n## 요일별 계획\n| 월 | 시험 감독 배정 | 배정 내용 확인, 감독 준비 |\n| 화 | 안전 점검 1일째 | 점검 준비 및 1일차 점검 |";
  const highlights = "먼저 할 일 세 가지는 다음과 같습니다.\n1. 12/28(월) 시험 감독 배정 확인\n2. 12/29(화) 겨울철 안전 점검 준비\n3. 수업 배정 확인";
  expect(dropDraftEcho(highlights, plan)).toBe(highlights);
});

test("회의록에 담당이 적힌 결정이 있으면 할 일 표를 코드가 넣는다(2026-12-11 9차: 표가 사라짐)", () => {
  const now = new Date("2026-12-11T03:00:00Z");
  const minutes = {
    kind: "document",
    title: "교무회의 회의록",
    content: "## 결정 사항\n- 앨범 업체 1월 10일까지 확정, ○부장 담당\n\n## 다음 회의\n- 다음 주 수요일 15:00",
  };
  const out = polishDraft(minutes, { now }).content;
  expect(out).toContain("| 앨범 업체 확정 | ○부장 | 2027년 1월 10일(일) |");
  expect(out.indexOf("## 할 일")).toBeLessThan(out.indexOf("## 다음 회의"));
});

describe("사용자가 따옴표로 준 글은 그대로(#1183)", () => {
  it("따옴표 속 날짜에 요일을 끼우지 않는다", async () => {
    const { keptVerbatim } = await import("../postProcess/steps.js");
    const keep = keptVerbatim([], "복사본 설명은 '[Muse 시험] 12월15일 저녁 점검용 양식입니다.'로 바꿔줘");
    expect(keep).toEqual(["[Muse 시험] 12월15일 저녁 점검용 양식입니다."]);
    const out = polishAnswer("설명 '[Muse 시험] 12월15일 저녁 점검용 양식입니다.'는 넣지 못했습니다.", { now: new Date("2026-12-15T12:00:00Z"), keep });
    expect(out).toContain("'[Muse 시험] 12월15일 저녁 점검용 양식입니다.'");
  });
});

describe("사실 줄에 적힌 제목은 요일을 끼우지 않는다(#1242 19라운드)", () => {
  test("「[Muse 시험] 12월15일 양식」이 「12월15일(화) 양식」이 되지 않는다", () => {
    const data = { mustSay: [stated("제목에 '[Muse 시험]'이 그대로 든 관리자 양식: 2개 — 「[Muse 시험] 12월15일 양식(점검)」, 「[Muse 시험] 12월15일 양식」")] };
    const answer = "1. [Muse 시험] 12월15일 양식(점검)\n2. [Muse 시험] 12월15일 양식";
    const now = new Date("2026-12-15T12:00:00+09:00");
    expect(polishAnswer(answer, { now })).toContain("12월15일(화)");
    const polished = polishAnswer(answer, { now, keep: toolNamesWithDigits(data) });
    expect(polished).toBe(answer);
  });
});

describe("polishDraft: 사용자가 해 없이 준 날짜", () => {
  const now = new Date("2026-12-16T03:00:00Z");
  const request = "12/9 교무회의. 졸업식 1/30 10시 강당. 앨범 업체 1/10까지 확정. 다음 회의 12/16";

  test("초안이 지난해로 적은 날짜를 가까운 해로 고치고 요일도 맞춘다", () => {
    const draft = { kind: "document", title: "12월 9일 교무회의 회의록", content: "- 졸업식: 2026년 1월 30일(금) 10:00\n- 앨범: 2027년 1월 10일(일)까지" };
    const content = polishDraft(draft, { now, request }).content;
    expect(content).toContain("2027년 1월 30일(토)");
    expect(content).not.toContain("2026년 1월 30일");
    expect(content).toContain("2027년 1월 10일(일)");
  });

  test("사용자가 해를 적었거나 요청에 없는 날짜는 그대로 둔다", () => {
    const draft = { kind: "document", title: "안내", content: "졸업식은 2026년 1월 30일(금)이었습니다." };
    expect(polishDraft(draft, { now, request: "작년 졸업식 2026년 1/30 이야기" }).content).toContain("2026년 1월 30일(금)");
    expect(polishDraft(draft, { now, request: "졸업식 이야기 정리" }).content).toContain("2026년 1월 30일(금)");
  });
});

test("카드의 표를 다시 적은 답은 표를 통째로 지운다(구분 줄만 남지 않게)", () => {
  const { dropDraftEcho } = require("../outputCheck.js");
  const table = "| 품명 | 단가 | 개수 | 금액 |\n|---|---|---|---|\n| 디지털 온도계 | 8,500원 | 12개 | 102,000원 |\n| 비커 250mL | 3,200원 | 24개 | 76,800원 |\n| 합계 | | | 178,800원 |";
  expect(dropDraftEcho(`품의서를 만들었습니다.\n\n${table}\n\n납품 기한을 확인해 주세요.`, `제목 물품 구입\n${table}`)).toBe("품의서를 만들었습니다.\n\n납품 기한을 확인해 주세요.");
});

test("「제가 멘토로 맡은 수업」도 사용자의 수업으로 바꾼다", () => {
  const { userAsSubject } = require("../outputCheck.js");
  expect(userAsSubject("이번 학기에 제가 멘토로 맡은 수업이 없습니다.", { message: "평가 못 쓴 수업 있어?" })).toBe("이번 학기에 선생님이 멘토로 맡은 수업이 없습니다.");
  expect(userAsSubject("제가 표로 정리했습니다.", { message: "평가 못 쓴 수업 있어?" })).toBe("제가 표로 정리했습니다.");
});

test("다시 적은 본문은 짧은 줄과 소제목까지 한 덩어리로 지운다(ch-19c·20b)", () => {
  const { dropDraftEcho } = require("../outputCheck.js");
  const doc = "# 고2 화학 실험 안내\n\n## 1. 준비물\n- 진한 황산 10mL, 비커, 유리 막대, 물 90mL\n- 폐액통\n\n## 2. 실험 순서\n1. 보안경을 착용한다.\n2. 비커에 물 90mL를 먼저 담는다.\n3. 진한 황산을 조금씩 천천히 부으면서 젓는다.";
  const answer = "안내문을 만들었습니다.\n\n**고2 화학 실험 안내**\n\n**1. 준비물**\n- 진한 황산 10mL, 비커, 유리 막대, 물 90mL\n- 폐액통\n\n---\n\n**2. 실험 순서**\n1. 보안경을 착용한다.\n2. 비커에 물 90mL를 먼저 담는다.\n3. 진한 황산을 조금씩 천천히 부으면서 젓는다.\n\n응급실 번호는 실험 전에 채워 주세요.";
  expect(dropDraftEcho(answer, doc)).toBe("안내문을 만들었습니다.\n\n응급실 번호는 실험 전에 채워 주세요.");
});

test("Alter가 만든 점검표의 말을 사용자가 겪은 일로 읽어 요일을 지난해로 바꾸지 않는다(ch-36a)", () => {
  const now = new Date("2026-12-29T10:00:00Z");
  const request = "한 장이 한 주 치가 되게 해 줘. 처음 쓰는 주가 2027년 5월 3일(월)부터고 5일은 어린이날이라 막아 줘.";
  const told = "급식실 안전 점검표 만들어 줘";
  const heard = `${told}\n조치가 필요한 상황을 확인한 기록을 남깁니다.`;
  expect(polishAnswer("5월 5일(수)은 어린이날이라 막았습니다.", { now, request, heard })).toContain("5월 5일(화)"); // 가르지 않으면 이렇게 된다
  expect(polishAnswer("5월 5일(수)은 어린이날이라 막았습니다.", { now, request, heard, told })).toContain("5월 5일(수)");
  // 사용자가 겪은 일의 기록이라고 말했으면 전처럼 지난해다
  expect(polishAnswer("4월 12일(월)에 알을 보았습니다.", { now, request: "고마워", heard, told: "우리 반이 나비를 기른 기록이야. 4월 12일 알을 봄" })).toContain("4월 12일(일)");
});

test("기안 맨 끝의 「끝.」은 한 번만 남긴다(#3223)", () => {
  const draft = (content) => ({ kind: "document", title: "물품 구입", content });
  const out = (content) => polishDraft(draft(content), { now: NOW }).content;
  expect(out("붙임 견적서 1부.  끝. 끝.")).toBe("붙임 견적서 1부.  끝.");
  expect(out("1. 구입합니다.  끝.\n\n끝.\n")).toBe("1. 구입합니다.  끝.");
  const same = draft("1. 구입합니다.  끝.\n");
  expect(polishDraft(same, { now: NOW })).toBe(same);
});
