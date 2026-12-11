/**
 * 화면이 부르는 서버 API(express 컨트롤러)를 Alter 도구가 그대로 부르는 통로.
 *
 * 보드·활동 쓰기는 검사·정규화·연결 작업(시트 만들기, 마감 일정 맞추기, 이벤트 발행)이 컨트롤러에 모여 있다.
 * 도구가 그 일을 따로 다시 쓰면 화면과 규칙이 갈라지고, 화면이 고쳐질 때 Alter만 옛 규칙으로 남는다.
 * 그래서 쓰기 도구는 컨트롤러를 같은 사용자(req.user)로 불러, 권한 판정과 저장을 화면과 똑같이 한다.
 */

import { AlterError } from "../../core/errors.js";
import { logger } from "../../../log/logger.js";

/** 컨트롤러에 넘길 최소 응답 객체. 상태와 본문만 받아 둔다. */
const captureResponse = () => {
  const out = { status: 200, body: undefined };
  const res = {
    status(code) {
      out.status = Number(code) || 200;
      return res;
    },
    send(body) {
      out.body = body;
      return res;
    },
    json(body) {
      out.body = body;
      return res;
    },
    sendStatus(code) {
      out.status = Number(code) || 200;
      return res;
    },
    set() {
      return res;
    },
    setHeader() {
      return res;
    },
    end() {
      return res;
    },
  };
  return { res, out };
};

const STATUS_CODE = { 400: "INVALID_INPUT", 401: "FORBIDDEN", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "INVALID_INPUT" };

/** 컨트롤러가 사용자에게 보내는 문구. 500은 내부 문구일 수 있어 그대로 쓰지 않는다. */
const publicMessage = (status, body, fallback, forbidden) => {
  if (status === 403) return forbidden || "이 일을 할 권한이 없습니다.";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (status >= 500) return fallback;
  // 컨트롤러의 상수 문구(BOARD_NOT_FOUND, TITLE_REQUIRED)는 화면이 번역한다. 사용자에게 그대로 보이지 않게 바꾼다.
  if (!message || /^[A-Z0-9_]+$/.test(message)) {
    if (status === 404) return "대상을 찾지 못했습니다. 지워졌거나 볼 수 없는 것일 수 있습니다.";
    return fallback;
  }
  return message.slice(0, 200);
};

/**
 * @param {(req: object, res: object) => Promise<unknown>} handler 화면 API의 컨트롤러
 * @param {{ user: object, body?: object, params?: object, query?: object, label?: string, forbidden?: string }} request
 *   forbidden: 권한이 없을 때 사용자에게 할 말(누가 할 수 있는지). 컨트롤러의 403 문구는 영어 상수라 쓰지 않는다.
 * @returns {Promise<object>} 성공 응답 본문. 4xx·5xx는 AlterError로 던진다.
 */
export const callController = async (handler, { user, body = {}, params = {}, query = {}, label = "저장", forbidden = "" }) => {
  if (typeof handler !== "function") throw new AlterError("TOOL_ERROR", 500, `${label}하지 못했습니다.`);
  if (!user?._id || !user?.academyId) throw new AlterError("FORBIDDEN", 403, "로그인한 사용자를 찾지 못했습니다.");
  const { res, out } = captureResponse();
  const req = { user, body, params, query, headers: {}, cookies: {}, ip: "", get: () => "" };
  await handler(req, res);
  if (out.status >= 400) {
    if (out.status >= 500) logger.error(`alter controller ${label}: ${out.status} ${out.body?.message || ""}`);
    throw new AlterError(STATUS_CODE[out.status] || "TOOL_ERROR", out.status, publicMessage(out.status, out.body, `${label}하지 못했습니다. 다시 요청해 주세요.`, forbidden));
  }
  return out.body || {};
};
