import { answerLanguage } from "../answerLanguage.js";
import {
  pinSchoolName,
  englishNameLines,
  isBriefRequest,
  docSpec,
  contractFor,
  lessonTimingGap,
  missingParts,
  periodMinutes,
  placeholderLines,
  recordWords,
  unusedRecords,
} from "../docContracts.js";

describe("문서 종류별 계약", () => {
  test("제목을 먼저, 없으면 요청으로 종류를 고른다", () => {
    expect(contractFor({ title: "교과협의회 회의록" }).id).toBe("minutes");
    expect(contractFor({ title: "상담 주간", request: "학부모 상담 가정통신문 써 줘" }).id).toBe("parent-letter");
    expect(contractFor({ title: "Winter Concert Notice" }).id).toBe("notice");
    expect(contractFor({ title: "봄 시", request: "봄에 관한 짧은 글" })).toBeNull();
  });

  test("빠진 항목을 찾고, 학교 이름이 있으면 발신도 본다(2026-12-11 실측: 회의록 180자, 할 일 표 없음)", () => {
    const minutes = contractFor({ title: "회의록" });
    expect(missingParts(minutes, "일시: 12월 15일\n장소: 3층 회의실\n참석: 5명\n결정: 수행평가 40%")).toEqual([
      "할 일 표(할 일 | 담당 | 기한)",
      "다음 회의(일시와, 메모에 남은 안건만)",
    ]);
    const table = "| 할 일 | 담당 | 기한 |\n|---|---|---|\n| 계획 제출 | 김교사 | 12/18 |";
    expect(missingParts(minutes, `일시 장소 참석 결정 다음 회의\n${table}`)).toEqual([]);
    const letter = contractFor({ title: "가정통신문" });
    expect(missingParts(letter, "2026년 12월 11일\n신청 방법\n문의: 교무실\n학교장", { schoolName: "별빛학교" })).toEqual([
      "발신 학교 이름(별빛학교)",
    ]);
    expect(missingParts(null, "무엇이든")).toEqual([]);
  });
});

describe("보낸 학교 남기기(2026-12-11 5차 측정: 3줄 문자·영어 공지에 발신 없음)", () => {
  const { withSender } = require("../docContracts.js");
  test("답으로 주는 짧은 문자는 줄을 늘리지 않고 앞에 학교를 붙인다", () => {
    expect(
      withSender({ text: "공개수업 안내\n일시: 12/17(목)\n장소: 과학실", title: "학부모 공개수업 안내 문자", schoolName: "별무리학교", inline: true })
    ).toBe("[별무리학교] 공개수업 안내\n일시: 12/17(목)\n장소: 과학실");
  });
  test("문서는 끝에 학교 줄을 붙인다(영어 공지도)", () => {
    expect(
      withSender({ text: "Dear Parents,\nSchool closes at 1 pm.", title: "Early Dismissal Notice to Parents", request: "Write a short notice", schoolName: "별무리학교" })
    ).toBe("Dear Parents,\nSchool closes at 1 pm.\n\nSincerely,\n별무리학교");
  });
  test("이미 있거나(꼴이 달라도) 서명하지 않는 문서는 그대로", () => {
    expect(withSender({ text: "안내\n별무리 고등학교장", title: "가정통신문", schoolName: "별무리학교" })).toBe("안내\n별무리 고등학교장");
    // 공문의 「○○학교장」은 이 학교 이름으로. 사용자가 그렇게 적어 준 글이면 둔다(tc-draft-letter).
    expect(withSender({ text: "발신: ○○학교장\n협조를 부탁드립니다.\n○○학교장", title: "협조 공문", schoolName: "별무리학교" })).toBe("발신: 별무리학교장\n협조를 부탁드립니다.\n별무리학교장");
    expect(withSender({ text: "○○학교장", title: "공문", request: "받는 곳은 ○○학교장이라고 써 줘", schoolName: "별무리학교" })).toBe("○○학교장");
    expect(withSender({ text: "회의 내용", title: "교무회의 회의록", schoolName: "별무리학교" })).toBe("회의 내용");
    expect(withSender({ text: "안내", title: "가정통신문", schoolName: "" })).toBe("안내");
  });
});

