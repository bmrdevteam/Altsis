/**
 * Local demo replies for web search and image generation.
 * A scripted plan still wins. These phrases never call the network.
 * The query and the picture prompt are fixed public text, not the user's words.
 *
 * `도구 <이름> {인자}` calls one offered tool directly and shows what it
 * returned, so every tool can be tried locally without a model key.
 * `<받는 사람>에게 메시지 보내 줘: <글>` proposes a 1:1 message the way a real
 * request would; the tool's own guard and the confirmation card still apply.
 */

import { asksPublicWeb } from "../routing/rules/webAsk.js";
import { STUDENT_GUIDELINE } from "../core/studentMode.js";

const USAGE = {
  promptTokens: 8,
  candidatesTokens: 24,
  thoughtsTokens: 0,
  totalTokens: 32,
};

const WEB_QUERY = "오늘 공공 날씨";
const IMAGE_PROMPT = "출석 비율 막대 차트";

export const STUDENT_NO_WEB_IMAGE = "학생 대화에서는 웹 검색과 이미지 생성을 쓸 수 없습니다.";

const asksPicture = (text) => /그림|차트|이미지/.test(text);

const namesOf = (tools) =>
  new Set((Array.isArray(tools) ? tools : []).map((tool) => tool?.name).filter(Boolean));

const finalTurn = (native, text) => {
  if (native) return { text, toolCalls: [], tokenUsage: { ...USAGE } };
  return {
    text: ["```alter", JSON.stringify({ type: "final", text }), "```"].join("\n"),
    tokenUsage: { ...USAGE },
  };
};

const callTurn = (native, name, args) => {
  if (native) {
    return {
      text: "",
      toolCalls: [{ id: `scripted-call-${name}`, name, arguments: args }],
      tokenUsage: { ...USAGE },
    };
  }
  return {
    text: ["```alter", JSON.stringify({ type: "tool", name, arguments: args }), "```"].join("\n"),
    tokenUsage: { ...USAGE },
  };
};

/**
 * @returns {object|null} A scripted turn, or null to keep the default to-do reply.
 */
export const scriptedCapabilityTurn = ({
  native,
  tools,
  userText,
  systemInstruction,
  sawResult,
  toolChoice,
  busy = false,
} = {}) => {
  if (busy) return null;
  const text = String(userText || "");
  const listed = namesOf(tools);
  const web = asksPublicWeb(text);
  const picture = !web && asksPicture(text);
  if (!web && !picture) return null;
  const calling = !sawResult && toolChoice !== "none";
  // 학생 대화에는 두 도구가 없다. 소유자가 켤 수 있다고 안내하지 않는다.
  if (String(systemInstruction || "").includes(STUDENT_GUIDELINE)) {
    return finalTurn(native, STUDENT_NO_WEB_IMAGE);
  }
  if (web) {
    if (!listed.has("web_search")) {
      return finalTurn(
        native,
        "웹 검색은 꺼져 있습니다. 아카데미 관리자가 「플랜」에서 켤 수 있습니다."
      );
    }
    if (calling) return callTurn(native, "web_search", { query: WEB_QUERY });
    return finalTurn(native, "공공 날씨 안내에 따르면 오늘은 맑습니다.");
  }
  if (!listed.has("generate_image")) {
    const blocked = /예약과 이벤트에서는 이미지를 만들지 않습니다/.test(String(systemInstruction || ""));
    return finalTurn(
      native,
      blocked
        ? "예약과 이벤트에서는 이미지를 만들지 않습니다."
        : "이미지 생성은 꺼져 있습니다. 아카데미 관리자가 「플랜」에서 켤 수 있습니다."
    );
  }
  if (calling) return callTurn(native, "generate_image", { prompt: IMAGE_PROMPT });
  return finalTurn(native, "생성된 차트입니다.");
};

