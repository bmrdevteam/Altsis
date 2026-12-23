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

/**
 * 컨트롤러가 까닭으로 보내는 상수 문구 중 사람에게 그대로 말할 것(화면 frontend/src/hooks/_message.ts와 같은 뜻).
 * 상수를 모두 "저장하지 못했습니다"로 바꾸면, 정원이 찼는지·이미 수강 중인지 같은 까닭을 Alter가 말하지 못했다(#781 #782).
 */
const SERVER_MESSAGES = new Map([
  ["ENROLLMENT_IN_USE", "이미 이 수업을 듣고 있습니다."],
  ["STUDENTS_FULL", "수강정원이 다 찼습니다."],
  ["CREDIT_LIMIT_EXCEEDED", "최대 신청 학점을 넘습니다."],
  ["TIME_DUPLICATED", "이미 듣는 다른 수업과 시간이 겹칩니다."],
  ["SYLLABUS_NOT_CONFIRMED", "아직 승인되지 않은 수업입니다."],
  ["SEASON_NOT_ACTIVATED", "이 학기는 닫혀 있어 수강신청할 수 없습니다."],
  ["REGISTRATION_SEASON_MISMATCH", "이 수업과 같은 학기·학교에 등록된 학생이 아닙니다."],
  ["CLASSROOM_IN_USE", "그 시간에 그 강의실을 다른 수업이 쓰고 있습니다."],
  ["SYLLABUS_COUNT_EXCEEDS_LIMIT", "지금 수강생 수보다 작은 정원으로는 바꿀 수 없습니다."],
  ["SYLLABUS_ENROLLED_ALREADY", "수강생이 있어 개설자는 고칠 수 없고, 시간은 멘토도 바꿀 수 없습니다."],
  ["SYLLABUS_CONFIRMED_ALREADY", "승인이 끝난 수업이라 개설자는 고칠 수 없습니다."],
  ["YEAR_TERM_IN_USE", "같은 학년도에 같은 이름의 학기가 이미 있습니다."],
  ["FORM_LABEL_DUPLICATED", "항목 이름이 겹칩니다. 다른 이름으로 다시 요청해 주세요."],
  ["FORM_LABEL_IN_TRASH", "휴지통에 같은 이름의 기록 항목이 있습니다. 복원하거나 다른 이름을 쓰세요."],
  ["SEASON_FORM_HAS_DATA", "이 학기에 이미 입력된 내용이 있어 그 양식을 바꿀 수 없습니다."],
  ["REGISTRATION_IN_USE", "이미 이 학기에 등록된 사람입니다(또는 이미 등록이 있는 학기라 복사하지 않았습니다)."],
  ["SEASON_SEAT_LIMIT", "활성 학기 등록 인원이 ALT 좌석 한도에 닿았습니다. 소유자에게 한도 상향을 요청해야 합니다."],
  ["ARCHIVE_BULK_LOCK_HELD", "다른 사람이 엑셀로 이 학생 기록 항목을 한꺼번에 입력하는 중이라 잠겨 있습니다. 끝난 뒤 다시 요청해 주세요."],
]);

/** 까닭이 권한·입력과 다른 상수는 코드도 따로 준다(#1149: 잠김을 "권한 없음"·"입력 확인"으로 말하지 않게). */
const SERVER_CODES = new Map([["ARCHIVE_BULK_LOCK_HELD", "LOCKED"]]);

/** 컨트롤러가 사용자에게 보내는 문구. 500은 내부 문구일 수 있어 그대로 쓰지 않는다. */
const publicMessage = (status, body, fallback, forbidden) => {
  const known = typeof body?.message === "string" ? SERVER_MESSAGES.get(body.message.trim()) : "";
  if (known && status < 500) return known;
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
 * @param {{ user: object, body?: object, params?: object, query?: object, label?: string, forbidden?: string, refusals?: Record<string, { code: string, message: string }> }} request
 *   forbidden: 권한이 없을 때 사용자에게 할 말(누가 할 수 있는지). 컨트롤러의 403 문구는 영어 상수라 쓰지 않는다.
 *   refusals: 그 도구에서만 뜻이 정해지는 거절 상수마다 코드와 할 말.
 * @returns {Promise<object>} 성공 응답 본문. 4xx·5xx는 AlterError로 던진다.
 */
export const callController = async (handler, { user, body = {}, params = {}, query = {}, label = "저장", forbidden = "", refusals = {} }) => {
  if (typeof handler !== "function") throw new AlterError("TOOL_ERROR", 500, `${label}하지 못했습니다.`);
  if (!user?._id || !user?.academyId) throw new AlterError("FORBIDDEN", 403, "로그인한 사용자를 찾지 못했습니다.");
  const { res, out } = captureResponse();
  const req = { user, body, params, query, headers: {}, cookies: {}, ip: "", get: () => "" };
  await handler(req, res);
  if (out.status >= 400) {
    if (out.status >= 500) logger.error(`alter controller ${label}: ${out.status} ${out.body?.message || ""}`);
    const refusal = refusals[String(out.body?.message || "").trim()];
    if (refusal) throw new AlterError(refusal.code, out.status, refusal.message);
    const serverCode = typeof out.body?.message === "string" ? SERVER_CODES.get(out.body.message.trim()) : "";
    throw new AlterError(serverCode || STATUS_CODE[out.status] || "TOOL_ERROR", out.status, publicMessage(out.status, out.body, `${label}하지 못했습니다. 다시 요청해 주세요.`, forbidden));
  }
  return out.body || {};
};
