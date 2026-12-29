import { chatMarkdown, dropGuideSourceLabel, fixCjkEmphasis } from "../answerFormat.js";

describe("대화 답의 모양(2026-12-11 9차: 목록 한 줄이 큰 제목, 글머리표와 번호가 섞임)", () => {
  test("섞인 목록은 차례대로 번호를, 제목으로 찍힌 번호 줄은 목록 줄로", () => {
    const text = "이번 주 할 일입니다.\n\n• **채점 A**: 제출 4건\n• **채점 B**: 제출 2건\n### 3. **수업 평가 입력:** 6개 수업\n  - 구글: 점수·평가\n\n끝.";
    expect(chatMarkdown(text)).toBe(
      "이번 주 할 일입니다.\n\n1. **채점 A**: 제출 4건\n2. **채점 B**: 제출 2건\n3. **수업 평가 입력:** 6개 수업\n  - 구글: 점수·평가\n\n끝."
    );
  });

  test("제목은 굵은 줄로, 한 꼴인 목록과 코드 블록은 그대로", () => {
    expect(chatMarkdown("## 요약\n- 가\n- 나")).toBe("**요약**\n- 가\n- 나");
    expect(chatMarkdown("1. 가\n\n2. 나")).toBe("1. 가\n\n2. 나");
    const code = "```\n# 주석\n• x\n```";
    expect(chatMarkdown(code)).toBe(code);
  });
});

describe("안내 출처 꼬리표(7·9차: '안내 근거: 수업 관리, 채팅.')", () => {
  test("지우고, 근거를 물었으면 둔다", () => {
    const answer = "완성 후에는 승인 절차가 이어집니다. **안내 근거: 수업 관리, 채팅.**";
    expect(dropGuideSourceLabel(answer, "강의계획서 어떻게 써?")).toBe("완성 후에는 승인 절차가 이어집니다.");
    expect(dropGuideSourceLabel(`가.\n\n안내 근거: 채팅\n\n나.`, "")).toBe("가.\n\n나.");
    expect(dropGuideSourceLabel(answer, "근거가 뭐야?")).toBe(answer);
  });
});

describe("한글에 붙은 굵게 표시(2026-12-12 실측: 회의록에 ** 기호가 그대로 보임)", () => {
  test("문장부호로 끝난 굵게 뒤에 붙은 조사를 굵게 안으로 넣는다", () => {
    expect(fixCjkEmphasis("성적을 **2026년 12월 16일(수)**까지 입력합니다.")).toBe(
      "성적을 **2026년 12월 16일(수)까지** 입력합니다."
    );
    expect(fixCjkEmphasis("날짜는 12월**(월)**")).toBe("날짜는 **12월(월)**");
  });
  test("이미 닫히는 굵게와 코드 블록은 그대로", () => {
    const text = "- **일시:** 2026년\n**국립생태원**으로 **(괄호)** 끝\n```\n**a)**b\n```";
    expect(fixCjkEmphasis(text)).toBe(text);
  });
});

describe("지어 쓴 카드 꼬리표(#1969)", () => {
  test("글에 남은 카드 꼬리표는 지우고 코드 블록 안은 그대로 둔다", async () => {
    const { chatMarkdown, dropCardMarkup } = await import("../answerFormat.js");
    const text = '아래 확인 카드를 눌러 주세요.\n\n<card tool="학교 링크" quote="[피클 시험] 66R 링크 고침">링크 삭제</card>\n\n끝.';
    expect(chatMarkdown(text)).toBe("아래 확인 카드를 눌러 주세요.\n\n끝.");
    expect(dropCardMarkup('앞 <card type="action" tool="학기 준비"/> 뒤')).toBe("앞  뒤");
    expect(chatMarkdown("```html\n<card>예시</card>\n```")).toBe("```html\n<card>예시</card>\n```");
  });
});