const TOOL_COMMAND_RE = /^\s*(?:도구|\/tool)(?:\s+([\s\S]*))?$/i;
const TOOL_RESULT_RE = /<tool_result\b[^>]*>\n[^\n]*\n([\s\S]*?)\n<\/tool_result>/g;
const RESULT_ECHO_CHARS = 3000;
const TOOL_COMMAND_EXAMPLE = '도구 get_my_students {"scope":"homeroom"}';

const isToolResultRow = (row) =>
  row?.role === "tool" || String(row?.content || "").includes("<tool_result") || String(row?.content || "").startsWith("<alter_check");

/** 이번 차례(마지막 사용자 글 뒤)에 돌아온 마지막 도구 결과의 본문. 없으면 "". */
const latestToolResultBody = (messages) => {
  const rows = Array.isArray(messages) ? messages : [];
  let start = 0;
  rows.forEach((row, i) => {
    if (row?.role === "user" && !isToolResultRow(row)) start = i + 1;
  });
  let body = "";
  for (const row of rows.slice(start)) {
    if (!isToolResultRow(row)) continue;
    for (const match of String(row.content || "").matchAll(TOOL_RESULT_RE)) body = match[1];
  }
  return body;
};

const firstSentence = (text) => String(text || "").split(/(?<=[.。])\s/)[0].slice(0, 80);

const ARGUMENT_LINE_CHARS = 200;

/** JSON 스키마에서 인자 이름과 형식만 한 줄로 적는다. `?`는 생략할 수 있는 인자. */
const argumentLine = (parameters) => {
  const props = parameters?.properties && typeof parameters.properties === "object" ? parameters.properties : {};
  const required = new Set(Array.isArray(parameters?.required) ? parameters.required : []);
  const parts = Object.keys(props).map((key) => {
    const spec = props[key] || {};
    const type = Array.isArray(spec.enum)
      ? spec.enum.map((value) => JSON.stringify(value)).join(" | ")
      : String(spec.type || "값");
    return `"${key}"${required.has(key) ? "" : "?"}: ${type}`;
  });
  if (!parts.length) return "{}";
  const line = `{ ${parts.join(", ")} }`;
  return line.length > ARGUMENT_LINE_CHARS ? `${line.slice(0, ARGUMENT_LINE_CHARS)}…` : line;
};

const listToolsText = (tools) => {
  const rows = (Array.isArray(tools) ? tools : []).filter((tool) => tool?.name);
  if (!rows.length) return "지금은 쓸 수 있는 도구가 없습니다.";
  const lines = rows.map(
    (tool) =>
      `- \`${tool.name}\` ${firstSentence(tool.description)}\n  인자: \`${argumentLine(tool.parameters)}\``
  );
  return [
    `지금 이 계정에서 쓸 수 있는 도구 ${rows.length}개입니다. \`${TOOL_COMMAND_EXAMPLE}\` 처럼 적으면 그 도구를 바로 부릅니다. 이름 뒤에 \`?\`가 붙은 인자는 생략할 수 있습니다.`,
    "",
    ...lines,
  ].join("\n");
};

