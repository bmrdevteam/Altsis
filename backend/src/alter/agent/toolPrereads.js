/**
 * 도구가 선언한 턴 앞 미리 읽기(defineTool preread). 이번 턴에 실린 도구만 부른다.
 *
 * 쓰기 도구가 학교 자료에 맞춰 첫 호출을 거절하고(예: 강의계획서 필수 칸이 비어 있음) 모델이 다시 부르면
 * 모델 호출이 한 번 더 든다(측정 nc-full·nc-not-existing 5 Alt, 단계 2). 거절에 담던 자료를 턴 앞에 미리 읽어
 * 첫 호출에 바로 넣게 한다. 도구마다 따로 노트를 만들지 않고 이 한 곳으로 모은다.
 */

const NOTE_MAX = 1600;

/**
 * 사실을 낸 도구 이름은 ctx.turnFacts.prereadTools(agent/turnTools.js newTurnFacts)에 더한다.
 * @returns {Promise<string>} 실린 도구들의 미리 읽은 사실(없으면 빈 글). 실패한 도구는 건너뛴다.
 */
export const loadToolPrereads = async ({ ctx, message, tools }) => {
  const read = ctx?.turnFacts?.prereadTools;
  const list = (Array.isArray(tools) ? tools : []).filter((tool) => typeof tool?.preread === "function");
  if (!list.length) return "";
  const notes = await Promise.all(
    list.map(async (tool) => {
      try {
        const note = await tool.preread(ctx, String(message || ""));
        const text = typeof note === "string" ? note.trim().slice(0, NOTE_MAX) : "";
        if (text && read instanceof Set) read.add(tool.name);
        return text;
      } catch {
        return "";
      }
    })
  );
  return notes.filter(Boolean).join("\n\n");
};
