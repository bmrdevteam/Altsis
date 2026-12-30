import { workOnData } from "../dataDelegate.js";
import { turnFactsFor } from "../turnFacts.js";

const at = (message, history = []) => ({ ctx: { now: new Date("2026-12-31T01:00:00Z"), academyTimeZone: "Asia/Seoul" }, input: { message, history } });

test("1월 행사 글을 맡은 스킬도 학년도와 해를 받는다", () => {
  const facts = turnFactsFor(at("가정통신문 써 줘. 1월 15일 금요일 겨울 생태 체험."));
  expect(facts).toContain("2026학년도");
  expect(facts).toContain("2027년 1월 15일(금)");
  expect(turnFactsFor(at("비유 표현 수업 계획안 만들어 줘."))).toBe("");
});

test("스킬이 부를 수 없는 도구 이름은 넣지 않는다", () => {
  const facts = turnFactsFor(at("네 명이 되는 회의 시간 찾아 줘.\n김: 월 13-15 수업, 화 안 됨\n이: 월 16-17 상담, 수 13-14 수업\n박: 목 14-15 회의, 금 15-16 안 됨\n최: 월 15-16 수업, 수 14-15 안 됨"));
  expect(facts).toContain("코드로");
  expect(facts).not.toMatch(/[a-z]+_[a-z]+/);
});

test("셈 스킬의 첫 말에 오늘과 사실이 들어간다", async () => {
  const seen = [];
  const complete = async (call) => {
    seen.push(call);
    return { text: "<<<ANSWER>>>\n됩니다." };
  };
  await workOnData({ prepared: at("회신서랑 문자 써 줘. 1월 15일 08:40 집합."), data: { files: [] }, complete });
  expect(seen[0].messages[0].content).toContain("오늘: 2026-12-31 (목)");
  expect(seen[0].messages[0].content).toContain("2026학년도");
});
