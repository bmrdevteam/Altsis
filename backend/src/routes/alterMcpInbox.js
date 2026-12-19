/**
 * MCP 요청 한 건에 쓰는 요청함 어댑터(alter/mcp/inboxTools.js가 부른다).
 *
 * 토큰 주인·지금 학기·토큰 id·앱 이름을 묶어 서비스(services/alterInbox.js)를 부른다. 요청함은 학원 스위치와
 * 본인 설정이 모두 켜졌을 때만 열리고, 학생 등록으로는 열지 않는다. 열렸는지는 요청 한 건에 한 번만 읽는다.
 * 결과 놓기는 services/alterInboxResults.js가 채팅과 같은 도구·게이트로 검사하고 원래 대화에 카드를 둔다.
 */
import {
  inboxOpenFor,
  listInbox,
  releaseInboxRequest,
  submitInboxResult,
  takeInboxRequest,
} from "../services/alterInbox.js";
import { placeInboxResult } from "../services/alterInboxResults.js";

/**
 * @param {{ auth: object, access: object, loadContext: () => Promise<object> }} p
 * @param {object} [deps] 시험용 바꿔 끼우기
 */
export const buildMcpInbox = ({ auth, access, loadContext }, deps = {}) => {
  const svc = {
    open: deps.inboxOpenFor || inboxOpenFor,
    list: deps.listInbox || listInbox,
    take: deps.takeInboxRequest || takeInboxRequest,
    submit: deps.submitInboxResult || submitInboxResult,
    release: deps.releaseInboxRequest || releaseInboxRequest,
    place: deps.placeInboxResult || placeInboxResult,
  };
  const { academyId, user, tokenId } = auth;
  const clientName = String(auth.clientName || "").trim() || "AI 앱";
  const seasonId = String(access?.season?._id || auth.seasonId || "");
  const student = access?.registration?.role === "student";
  let opened = null;
  return {
    open: () => {
      if (!opened) opened = svc.open(academyId, user, { student });
      return opened;
    },
    list: () => svc.list(academyId, user, { seasonId }),
    take: ({ requestId }) => svc.take(academyId, user, { requestId, seasonId, tokenId: String(tokenId || ""), clientName }),
    submit: ({ requestId, idempotencyKey, payload }) =>
      svc.submit(
        academyId,
        user,
        { requestId, seasonId, tokenId: String(tokenId || ""), clientName, idempotencyKey, payload },
        async (request, body) => svc.place({ request, payload: body, ctx: await loadContext(), clientName })
      ),
    release: ({ requestId, reason }) =>
      svc.release(academyId, user, { requestId, seasonId, tokenId: String(tokenId || ""), reason }),
  };
};
