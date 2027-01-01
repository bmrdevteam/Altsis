/** 메일 머지의 자리: 문서 탭과 활동의 「출력」이 같은 견본을 같은 값으로 읽는다(frontend/src/utils/mergeValue.test.ts) */
import fs from "fs";
import { partOf, sharedPipe, splitMergeName } from "../../src/utils/mergeValue.js";
import { renderMerge } from "../../src/utils/mergeEngine.js";

const { answers, cases } = JSON.parse(fs.readFileSync(new URL("../fixtures/mergeValueCases.json", import.meta.url), "utf8"));

test.each(cases)("%s → %p", (text, expected) => {
  const [name, ...pipes] = text.split("|");
  const found = splitMergeName(name, (label) => label in answers);
  const value = found && pipes.reduce(sharedPipe, partOf(answers[found.label], found.part));
  expect(value).toEqual(expected);
});

test("화면 쪽 견본과 같은 파일이다", () => {
  expect(fs.readFileSync(new URL("../../../frontend/src/utils/mergeValueCases.json", import.meta.url), "utf8")).toBe(fs.readFileSync(new URL("../fixtures/mergeValueCases.json", import.meta.url), "utf8"));
});

describe("문서 탭", () => {
  const fields = Object.keys(answers).map((label, at) => ({ _id: `f${at}`, label }));
  const row = { _respondentName: "김교사", _submittedAt: "2026-12-28T01:00:00.000Z", data: Object.fromEntries(Object.values(answers).map((value, at) => [`f${at}`, value])) };
  const merged = (body) => renderMerge(body, [row], fields).content;

  test("답 안의 값과 가공을 쓴다. 모르는 자리는 그대로 남는다", () => {
    expect(merged("{{결재.교장}} ({{결재.날짜|date:YYYY.MM.DD}}) {{결재.날짜}}")).toBe("최교장 (2026.12.30) 2026-12-30");
    expect(merged("{{물품.금액|sum|number:,}}원 {{물품.금액|sum|한글}}")).toBe("57,000원 오만칠천");
    expect(merged("{{학생}} {{학생.학년·반}} {{결재.없는 단계}}{{모르는 이름.교장}}")).toBe("이도윤 2학년 1반 {{모르는 이름.교장}}");
  });

  test("결재를 통째로 적으면 단계마다 사람과 상태가 나온다", () => {
    expect(merged("{{진행 중}}")).toBe("박부장 (승인), 최교장 (대기)");
  });

  test("표의 열과 거르기에도 쓴다", () => {
    expect(merged("{{#filter 학생.학년 == 2}}{{#table 학생, 학생.반, 결재.교장}}")).toContain("| 이도윤 | 1 | 최교장 |");
    expect(merged("{{#filter 학생.학년 == 3}}{{_count}}")).toBe("0");
  });

  test("낸 사람과 낸 날은 우리말로도 쓴다. 같은 이름의 문항이 있으면 문항이 먼저다", () => {
    expect(merged("{{낸 사람}} {{낸 날|date:MM.DD}}")).toBe("김교사 12.28");
    expect(renderMerge("{{낸 사람}}", [{ ...row, data: { x: "문항" } }], [{ _id: "x", label: "낸 사람" }]).content).toBe("문항");
  });
});
