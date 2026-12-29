import { jest } from "@jest/globals";
import { matchDocAnswer } from "../docAnswerCheck.js";

const draft = { kind: "document", title: "중1 미술 수업안", content: "| 단계 | 시간 |\n| 도입 | 5분 |\n| 전개 | 28분 |\n| 정리 | 12분 |\n- 수업 시간: 45분" };
const text = "수업안을 만들었습니다. 90분 기준으로 도입, 채색, 발표 순서로 짰습니다. 문서 카드에서 미리보기와 내려받기를 할 수 있습니다.";
const reply = (value) => async () => ({ text: value });
/** 답을 대조하는 물음에는 OK, 알릴 것을 고르는 물음에는 후보마다 판정을 준다. */
const judge = (pick) =>
  jest.fn(async ({ messages }) => {
    const [, list] = messages[0].content.split("[후보]\n");
    return { text: list ? list.split("\n").map((line) => `${line.split(".")[0]}=${pick(line) ? 2 : 0}`).join("\n") : "OK" };
  });
const askedFor = (generate, mark) => generate.mock.calls.map(([one]) => one.messages[0].content).find((one) => one.includes(mark)) || "";

describe("답을 함께 나가는 문서와 대조하기(#2896)", () => {
  it("문서와 다른 값을 고친 답을 쓴다", async () => {
    const fixed = text.replace("90분", "45분");
    expect(await matchDocAnswer({ text, draft, generate: reply(fixed) })).toBe(fixed);
  });
  it("검사기가 물음의 이름표까지 옮긴 답에서는 이름표를 뗀다", async () => {
    const fixed = text.replace("90분", "45분");
    expect(await matchDocAnswer({ text, draft, generate: reply(`[답]\n${fixed}`) })).toBe(fixed);
    expect(await matchDocAnswer({ text, draft, generate: reply(`[답]\n${text}`) })).toBe(text);
  });
  it("OK, 근거 없는 값이 는 답, 크게 줄인 답, 모델 오류는 처음 답을 쓴다", async () => {
    for (const generate of [reply("OK"), reply(text.replace("90분", "50분")), reply("만들었습니다."), async () => { throw new Error("x"); }]) {
      expect(await matchDocAnswer({ text, draft, generate })).toBe(text);
    }
  });
  it("고친 턴에는 고치기 전 문서도 준다(#2847 11묶음)", async () => {
    const generate = jest.fn(reply("OK"));
    await matchDocAnswer({ text, draft, prior: "- 수업 시간: 50분", generate });
    expect(askedFor(generate, "[문서] ")).toContain("[앞 문서] 이번에 고치기 전\n- 수업 시간: 50분");
    const first = jest.fn(reply("OK"));
    await matchDocAnswer({ text, draft, generate: first });
    expect(askedFor(first, "[문서] ")).not.toContain("[앞 문서]");
  });
  it("문서 초안이 아니거나 한 줄 답이면 모델을 부르지 않는다", async () => {
    const generate = jest.fn();
    await matchDocAnswer({ text, draft: { kind: "activity", description: "x" }, generate });
    await matchDocAnswer({ text: "만들었습니다.", draft, generate });
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("말씀에 없던 규칙을 문서에 넣었으면 답에서 알린다", () => {
  const notice = { kind: "document", title: "독서 모임 안내", content: "# 독서 모임 안내\n- **대상:** 희망 학생 12명\n- 두 번 빠지면 참가를 취소합니다." };
  const answer = "독서 모임 안내문을 만들었습니다. 대상과 요일을 말씀하신 대로 적었고, 문서 카드에서 미리보기와 내려받기를 할 수 있습니다.";
  const ask = (pick, over = {}) => matchDocAnswer({ text: answer, draft: notice, request: "독서 모임 안내문 써 줘. 희망 학생 12명", generate: judge(pick), ...over });
  const all = () => true;
  const TOLD = `${answer}\n\n확인해 주세요. 말씀에 없어 제가 정해 넣은 내용입니다: `;
  it("받은 말에 없는 낱말이 많은 줄을 번호로 주고, 2로 판정한 줄을 알린다", async () => {
    const content = "# 감독 안내\n- 희망 학생 12명\n- **교대 요청:** 배정일 전날까지 교무실에 알립니다. 도서관 문을 잠그고 퇴실합니다.";
    const generate = judge((line) => line.includes("도서관"));
    const out = await ask(null, { draft: { ...notice, content }, generate });
    expect(askedFor(generate, "[후보]")).toContain("[후보]\n1. 교대 요청: 배정일 전날까지 교무실에 알립니다.\n2. 도서관 문을 잠그고 퇴실합니다.");
    expect(out).toBe(`${TOLD}「도서관 문을 잠그고 퇴실합니다.」`);
  });
  it("앞 턴에 준 조건을 말만 바꿔 적은 줄은 제가 정했다고 하지 않는다(chain ch-10b)", async () => {
    const over = { draft: { ...notice, content: "# 돌봄 안내\n- 신청이 정원(40명)을 넘으면 맞벌이 가정을 우선으로 선발합니다." }, request: "반으로 줄여 줘.", said: "정원 40명. 자리가 모자라면 맞벌이 가정 먼저.", prior: "- 신청 인원이 정원(40명)을 넘을 경우 맞벌이 가정을 우선으로 선발합니다." };
    expect(await ask(all, over)).toBe(answer);
    const generate = judge(all);
    await ask(null, { ...over, generate });
    expect(askedFor(generate, "[문서] ")).toContain("[앞에서 한 말] 사용자가 앞 턴에 준 것\n정원 40명.");
  });
  it("판정을 받지 못하거나 0·1이면 붙이지 않고, 후보가 없으면 묻지 않는다", async () => {
    expect(await ask(all)).toBe(`${TOLD}「두 번 빠지면 참가를 취소합니다.」`);
    expect(await ask(() => false)).toBe(answer);
    expect(await ask(null, { generate: reply("OK") })).toBe(answer);
    const generate = judge(all);
    await ask(null, { draft: { ...notice, content: "# 독서 모임\n- 희망 학생 12명" }, generate });
    expect(generate).toHaveBeenCalledTimes(1);
  });
  it("답 대조가 실패해도 알릴 것은 붙이고, 답이 이미 옮긴 줄은 되풀이하지 않는다", async () => {
    const pick = judge(all);
    const half = async (one) => { if (one.messages[0].content.includes("[후보]")) return pick(one); throw new Error("x"); };
    expect(await ask(null, { generate: half })).toBe(`${TOLD}「두 번 빠지면 참가를 취소합니다.」`);
    const said = `${answer} 「두 번 빠지면 참가를 취소합니다.」는 제가 넣었습니다.`;
    expect(await ask(all, { text: said })).toBe(said);
  });
  it("사용자가 준 기한을 말만 바꾼 줄은 알리지 않고, 새로 정한 기한은 알린다", async () => {
    const lines = "신청서는 2027년 3월 5일(금)까지 내 주세요.";
    const draft = { ...notice, content: `${notice.content}\n- ${lines}` };
    expect(await ask(all, { draft, request: "안내문 써 줘. 신청 3월 5일 마감" })).not.toContain(lines);
    expect(await ask(all, { draft, request: "안내문 써 줘" })).toContain(lines);
  });
  it("받은 말을 순서만 바꿔 적은 사실은 알리지 않고, 받지 않은 방식은 알린다", async () => {
    const draft = { ...notice, content: `${notice.content}\n- 희망 학생 모두 12명\n- 12명 (모둠 없이 혼자 준비)` };
    const out = await ask(all, { draft, request: "독서 모임 안내문 써 줘. 모두 12명, 희망하는 학생만" });
    expect(out).toContain("혼자 준비");
    expect(out).not.toContain("희망 학생 모두");
  });
  it("사용자가 말했거나 자료에서 읽은 것, 앞 문서에 있던 것은 알리지 않는다", async () => {
    expect(await ask(all, { known: "운영 규칙: 두 번 빠지면 참가를 취소합니다." })).not.toContain("참가를 취소");
    expect(await ask(all, { prior: notice.content })).toBe(answer);
    expect(await ask(all, { tells: false })).toBe(answer);
  });
});
