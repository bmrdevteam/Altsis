/**
 * 학기 강의실·교과목 목록 고치기(#1159 P1 10): 더하기·지우기·이름 바꾸기를 한 곳에서 정한다.
 *
 * 학교 관리 > 학기 > 「강의실」·「교과목」 탭은 목록 전체를 한 번에 저장한다(controllers/seasons.js updateClassrooms·updateSubjects).
 * 여기서도 지금 목록에 요청한 것만 바꾼 새 목록을 만들고, 저장은 manage_season이 같은 컨트롤러로 한다.
 * 화면처럼 이미 개설된 수업의 강의실·교과목 칸은 바꾸지 않는다. 대신 지우거나 이름을 바꿀 강의실·교과목을 쓰는 수업을 세어
 * 카드에 적는다(그 수업은 예전 이름이 남는다는 사실). 수업의 강의실은 manage_course로 바꾼다.
 */

import { quoteWith } from "../../core/particle.js";
import { listParam, sayParts } from "../../core/say.js";

// 둘 다 받침으로 끝나 조사가 정해져 있다.
const WORDS = {
  classroom: { name: "강의실", ul: "강의실을", i: "강의실이" },
  subject: { name: "교과목", ul: "교과목을", i: "교과목이" },
};
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const idText = (value) => String(value?._id ?? value ?? "");
const SHOW = 8;

export const listText = (items, max = SHOW) => (items.length > max ? `${items.slice(0, max).join(", ")} 외 ${items.length - max}개` : items.join(", "));

/**
 * 수업에 넣을 강의실이 학기 강의실 목록에 있는가(#1476). 수업 수정 화면은 목록에서만 고르는데 Alter는 없는 이름
 * (「9-9 교실」)으로 카드를 냈다. 띄어쓰기만 다르면 목록의 이름으로 바꾸고, 없으면 목록을 보여 주며 거절한다.
 * 빈 이름은 강의실 없음, 목록이 비어 있는 학기는 화면과 같이 막지 않는다.
 */
export const roomOnList = (rooms, said) => {
  const name = String(said || "").trim();
  const list = (rooms || []).map((one) => String(one || "").trim()).filter(Boolean);
  if (!name || !list.length) return { name };
  const hit = list.find((one) => squash(one) === squash(name));
  if (hit) return { name: hit };
  return {
    error: `이번 학기 강의실 목록에 ${quoteWith(name, "이/가")} 없습니다. 목록: ${listText(list, 12)}. 목록에서 고르거나, 새 강의실이면 학교 관리 > 학기 > 「강의실」 탭(manage_season)에서 먼저 더해야 합니다. 카드를 만들지 말고 사용자에게 알리세요.`,
  };
};

