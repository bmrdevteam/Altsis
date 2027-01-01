/** 편집기는 흉내 낸다: 붙여넣기 신호를 받은 글을 그대로 잇고, 실행 취소는 한 번에 하나씩 걷는다. */
import { hwpVoiceTarget, notesPaste } from "./hwpVoice";
import type { THwpStudio } from "./hwpStudio";

const notes = { talked: ["캠프 <일정>"], decisions: [], todos: [{ task: "안내문", who: "", due: "금요일" }] };
const piece = (text: string, paragraph = false) => ({ text, join: false, paragraph });

const desk = (frozen = { on: false }) => {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const page = frame.contentDocument!;
  page.body.innerHTML = '<textarea aria-label="문서 편집 입력"></textarea>';
  const steps = [""];
  const listeners = new Set<() => void>();
  const put = (text: string) => {
    steps.push(steps[steps.length - 1] + text);
    listeners.forEach((listener) => listener());
  };
  page.querySelector("textarea")!.addEventListener("paste", (event) => {
    if (!frozen.on) put((event as ClipboardEvent).clipboardData!.getData("text/plain"));
  });
  const studio = {
    text: () => steps[steps.length - 1].trim(),
    onEdit: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    run: () => {
      if (steps.length === 1) return { ok: false };
      steps.pop();
      listeners.forEach((listener) => listener());
      return { ok: true };
    },
  } as unknown as THwpStudio;
  const onStuck = jest.fn();
  return { studio, put, onStuck, target: hwpVoiceTarget(() => ({ frame, studio }), onStuck) };
};

it("커서 자리에 이어 쓰고, 문단을 나눈다", () => {
  const { studio, target } = desk();
  target.begin();
  target.write([piece("안녕하세요.")]);
  target.write([piece("오늘은"), piece("다음은", true)]);
  expect(studio.text()).toBe("안녕하세요. 오늘은\n다음은");
});

it("정리한 글은 받아쓴 글 위에 넣고, 되돌리면 받아쓴 글만 남는다", () => {
  const { studio, target } = desk();
  target.begin();
  target.write([piece("캠프를")]);
  target.write([piece("정합니다.")]);
  target.addNotes(notes, jest.fn());
  const made = studio.text();
  expect(made.indexOf("나눈 이야기")).toBeLessThan(made.indexOf("캠프를 정합니다."));
  expect(made.split("캠프를 정합니다.")).toHaveLength(2);
  target.removeNotes();
  expect(studio.text()).toBe("캠프를 정합니다.");
});

it("사이에 사람이 고쳤으면 고친 것을 걷지 않는다", () => {
  const { studio, put, target } = desk();
  target.begin();
  target.write([piece("말한 글.")]);
  put("고친 글.");
  target.addNotes(notes, jest.fn());
  expect(studio.text()).toMatch(/^말한 글\.고친 글\.\n나눈 이야기/);
  target.removeNotes();
  expect(studio.text()).toBe("말한 글.고친 글.");
});

it("정리한 글을 넣은 뒤 사람이 고치면 알린다", () => {
  const { put, target } = desk();
  const onTouched = jest.fn();
  target.begin();
  target.write([piece("말")]);
  target.addNotes(notes, onTouched);
  expect(onTouched).not.toHaveBeenCalled();
  put("더");
  expect(onTouched).toHaveBeenCalled();
});

it("넣을 자리가 없으면 말을 쥐고 있다가 자리가 생기면 넣는다", () => {
  const frozen = { on: true };
  const { studio, onStuck, target } = desk(frozen);
  target.begin();
  target.write([piece("기다린 말")]);
  expect(onStuck).toHaveBeenLastCalledWith(true);
  frozen.on = false;
  target.flush();
  expect(studio.text()).toBe("기다린 말");
  expect(onStuck).toHaveBeenLastCalledWith(false);
});

it("정리한 글의 HTML은 글자를 태그로 읽지 않게 한다", () => {
  expect(notesPaste(notes).html).toContain("캠프 &lt;일정&gt;");
});

it("상담처럼 정한 것이 없으면 그 칸을 빼고, 맡은 이와 기한이 없는 할 일은 줄로 적는다", () => {
  const { text, html } = notesPaste({ talked: ["요즘 아침에 일어나기 어렵다고 했다"], decisions: [], todos: [{ task: "잠드는 시간 적어 보기", who: "", due: "" }] });
  expect(text).toBe("\n나눈 이야기\n- 요즘 아침에 일어나기 어렵다고 했다\n\n할 일\n- 잠드는 시간 적어 보기\n");
  expect(html).not.toContain("<table");
});

it("할 일 표에는 나온 칸만 둔다", () => {
  expect(notesPaste(notes).text).toContain("할 일\t언제까지\n안내문\t금요일");
});
