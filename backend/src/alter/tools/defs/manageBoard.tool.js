/**
 * 보드 만들기, 이름·설명·보기 방식 바꾸기, 구성원·글쓴이 넣고 빼기. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 보드는 활동과 글이 담기는 그릇인데, 만들거나 사람을 넣으려면 교사가 보드 화면의 관리 메뉴를 열어야 했다
 * (2026-12-12 네 기둥 평가: 보드 일 8가지 중 Alter가 끝내는 것 0). 저장은 화면과 같은 보드 API
 * (boards.create·update·addMemberUser·removeMemberUser·addWriterUser·removeWriterUser)를 같은 사용자로 불러
 * 권한(학교 보드 만들기 설정, canManageBoard)·학기 등록 확인·초대 알림·채팅방 맞추기가 화면과 같다.
 * 사람은 이번 학기 등록자 중에서 이름이나 아이디로 찾고, 빼기는 그 보드에 있는 사람 중에서 찾는다.
 */

import { createHash } from "crypto";
import { z } from "zod";
import { canManageBoard } from "../../../services/boards.js";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { boardLabel, loadManageableBoards, pickBoard } from "../lib/boardTargets.js";
import { callController } from "../lib/controllerCall.js";
import { loadCourseRoster } from "../lib/courseRoster.js";
import { describeRecipient, findRecipient } from "../lib/directRecipients.js";
import { ambiguousCandidates, candidatePool } from "../lib/candidates.js";

const ACTIONS = ["create", "edit", "duplicate", "addMembers", "removeMembers", "addWriters", "removeWriters"];
const VIEW_LABEL = { table: "표", blog: "글 목록" };
const ADDS = new Set(["addMembers", "addWriters"]);
/** 보드 관리 화면의 알림 스위치(BoardManage.tsx NOTIF_LABELS)와 같은 이름. 입력 키 → 저장 키·이름. */
const NOTIFY = [
  ["newPost", "newPost", "새 게시글 알림"],
  ["invitation", "boardInvitation", "보드 초대 알림"],
  ["approvalRequest", "altFormApprovalRequest", "승인·회람 알림"],
  ["approvalResult", "altFormApprovalResult", "승인 결과 알림"],
  ["deadlineCalendar", "formDeadlineCalendar", "양식 마감 일정 등록"],
];
const notifyShape = Object.fromEntries(NOTIFY.map(([key]) => [key, z.boolean().optional()]));

