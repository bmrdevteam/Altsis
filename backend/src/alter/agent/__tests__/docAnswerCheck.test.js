import { jest } from "@jest/globals";
import { matchDocAnswer } from "../docAnswerCheck.js";
import { lostLines } from "../docTellCheck.js";

const draft = { kind: "document", title: "중1 미술 수업안", content: "| 단계 | 시간 |\n| 도입 | 5분 |\n| 전개 | 28분 |\n| 정리 | 12분 |\n- 수업 시간: 45분" };
const text = "수업안을 만들었습니다. 90분 기준으로 도입, 채색, 발표 순서로 짰습니다. 문서 카드에서 미리보기와 내려받기를 할 수 있습니다.";
const reply = (value) => async () => ({ text: value });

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
    expect(generate.mock.calls[0][0].messages[0].content).toContain("[앞 문서] 이번에 고치기 전\n- 수업 시간: 50분");
    await matchDocAnswer({ text, draft, generate });
    expect(generate.mock.calls[2][0].messages[0].content).not.toContain("[앞 문서]");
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
  const ask = (value, over = {}) => matchDocAnswer({ text: answer, draft: notice, request: "독서 모임 안내문 써 줘. 희망 학생 12명", generate: reply(value), ...over });
  it("받은 말에 없는 낱말이 많은 줄을 번호로 주고, 고른 번호의 문장을 알린다(tell1~3)", async () => {
    const content = "# 감독 안내\n- 희망 학생 12명\n- **교대 요청:** 배정일 전날까지 교무실에 알립니다. 도서관 문을 잠그고 퇴실합니다.";
    const generate = jest.fn(reply("OK\n[알릴 것] 2 | 9"));
    const out = await ask("", { draft: { ...notice, content }, generate });
    expect(generate.mock.calls[1][0].messages[0].content).toContain("[후보]\n1. 교대 요청: 배정일 전날까지 교무실에 알립니다.\n2. 도서관 문을 잠그고 퇴실합니다.");
    expect(out).toBe(`${answer}\n\n확인해 주세요. 말씀에 없어 제가 정해 넣은 내용입니다: 「도서관 문을 잠그고 퇴실합니다.」`);
  });
  it("앞 턴에 준 조건을 말만 바꿔 적은 줄은 제가 정했다고 하지 않는다(chain ch-10b)", async () => {
    const line = "신청이 정원(40명)을 넘으면 맞벌이 가정을 우선으로 선발합니다.";
    const over = { draft: { ...notice, content: `# 돌봄 안내\n- ${line}` }, request: "반으로 줄여 줘.", said: "정원 40명. 자리가 모자라면 맞벌이 가정 먼저.", prior: "- 신청 인원이 정원(40명)을 넘을 경우 맞벌이 가정을 우선으로 선발합니다." };
    expect(await ask(`OK\n[알릴 것] ${line}`, over)).toBe(answer);
    const generate = jest.fn(reply("OK"));
    await ask("OK", { ...over, generate });
    expect(generate.mock.calls[0][0].messages[0].content).toContain("[앞에서 한 말] 사용자가 앞 턴에 준 것\n정원 40명.");
  });
  it("문서에 그대로 있는 줄만 답 끝에 붙인다", async () => {
    expect(await ask("OK\n[알릴 것] 두 번 빠지면 참가를 취소합니다.")).toBe(`${answer}\n\n확인해 주세요. 말씀에 없어 제가 정해 넣은 내용입니다: 「두 번 빠지면 참가를 취소합니다.」`);
    expect(await ask("OK\n[알릴 것] 세 번 빠지면 벌점을 줍니다.")).toBe(answer);
    expect(await ask("OK")).toBe(answer);
  });
  it("사용자가 준 기한을 말만 바꾼 줄은 알리지 않고, 새로 정한 기한은 알린다", async () => {
    const lines = "신청서는 2027년 3월 5일(금)까지 내 주세요.";
    const draft = { ...notice, content: `${notice.content}\n- ${lines}` };
    const told = { draft, generate: reply(`OK\n[알릴 것] ${lines}`) };
    expect(await ask("", { ...told, request: "안내문 써 줘. 신청 3월 5일 마감" })).toBe(answer);
    expect(await ask("", { ...told, request: "안내문 써 줘" })).toContain(lines);
  });
  it("받은 말을 순서만 바꿔 적은 사실은 알리지 않고, 받지 않은 방식은 알린다", async () => {
    const draft = { ...notice, content: `${notice.content}\n- 희망 학생 모두 12명\n- 12명 (모둠 없이 혼자 준비)` };
    const out = await ask("OK\n[알릴 것] 희망 학생 모두 12명 | 12명 (모둠 없이 혼자 준비)", { draft, request: "독서 모임 안내문 써 줘. 모두 12명, 희망하는 학생만" });
    expect(out).toContain("혼자 준비");
    expect(out).not.toContain("희망 학생 모두");
  });
  it("사용자가 말했거나 자료에서 읽은 것, 앞 문서에 있던 것은 알리지 않는다", async () => {
    const told = "OK\n[알릴 것] 대상: 희망 학생 12명 | 두 번 빠지면 참가를 취소합니다.";
    expect(await ask(told, { known: "운영 규칙: 두 번 빠지면 참가를 취소합니다." })).not.toContain("참가를 취소");
    expect(await ask(told, { prior: notice.content })).toBe(answer);
    expect(await ask(told, { tells: false })).toBe(answer);
  });
});

describe("고치면서 말없이 빠진 줄을 알린다(2026-12-29 ch-24b·25a)", () => {
  const prior = "# 운영 계획\n- 대상은 희망 학생 스무 명\n- 기대 효과: 말하기 자신감이 자란다\n- 장소는 본관 도서실 옆 교실\n- 준비물은 필기구와 공책";
  const content = "# 운영 계획\n- 대상은 희망 학생 서른 명\n- 장소는 본관 도서실 옆 교실\n- 준비물은 필기구와 공책";
  const request = "인원만 서른 명으로 바꿔 줘. 나머지는 그대로.";
  const answer = "대상 인원을 서른 명으로 바꾸었습니다. 나머지는 그대로 두었고, 문서 카드에서 미리보기와 내려받기를 할 수 있습니다.";
  const ask = (value) => matchDocAnswer({ text: answer, draft: { kind: "document", title: "운영 계획", content }, prior, request, generate: reply(value) });
  it("비슷한 줄이 없는 앞 줄만 찾고, 줄이라 했거나 새로 쓴 글이면 찾지 않는다", () => {
    expect(lostLines({ prior, content, request })).toEqual(["기대 효과: 말하기 자신감이 자란다"]);
    expect(lostLines({ prior, content, request: "반으로 줄여 줘" })).toEqual([]);
    expect(lostLines({ prior, content: "학부모님께 드리는 안내 편지입니다", request })).toEqual([]);
  });
  it("검사기가 고른 줄만 답 끝에 알린다", async () => {
    expect(await ask("[빠진 것] 1")).toContain("이 내용이 빠지거나 바뀌었습니다: 「기대 효과: 말하기 자신감이 자란다」");
    expect(await ask("[빠진 것] 5")).toBe(answer);
    expect(await ask("OK")).toBe(answer);
  });
});
