import { findRecord, offLength, readRecord, sameEndings, withCounts, writeRecord } from "../recordDelegate.js";

const NOTES = `관찰 메모로 과학 세특 초안 써 줘. 학생마다 공백 포함 250자 안팎, 명사형 종결로.
- 가온: 가설 세 번 고침, 오차 원인을 손의 열로 추정하고 집게로 바꿈, 발표 때 그래프 설명
- 나린: 모둠 기록 담당, 결과표 단위 틀린 것 찾아냄`;
const at = (message, input = {}) => ({ ctx: {}, input: { message, history: [], ...input } });
const long = (n) => "가".repeat(n);

test("메모를 적어 주고 기록 글을 써 달라는 말만 맡는다", () => {
  expect(findRecord({ prepared: at(NOTES) })).toMatchObject({ asked: 250, people: [{ name: "가온", count: 3 }, { name: "나린", count: 2 }] });
  expect(findRecord({ prepared: at("국어 관찰 메모야. 토론에서 상대 근거를 먼저 요약한 뒤 반박했어. 시의 화자를 자기 경험과 연결해 발표했어. 이걸로 세특 문장 바로 써 줘.") })).toBeTruthy();
  expect(findRecord({ prepared: at("1학년 국어 세특 초안 써 줘") })).toBeNull();
  expect(findRecord({ prepared: at("1학년 국어 세특 입력 현황 알려 줘") })).toBeNull();
  expect(findRecord({ prepared: at(NOTES, { files: [{ name: "a.csv", text: "1" }] }) })).toBeNull();
});

test("표지마다 갈라 읽는다", () => {
  expect(readRecord("<<<WRITE>>>\n<<<STUDENT>>> 가온\n첫 줄\n둘째 줄\n<<<SAY>>>\n나린은 메모가 모자랍니다.\n<<<END>>>")).toEqual({ act: "write", students: [{ name: "가온", text: "첫 줄 둘째 줄" }], say: "나린은 메모가 모자랍니다." });
  expect(readRecord("<<<PASS>>>").act).toBe("pass");
  expect(readRecord("그냥 글").act).toBe("unread");
});

test("메모가 적은 학생은 짧아도 고치지 않는다", () => {
  const record = { asked: 300, people: [{ name: "가온", count: 4 }, { name: "나린", count: 1 }] };
  expect(offLength(record, [{ name: "가온", text: long(300) }, { name: "나린", text: long(110) }])).toEqual([]);
  expect(offLength(record, [{ name: "가온", text: long(150) }, { name: "나린", text: long(400) }])).toHaveLength(2);
  expect(offLength({ asked: 0, people: [] }, [{ name: "가온", text: "짧음" }])).toEqual([]);
});

test("분량이 멀면 한 번 고치고, 글자 수는 마지막 글로 센다", async () => {
  const reply = (n) => ({ text: `<<<WRITE>>>\n<<<STUDENT>>> 가온\n${long(n)}\n<<<STUDENT>>> 나린\n${long(240)}\n<<<SAY>>>\n<<<END>>>` });
  const seen = [];
  const replies = [reply(100), reply(245), { text: "OK" }, { text: "OK" }];
  const complete = async (call) => {
    seen.push(call);
    return replies.shift() || { text: "OK" };
  };
  const prepared = at(NOTES);
  const out = await writeRecord({ prepared, complete, record: findRecord({ prepared }) });
  expect(seen[1].messages.at(-1).content).toContain("가온: 100자");
  expect(out.text).toContain("**가온** (공백 포함 245자)");
  expect(out.text).toContain("**나린** (공백 포함 240자)");
  expect((await writeRecord({ prepared, complete: async () => ({ text: "<<<PASS>>>" }), record: findRecord({ prepared }) })).why).toBe("pass");
});

test("글 뒤의 안내에는 글자 수를 붙이지 않는다", () => {
  expect(withCounts("**가온**\n\n한 글임.\n\n확인해 주세요.")).toBe("**가온** (공백 포함 5자)\n\n한 글임.\n\n확인해 주세요.");
});

test("같은 말끝이 되풀이되면 짚는다", () => {
  expect(sameEndings([{ name: "가온", text: "끈기가 드러남. 태도가 드러남. 노력이 드러남." }, { name: "나린", text: "설명함. 찾아냄." }])).toEqual(["가온: 3번 넘게 되풀이한 말끝 드러남"]);
});
