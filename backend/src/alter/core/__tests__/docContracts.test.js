import { contractFor, missingParts } from "../docContracts.js";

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
      "다음 회의",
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
