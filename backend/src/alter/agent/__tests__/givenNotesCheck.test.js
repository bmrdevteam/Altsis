import { jest } from "@jest/globals";
import { matchGivenNotes } from "../givenNotesCheck.js";

const message = "행동 특성 초안 써 줘.\n- 가온: 아침마다 먼저 와서 화분에 물 줌. 지각 없음\n- 나린: 그림을 잘 그림. 말수가 적음";
const text = "**가온**\n아침마다 먼저 와서 화분을 옮기는 등 교실을 돌봄. 지각 없이 성실하게 생활함.\n\n**나린**\n그림을 잘 그리며 말수가 적은 편임. 차분하게 자기 일을 하는 학생임.";
const reply = (value) => async () => ({ text: value });

describe("적어 준 메모로 쓴 글을 메모와 대조하기", () => {
  it("메모와 다른 곳을 고친 답을 쓰고, 메모를 함께 준다", async () => {
    const fixed = text.replace("화분을 옮기는", "화분에 물을 주는");
    const generate = jest.fn(reply(`<answer>\n${fixed}\n</answer>`));
    expect(await matchGivenNotes({ text, message, generate })).toBe(fixed);
    expect(generate.mock.calls[0][0].messages[0].content).toContain("화분에 물 줌");
  });
  it("OK, 없던 수가 생긴 답, 크게 줄인 답, 모델 오류는 처음 답을 쓴다", async () => {
    for (const generate of [reply("OK"), reply(text.replace("아침마다", "30일 동안")), reply("고쳤습니다."), async () => { throw new Error("x"); }]) {
      expect(await matchGivenNotes({ text, message, generate })).toBe(text);
    }
  });
  it("문장 수를 정해 준 글에서는 문장을 걷지 않는다(2026-12-29 ch-51a)", async () => {
    const cut = text.replace(" 차분하게 자기 일을 하는 학생임.", "");
    expect(await matchGivenNotes({ text, message, generate: reply(cut) })).toBe(cut);
    expect(await matchGivenNotes({ text, message: `한 명에 두 문장으로. ${message}`, generate: reply(cut) })).toBe(text);
  });
  it("글에 남은 받지 않은 평가를 알린다(2026-12-29 ch-51a)", async () => {
    const generate = async ({ messages }) => {
      const at = messages[0].content.match(/(\d+)\. [^\n]*차분하게 자기 일을/)?.[1];
      return { text: at ? `${at}=2` : "OK" };
    };
    const out = await matchGivenNotes({ text, message, generate });
    expect(out.startsWith(text)).toBe(true);
    expect(out.slice(text.length)).toMatch(/말씀에 없어 제가 정해 넣은 내용입니다: 「차분하게 자기 일을/);
  });
  it("메모를 적어 주지 않은 말이면 모델을 부르지 않는다", async () => {
    const generate = jest.fn();
    expect(await matchGivenNotes({ text, message: "내일 일정 알려 줘", generate })).toBe(text);
    expect(generate).not.toHaveBeenCalled();
  });
  it("메모를 앞에서 주고 글을 고치는 말만 한 턴도 처음 메모와 나중 말로 대조한다", async () => {
    const history = [{ role: "user", content: message }, { role: "assistant", content: text }];
    const long = text.replace("성실하게 생활함.", "성실하게 생활함. 학급 회의를 이끌며 친구들의 의견을 모으는 지도력이 돋보임.");
    const generate = jest.fn(reply(text));
    expect(await matchGivenNotes({ text: long, message: "가온이 글을 늘려 줘", history, generate })).toBe(text);
    expect(generate.mock.calls[0][0].messages[0].content).toMatch(/화분에 물 줌[\s\S]*\[나중에 한 말\] 가온이 글을 늘려 줘/);
  });
  it("값만 고친 턴에는 앞 답에 있던 문장을 걷지 않는다", async () => {
    const first = "아침마다 먼저 와서 화분에 물을 줌. 맡은 일을 끝까지 해내는 책임감이 돋보임. 지각 없이 성실하게 생활함. 교실을 스스로 돌보며 친구들에게 좋은 본보기가 됨. 지각은 2번 있었음.";
    const history = [{ role: "user", content: message }, { role: "assistant", content: first }];
    const next = first.replace("2번", "1번").concat(" 학급 회의를 이끎.");
    const cut = "아침마다 먼저 와서 화분에 물을 줌. 지각 없이 꾸준하고 성실하게 생활함. 교실을 스스로 돌보며 친구들에게 좋은 본보기가 됨. 지각은 1번 있었음.";
    expect(await matchGivenNotes({ text: next, message: "지각은 1번이었어", history, generate: reply(cut) })).toBe(first.replace("2번", "1번").replace("지각 없이 성실하게", "지각 없이 꾸준하고 성실하게"));
  });
  it("앞 답을 고쳐 쓴 답이 아니면 부르지 않는다", async () => {
    const history = [{ role: "user", content: message }, { role: "assistant", content: text }];
    const generate = jest.fn();
    await matchGivenNotes({ text: "내일은 오전에 교무 회의가 있고 오후에는 과학실 안전 점검이 예정되어 있습니다. 준비할 서류는 점검표와 지난 회의록이며, 회의 장소는 교무실입니다. 마감이 가까운 일은 없습니다.", message: "내일 일정 알려 줘", history, generate });
    expect(generate).not.toHaveBeenCalled();
  });
});
