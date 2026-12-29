/**
 * 양식·응답 API가 양식과 그 보드를 찾을 때 쓰는 로더. 꺼진 보드(isActive false)는 없는 보드와 같게 본다.
 * 앱 목록·보드 할 일·Alter 도구는 꺼진 보드를 빼는데, 양식·응답 API는 보드를 찾기만 하고 isActive를 보지 않아
 * 꺼진 보드에 남은 양식에도 응답을 저장·제출할 수 있었다(계약 시험 「지운 보드 설문」). 컨트롤러가 보드를
 * 따로 찾지 않고 이 로더를 쓰게 해 판정을 한 곳에 둔다(tests/services/liveFormBoard.test.js가 지킨다).
 */
import { AltForm, Board } from "../models/index.js";
import { __NOT_FOUND } from "../messages/index.js";

/** 지우지 않은 문서인지. isActive가 false로 적힌 것만 꺼진 것으로 본다. */
export const isLiveDoc = (doc) => Boolean(doc) && doc.isActive !== false;

/** 살아 있는 보드 하나. 없거나 꺼졌으면 null. */
export const findLiveBoard = async (academyId, boardId) => {
  if (!boardId) return null;
  const board = await Board(academyId).findById(boardId?._id ?? boardId);
  return isLiveDoc(board) ? board : null;
};

/**
 * 살아 있는 양식과 그 보드. 양식이나 보드가 없거나 꺼졌으면 { error: { status: 404, message } }.
 * @returns {Promise<{ form?, board?, error?: { status: number, message: string } }>}
 */
export const loadLiveFormBoard = async (academyId, formId, { lean = false } = {}) => {
  const query = AltForm(academyId).findById(formId);
  const form = await (lean ? query.lean() : query);
  if (!form || !form.isActive) return { error: { status: 404, message: __NOT_FOUND("form") } };
  const board = await findLiveBoard(academyId, form.board);
  if (!board) return { error: { status: 404, message: __NOT_FOUND("board") } };
  return { form, board };
};