describe("번호 목록과 그 아래 글머리표는 다른 목록이다(2026-12-26 teacher 측정 퀴즈)", () => {
  test("보기 아래 정답·해설이 5·6번 보기가 되지 않는다", () => {
    const text = "다음 중 자유권은?\n1. 선거권\n2. 청구권\n3. 거주·이전의 자유\n4. 교육을 받을 권리\n\n- **정답: 3번**\n- 해설: 자유권입니다.";
    expect(chatMarkdown(text)).toBe(text);
    expect(chatMarkdown("- 문항 4개\n1. 기울기\n2. 절편")).toBe("- 문항 4개\n1. 기울기\n2. 절편");
  });
  test("번호 사이에 글머리표가 끼면 전처럼 한 목록으로 센다", () => {
    expect(chatMarkdown("1. 가\n- 나\n2. 다")).toBe("1. 가\n2. 나\n3. 다");
  });
  test("번호 줄마다 글머리표가 여럿 달리면 번호 줄은 소제목이다(2026-12-26 web 측정 학교 조사)", () => {
    expect(chatMarkdown("2. 특색\n- 가\n- 나\n- 다\n\n3. 소식\n- 라\n- 마")).toBe("**2. 특색**\n- 가\n- 나\n- 다\n\n**3. 소식**\n- 라\n- 마");
    expect(chatMarkdown("### 1. 특색\n- 가\n- 나")).toBe("**1. 특색**\n- 가\n- 나");
    expect(chatMarkdown("- 학급 12개\n- 학급당 22명\n\n3. 특징\n\n- 가\n- 나")).toBe("- 학급 12개\n- 학급당 22명\n\n**3. 특징**\n\n- 가\n- 나");
  });
});

describe("번호 제목이 여럿이면 갈래 제목이다(2026-12-27 tc-doc-rule-short: 번호가 1~13으로 이어짐)", () => {
  test("제목 번호와 아래 목록 번호를 따로 둔다", () => {
    const text = "### 1. 초안\n\n제1조 목적\n\n### 2. 빠진 내용\n\n1. **역할**: 가\n2. **자격**: 나\n\n### 3. **확인할 점**\n\n- 라";
    expect(chatMarkdown(text)).toBe("**1. 초안**\n\n제1조 목적\n\n**2. 빠진 내용**\n\n1. **역할**: 가\n2. **자격**: 나\n\n**3. 확인할 점**\n\n- 라");
  });
  test("내용 없이 제목 꼴로만 이어진 목록은 전처럼 번호 목록이다", () => {
    expect(chatMarkdown("### 1. 가\n### 2. 나\n### 3. 다")).toBe("1. 가\n2. 나\n3. 다");
  });
});

test("줄 맨 앞의 날짜를 목록 번호로 보지 않는다(of-week-plan-real)", () => {
  const out = chatMarkdown("- **수업:** 없음\n- **일정:** 없음\n- **할 일:** 없음\n\n1. 3.(일)은 주말이라 확인해 주세요.");
  expect(out).toBe("- **수업:** 없음\n- **일정:** 없음\n- **할 일:** 없음\n\n1월 3일(일)은 주말이라 확인해 주세요.");
  expect(chatMarkdown("- 1. 4.(월) 회의\n- **12. 31.(목)** 마감")).toBe("- 1월 4일(월) 회의\n- **12월 31일(목)** 마감");
  // 날짜가 아닌 번호 줄과 달력에 없는 수는 그대로 둔다.
  for (const same of ["1. 3학년 명단\n2. 4학년 명단", "13. 3.(가) 항", "1. 3. 준비물"]) expect(chatMarkdown(same)).toBe(same);
});

test("표 밖의 <br>은 줄바꿈으로, 표 안과 글자로 적은 것은 그대로(2026-12-27 tc-draft-result)", () => {
  expect(chatMarkdown("비워 둔 칸입니다.<br>\n- 담당자<br/>- 장소")).toBe("비워 둔 칸입니다.\n\n- 담당자\n- 장소");
  expect(chatMarkdown("| 가 | 나<br>다 |")).toBe("| 가 | 나<br>다 |");
  expect(chatMarkdown("줄바꿈은 `<br>`로 적습니다.")).toBe("줄바꿈은 `<br>`로 적습니다.");
});
