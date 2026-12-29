import { clockText, examFields, examHurryMs, examOf, examPages } from "./examRules";

const q = (id: string, more = {}) => ({ _id: id, label: id, type: "radio", options: ["가", "나", "다", "라"], ...more } as any);
const ids = (list: any[]) => list.map((f) => f._id);
const all = { shuffleQuestions: true, shuffleOptions: true };

test("같은 씨앗이면 순서가 같고, 문항과 보기는 빠지지 않는다", () => {
  const fields = ["a", "b", "c", "d", "e", "f"].map((id) => q(id));
  const once = examFields(fields, all, 77);
  expect(examFields(fields, all, 77)).toEqual(once);
  expect(ids(once).sort()).toEqual(ids(fields));
  expect([...once[0].options!].sort()).toEqual(["가", "나", "다", "라"]);
  const orders = new Set([1, 2, 3, 4, 5, 6].map((seed) => ids(examFields(fields, all, seed)).join()));
  expect(orders.size).toBeGreaterThan(1);
});

test("섞지 않으면 그대로다", () => {
  const fields = [q("a"), q("b")];
  expect(examFields(fields, { shuffleQuestions: false, shuffleOptions: false }, 5)).toEqual(fields);
});

test("안내 글은 제자리에 두고, 조건 문항은 앞 문항에 붙어 다닌다", () => {
  const fields = [q("a"), q("b"), q("글", { type: "content", options: undefined }), q("c"), q("c2", { displayCondition: { enabled: true, conditions: [] } }), q("d"), q("e")];
  for (let seed = 1; seed < 30; seed += 1) {
    const order = ids(examFields(fields, all, seed));
    expect(order[2]).toBe("글");
    expect(order.indexOf("c2")).toBe(order.indexOf("c") + 1);
  }
});

test("안내 글은 다음 문항의 쪽에 함께 나온다", () => {
  const pages = examPages([q("글", { type: "content" }), q("a"), q("b")]);
  expect(pages.map((page) => [page.question._id, ids(page.intro)])).toEqual([["a", ["글"]], ["b", []]]);
});

test("안내 글은 다음 안내 글이 나올 때까지 뒤 문항에서도 다시 볼 수 있고, 맨 끝 글도 빠지지 않는다", () => {
  const text = (id: string) => q(id, { type: "content" });
  const pages = examPages([q("a"), text("글1"), text("글2"), q("b"), q("c"), text("글3"), q("d"), text("끝")]);
  expect(pages.map((page) => [page.question._id, ids(page.intro), ids(page.above), ids(page.after)])).toEqual([
    ["a", [], [], []],
    ["b", ["글1", "글2"], [], []],
    ["c", [], ["글1", "글2"], []],
    ["d", ["글3"], [], ["끝"]],
  ]);
});

test("남은 시간 글자", () => {
  expect([clockText(23 * 60000 + 41000), clockText(3723000), clockText(-5), clockText(400)]).toEqual(["23:41", "1:02:03", "00:00", "00:01"]);
});

test("퀴즈 모드를 끄면 시험도 아니다", () => {
  const settings = (quizMode: boolean) => ({ settings: { quizMode, quizSettings: { exam: { enabled: true } } } } as any);
  expect(examOf(settings(true))).toBeTruthy();
  expect(examOf(settings(false))).toBeNull();
});

test("시계는 5분 남았을 때 붉어지고, 짧은 시험은 처음부터 붉지 않다", () => {
  expect([40, 25, 5, 0].map((minutes) => examHurryMs(minutes) / 60000)).toEqual([5, 5, 1, 5]);
});
