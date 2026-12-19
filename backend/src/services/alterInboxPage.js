/**
 * 요청 한 건 페이지(2026-12-19 사용자 결정: 피클·그록봇·제미나이 앱에 MCP 연결 기능이 없어 메일 알림 + 요청 페이지로).
 *
 * - 요청마다 추측할 수 없는 주소(altsis_irq_<학원>.<64자리 hex>)를 하나 만든다. 그 주소를 아는 앱(피클이 연 요청함 화면,
 *   그록봇 웹훅, 제미나이가 읽은 알림 메일)이나 선생님이 로그인 없이 요청 글을 읽고 초안을 돌려준다.
 * - 페이지가 보이는 글은 요청함과 같다: 학생 이름·번호를 가린 요청 글과 쓰는 법뿐이다. DB에는 비밀의 해시만으로 찾고,
 *   선생님 화면이 다시 보이게 비밀 원문은 감싸 둔다(utils/secretBox.js).
 * - 돌려준 초안은 MCP와 같은 길(services/alterInbox.js submitInboxResult → services/alterInboxResults.js)로
 *   같은 도구·게이트 검사를 받고, 원래 Alter 대화에 초안·확인 카드로만 놓인다. 저장은 선생님이 누른다.
 * - 요청이 끝났거나(돌아옴·실패·거둠) 학원·본인 요청함이 꺼지면 페이지는 읽기만 되고 받지 않는다.
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";
import { INBOX_KINDS, OPEN_STATUSES, pageGuide } from "../alter/inbox/contract.js";
import { resolveMcpAccess } from "../alter/policy/access.js";
import { AlterInboxRequest, User } from "../models/index.js";
import { knownAcademy } from "./alterAccessTokens.js";
import { inboxOpenFor, submitInboxResult, takeInboxRequest } from "./alterInbox.js";
import { placeInboxResult } from "./alterInboxResults.js";
import { hashPageToken, parsePageToken } from "./alterInboxToken.js";
import { externalToolContext } from "./alterToolContext.js";

/** 페이지로 돌려받을 때 가져감을 적는 토큰 id. MCP 토큰 id(ObjectId)와 겹치지 않는다. */
export const PAGE_CLAIM = "page";
export const PAGE_LIMITS = Object.freeze({ title: 120, content: 20000, json: 40000, from: 40 });

const notFound = () => new AlterError("NOT_FOUND", 404, "요청을 찾을 수 없습니다. 주소를 다시 확인해 주세요.");

const findByToken = async (raw) => {
  const parsed = parsePageToken(raw);
  if (!parsed || !knownAcademy(parsed.academyId)) throw notFound();
  const doc = await AlterInboxRequest(parsed.academyId).findOne({ pageTokenHash: hashPageToken(parsed.token) }).lean();
  if (!doc) throw notFound();
  return { academyId: parsed.academyId, doc };
};

/** 이 요청이 지금 결과를 받는가: 열린 요청이고 학원·본인 요청함이 켜져 있다. */
const accepting = async (academyId, doc, deps) =>
  OPEN_STATUSES.includes(doc.status) && (await (deps.inboxOpenFor || inboxOpenFor)(academyId, { _id: doc.user }));

/**
 * 페이지가 보이는 요청. 학생 이름·번호는 요청을 만들 때 이미 가렸다(contract.buildInboxRequest).
 * @returns {Promise<{ kind, kindLabel, title, brief, target, status, guide, accepting, fields: string[] }>}
 */
export const readRequestPage = async (raw, deps = {}) => {
  const { academyId, doc } = await findByToken(raw);
  return {
    kind: doc.kind,
    kindLabel: INBOX_KINDS[doc.kind]?.label || "",
    title: doc.title || "",
    brief: doc.brief || "",
    target: doc.target || {},
    status: doc.status,
    ...(doc.reason ? { reason: doc.reason } : {}),
    guide: pageGuide(doc.kind),
    accepting: await accepting(academyId, doc, deps),
    fields: doc.kind === "document" ? ["title", "content"] : ["json"],
  };
};

const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** 페이지 칸을 도구 입력 모양으로. 활동은 JSON 한 칸이다. */
export const pagePayload = (kind, body = {}) => {
  if (kind === "document") {
    const title = clip(body.title, PAGE_LIMITS.title);
    const content = typeof body.content === "string" ? body.content.slice(0, PAGE_LIMITS.content) : "";
    if (!content.trim()) return { error: "「본문」이 비어 있습니다." };
    return { payload: { title, content } };
  }
  const raw = typeof body.json === "string" ? body.json.trim().slice(0, PAGE_LIMITS.json) : "";
  if (!raw) return { error: "「활동 JSON」이 비어 있습니다." };
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return { error: "「활동 JSON」은 { }로 감싼 객체여야 합니다." };
    return { payload: value };
  } catch {
    return { error: "「활동 JSON」을 JSON으로 읽지 못했습니다." };
  }
};

/**
 * 페이지에서 돌려준 초안을 받는다. 검사에 걸리면 { error, triesLeft }를, 받았으면 { summary }를 돌려준다.
 * @param {string} raw 페이지 주소의 비밀
 * @param {{ title?: string, content?: string, json?: string, from?: string, idempotencyKey?: string }} body
 */
export const submitRequestPage = async (raw, body = {}, deps = {}) => {
  const { academyId, doc } = await findByToken(raw);
  const key = clip(body.idempotencyKey, 120);
  // 같은 제출을 두 번 누른 것이면 처음 결과를 그대로 준다.
  if (doc.status === "returned" && key && doc.result?.idempotencyKey === key) return { duplicate: true, summary: doc.result.summary };
  if (!(await accepting(academyId, doc, deps))) {
    throw new AlterError("CONFLICT", 409, "이 요청은 지금 결과를 받지 않습니다(끝났거나 요청함이 꺼져 있습니다).");
  }
  const shaped = pagePayload(doc.kind, body);
  if (shaped.error) return { error: shaped.error, triesLeft: null };
  const user = await (deps.findUser || ((id) => User(academyId).findById(id)))(doc.user);
  if (!user) throw notFound();
  user.academyId = academyId;
  const access = await (deps.resolveAccess || resolveMcpAccess)(academyId, user, doc.season);
  const ctx = externalToolContext({ academyId, user, access, seasonId: doc.season });
  const clientName = clip(body.from, PAGE_LIMITS.from) || "요청 페이지";
  const take = deps.takeInboxRequest || takeInboxRequest;
  const submit = deps.submitInboxResult || submitInboxResult;
  const place = deps.placeInboxResult || placeInboxResult;
  await take(academyId, user, { requestId: doc.requestId, seasonId: doc.season, tokenId: PAGE_CLAIM, clientName });
  return submit(
    academyId,
    user,
    {
      requestId: doc.requestId,
      seasonId: doc.season,
      tokenId: PAGE_CLAIM,
      clientName,
      idempotencyKey: key || crypto.randomBytes(8).toString("hex"),
      payload: shaped.payload,
    },
    (request, payload) => place({ request, payload, ctx, clientName })
  );
};