test("서명 자리의 대신 말은 학교 이름으로 바꾼다(2026-12-11 6차 측정: 'The School')", () => {
  const { withSender } = require("../docContracts.js");
  const text = "Dear Parents and Guardians,\n\nSchool will close early at 1:00 p.m. this Friday.\n\nSincerely,\nThe School";
  expect(withSender({ text, title: "Early School Closure Notice", request: "Write a short notice to parents", schoolName: "별무리 고등학교" })).toBe(
    "Dear Parents and Guardians,\n\nSchool will close early at 1:00 p.m. this Friday.\n\nSincerely,\n별무리 고등학교"
  );
  expect(withSender({ text: "안내드립니다.\n\n○○고등학교", title: "가정통신문", request: "가정통신문 써 줘", schoolName: "별무리 고등학교" })).toBe(
    "안내드립니다.\n\n별무리 고등학교"
  );
});

test("영어 편지는 학교 서명 앞에 맺음말을 둔다(2026-12-11 7~9차: 'Sincerely,'가 들어갔다 빠졌다)", () => {
  const { withSender } = require("../docContracts.js");
  const args = { title: "Early School Closure Notice to Parents", request: "Write a short notice to parents", schoolName: "별무리 고등학교" };
  const text = "Dear Parents and Guardians,\n\nSchool will close early at 1:00 p.m.\n\nThank you for your understanding.\n별무리 고등학교";
  expect(withSender({ text, ...args })).toBe(
    "Dear Parents and Guardians,\n\nSchool will close early at 1:00 p.m.\n\nThank you for your understanding.\n\nSincerely,\n별무리 고등학교"
  );
  const closed = "Dear Parents,\n\nSchool closes at 1 pm.\n\nBest regards,\n별무리 고등학교";
  expect(withSender({ text: closed, ...args })).toBe(closed);
  expect(withSender({ text: "안내드립니다.\n별무리 고등학교", title: "가정통신문", schoolName: "별무리 고등학교" })).toBe("안내드립니다.\n별무리 고등학교");
});

describe("수업 계획안 단계 시간", () => {
  const plan = (intro, bodies, close) =>
    [
      "| 단계 | 활동 | 시간 |",
      "|---|---|---|",
      `| 도입 | 지난 시간 관찰 결과 떠올리기 | ${intro}분 |`,
      ...bodies.map((m, i) => `| 전개 ${i + 1} | 모둠 토의 | ${m}분 |`),
      `| 정리 | 출구표 | ${close}분 |`,
    ].join("\n");

  it("중학교 한 차시(45분)와 합이 다르면 알린다", () => {
    expect(lessonTimingGap(plan(5, [13, 15], 7), { schoolName: "시험용 햇살중학교" })).toEqual({ sum: 40, total: 45 });
  });

  it("합이 맞으면 null", () => {
    expect(lessonTimingGap(plan(5, [15, 15], 10), { schoolName: "햇살중학교" })).toBeNull();
  });

  it("전개 묶음 줄과 그 아래 줄을 두 번 세지 않는다", () => {
    const text = ["도입 (5분)", "전개 (30분)", "- 전개 활동 1 (15분)", "- 전개 활동 2 (15분)", "정리 (10분)"].join("\n");
    expect(lessonTimingGap(text, { schoolName: "햇살중학교" })).toBeNull();
  });

  it("요청이 정한 길이를 학교급보다 먼저 본다", () => {
    expect(periodMinutes({ request: "50분 수업 계획안 써 줘", schoolName: "햇살중학교" })).toBe(50);
    expect(lessonTimingGap(plan(5, [15, 15], 10), { request: "50분 수업으로", schoolName: "햇살중학교" })).toEqual({ sum: 45, total: 50 });
  });

  it("차시 길이를 모르거나 단계를 다 못 찾으면 판단하지 않는다", () => {
    expect(lessonTimingGap(plan(5, [13, 15], 7), { schoolName: "별무리학교" })).toBeNull();
    expect(lessonTimingGap("도입 5분\n정리 5분", { schoolName: "햇살중학교" })).toBeNull();
  });
});