const parseResultBody = (body) => {
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

const DIRECT_MESSAGE_RE =
  /^\s*(\S[^:：]{0,39}?)\s*(?:에게|한테|께)\s*(?:메시지|메세지|쪽지)[^:：]{0,20}?(?:보내|전해|남겨)[^:：]{0,20}[:：]\s*([\s\S]+)$/;
const DIRECT_MESSAGE_PENDING =
  "아직 보내지 않았습니다. 아래 카드에서 받는 사람과 글을 확인하고 눌러 주세요.";

/** 도구가 카드를 만들지 못했으면 그 이유를, 만들었으면 카드 안내를 답한다. */
const directMessageFinalText = (messages) => {
  const result = parseResultBody(latestToolResultBody(messages));
  if (result?.error) return String(result.summary || "메시지를 보낼 수 없습니다.");
  return DIRECT_MESSAGE_PENDING;
};

/**
 * 로컬 데모 전용: `박교사에게 메시지 보내 줘: 내일 회의 자료 부탁드립니다`.
 * 받는 사람과 글은 사용자가 적은 그대로 넘긴다. 보내기 전 확인 카드는 도구가 만든다.
 * @returns {object|null} 이 문장이 아니면 null.
 */
export const scriptedDirectMessageTurn = ({
  native,
  tools,
  userText,
  messages,
  sawResult,
  toolChoice,
} = {}) => {
  const asked = DIRECT_MESSAGE_RE.exec(String(userText || ""));
  if (!asked) return null;
  if (!namesOf(tools).has("send_direct_message")) {
    return finalTurn(
      native,
      "1:1 메시지 보내기는 꺼져 있거나 이 계정에서 쓸 수 없습니다. 아카데미 관리자가 「플랜」에서 켤 수 있습니다."
    );
  }
  if (!sawResult && toolChoice !== "none") {
    return callTurn(native, "send_direct_message", { to: asked[1].trim(), message: asked[2].trim() });
  }
  return finalTurn(native, directMessageFinalText(messages));
};

/**
 * 로컬 데모 전용: `도구 목록`, `도구 <이름>`, `도구 <이름> {JSON 인자}`.
 * 실제 모델 없이 도구 하나를 부르고, 돌아온 결과를 그대로 보여 준다.
 * 꺼진 도구나 이 계정에 없는 도구는 부르지 않는다(모델이 받는 목록에 있는 것만).
 * @returns {object|null} 이 명령이 아니면 null.
 */
export const scriptedToolCommandTurn = ({ native, tools, userText, messages, toolChoice } = {}) => {
  const command = TOOL_COMMAND_RE.exec(String(userText || ""));
  if (!command) return null;
  const rest = String(command[1] || "").trim();
  if (!rest || rest === "목록") return finalTurn(native, listToolsText(tools));
  const parts = /^([A-Za-z][A-Za-z0-9_]*)\s*([\s\S]*)$/.exec(rest);
  if (!parts) {
    return finalTurn(native, `도구 이름을 영문으로 적어 주세요. 예: \`${TOOL_COMMAND_EXAMPLE}\``);
  }
  const name = parts[1];
  if (!namesOf(tools).has(name)) {
    return finalTurn(
      native,
      `\`${name}\` 도구는 지금 쓸 수 없습니다. 학원 스위치가 꺼져 있거나 이 계정에 없는 도구입니다. \`도구 목록\`으로 쓸 수 있는 도구를 볼 수 있습니다.`
    );
  }
  let args = {};
  if (parts[2].trim()) {
    try {
      args = JSON.parse(parts[2]);
    } catch {
      args = null;
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      return finalTurn(native, `인자는 JSON 객체로 적어 주세요. 예: \`${TOOL_COMMAND_EXAMPLE}\``);
    }
  }
  const body = latestToolResultBody(messages);
  if (!body && toolChoice !== "none") return callTurn(native, name, args);
  if (!body) return finalTurn(native, `\`${name}\` 도구를 부르지 못했습니다.`);
  const result = parseResultBody(body);
  // 읽기 쉽게 줄을 나눠 보여 준다. 잘린 결과처럼 JSON이 아니면 받은 그대로 둔다.
  const pretty = result ? JSON.stringify(result, null, 2) : body;
  const clipped = pretty.length > RESULT_ECHO_CHARS ? `${pretty.slice(0, RESULT_ECHO_CHARS)}\n…` : pretty;
  // 결과 속 물결표 줄이 코드 블록을 닫지 못하게 한다.
  const shown = clipped.replace(/~{3,}/g, "~~");
  const failed = result?.error;
  const tool = (Array.isArray(tools) ? tools : []).find((row) => row?.name === name);
  const lines = [
    failed
      ? `\`${name}\` 도구가 일을 하지 않고 이유를 돌려주었습니다.`
      : `\`${name}\` 도구가 돌려준 내용입니다.`,
    "",
    "~~~json",
    shown,
    "~~~",
  ];
  if (failed === "INVALID_INPUT") lines.push("", `인자 형식: \`${argumentLine(tool?.parameters)}\``);
  return finalTurn(native, lines.join("\n"));
};
