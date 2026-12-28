import { z } from "zod";
import { describeInputIssue, parseLenient } from "../inputIssue.js";
import { normalizeModelArgs } from "../modelText.js";

const schema = z.object({ note: z.string().optional(), document: z.array(z.object({ slot: z.string(), value: z.string() }).strict()).optional() }).strict();
const row = { slot: "본문", value: "1. 관련\n2. \"아래\"와 같이" };

describe("목록 칸을 다른 꼴로 보낸 인자", () => {
  test("글자로 보낸 목록과 하나뿐인 객체를 목록으로 읽는다", () => {
    for (const document of [JSON.stringify([row]), JSON.stringify([row], null, 2), JSON.stringify(row), row]) {
      expect(parseLenient(schema, normalizeModelArgs({ document })).data?.document).toEqual([row]);
    }
  });
  test("글 칸은 그대로 두고, 읽을 수 없으면 무엇이 왔는지 알린다", () => {
    expect(parseLenient(schema, { note: '["가"]' }).data.note).toBe('["가"]');
    const bad = parseLenient(schema, { document: "본문입니다" });
    expect(describeInputIssue(bad.error)).toBe("document 값의 종류가 올바르지 않습니다(목록이어야 합니다, 글자로 받음).");
  });
  test("글자로 보낸 참/거짓을 읽는다", () => {
    const flag = z.object({ publish: z.boolean().optional() }).strict();
    expect(parseLenient(flag, { publish: "False" }).data).toEqual({ publish: false });
    expect(parseLenient(flag, { publish: "true" }).data).toEqual({ publish: true });
    expect(parseLenient(flag, { publish: "나중에" }).success).toBe(false);
  });
  test("날짜와 시각 사이의 T는 빈칸으로 읽고, 시간대가 붙은 순간은 거절한다", () => {
    const when = z.object({ openAt: z.string().regex(/^\d{4}-\d{2}-\d{2}( \d{1,2}:\d{2})?$/, "시작 꼴이 다릅니다.").optional() }).strict();
    expect(parseLenient(when, { openAt: "2027-01-06T15:00" }).data).toEqual({ openAt: "2027-01-06 15:00" });
    expect(parseLenient(when, { openAt: "2027-01-06T15:00:00" }).data).toEqual({ openAt: "2027-01-06 15:00" });
    expect(parseLenient(when, { openAt: "2027-01-06T06:00:00Z" }).success).toBe(false);
    expect(parseLenient(when, { openAt: "내일" }).success).toBe(false);
  });
  test("빈 글자로 보낸 칸은 빼고 알리되, 꼭 있어야 하는 칸이면 거절한다", () => {
    const form = z.object({ title: z.string().min(1), closeAt: z.string().regex(/^\d/).optional(), publish: z.boolean().optional() }).strict();
    const read = parseLenient(form, { title: "퀴즈", closeAt: "", publish: "" });
    expect(read.data).toEqual({ title: "퀴즈" });
    expect(read.note).toContain("비워 보낸 칸(closeAt, publish)");
    expect(read.note).not.toContain("받지 않는 값");
    expect(parseLenient(form, { title: "" }).success).toBe(false);
  });
});

describe("뜻이 분명한 다른 꼴도 읽는다(#2847 42묶음: 기안 고치기가 형식 오류로 세 번 막힘)", () => {
  const shape = z.object({ document: z.array(z.object({ slot: z.string(), value: z.string() }).strict()).optional(), circulation: z.array(z.string()).optional() }).strict();
  const read = (input) => parseLenient(shape, input);
  const one = [{ slot: "1", value: "가" }];

  it("숫자로 보낸 자리 번호, 글자로 보낸 항목", () => {
    for (const document of [[{ slot: 1, value: "가" }], '[{"slot":1,"value":"가"}]', ['{"slot":"1","value":"가"}']]) expect(read({ document }).data).toEqual({ document: one });
  });

  it("끝 괄호가 어긋나거나 값 안의 따옴표를 벗기지 않은 목록", () => {
    for (const document of ['[{"slot":"1","value":"가"}]}', '[{"slot":"1","value":"가"}']) expect(read({ document }).data).toEqual({ document: one });
    expect(read({ document: '[{"slot":"1","value":"그는 "가"라 했다\n둘"}]' }).data.document[0].value).toBe('그는 "가"라 했다\n둘');
  });

  it("쉼표로 적은 이름 목록", () => {
    expect(read({ circulation: "최실장, 한마루" }).data.circulation).toEqual(["최실장", "한마루"]);
    expect(read({ circulation: "1,000원, 2,000원" }).data.circulation).toEqual(["1,000원", "2,000원"]);
  });

  it("글자 값 가운데서 끊긴 것은 지어 채우지 않는다", () => {
    expect(read({ document: '[{"slot":"1","value":"가나' }).success).toBe(false);
  });
});

it("이름만 적은 결재자를 읽는다(forms14 tf-cancel-fix: 글자로 보내 한 번 되돌아옴)", () => {
  const schema = z.object({ approvers: z.array(z.object({ step: z.string().optional(), person: z.string() }).strict()).optional() }).strict();
  expect(parseLenient(schema, { approvers: "부장: 최실장, 한마루" }).data.approvers).toEqual([{ step: "부장", person: "최실장" }, { person: "한마루" }]);
});

it("글자 「null」로 보낸 빈 칸은 없는 것으로 읽는다(people1·3: 결재 후보에서 「null」을 찾다가 되돌아옴)", () => {
  expect(normalizeModelArgs({ approvers: "null", circulation: ["null", "한마루"], note: "null 값" })).toEqual({ circulation: ["한마루"], note: "null 값" });
});
