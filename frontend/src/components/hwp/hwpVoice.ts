/**
 * 말로 쓰기가 한글 편집기에 쓰는 일. 편집기는 커서 자리에 글을 넣는 손잡이를 주지 않아, 사람이 붙여넣은 것처럼 넣는다:
 * 편집기가 글자를 받는 칸에 붙여넣기 신호를 보내면 커서 자리에 들어가고 실행 취소 기록에도 하나씩 남는다.
 */
import { minutesWord as t, TMinutes, TMinutesWord } from "components/voice/minutes";
import type { TVoiceTarget } from "components/voice/useVoiceDocument";
import type { THwpStudio } from "./hwpStudio";

/** 편집기(rhwp-studio)가 글자를 받는 칸 */
const INPUT = '[aria-label="문서 편집 입력"]';

/** 커서 자리에 붙여넣는다. 들어갔으면 true. */
export const pasteIntoStudio = (frame: HTMLIFrameElement, studio: THwpStudio, text: string, html = ""): boolean => {
  const view = frame.contentWindow as (Window & typeof globalThis) | null;
  const input = frame.contentDocument?.querySelector(INPUT);
  if (!view || !input) return false;
  const data: Record<string, string> = { "text/plain": text, "text/html": html };
  const event = new view.Event("paste", { bubbles: true, cancelable: true });
  // ClipboardEvent에 글을 담아 만들지 못하는 브라우저가 있어, 편집기가 읽는 칸만 둔다
  Object.defineProperty(event, "clipboardData", { value: { getData: (type: string) => data[type] ?? "", types: Object.keys(data), items: [], files: [] } });
  // 들어간 것을 편집기가 곧바로 알린다. 알림이 없으면 커서가 글을 쓸 수 없는 곳에 있다.
  let edited = false;
  const stop = studio.onEdit(() => {
    edited = true;
  });
  input.dispatchEvent(event);
  stop();
  return edited;
};

const escape = (text: string) => text.replace(/[&<>"]/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[one] as string);

/** 회의록의 글과 HTML. 표를 담으려고 HTML로 넣고, 받지 못하면 편집기가 글로 넣는다. said가 있으면 그 아래 받아쓴 글로 둔다. */
export const minutesPaste = ({ agenda, decisions, todos }: TMinutes, said = ""): { text: string; html: string } => {
  const title = (name: TMinutesWord) => `<p><b>${escape(t(name))}</b></p>`;
  const lines = (name: TMinutesWord, items: string[]) =>
    items.length ? [{ text: [t(name), ...items.map((item) => `- ${item}`), ""], html: `${title(name)}${items.map((item) => `<p>- ${escape(item)}</p>`).join("")}<p></p>` }] : [];
  const rows = [[t("task"), t("who"), t("due")], ...todos.map(({ task, who, due }) => [task, who, due])];
  const table = {
    text: [t("todos"), ...rows.map((row) => row.join("\t")), ""],
    html: `${title("todos")}<table border="1" style="border-collapse:collapse">${rows.map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join("")}</tr>`).join("")}</table><p></p>`,
  };
  const words = said.split("\n");
  const parts = [
    ...lines("agenda", agenda),
    ...lines("decisions", decisions),
    ...(todos.length ? [table] : []),
    ...(said ? [{ text: [t("said"), ...words], html: `${title("said")}${words.map((line) => `<p>${escape(line)}</p>`).join("")}` }] : []),
  ];
  return { text: ["", ...parts.flatMap(({ text }) => text)].join("\n"), html: `<p></p>${parts.map(({ html }) => html).join("")}` };
};

export type THwpDesk = { frame: HTMLIFrameElement | null; studio: THwpStudio | null };

/** @param onStuck 커서를 둘 곳이 없어 말을 넣지 못했다(true). 넣으면 false */
export const hwpVoiceTarget = (now: () => THwpDesk, onStuck: (stuck: boolean) => void): TVoiceTarget & { /** 넣지 못한 말을 다시 넣어 본다 */ flush: () => void } => {
  let said = "";
  /** 아직 넣지 못한 말 */
  let waiting = "";
  /** 말하기 전과 회의록을 넣기 전의 글. 실행 취소로 돌아갈 곳이다 */
  let start = "";
  let under = "";
  /** 사이에 사람이 고치지 않았다. 고쳤으면 실행 취소로 걷어 낼 수 없다 */
  let clean = true;
  let ours = false;
  let stop: (() => void) | undefined;
  let touched: (() => void) | null = null;

  const mine = <T>(work: () => T): T => {
    ours = true;
    try {
      return work();
    } finally {
      ours = false;
    }
  };
  const paste = (text: string, html?: string) => {
    const { frame, studio } = now();
    return !!frame && !!studio && mine(() => pasteIntoStudio(frame, studio, text, html));
  };
  /** 그 글이 될 때까지 실행 취소한다. 문단이 여럿인 말은 편집기가 여러 번에 나누어 남긴다. 닿지 못하면 제자리로 돌린다. */
  const undoTo = (text: string): boolean =>
    mine(() => {
      const { studio } = now();
      const limit = said.length + 1;
      let steps = 0;
      // 더 취소할 것이 없으면 편집기가 ok: false로 답한다
      while (studio && studio.text() !== text && steps < limit && studio.run("edit:undo")?.ok !== false) steps += 1;
      if (studio?.text() === text) return true;
      for (; steps > 0; steps -= 1) studio?.run("edit:redo");
      return false;
    });
  const flush = () => {
    if (!waiting) return;
    const done = paste(waiting);
    if (done) waiting = "";
    onStuck(!done);
  };
  return {
    flush,
    begin: () => {
      said = "";
      waiting = "";
      clean = true;
      start = now().studio?.text() ?? "";
      touched = null;
      stop?.();
      stop = now().studio?.onEdit(() => {
        if (ours) return;
        clean = false;
        touched?.();
      });
      onStuck(false);
    },
    write: (pieces) => {
      pieces.forEach(({ text, join, paragraph }) => {
        const next = (!said || join ? "" : paragraph ? "\n" : " ") + text;
        said += next;
        waiting += next;
      });
      flush();
    },
    addMinutes: (minutes, onTouched) => {
      // 회의록이 위에, 받아쓴 글이 아래에 오게 말로 넣은 것을 걷고 함께 넣는다.
      // 사이에 고친 것이 있으면 잃지 않게, 받아쓴 글은 두고 커서 자리에 회의록만 넣는다.
      const lifted = clean && !waiting && undoTo(start);
      under = now().studio?.text() ?? "";
      const { text, html } = minutesPaste(minutes, lifted ? said : "");
      if (!paste(text, html)) {
        if (lifted) paste(said);
        throw new Error("HWP_NO_CARET");
      }
      touched = onTouched;
    },
    removeMinutes: () => {
      touched = null;
      if (undoTo(under) && clean && under === start) paste(said);
    },
  };
};
