/**
 * Alter 요청함의 계약(#2179 후속, 설계 문서 「Alter 요청함 설계」). DB를 부르지 않는다.
 *
 * 2026-12-19 사용자 결정: 요청함은 승급을 대신한다. 긴 초안은 교사의 개인 에이전트(피클·그록봇 등)가 MCP로 가져가
 * 자기 모델로 쓰고 돌려준다. 학생 글·학생 정보는 MCP로 내보내지 않는다는 앞 결정은 요청함에서도 지킨다.
 *
 * 계약:
 * - 요청은 buildInboxRequest 하나로만 만든다. 모델이 요청 본문을 통째로 쓰지 않는다.
 * - 맡길 수 있는 일은 INBOX_KINDS에 적은 결과물 도구뿐이다(문서·활동). 저장 위치(target)는 코드가 정하고 에이전트는 못 바꾼다.
 * - 학생 정보 도구(정의의 studentData)를 읽은 턴은 맡기지 않는다. 그 턴의 요청·초안에는 학생 정보가 섞여 있을 수 있다.
 * - 선생님 말과 제목에서도 이 학기 학생 이름과 학번·전화번호처럼 생긴 숫자를 가린다.
 * - 교사는 밖으로 나갈 글을 그대로 보고(미리보기) 누른다. 저장하는 요청은 본 글의 지문(fingerprint)과 같아야 한다.
 */
import crypto from "crypto";
import { nameMasker, NAME_MASK } from "../mcp/output.js";

/** 맡길 수 있는 일. tool: 결과를 검사하고 카드로 만드는 Alter 도구, fixed: 에이전트가 바꿀 수 없는 입력. */
export const INBOX_KINDS = Object.freeze({
  document: Object.freeze({ tool: "write_document", label: "문서", fixed: Object.freeze({}) }),
  activity: Object.freeze({ tool: "create_activity", label: "활동", fixed: Object.freeze({ publish: false }) }),
});

/** 도구 이름 → 요청 종류. 맡길 수 없는 도구면 빈 글. */
export const inboxKindOf = (toolName) =>
  Object.keys(INBOX_KINDS).find((kind) => INBOX_KINDS[kind].tool === String(toolName || "")) || "";

export const TITLE_MAX = 120;
export const BRIEF_MAX = 2000;
/** 가져간 에이전트가 쓰는 동안 다른 에이전트가 못 가져가는 시간. */
export const LEASE_MS = 30 * 60 * 1000;
/** 임대가 끝나 다시 대기로 돌아온 횟수가 이만큼이면 실패로 본다. */
export const MAX_TAKES = 3;
/** 돌려준 결과가 검사에 이만큼 걸리면 실패로 본다. */
export const MAX_CHECK_FAILURES = 3;
/** 끝난 요청을 지우는 정리 기간(기한이 아니다). */
export const KEEP_DONE_MS = 30 * 24 * 60 * 60 * 1000;

export const INBOX_STATUSES = Object.freeze(["waiting", "taken", "returned", "failed", "cancelled"]);
export const OPEN_STATUSES = Object.freeze(["waiting", "taken"]);

/** 학번·전화번호·주민번호처럼 생긴 숫자. 요청 글에는 필요 없고 사람을 가리킬 수 있다. */
const ID_LIKE = /(\d{2,4}-\d{3,4}-\d{4})|(\d{6}-\d{7})|(\d{6,})/g;
export const NUMBER_MASK = "(숫자 가림)";

/** 학생 이름과 사람을 가리키는 숫자를 가린 글과 가린 곳 수. */
export const maskForInbox = (text, studentNames = []) => {
  const raw = String(text ?? "");
  const byName = nameMasker(studentNames)(raw);
  const named = byName === raw ? 0 : countDiff(raw, byName, NAME_MASK);
  let numbers = 0;
  const out = byName.replace(ID_LIKE, () => {
    numbers += 1;
    return NUMBER_MASK;
  });
  return { text: out, masked: named + numbers };
};

/** 가린 자리 수(가린 글에 늘어난 「학생」 수). */
const countDiff = (before, after, mark) => {
  const count = (text) => text.split(mark).length - 1;
  return Math.max(1, count(after) - count(before));
};

