/**
 * MCP 요청함 도구와 자원(#2179 후속, 설계 문서 「Alter 요청함 설계」 §5).
 *
 * 선생님의 개인 에이전트(피클·그록봇)가 Alter가 맡긴 초안 요청을 가져가 자기 모델로 쓰고 돌려준다.
 * - 도구 넷: list_requests(목록과 version), take_request(가져가기), submit_result(돌려주기), release_request(못 쓴다고 알리기).
 * - 자원 하나: altsis://inbox. 요청함이 바뀌면 version이 오른다. 자원을 지켜보거나 version을 비교하는 에이전트가
 *   변화를 알고 일을 시작한다(피클). 웹훅으로 깨우는 에이전트(그록봇)는 services/alterInboxWake.js가 맡는다.
 * - DB는 부르지 않는다. 저장소 일은 부르는 쪽이 inbox 어댑터로 준다(routes/alterMcpHandler.js).
 * - 요청함이 이 사람에게 닫혀 있으면(학원 스위치·본인 설정) 도구도 자원도 보이지 않는다.
 * - 돌려준 결과는 저장하지 않는다. 원래 Alter 대화에 초안·확인 카드로만 놓이고 선생님이 확인을 눌러야 저장된다.
 */
import { toPublicAlterError } from "../core/errors.js";
import { particle } from "../core/particle.js";

export const INBOX_RESOURCE_URI = "altsis://inbox";

const requestIdProp = { type: "string", description: "list_requests가 준 요청 id(req_…)." };

export const INBOX_TOOL_DEFS = Object.freeze([
  {
    name: "list_requests",
    title: "요청함 보기",
    description:
      "선생님이 Altsis Alter에서 개인 AI에 맡긴 초안 요청 목록과 요청함 version을 봅니다. version이 지난번과 같으면 바뀐 것이 없습니다. 대기(waiting) 요청을 take_request로 가져가 쓰세요.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "요청함 보기", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "take_request",
    title: "요청 가져가기",
    description:
      "요청 하나를 가져가 본문(brief)과 쓰는 법(guide)을 받습니다. 가져간 동안(30분) 다른 에이전트는 가져가지 못하고, 다시 부르면 시간이 늘어납니다.",
    inputSchema: { type: "object", properties: { request_id: requestIdProp }, required: ["request_id"] },
    annotations: { title: "요청 가져가기", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "submit_result",
    title: "결과 돌려주기",
    description:
      "가져간 요청의 초안을 돌려줍니다. 초안은 선생님의 Alter 대화에 카드로 놓이고, 선생님이 Altsis에서 확인을 눌러야 저장됩니다. 같은 idempotency_key로 다시 보내면 처음 결과를 그대로 받습니다.",
    inputSchema: {
      type: "object",
      properties: {
        request_id: requestIdProp,
        idempotency_key: { type: "string", description: "이 제출을 가리키는 아무 글(다시 보낼 때 같은 값)." },
        result: { type: "object", description: "take_request의 guide가 말한 칸(문서면 title, content)." },
      },
      required: ["request_id", "idempotency_key", "result"],
    },
    annotations: { title: "결과 돌려주기", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "release_request",
    title: "못 쓴다고 알리기",
    description: "가져간(또는 대기 중인) 요청을 쓸 수 없을 때 까닭과 함께 돌려놓습니다. 요청은 끝나고 선생님에게 알려집니다.",
    inputSchema: {
      type: "object",
      properties: { request_id: requestIdProp, reason: { type: "string", description: "쓸 수 없는 까닭(200자까지)." } },
      required: ["request_id", "reason"],
    },
    annotations: { title: "못 쓴다고 알리기", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
]);

const NAMES = new Set(INBOX_TOOL_DEFS.map((tool) => tool.name));
export const isInboxTool = (name) => NAMES.has(String(name || ""));

export const INBOX_RESOURCE = Object.freeze({
  uri: INBOX_RESOURCE_URI,
  name: "inbox",
  title: "Alter 요청함",
  description: "선생님이 개인 AI에 맡긴 초안 요청 목록. 바뀔 때마다 version이 오릅니다.",
  mimeType: "application/json",
});

const text = (value) => (typeof value === "string" ? value : "");
const asArgs = (raw) => (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {});

/** 어댑터 오류를 도구 결과로(어느 도구가 왜 못 했는지). */
const failure = (label, err) => {
  const reason = toPublicAlterError(err).message || "알 수 없는 오류";
  const summary = `${label}: ${reason}`;
  return { summary, error: summary };
};

/**
 * 요청함 도구 하나를 부른다.
 * @param {string} name
 * @param {object} rawArgs
 * @param {{ list: Function, take: Function, submit: Function, release: Function }} inbox
 * @returns {Promise<object>} MCP로 내보낼 결과(오류면 error 칸)
 */
export const callInboxTool = async (name, rawArgs, inbox) => {
  const args = asArgs(rawArgs);
  const def = INBOX_TOOL_DEFS.find((tool) => tool.name === name);
  try {
    if (name === "list_requests") {
      const { version, requests } = await inbox.list();
      const waiting = requests.filter((row) => row.status === "waiting").length;
      return { summary: `요청함 version ${version}, 대기 ${waiting}건.`, version, requests };
    }
    const requestId = text(args.request_id).trim();
    if (!requestId) return { summary: "request_id가 필요합니다.", error: "request_id가 필요합니다." };
    if (name === "take_request") {
      const taken = await inbox.take({ requestId });
      const title = `「${taken.request.title || "요청"}」`;
      return { summary: `${title}${particle(title, "을/를")} 가져갔습니다.`, ...taken };
    }
    if (name === "submit_result") {
      const payload = asArgs(args.result);
      const out = await inbox.submit({ requestId, idempotencyKey: text(args.idempotency_key), payload });
      if (out.error) {
        const more = out.failed ? " 검사에 여러 번 걸려 요청이 끝났습니다." : ` 고쳐서 다시 보낼 수 있습니다(남은 횟수 ${out.triesLeft}).`;
        return { summary: `돌려준 결과가 검사에 걸렸습니다: ${out.error}${more}`, error: String(out.error), triesLeft: out.triesLeft ?? 0 };
      }
      return {
        summary: `${out.summary || "초안을 선생님의 Alter 대화에 놓았습니다."} 아직 저장하지 않았습니다. 선생님이 Altsis에서 확인을 눌러야 저장됩니다.`,
        ...(out.path ? { links: [{ kind: "page", title: "Altsis에서 확인", path: out.path }] } : {}),
        ...(out.duplicate ? { duplicate: true } : {}),
      };
    }
    if (name === "release_request") {
      await inbox.release({ requestId, reason: text(args.reason) });
      return { summary: "요청을 돌려놓았습니다. 선생님에게 쓰지 못했다고 알립니다." };
    }
  } catch (err) {
    return failure(def?.title || name, err);
  }
  return failure(name, new Error("알 수 없는 요청함 도구입니다."));
};

/** altsis://inbox 읽기 결과. */
export const readInboxResource = async (inbox) => {
  const { version, requests } = await inbox.list();
  return {
    contents: [{ uri: INBOX_RESOURCE_URI, mimeType: "application/json", text: JSON.stringify({ version, requests }) }],
  };
};
