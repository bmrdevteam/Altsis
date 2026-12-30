/**
 * 도구가 선언한 턴 앞 미리 읽기(defineTool preread). 이번 턴에 실린 도구만 부른다.
 *
 * 쓰기 도구가 학교 자료에 맞춰 첫 호출을 거절하고(예: 강의계획서 필수 칸이 비어 있음) 모델이 다시 부르면
 * 모델 호출이 한 번 더 든다(측정 nc-full·nc-not-existing 5 Alt, 단계 2). 거절에 담던 자료를 턴 앞에 미리 읽어
 * 첫 호출에 바로 넣게 한다. 도구마다 따로 노트를 만들지 않고 이 한 곳으로 모은다.
 *
 * 남이 쓴 글을 돌려주는 도구(untrustedOutput, 예: 보드 글·활동 문항)의 미리 읽기는 사실(facts)이 아니라
 * 데이터(data)다. 데이터는 core/untrusted.js의 칸으로 감싼다. 학생 정보·남이 쓴 글을 읽었다는 표시는 도구 호출과
 * 같은 함수(tools/lib/externalGuard.js noteToolRead)로 한다.
 */
import { dataBlock } from "../core/untrusted.js";
import { noteToolRead } from "../tools/lib/externalGuard.js";

const NOTE_MAX = 1600;
const block = (tool, text) => dataBlock("tool_preread", text, { attrs: { name: tool.name }, notice: "" });

/**
 * 사실을 낸 도구 이름은 ctx.turnFacts.prereadTools(agent/turnTools.js newTurnFacts)에 더한다.
 * @returns {Promise<{ facts: string, data: string }>} facts: Alter 코드가 정한 사실(시스템 프롬프트),
 *   data: 남이 쓴 글이 든 미리 읽기(이번 말 앞 자료, dataBlock으로 감쌈). 실패한 도구는 건너뛴다.
 */
export const loadToolPrereadParts = async ({ ctx, message, tools }) => {
  const read = ctx?.turnFacts?.prereadTools;
  const list = (Array.isArray(tools) ? tools : []).filter((tool) => typeof tool?.preread === "function");
  if (!list.length) return { facts: "", data: "" };
  const notes = await Promise.all(
    list.map(async (tool) => {
      try {
        const note = await tool.preread(ctx, String(message || ""));
        const text = typeof note === "string" ? note.trim().slice(0, NOTE_MAX) : "";
        // 코드가 정한 사실과 남이 쓴 글을 함께 낸 미리 읽기({ facts, data, dataMax? }): 글은 데이터 칸으로 싣고 읽은 표시를 한다.
        if (note?.data) {
          if (read instanceof Set) read.add(tool.name);
          noteToolRead({ name: tool.name, untrustedOutput: true }, ctx, null);
          return { facts: String(note.facts || ""), data: block(tool, String(note.data).slice(0, note.dataMax ?? NOTE_MAX)) };
        }
        // 자료를 읽지 않고 코드가 정한 안내만 낸 것({ facts }). 결과가 남의 글인 도구도 이것은 남의 글이 아니다.
        if (note?.facts) return { facts: String(note.facts).slice(0, note.factsMax ?? NOTE_MAX) };
        if (!text) return null;
        if (read instanceof Set) read.add(tool.name);
        // 도구 호출과 같은 표시(학생 정보·남이 쓴 글)를 미리 읽기에도 한다.
        noteToolRead(tool, ctx, { summary: text });
        if (tool.untrustedOutput !== true) return { facts: text };
        return { data: block(tool, text) };
      } catch {
        return null;
      }
    })
  );
  const join = (key) => notes.map((one) => one?.[key]).filter(Boolean).join("\n\n");
  return { facts: join("facts"), data: join("data") };
};

/** 도구 결과로 돌려줄 때(agent/turnTools.js open_work)처럼 한 글로 모은다. 데이터 칸은 감싼 채로 둔다. */
export const loadToolPrereads = async (args) => {
  const { facts, data } = await loadToolPrereadParts(args);
  return [facts, data].filter(Boolean).join("\n\n");
};