describe("수업 계획안 단계 시간 (한 줄)", () => {
  it("한 줄에 세 단계를 적어도 읽는다", () => {
    expect(lessonTimingGap("도입 5분, 전개 30분, 정리 10분으로 진행한다.", { schoolName: "햇살중학교" })).toBeNull();
    expect(lessonTimingGap("도입 5분, 전개 25분, 정리 10분으로 진행한다.", { schoolName: "햇살중학교" })).toEqual({ sum: 40, total: 45 });
  });
});

describe("빈칸 표시", () => {
  it("○○·△△가 남은 줄만 고른다", () => {
    const text = ["## 전개", "- 예상 답: “○○ 장소에서 △△를 관찰했습니다.”", "- 예상 답: 화단에서 개미와 지렁이를 봤습니다."].join("\n");
    expect(placeholderLines(text)).toEqual(["예상 답: “○○ 장소에서 △△를 관찰했습니다.”"]);
  });
});

describe("지난 수업 기록 사용", () => {
  test("기록마다 그 기록에만 있는 낱말을 뽑는다", () => {
    expect(recordWords("- (수행평가) 학교 뒷산 낙엽층의 분해자를 관찰함")).toEqual(["뒷산", "낙엽층"]);
  });

  test("두 기록 미만이 쓰였으면 기록을 돌려준다", () => {
    const records = ["- (수행평가) 학교 화단의 생물", "- (수행평가) 연못 주변 곤충과 수생 식물"];
    expect(unusedRecords("관찰한 생물과 장소를 떠올린다", records)).toEqual(records);
    expect(unusedRecords("화단과 연못 수생 식물 사례", records)).toEqual([]);
    expect(unusedRecords("아무 글", [])).toEqual([]);
    // 교과 일반론에도 나오는 말(식물·곤충·분해자) 하나로는 쓴 것으로 보지 않는다(2026-12-11 재측정)
    const field = [
      "- (수행평가) 운동장 가장자리 식물",
      "- (수행평가) 연못 주변 곤충과 수생 식물",
      "- (수행평가) 학교 뒷산 낙엽층의 분해자",
    ];
    const generic = "식물은 초식동물의 먹이가 되고 곤충은 꽃가루받이에 관여한다. 생산자·소비자·분해자의 역할";
    expect(unusedRecords(generic, field)).toEqual(field);
    expect(unusedRecords("운동장 가장자리 풀밭과 연못 수생 식물", field)).toEqual([]);
  });
});

// 답의 언어는 core/answerLanguage.js 한 곳에서 정한다(#2735).
describe("#777 영어 문서의 학교·학년 표기와 답 언어", () => {
  test("답 언어는 사용자가 쓴 말", () => {
    expect(answerLanguage({ message: "학부모 안내문을 영어로 작성해줘" })).toBe("ko");
    expect(answerLanguage({ message: "Write a notice for parents please" })).toBe("en");
  });

  test("영어 문서면 학교 이름 그대로, 학년은 한국 학년 숫자로", () => {
    const lines = englishNameLines({
      language: "en",
      schoolName: "시험용 햇살중학교",
      request: "2학년 과학 기말고사 안내문을 영어로",
    });
    expect(lines[0]).toContain("「시험용 햇살중학교」를 그대로");
    expect(lines[1]).toContain("2학년 → Grade 2");
    expect(englishNameLines({ language: "ko", schoolName: "햇살중", request: "2학년" })).toEqual([]);
  });

  test("영어 문서는 묻는 항목의 한국어 이름도 남긴다", () => {
    const spec = docSpec({
      title: "Final Exam Notice",
      request: "학부모에게 보낼 기말고사 안내문을 영어로 작성해줘",
      content: "Dear parents, the final exam is on December 18.",
      schoolName: "햇살중",
    });
    if (spec.ask.length) expect(spec.askKo.length).toBe(spec.ask.length);
  });
});