const input = z
  .object({
    action: z.enum(ACTIONS).describe("create 새 보드, edit 이름·설명·보기·채팅·알림, duplicate 보드 복제(새 학기용, 활동·글을 비공개로 옮겨 담음, bring으로 하나만), addMembers/removeMembers 구성원, addWriters/removeWriters 글쓴이(활동 만들기·관리)"),
    board: z.string().trim().max(80).optional().describe("다룰 보드 이름. create는 비움"),
    name: z.string().trim().min(1).max(60).optional().describe("create의 보드 이름, edit의 새 이름, duplicate의 복제본 이름(비우면 「원본 (복사)」)"),
    bring: z
      .array(z.enum(["forms", "posts"]))
      .min(1)
      .max(2)
      .optional()
      .describe("duplicate: 옮겨 담을 것. forms 활동, posts 글. 비우면 둘 다. \"글은 빼고\", \"활동만\"처럼 말하면 그것만"),
    description: z.string().max(500).optional(),
    view: z.enum(["table", "blog"]).optional().describe("보기 방식: table 표, blog 글 목록"),
    scope: z.enum(["school", "season"]).optional().describe("create 범위: school 학교 전체(기본), season 이번 학기만"),
    people: z.array(z.string().trim().min(1).max(40)).max(30).optional().describe("넣거나 뺄 사람 이름 또는 아이디"),
    course: z.string().trim().min(1).max(60).optional().describe("addMembers/addWriters: 이 내 수업의 수강생 전원(이름을 옮겨 적지 않음)"),
    chat: z.boolean().optional().describe("edit: 보드 채팅 켜기 true, 끄기 false"),
    notify: z
      .object(notifyShape)
      .strict()
      .optional()
      .describe("edit: 보드 알림 켜기 true·끄기 false. 말한 것만: newPost 새 글, invitation 초대, approvalRequest 승인·회람, approvalResult 승인 결과, deadlineCalendar 마감일 캘린더 등록"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const seasonOf = (ctx) => String(ctx.seasonId || ctx.season?._id || "");
const loadBoards = (ctx) =>
  (ctx.deps?.loadManagedBoards || ((one) => loadManageableBoards(one, { check: canManageBoard })))(ctx);

const stamp = (board) => {
  const time = board?.updatedAt ? new Date(board.updatedAt).getTime() : 0;
  return `${idText(board)}:${Number.isFinite(time) ? time : 0}`;
};

const boardPath = (boardId) => `/boards/${encodeURIComponent(String(boardId))}`;

/** 다룰 보드 하나. 이름이 없으면 지금 연 보드. */
const chooseBoard = async (ctx, name) => {
  const boards = await loadBoards(ctx);
  if (!boards.length) return { error: "내가 관리하는 보드가 없습니다. 보드는 만든 사람·보드 관리자·학교 관리자가 고칠 수 있습니다." };
  const picked = pickBoard(boards, name, ctx.pageContext?.boardId);
  if (picked.board) return { board: picked.board };
  const names = (picked.candidates || []).map((board) => `「${boardLabel(board)}」`).join(", ");
  if (picked.missed) return { error: `${quoteWith(String(name).slice(0, 40), "이/가")} 들어간, 내가 관리하는 보드가 없습니다. 관리하는 보드: ${names}.` };
  return { error: `어느 보드인지 사용자에게 물으세요: ${names}.` };
};

/** 넣을 사람: 수업 수강생 전원(course)과 이번 학기 등록자 이름. 이미 있는 사람은 건너뛴다. */
const resolveAdds = async (ctx, board, data, listKey) => {
  const find = ctx.deps?.findRecipient || findRecipient;
  const already = new Set((board?.[listKey]?.users || []).map((row) => String(row.userId)));
  const found = [];
  const skipped = [];
  let course = null;
  let more = false;
  if (data.course) {
    const roster = await (ctx.deps?.loadCourseRoster || loadCourseRoster)(ctx, data.course);
    if (roster.error) return { error: roster.error };
    course = roster.course;
    more = roster.more;
    for (const row of roster.rows) {
      if (String(row.user) === String(ctx.user?._id)) continue;
      if (already.has(String(row.userId))) skipped.push(row.userName);
      else found.push(row);
    }
  }
  for (const query of data.people || []) {
    const hit = await find({ academyId: ctx.academyId, seasonId: seasonOf(ctx), senderId: ctx.user?._id, query });
    if (!hit.match) {
      if (hit.candidates?.length) {
        const labels = hit.candidates.map((row) => row.label);
        return {
          error: ambiguousCandidates(query, labels, { who: "사람", ask: "사용자에게 누구인지 묻고 아이디로 다시 부르세요.", more: hit.more }),
          candidatePool: candidatePool(query, labels, { more: hit.more }),
        };
      }
      return { error: `${quoteWith(query, "을/를")} 이번 학기 등록자에서 찾지 못했습니다. 이름을 확인해 달라고 하세요.` };
    }
    if (already.has(String(hit.match.userId))) skipped.push(hit.match.userName);
    else if (!found.some((row) => row.userId === hit.match.userId)) found.push(hit.match);
  }
  return { found, skipped, course, more };
};

/** 뺄 사람: 그 보드 명단에 있는 사람. */
const resolveRemoves = (board, people, listKey) => {
  const rows = board?.[listKey]?.users || [];
  const found = [];
  for (const query of people) {
    const text = String(query).trim();
    const exact = rows.filter((row) => row.userId === text || row.userName === text);
    const pool = exact.length ? exact : rows.filter((row) => String(row.userName || "").includes(text));
    if (pool.length !== 1) {
      const where = listKey === "writers" ? "글쓴이" : "구성원";
      return {
        error: pool.length
          ? `이 보드 ${where} 중 ${ambiguousCandidates(text, pool.map((row) => `${row.userName}(${row.userId})`), { who: "사람", ask: "누구인지 사용자에게 묻고 아이디로 다시 부르세요." })}`
          : `${quoteWith(text, "은/는")} 이 보드 ${where}에 없습니다.`,
      };
    }
    if (!found.some((row) => row.userId === pool[0].userId)) found.push(pool[0]);
  }
  return { found, skipped: [] };
};

/** 카드와 저장이 같은 사람을 다루는지: 보드가 그대로이고 고른 사람도 같아야 한다. */
const peoplePin = (board, rows) => {
  const ids = rows.map((row) => String(row.userId)).sort().join(",");
  return `${stamp(board)}|${rows.length}:${createHash("sha1").update(ids).digest("hex").slice(0, 12)}`;
};

const peopleFor = (ctx, board, data) => {
  const listKey = data.action.endsWith("Writers") ? "writers" : "members";
  if (ADDS.has(data.action)) return resolveAdds(ctx, board, data, listKey);
  if (data.course) return { error: "빼기는 사람 이름(people)으로만 합니다." };
  return resolveRemoves(board, data.people || [], listKey);
};

const nameList = (rows) => {
  // 모두 같은 역할·학년이면 이름마다 "학생 2학년"을 되풀이하지 않고 끝에 한 번만 적는다.
  const tags = rows.map((row) => String(row.label || "").slice(String(row.userName || "").length).trim());
  const same = rows.length > 1 && tags[0] && tags.every((tag) => tag === tags[0]);
  const shown = rows.slice(0, 8).map((row) => (same ? row.userName : row.label || row.userName));
  return `${shown.join(", ")}${rows.length > shown.length ? ` 외 ${rows.length - shown.length}명` : ""}${same ? `(모두 ${tags[0]})` : ""}`;
};

const plan = async (ctx, data) => {
  if (data.action === "create") {
    if (!data.name) return { error: "만들 보드 이름(name)이 필요합니다." };
    if (data.people?.length) return { error: "보드를 만든 뒤에 사람을 넣으세요. 먼저 create만 부르세요." };
    const season = data.scope === "season";
    if (season && !seasonOf(ctx)) return { error: "이번 학기를 찾지 못해 학기 범위 보드를 만들 수 없습니다." };
    return {
      summary: `${quoteWith(data.name, "을/를")} 새 보드로 만듭니다(${season ? "이번 학기만" : "학교 전체"}, 보기 ${VIEW_LABEL[data.view || "table"]}). 나만 관리자이고 구성원은 아직 없습니다.`,
      input: data,
    };
  }
  const chosen = await chooseBoard(ctx, data.board);
  if (chosen.error) return { error: chosen.error };
  const { board } = chosen;
  const label = `「${boardLabel(board)}」 보드`;
  if (String(board._id).startsWith("course:")) return { error: "그 수업은 아직 수업 보드가 없습니다. 수업 화면에서 보드를 먼저 만들어야 합니다." };
  const base = { ...data, board: idText(board) };

  if (data.action === "duplicate") {
    const name = data.name || `${boardLabel(board)} (복사)`;
    const counts = await countContents(ctx, board);
    const groups = GROUP_LABELS.filter(([key]) => board.members?.groups?.[key]).map(([, word]) => word);
    const who = groups.length
      ? `구성원은 원본처럼 ${groups.join("·")} 전체이고, 따로 넣은 사람 명단은 옮기지 않습니다.`
      : "따로 넣은 구성원 명단은 옮기지 않아 아직 나만 있습니다.";
    const bring = bringing(data);
    return {
      summary: `「${boardLabel(board)}」 보드를 ${quoteWith(name, "으로/로")} 복제합니다: ${bringLine(bring, counts)} 나만 관리자이고 ${who}`,
      input: { ...base, name, bring: [...bring] },
      pin: stamp(board),
    };
  }

  if (data.action === "edit") {
    const bits = [];
    if (data.name && data.name !== board.name) {
      if (board.isDefault) return { error: "기본 보드는 이름을 바꿀 수 없습니다." };
      bits.push(`이름을 ${quoteWith(data.name, "으로/로")}`);
    }
    if (data.description !== undefined) bits.push(data.description ? "설명을 새 글로" : "설명을 비우고");
    if (data.view && data.view !== board.contentViewMode) bits.push(`보기 방식을 ${VIEW_LABEL[data.view]}${particle(VIEW_LABEL[data.view], "으로/로")}`);
    const toggles = settingChanges(board, data);
    if (!bits.length && !toggles.length) {
      // 말한 설정이 이미 그 값이면 지금 값을 사실로 준다. "처리되지 않았다, 이미 꺼져 있을 수도"처럼 짐작하지 않게(2026-12-12 햇살중).
      const already = currentSettings(board, data);
      if (already.length) return { error: `${label}의 ${already.join(", ")}. 바꿀 것이 없어 카드를 만들지 않았습니다.` };
      return { error: "바꿀 것이 없습니다(값이 없음). name·description·view·chat·notify 중 바꿀 값을 넣으세요." };
    }
    const offAtSchool = await schoolOffNotices(ctx, board, toggles);
    const parts = [
      bits.length ? `${label}의 ${bits.join(", ")} 바꿉니다.` : "",
      toggles.length ? `${label} 설정: ${toggles.map((one) => `${one.label} ${one.on ? "켬" : "끔"}`).join(", ")}.` : "",
      toggles.some((one) => one.key === "newPost" && one.on) ? "앞으로 새 글이 올라오면 구성원에게 알림이 갑니다." : "",
      offAtSchool.length ? `${offAtSchool.join("·")}${particle(offAtSchool[offAtSchool.length - 1], "은/는")} 학교 설정에서 꺼져 있어 켜도 알림이 가지 않습니다.` : "",
    ];
    return { summary: parts.filter(Boolean).join(" "), input: base, pin: stamp(board) };
  }

  if (!data.people?.length && !data.course) return { error: "넣거나 뺄 사람(people)이나 수업(course)이 필요합니다." };
  const add = ADDS.has(data.action);
  const people = await peopleFor(ctx, board, data);
  if (people.error) return { error: people.error };
  const rows = people.found.map((row) => ({ ...row, label: add ? describeRecipient(row).replace(/\s*\([^)]*\)/, "") : row.userName }));
  const skippedText = people.skipped.length > 5 ? `${people.skipped.slice(0, 3).join(", ")} 외 ${people.skipped.length - 3}명` : people.skipped.join(", ");
  const skippedNote = people.skipped.length ? ` ${skippedText}${particle(skippedText, "은/는")} 이미 있어 건너뜁니다.` : "";
  const from = people.course ? `「${people.course.classTitle}」 수강생 ` : "";
  const moreNote = people.more ? " 수강생이 많아 앞 80명만 담았습니다." : "";
  if (!rows.length) return { error: `넣을 사람이 모두 이미 있습니다.${skippedNote}` };
  let summary;
  if (data.action === "addMembers") {
    // 알림 서비스는 웹소켓·수강 컨트롤러까지 끌어오므로 카드를 만들 때 늦게 부른다.
    const check = ctx.deps?.isBoardNotificationEnabled || (await import("../../../services/notifications.js")).isBoardNotificationEnabled;
    const notify = await check(ctx.academyId, board.school, board, "boardInvitation");
    summary = `${label}에 ${from}${rows.length}명을 구성원으로 넣습니다: ${nameList(rows)}. ${notify ? "넣은 사람에게 보드 초대 알림이 갑니다." : "이 보드는 초대 알림이 꺼져 있어 알림은 가지 않습니다."}`;
  } else if (data.action === "removeMembers") {
    summary = `${label}에서 ${rows.length}명을 뺍니다: ${nameList(rows)}. 글쓴이 권한도 함께 빠지고, 이미 낸 응답은 남습니다.`;
  } else if (data.action === "addWriters") {
    summary = `${label}에서 ${from}${rows.length}명에게 글쓴이 권한(활동 만들기·관리)을 줍니다: ${nameList(rows)}.`;
  } else {
    summary = `${label}에서 ${rows.length}명의 글쓴이 권한을 거둡니다: ${nameList(rows)}. 구성원이면 응답자로 남습니다.`;
  }
  return {
    summary: `${summary}${skippedNote}${moreNote}`,
    input: base,
    pin: peoplePin(board, rows),
  };
};

const mergedNotify = (board, notify = {}) =>
  Object.fromEntries(
    NOTIFY.map(([key, stored]) => [stored, typeof notify[key] === "boolean" ? notify[key] : board.notificationEvents?.[stored] === true])
  );

/** 말한 채팅·알림·보기의 지금 값 문장("보드 채팅은 이미 꺼져 있습니다"). */
const currentSettings = (board, data) => {
  const out = [];
  const state = (label, on) => `${label}${particle(label, "은/는")} 이미 ${on ? "켜져" : "꺼져"} 있습니다`;
  if (typeof data.chat === "boolean") out.push(state("보드 채팅", board.chatEnabled !== false));
  for (const [key, stored, label] of NOTIFY) {
    if (typeof data.notify?.[key] === "boolean") out.push(state(label, board.notificationEvents?.[stored] === true));
  }
  if (data.view && data.view === board.contentViewMode) out.push(`보기 방식은 이미 ${VIEW_LABEL[data.view]}입니다`);
  if (data.name && data.name === board.name) out.push("이름이 이미 그 이름입니다");
  return out;
};

/** 채팅·알림 가운데 지금 값과 다른 것만. */
const settingChanges = (board, data) => {
  const out = [];
  if (typeof data.chat === "boolean" && data.chat !== (board.chatEnabled !== false)) {
    out.push({ key: "chat", label: "보드 채팅", on: data.chat });
  }
  for (const [key, stored, label] of NOTIFY) {
    const want = data.notify?.[key];
    if (typeof want === "boolean" && want !== (board.notificationEvents?.[stored] === true)) {
      out.push({ key, stored, label, on: want });
    }
  }
  return out;
};

/** 켜려는 알림 가운데 학교 설정에서 꺼진 것의 이름(학교와 보드 둘 다 켜져야 알림이 간다). */
const schoolOffNotices = async (ctx, board, toggles) => {
  const turningOn = toggles.filter((one) => one.stored && one.on);
  if (!turningOn.length) return [];
  const load =
    ctx.deps?.loadSchoolBoardNotify ||
    (async (schoolId) => {
      const { School } = await import("../../../models/index.js");
      const school = await School(ctx.academyId).findById(schoolId).select("boardNotificationEvents").lean();
      return school?.boardNotificationEvents || {};
    });
  const atSchool = (await load(board.school).catch(() => null)) || null;
  if (!atSchool) return [];
  return turningOn.filter((one) => atSchool[one.stored] !== true).map((one) => one.label);
};

/** 복제하면 옮겨 담길 활동·글 수(화면 복제와 같이 지운 것은 뺀다). */
const countContents = async (ctx, board) => {
  if (ctx.deps?.countBoardContents) return ctx.deps.countBoardContents(board);
  const { AltForm, Post } = await import("../../../models/index.js");
  const where = { board: board._id, isActive: true };
  const [forms, posts] = await Promise.all([AltForm(ctx.academyId).countDocuments(where), Post(ctx.academyId).countDocuments(where)]);
  return { forms, posts };
};
const GROUP_LABELS = [["manager", "관리자"], ["teacher", "교사"], ["student", "학생"]];

/** 복제에 옮겨 담을 것(말이 없으면 화면 복제처럼 활동·글 둘 다). */
const broughtLine = (bring) => {
  const words = BRING_WORDS.filter(([key]) => bring.has(key)).map(([, word]) => word);
  const left = BRING_WORDS.filter(([key]) => !bring.has(key)).map(([, word]) => word);
  return `${words.join("과 ")}${particle(words[words.length - 1], "은/는")} 비공개로 담겨 있어, 확인한 뒤 공개하면 됩니다.${left.length ? ` ${left.join("·")}${particle(left[left.length - 1], "은/는")} 옮기지 않았습니다.` : ""}`;
};
const bringing = (data) => new Set(data.bring?.length ? data.bring : ["forms", "posts"]);
const quoteless = (words, pair) => `${words.join("·")}${particle(words[words.length - 1], pair)}`;
const BRING_WORDS = [["forms", "활동"], ["posts", "글"]];
/** 카드 문장: 옮기는 것과 빼는 것을 개수로. 옮길 것이 0개면 그 사실을 먼저 말한다(활동만 가져가려는데 활동이 없는 경우, 2026-12-12 햇살중). */
const bringLine = (bring, counts) => {
  const taken = BRING_WORDS.filter(([key]) => bring.has(key)).map(([key, word]) => `${word} ${counts[key]}개`);
  const left = BRING_WORDS.filter(([key]) => !bring.has(key)).map(([key, word]) => `${word} ${counts[key]}개`);
  const empty = BRING_WORDS.filter(([key]) => bring.has(key) && !counts[key]).map(([, word]) => word);
  const head = empty.length ? `원본에 옮길 ${quoteless(empty, "이/가")} 없어 그 부분은 빈 채로 만들어집니다. ` : "";
  const keep = `${taken.join("와 ")}${left.length ? "만" : "를 모두"} 비공개로 옮겨 담고`;
  const drop = left.length ? `, ${quoteless(left, "은/는")} 옮기지 않으며` : "";
  return `${head}${keep}${drop}, 응답·댓글은 옮기지 않습니다.`;
};

const controllers = async (ctx) => ctx.deps?.boardControllers || (await import("../../../controllers/boards.js"));

const manageBoard = defineTool({
  name: "manage_board",
  label: "보드 관리",
  activity: "보드 정리하는 중",
  description: "보드를 새로 만들거나 복제(새 학기용)하고, 이름·설명·보기 방식·채팅·알림을 바꾸고, 구성원·글쓴이를 넣고 뺍니다. 확인 카드를 누르면 저장됩니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    // 보드 라우트의 isBoardEnabled와 같은 스위치(policy/skillGate.js boardUsable). 목록과 카드를 누를 때 모두 본다.
    requiredFlags: ["boardUsable"],
    costTier: "low",
  },
  promptHints: ["보드 만들기·복제·고치기·사람 넣고 빼기: manage_board."],
  include: (deps = {}) => wantsBoardWork(deps, "board"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return { summary: result.summary, input: result.input, ...(result.pin ? { pin: result.pin } : {}) };
  },
  async commit(ctx, data, { pin } = {}) {
    const api = await controllers(ctx);
    const forbidden = "이 보드를 고칠 권한이 없습니다. 보드를 만든 사람·보드 관리자·학교 관리자만 고칠 수 있습니다.";
    if (data.action === "create") {
      const body = await callController(api.create, {
        user: ctx.user,
        body: {
          school: idText(ctx.school),
          name: data.name,
          description: data.description || "",
          ...(data.view ? { contentViewMode: data.view } : {}),
          ...(data.scope === "season" ? { scope: "season", season: seasonOf(ctx) } : {}),
        },
        label: "보드 만들기",
        forbidden: "보드를 만들 권한이 없습니다. 학교 설정에서 교사 보드 만들기가 꺼져 있으면 학교 관리자만 만들 수 있습니다.",
      });
      const id = idText(body.board);
      return {
        summary: `${quoteWith(data.name, "을/를")} 새 보드로 만들었습니다.`,
        links: id ? [{ kind: "page", title: `「${String(data.name).slice(0, 30)}」 열기`, path: boardPath(id) }] : [],
        refresh: "boards",
      };
    }
    const boards = await loadBoards(ctx);
    const board = boards.find((one) => idText(one) === String(data.board));
    if (!board) throw new AlterError("FORBIDDEN", 403, "이 보드를 고칠 권한이 없어졌거나 보드를 찾지 못했습니다.");
    if (pin && stamp(board) !== String(pin).split("|")[0]) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 보드가 바뀌었습니다. 다시 요청해 주세요.");
    }
    const params = { _id: idText(board) };
    const link = [{ kind: "page", title: `「${boardLabel(board).slice(0, 30)}」 열기`, path: boardPath(idText(board)) }];
    if (data.action === "duplicate") {
      const body = await callController(api.duplicate, {
        user: ctx.user,
        params,
        body: { name: data.name, copyForms: bringing(data).has("forms"), copyPosts: bringing(data).has("posts") },
        label: "보드 복제",
        forbidden,
      });
      const id = idText(body.board);
      return {
        summary: `${quoteWith(boardLabel(board), "을/를")} ${quoteWith(data.name, "으로/로")} 복제했습니다. ${broughtLine(bringing(data))}`,
        links: id ? [{ kind: "page", title: `「${String(data.name).slice(0, 30)}」 열기`, path: boardPath(id) }] : link,
        refresh: "boards",
      };
    }
    if (data.action === "edit") {
      await callController(api.update, {
        user: ctx.user,
        params,
        body: {
          ...(data.name ? { name: data.name } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.view ? { contentViewMode: data.view } : {}),
          ...(typeof data.chat === "boolean" ? { chatEnabled: data.chat } : {}),
          // 화면은 알림 다섯 개를 한꺼번에 보낸다. 말한 것만 바꾸고 나머지는 지금 값 그대로.
          ...(data.notify ? { notificationEvents: mergedNotify(board, data.notify) } : {}),
        },
        label: "보드 고치기",
        forbidden,
      });
      // 이름을 바꿨으면 결과 줄과 바로가기는 새 이름으로 적는다(옛 이름은 더 이상 화면에 없다).
      const now = data.name || boardLabel(board);
      const done = [
        data.name && data.name !== boardLabel(board) ? `이름 「${boardLabel(board)}」 → 「${now}」` : "",
        data.view ? `보기 ${VIEW_LABEL[data.view]}` : "",
        data.description !== undefined ? "설명" : "",
        ...settingChanges(board, data).map((one) => `${one.label} ${one.on ? "켬" : "끔"}`),
      ].filter(Boolean);
      const renamed = `「${now}」 보드를 고쳤습니다${done.length ? `(${done.join(", ")})` : ""}.`;
      return {
        summary: renamed,
        links: [{ kind: "page", title: `「${now.slice(0, 30)}」 열기`, path: boardPath(idText(board)) }],
        refresh: "boards",
      };
    }
    // 카드와 같은 방법으로 사람을 다시 고르고, 고른 사람이 카드와 다르면(그사이 누가 들어오거나 빠짐) 멈춘다.
    const add = ADDS.has(data.action);
    const people = await peopleFor(ctx, board, data);
    if (people.error) throw new AlterError("INVALID_INPUT", 400, people.error);
    if (pin && peoplePin(board, people.found) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 보드나 명단이 바뀌었습니다. 다시 요청해 주세요.");
    }
    const handler = {
      addMembers: api.addMemberUser,
      removeMembers: api.removeMemberUser,
      addWriters: api.addWriterUser,
      removeWriters: api.removeWriterUser,
    }[data.action];
    const done = [];
    const failed = [];
    for (const row of people.found) {
      try {
        await callController(handler, {
          user: ctx.user,
          params,
          ...(add
            ? { body: { user: idText(row.user), userId: row.userId, userName: row.userName } }
            : { query: { userId: row.userId } }),
          label: "보드 사람 바꾸기",
          forbidden,
        });
        done.push(row.userName);
      } catch (err) {
        failed.push(`${row.userName}(${err.message})`);
      }
    }
    if (!done.length) throw new AlterError("TOOL_ERROR", 400, `처리하지 못했습니다: ${failed.join(", ")}`);
    const verb = { addMembers: "구성원으로 넣었습니다", removeMembers: "구성원에서 뺐습니다", addWriters: "글쓴이 권한을 주었습니다", removeWriters: "글쓴이 권한을 거두었습니다" }[data.action];
    return {
      summary: `「${boardLabel(board)}」 보드에서 ${done.length}명을 ${verb}.${failed.length ? ` 처리하지 못한 사람: ${failed.join(", ")}.` : ""}`,
      links: link,
      refresh: "boards",
    };
  },
});

export default manageBoard;
