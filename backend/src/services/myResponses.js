/**
 * 작성 화면의 「불러오기」가 고를 내 활동 응답 목록(#2386).
 * 같은 양식에 여러 번 내면 양식 제목만으로는 구별이 안 되므로, 응답마다 제목(「제목」 칸 등)을 붙이고
 * 제목과 본문에서 검색한다. 범위와 권한은 자료 목록과 같은 판정(services/materialScope.js)을 쓴다.
 */
import { AltForm, AltSheetRow } from "../models/index.js";
import { FIELD_INVALID } from "../messages/index.js";
import { isFormMember } from "./altForms.js";
import { pageLimit } from "./materialPage.js";
import { resolveMaterialScope } from "./materialScope.js";
import { matchesWords, queryWords, responseSearchText, responseTitle } from "./responseDigest.js";

const MAX_QUERY_LENGTH = 100;
/** 한 번에 읽는 응답 수. 본문(data)을 함께 읽으므로 작게 끊는다. */
const BATCH = 50;
/** 검색할 때 한 쪽을 채우려고 훑는 응답 수의 상한. 넘으면 찾은 만큼만 돌려주고 다음 쪽에서 이어 훑는다. */
const MAX_SCANNED = 500;

const fail = (status, message) => ({ error: { status, message } });
const idText = (value) => String(value?._id ?? value ?? "");

const parseBefore = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/** 읽은 응답들의 양식(칸 포함). 지웠거나 초안인 양식은 없다. */
const formsOf = async (academyId, rows, known) => {
  const missing = [...new Set(rows.map((row) => idText(row.form)))].filter((id) => !known.has(id));
  if (!missing.length) return;
  const forms = await AltForm(academyId)
    .find({ _id: { $in: missing }, isActive: true, isDraft: { $ne: true } })
    .lean();
  missing.forEach((id) => known.set(id, null));
  forms.forEach((form) => known.set(idText(form), form));
};

/**
 * 내 활동 응답 한 쪽(최근 것부터). 내가 구성원이 아닌 양식·지운 양식의 응답은 뺀다.
 * 내 응답은 같은 시각에 둘이 생기지 않으므로 쪽 경계는 만든 시각 하나로 잡는다.
 * @param {{ academyId: string, user: Object, features: { board: boolean, chat: boolean }, query: { scope?: string, board?: string, school?: string, season?: string, q?: string, before?: string, limit?: string } }} args
 * @returns {Promise<{ items?: Object[], nextBefore?: string|null, error?: { status: number, message: string } }>}
 */
export const listMyResponses = async ({ academyId, user, features, query }) => {
  const before = parseBefore(query.before);
  if (before === undefined) return fail(400, FIELD_INVALID("before"));
  if (query.scope === "room") return fail(400, FIELD_INVALID("scope"));
  const scope = await resolveMaterialScope({
    academyId,
    user,
    features,
    scope: query.scope,
    boardId: query.board,
    schoolId: query.school,
    seasonId: query.season,
  });
  if (scope.error) return scope;
  if (!scope.boards.length) return { items: [], nextBefore: null };

  const limit = pageLimit(query.limit);
  const words = queryWords(String(query.q || "").slice(0, MAX_QUERY_LENGTH));
  const byBoard = new Map(scope.boards.map((entry) => [idText(entry.board), entry]));
  const forms = new Map();
  const items = [];
  let cursor = before;
  let scanned = 0;
  let more = false;

  while (items.length < limit && scanned < MAX_SCANNED) {
    const rows = await AltSheetRow(academyId)
      .find({
        board: { $in: scope.boards.map(({ board }) => board._id) },
        _respondent: user._id,
        isDraft: { $ne: true },
        isActive: { $ne: false },
        ...(cursor ? { createdAt: { $lt: cursor } } : {}),
      })
      .select("form board createdAt data")
      .sort({ createdAt: -1 })
      .limit(BATCH)
      .lean();
    if (!rows.length) break;
    await formsOf(academyId, rows, forms);

    for (const [index, row] of rows.entries()) {
      cursor = row.createdAt;
      scanned += 1;
      const form = forms.get(idText(row.form));
      const { board, access } = byBoard.get(idText(row.board));
      if (!form || !isFormMember(form, board, user, access)) continue;
      const title = responseTitle(row.data, form.fields);
      if (words.length && !matchesWords(responseSearchText(row.data, form.fields, [form.title, title]), words)) continue;
      items.push({
        id: idText(row),
        formId: idText(form),
        formTitle: form.title,
        title,
        date: row.createdAt,
        boardId: idText(board),
        boardName: board.name,
      });
      if (items.length >= limit) {
        // 쪽이 찼다. 이 묶음에 남은 것이 있거나 묶음이 꽉 차 있었으면 뒤에 더 있을 수 있다.
        more = index < rows.length - 1 || rows.length === BATCH;
        break;
      }
    }
    if (items.length >= limit) break;
    if (rows.length < BATCH) break;
    more = scanned >= MAX_SCANNED;
  }
  return { items, nextBefore: more && cursor ? new Date(cursor).toISOString() : null };
};