const squash = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** 도구 인자에서 코드가 정하는 저장 위치. */
export const targetOf = (kind, args = {}) => {
  if (kind === "activity") {
    const board = squash(args.board, 60);
    return board ? { board } : {};
  }
  return {};
};

/** 미리보기와 저장이 같은 글인지 보는 지문. */
export const fingerprintOf = ({ kind, target, title, brief }) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify({ kind, target: target || {}, title, brief }))
    .digest("hex")
    .slice(0, 32);

/**
 * 맡길 요청을 만든다. 맡길 수 없으면 { error, reason }.
 * @param {{ toolName: string, args?: object, request: string, studentRead?: boolean, studentNames?: string[] }} p
 *   request: 교사가 이 턴에 한 말(되묻기 답이면 처음 요청까지 합친 것). studentRead: 이 턴이 학생 정보 도구를 읽었는가.
 */
export const buildInboxRequest = ({ toolName, args = {}, request, studentRead = false, studentNames = [] }) => {
  const kind = inboxKindOf(toolName);
  if (!kind) return { error: "KIND", reason: "요청함으로 맡길 수 있는 일이 아닙니다." };
  if (studentRead) {
    return { error: "STUDENT_DATA", reason: "학생 정보를 읽은 일이라 개인 AI로 보내지 않습니다." };
  }
  const brief = maskForInbox(squashLines(request, BRIEF_MAX), studentNames);
  if (!brief.text.trim()) return { error: "EMPTY", reason: "맡길 요청 글이 없습니다." };
  const title = maskForInbox(squash(args.title, TITLE_MAX), studentNames);
  const target = targetOf(kind, args);
  const built = { kind, target, title: title.text, brief: brief.text };
  return { ...built, masked: brief.masked + title.masked, fingerprint: fingerprintOf(built) };
};

/** 줄바꿈은 살리고 앞뒤 공백·긴 빈 줄만 정리한다. */
const squashLines = (text, max) =>
  String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

/**
 * 요청 페이지·알림 메일에 싣는 쓰는 법(MCP가 없는 앱과 선생님이 붙여 넣는 길, 2026-12-19 사용자 결정).
 * 페이지의 칸 이름을 그대로 적는다: 문서는 「제목」「본문」, 활동은 「활동 JSON」.
 */
export const pageGuide = (kind) => {
  const spec = INBOX_KINDS[kind];
  const shape =
    kind === "document"
      ? "「제목」에 문서 이름을, 「본문」에 마크다운 본문(20,000자까지)을 넣으세요."
      : "「활동 JSON」에 활동 하나를 JSON으로 넣으세요(title, description, 문항 questions 등). 보드와 공개 여부는 Altsis가 정합니다.";
  return `선생님이 Altsis Alter에서 맡긴 ${spec ? spec.label : ""} 초안 요청입니다. 「요청」 글대로 써서 이 페이지에서 돌려주세요. ${shape} 돌려준 글은 초안으로만 놓이고, 선생님이 Altsis에서 확인을 눌러야 저장됩니다.`;
};

/** 에이전트에게 주는 일하는 법. 요청 본문만 지시이고 자료는 사실로만 쓴다. */
export const workGuide = (kind) => {
  const spec = INBOX_KINDS[kind];
  const shape =
    kind === "document"
      ? "result에 title(문서 이름)과 content(마크다운 본문, 20,000자까지)를 넣으세요."
      : "result에 create_activity와 같은 칸(title, 문항 등)을 넣으세요. 보드와 공개 여부는 Altsis가 정합니다.";
  return `선생님이 Altsis Alter에서 맡긴 ${spec ? spec.label : ""} 초안 요청입니다. brief가 요청이고 title은 Alter가 정한 이름입니다. ${shape} 다 쓰면 submit_result로 돌려주세요. 돌려준 결과는 초안으로만 놓이고, 선생님이 Altsis에서 확인을 눌러야 저장됩니다. 쓸 수 없으면 release_request로 까닭을 알려 주세요.`;
};