/** 이미 있는 것과 이번 말 안의 겹침을 빼고 새로 더할 것만. */
export const newOnly = (existing, wanted, keyOf = squash) => {
  const seen = new Set(existing.map(keyOf));
  const out = [];
  for (const item of wanted) {
    const key = keyOf(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
};

/** 「교과 / 과목」 한 줄을 학기 교과목 열 수에 맞게 나눈다. 열이 안 정해졌으면 오류. */
export const subjectRows = (season, lines) => {
  const labels = (Array.isArray(season.subjects?.label) ? season.subjects.label : []).filter((one) => String(one || "").trim());
  if (!labels.length) {
    return { error: "이 학기에는 교과목 열(예: 교과 / 과목)이 아직 정해지지 않았습니다. 학교 관리 「학기」 탭의 교과목에서 열을 먼저 정해야 합니다. 열은 학교마다 달라 Alter가 정하지 않습니다." };
  }
  const rows = [];
  for (const line of lines) {
    const parts = String(line).split(/\s*[/>|]\s*/).map((part) => part.trim()).filter(Boolean);
    if (parts.length !== labels.length) {
      const shape = labels.join(" / ");
      return { error: `「${line}」의 칸 수가 학기 교과목 열(${shape})과 맞지 않습니다. 「${shape}」 모양으로 나눠 다시 부르세요.` };
    }
    rows.push(parts);
  }
  return { rows, labels };
};

const rowText = (row) => (Array.isArray(row) ? row.join(" / ") : String(row || ""));
const rowKey = (row) => squash(Array.isArray(row) ? row.join("/") : row);

/** 학기에 개설된 수업의 강의실·교과목(세는 데만 씀). */
export const loadSeasonCourseUse = async (ctx, seasonId) => {
  if (ctx.deps?.loadSeasonCourseUse) return ctx.deps.loadSeasonCourseUse(seasonId);
  const { Syllabus } = await import("../../../models/index.js");
  return Syllabus(ctx.academyId).find({ season: seasonId }).select("classTitle classroom subject").limit(3000).lean();
};

/**
 * 말한 이름을 목록 줄로. 교과목은 「교과 / 과목」 전체나 마지막 칸(과목 이름)만으로도 찾는다.
 * @returns {{ index?: number, error?: string }}
 */
const findRow = (rows, said, kind) => {
  const { name: what, i: whatI } = WORDS[kind];
  const key = squash(String(said).split(/\s*[/>|]\s*/).join("/"));
  const exact = rows.map((row, index) => ({ row, index })).filter(({ row }) => rowKey(row) === key);
  const byLast = exact.length ? exact : rows.map((row, index) => ({ row, index })).filter(({ row }) => Array.isArray(row) && squash(row[row.length - 1]) === key);
  if (byLast.length === 1) return { index: byLast[0].index };
  if (byLast.length > 1) return { error: `「${said}」에 맞는 ${whatI} 여럿입니다: ${listText(byLast.map(({ row }) => rowText(row)))}. 전체 이름(「교과 / 과목」)으로 다시 부르세요.` };
  const near = rows.filter((row) => rowKey(row).includes(key) || key.includes(rowKey(row))).map(rowText);
  return { error: `이 학기 ${what} 목록에 ${quoteWith(said, "이/가")} 없습니다.${near.length ? ` 비슷한 것: ${listText(near)}.` : ""}` };
};

/**
 * 새 수업의 교과목(#1159 P1-11): 학기 교과목 목록의 한 줄. 「교과 / 과목」 전체나 과목 이름만으로 찾고, 없으면 지어내지 않는다.
 * @returns {{ row?: string[], error?: string }}
 */
export const subjectOnList = (season, said) => {
  const rows = Array.isArray(season?.subjects?.data) ? season.subjects.data : [];
  if (!rows.length) return { error: "이 학기에는 교과목 목록이 비어 있어 수업을 개설할 수 없습니다. 학교 관리 > 학기 > 「교과목」 탭(manage_season)에서 교과목을 먼저 더해야 합니다." };
  const found = findRow(rows, said, "subject");
  return found.error ? { error: found.error } : { row: rows[found.index] };
};

const usedBy = (courses, kind, row) =>
  courses.filter((course) =>
    kind === "classroom" ? squash(course.classroom) === rowKey(row) : rowKey(Array.isArray(course.subject) ? course.subject : [course.subject]) === rowKey(row)
  );

// 다른 언어 화면용 조각(글은 그대로): 목록 값은 「가, 나 +2」 꼴, 쓰는 수업 주석.
const listOf = (items, max = SHOW) => listParam(items.slice(0, max), items.length);
const usePiece = (courses, kind) => courses.length && [`say.note.seasonListUsed.${kind}`, { n: courses.length, list: listOf(courses.map((course) => String(course.classTitle || "")).filter(Boolean), 5) }];
const useNote = (courses, kind) => {
  if (!courses.length) return "";
  const { name: what, ul } = WORDS[kind];
  return ` 이 ${ul} 쓰는 수업 ${courses.length}개: ${listText(courses.map((course) => `「${course.classTitle || "제목 없음"}」`), 5)}. 그 수업에 적힌 ${what} 이름은 예전 그대로 남습니다(화면에서 바꿀 때와 같음).`;
};

/**
 * manage_season의 강의실·교과목 동작. 바꿀 것이 없으면 same.
 * @returns {Promise<{ season?, body?, summary?, did?, same?, error? }>}
 */
export const planSeasonList = async (ctx, data, season, label) => {
  const kind = data.action.endsWith("_classrooms") ? "classroom" : "subject";
  const { name: what, ul, i: whatI } = WORDS[kind];
  const verb = data.action.split("_")[0];
  const rows = kind === "classroom" ? (season.classrooms || []).filter(Boolean) : Array.isArray(season.subjects?.data) ? season.subjects.data : [];
  const bodyOf = (next) => (kind === "classroom" ? { classrooms: next } : { label: season.subjects?.label || [], data: next });

  if (verb === "add") {
    const said = kind === "classroom" ? data.classrooms || [] : data.subjects || [];
    if (!said.length) return { error: `더할 ${ul} ${kind === "classroom" ? "classrooms" : "subjects"}에 넣어 다시 부르세요.` };
    let wanted = said;
    let labels = season.subjects?.label || [];
    if (kind === "subject") {
      const shaped = subjectRows(season, said);
      if (shaped.error) return { error: shaped.error };
      wanted = shaped.rows;
      labels = shaped.labels;
    }
    const adding = newOnly(rows, wanted, rowKey);
    if (!adding.length) return { same: true, summary: `${label}에 그 ${whatI} 모두 이미 있습니다. 카드를 만들지 않았습니다.` };
    const skipped = said.length - adding.length;
    const tail = `${skipped ? ` 이미 있는 ${skipped}개는 건너뜁니다.` : ""} 있던 ${what} ${rows.length}개는 그대로입니다.`;
    return {
      season,
      body: kind === "classroom" ? { classrooms: [...rows, ...adding] } : { label: labels, data: [...rows, ...adding] },
      summary: sayParts(`${label} ${what}에 ${adding.length}개(${listText(adding.map(rowText))})를 더합니다.${tail}`, [[`say.summary.seasonListAdd.${kind}`, { season: label, n: adding.length, list: listOf(adding.map(rowText)) }], skipped && ["say.note.alreadyThereSkipped", { n: skipped }], [`say.note.seasonListKept.${kind}`, { n: rows.length }]]),
      did: sayParts(`${label} ${what}에 ${adding.length}개(${listText(adding.map(rowText))})를 더했습니다.`, [[`say.done.seasonListAdded.${kind}`, { season: label, n: adding.length, list: listOf(adding.map(rowText)) }]]),
    };
  }

  const courses = await loadSeasonCourseUse(ctx, idText(season));
  if (verb === "remove") {
    const said = kind === "classroom" ? data.classrooms || [] : data.subjects || [];
    if (!said.length) return { error: `지울 ${ul} ${kind === "classroom" ? "classrooms" : "subjects"}에 넣어 다시 부르세요.` };
    const drop = new Set();
    for (const one of said) {
      const found = findRow(rows, one, kind);
      if (found.error) return { error: found.error };
      drop.add(found.index);
    }
    const removed = rows.filter((_, index) => drop.has(index));
    const using = removed.flatMap((row) => usedBy(courses, kind, row));
    return {
      season,
      body: bodyOf(rows.filter((_, index) => !drop.has(index))),
      summary: sayParts(`${label} ${what}에서 ${removed.length}개(${listText(removed.map(rowText))})를 지웁니다. 남는 ${what} ${rows.length - removed.length}개.${useNote(using, kind)}`, [[`say.summary.seasonListRemove.${kind}`, { season: label, n: removed.length, list: listOf(removed.map(rowText)), left: rows.length - removed.length }], usePiece(using, kind)]),
      did: sayParts(`${label} ${what}에서 ${removed.length}개(${listText(removed.map(rowText))})를 지웠습니다.${useNote(using, kind)}`, [[`say.done.seasonListRemoved.${kind}`, { season: label, n: removed.length, list: listOf(removed.map(rowText)) }], usePiece(using, kind)]),
    };
  }

  const renames = data.renames || [];
  if (!renames.length) return { error: `이름을 바꿀 ${ul} renames에 [{ from: 지금 이름, to: 새 이름 }]으로 넣어 다시 부르세요.` };
  const next = [...rows];
  const lines = [];
  const using = [];
  for (const { from, to } of renames) {
    const found = findRow(next, from, kind);
    if (found.error) return { error: found.error };
    let value = String(to).trim();
    if (kind === "subject") {
      const shaped = subjectRows(season, [to]);
      if (shaped.error) return { error: shaped.error };
      value = shaped.rows[0];
    }
    if (rowKey(value) === rowKey(next[found.index])) continue;
    const clash = next.findIndex((row, index) => index !== found.index && rowKey(row) === rowKey(value));
    if (clash >= 0) return { error: `「${rowText(value)}」 ${whatI} 이미 있습니다. 둘을 합치려면 하나를 지워 달라고 하세요.` };
    lines.push(`${rowText(next[found.index])} → ${rowText(value)}`);
    using.push(...usedBy(courses, kind, next[found.index]));
    next[found.index] = value;
  }
  if (!lines.length) return { same: true, summary: `${label} ${what} 이름이 이미 그렇습니다. 카드를 만들지 않았습니다.` };
  return {
    season,
    body: bodyOf(next),
    summary: sayParts(`${label} ${what} 이름을 바꿉니다: ${lines.join(", ")}.${useNote(using, kind)}`, [[`say.summary.seasonListRename.${kind}`, { season: label, list: lines.join(", ") }], usePiece(using, kind)]),
    did: sayParts(`${label} ${what} 이름을 바꿨습니다: ${lines.join(", ")}.${useNote(using, kind)}`, [[`say.done.seasonListRenamed.${kind}`, { season: label, list: lines.join(", ") }], usePiece(using, kind)]),
  };
};
