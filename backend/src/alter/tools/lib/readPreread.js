/**
 * 「지금 상태 보기」 action이 있는 쓰기 도구의 턴 앞 미리 읽기(defineTool preread)를 만든다.
 *
 * newtools r11(2026-12-17): 「학생들도 Alter 쓰게 해 줘」가 manage_school_ai show → set_role 두 단계(4.76 Alt),
 * 「없는 지침 지워 줘」가 manage_ai_library delete 거절 → 답(3.14 Alt)이었다. 도구가 보기 단계에서 읽던 것을
 * 턴 앞에 코드가 미리 읽어 두면, 묻는 말은 도구 없이 답하고 바꾸는 말은 첫 호출에 바로 바꾼다.
 * 도구의 보기 판정(plan)을 그대로 불러 화면·카드와 같은 말을 쓴다. 권한이 없거나 실패하면 빈 글.
 */
import { particle } from "../../core/particle.js";
import { quotedNames } from "../../core/quotedName.js";

const SUMMARY_MAX = 1000;

/**
 * @param {object} options
 * @param {boolean} [options.onlyQuoted] 요청에 따옴표 이름이 있을 때만 읽는다. 여러 일에 늘 실리는 도구(예: manage_record_form은
 *   학교 관리자 채팅 턴마다 실림)가 관계없는 턴마다 목록을 싣지 않게 한다. 따옴표 이름은 「그 항목을 바꾸거나 지워 줘」의 흔한 꼴이다.
 */
export const readPreread = ({ plan, read, heading, create = "", onlyQuoted = false }) => async (ctx, message) => {
  if (onlyQuoted && !quotedNames(message).length) return "";
  const result = await plan(ctx, read);
  const whole = String(result?.summary || "").trim();
  if (result?.error || !whole) return "";
  // 노트 상한(agent/toolPrereads.js NOTE_MAX)에서 대조 줄이 잘리지 않도록 목록 글을 먼저 줄인다.
  const summary = whole.length > SUMMARY_MAX ? `${whole.slice(0, SUMMARY_MAX)}…(목록 일부)` : whole;
  return [
    `[${heading}(코드가 턴 앞에 미리 읽음)] ${summary}`,
    ...missingQuoted(result.names, message, heading, create),
    `이 내용으로 답할 수 있으면 같은 것을 다시 읽으려고 ${read.action} action을 부르지 마세요. 바꾸라는 말이면 바꾸는 action으로 바로 부르고, 바꾸거나 지울 대상이 위에 없으면 도구 없이 없다고 답하며 있는 것을 알립니다.`,
  ].join("\n");
};

const squash = (text) => String(text ?? "").replace(/\s+/g, "").toLowerCase();

/**
 * 따옴표로 부른 이름이 지금 항목에 있는지 코드가 대조한다. 보기 판정이 항목 이름 전체(names)를 줄 때만.
 * newtools r13(2026-12-17): 「'[측정] 없는 지침' 지워 줘」에 미리 읽은 목록이 있어도 모델이 직접 견주지 않고
 * delete를 불러 거절받은 뒤 답했다(3.18 Alt). 도구의 항목 찾기와 같이 같은 이름이나 이름 일부로 본다.
 */
const missingQuoted = (names, message, heading, create) => {
  if (!Array.isArray(names)) return [];
  const have = names.map(squash).filter(Boolean);
  const missing = quotedNames(message).filter((said) => {
    const key = squash(said);
    return key && !have.some((name) => name === key || name.includes(key));
  });
  return missing.length
    ? [`[코드 대조] 요청에 따옴표로 적은 이름 가운데 위 ${heading}에 없는 것: ${missing.map((name) => `「${name}」`).join(", ")}. 새로 만들라는 말이면 없는 것이 맞으니 ${create ? `${create}${particle(create, "으로/로")} ` : ""}바로 만드세요(사용자에게 직접 하라고 하지 않습니다). 있던 것을 바꾸거나 지우라는 말일 때만 도구를 부르지 말고 없다고 답합니다. 다른 종류의 것을 말한 것이면 이 줄은 상관없습니다.`]
    : [];
};