describe("학교 이름은 화면 이름 그대로(#777 재검증)", () => {
  const school = "시험용 햇살중학교";
  test("관리용 낱말을 뺀 이름·괄호 속 영어 이름·지어 적은 영문명을 화면 이름으로", () => {
    expect(pinSchoolName("School: 햇살중학교 (Haetsal Middle School)", school)).toBe("School: 시험용 햇살중학교");
    expect(pinSchoolName("Welcome to Test Haetsal Middle School.", school)).toBe("Welcome to 시험용 햇살중학교.");
    expect(pinSchoolName("햇살중학교 학부모님께", school)).toBe("시험용 햇살중학교 학부모님께");
    expect(pinSchoolName("시험용 햇살중학교 2학년", school)).toBe("시험용 햇살중학교 2학년");
    expect(pinSchoolName("시험용 햇살중학교 햇살중학교장", school)).toBe("시험용 햇살중학교장");
    expect(pinSchoolName("시험용 햇살중학교 학생회", school)).toBe("시험용 햇살중학교 학생회");
  });
  test("다른 학교와 일반 말은 그대로", () => {
    expect(pinSchoolName("Students from Seoul Middle School visited our Middle School.", school)).toBe(
      "Students from Seoul Middle School visited our Middle School."
    );
    expect(pinSchoolName("서울중학교와 교류합니다.", school)).toBe("서울중학교와 교류합니다.");
  });
});

describe("짧게 써 달라는 말은 글 전체를 두고 한 말일 때만이다(#3223 140묶음)", () => {
  test.each([
    "방송반 인수인계서 초안 써 줘. 넘기는 사람과 받는 사람은 한 줄에 차례로 적어 줘.",
    "인수인계서 써 줘. 맨 위에 「넘기는 사람 / 받는 사람」 한 줄을 꼭 넣어 줘.",
    "인수인계서 써 줘. 맨 위에 「넘기는 사람 / 받는 사람」을 한 줄로 적어 줘.",
    "학부모 총회 가정통신문 써 줘. 문의처는 한 줄로 적어 줘.",
    "과학 축제 가정통신문 써 줘. 운동장에서 하고, 문의처는 과학부 김도윤 교사 한 줄로 적어 줘. 인사말은 짧게.",
    "운동회 안내문 써 줘. 인사말은 아주 짧게 하고 준비물은 표로.",
    "학부모 안내문 써 주고 마지막에 문자로 보낼 짧은 버전도 붙여 줘",
    "마지막에는 짧은 인사말도 넣어서 가정통신문 써 줘",
  ])("%s", (message) => expect(isBriefRequest(message)).toBe(false));
  test.each(["수업 끝에 읽어 줄 짧은 글 써 줘", "끝에 문의처 넣고 짧게 써 줘", "안내 문자 두 줄로 써 줘", "위에 쓴 글 두 줄로 줄여 줘", "공지는 세 줄로 써 줘", "이 글을 짧게 줄여 줘", "안내문은 좀 짧게 써 줘", "교실에 붙이는 짧은 문구 써 줘", "한 줄 공지 써 줘", "학부모 총회 안내문 써 줘. 바쁘니까 짧게.", "가정통신문 써 줘. 내용은 세 줄로.", "보내는 글을 간단히 써 줘", "학부모 단톡방에 올릴 두 줄 안내"])("%s", (message) => expect(isBriefRequest(message)).toBe(true));
});

test("비워 달라고 해서 비운 학교 이름은 발신에 다시 채우지 않는다", () => {
  const { withSender } = require("../docContracts.js");
  const text = "어르신, 안녕하십니까.\n(학교 이름) 동아리입니다.\n\n(학교 이름)";
  expect(withSender({ text, title: "가정통신문", schoolName: "별무리학교" })).toBe(text);
});
