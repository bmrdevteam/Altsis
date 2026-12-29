/**
 * 학교 공식 AI 라이브러리(관리자, #1159 P1-6): Alter 라이브러리 화면에서 학교 관리자가 하는 일을 확인 카드로 한다.
 *  - 학교 공식 지침·학습정보 보기(list), 글 항목 만들기(create), 고치기(update), 지우기(delete)
 *  - 교사가 올린 공유 항목을 학교 공식으로 올리기(promote)
 * 파일 올리기는 하지 않는다(화면 「파일 올리기」).
 *
 * 저장은 화면과 같은 컨트롤러(controllers/schools.js create·update·deleteAiLibraryItem)를 같은 사용자로 부른다.
 * 태그(스킬)를 단 학교 공식 항목은 저장할 때 그 스킬에 바로 연결된다(services/aiLibrary.js syncLibraryItemToSkills).
 * 지우면 스킬 연결과 검색 조각, 올린 파일까지 함께 지워진다(deleteLibraryItemDoc). 되살릴 수 없어 카드에 적는다.
 */

import { saidField, sayDone, sayField, sayJoin, sayWord } from "../../core/say.js";
import { createHash } from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { withoutQuoted } from "../../core/quotedName.js";
import { defineTool } from "../defineTool.js";
import { readPreread } from "../lib/readPreread.js";
import { LIBRARY_SKILL_LABELS } from "../lib/aiSkillLabels.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { saysSchoolStore } from "../lib/memoryStores.js";
import { schoolAiGate } from "../lib/schoolAiAccess.js";

const NOT_MANAGER = "학교 공식 AI 라이브러리는 그 학교 관리자만 바꿀 수 있습니다. 교사는 Alter 라이브러리 화면에서 개인·공유 학습정보를 올립니다.";
const ALTER_OFF = "이 학원은 Alter가 꺼져 있어 AI 라이브러리를 바꿀 수 없습니다.";
const SCHOOL_STORE_IS_MEMORY = "「학교 맥락」은 학교 AI 라이브러리가 아니라 기억 저장소입니다. remember를 store school로, 사용자가 준 글을 그대로 content에 넣어 부르세요.";
const TITLE_MAX = 100;
const CONTENT_MAX = 20000;
const SHOW_ITEMS = 12;
const PREVIEW = 200;
const SKILL_IDS = Object.keys(LIBRARY_SKILL_LABELS);
const KIND_LABELS = { instruction: "지침", learning: "학습정보" };

const input = z
  .object({
    action: z
      .enum(["list", "create", "update", "delete", "promote"])
      .describe("list 학교 공식·공유 항목 보기, create 학교 공식 글 항목 만들기, update 고치기, delete 지우기, promote 교사 공유 항목을 학교 공식으로 올리기"),
    item: z.string().trim().min(1).max(TITLE_MAX).optional().describe("update·delete·promote 대상 항목 제목"),
    title: z.string().trim().min(1).max(TITLE_MAX).optional().describe("create 제목, update 새 제목"),
    content: z.string().trim().min(1).max(CONTENT_MAX).optional().describe("create·update 본문(마크다운)"),
    kind: z.enum(["instruction", "learning"]).optional().describe("instruction 지침(작성 규칙), learning 학습정보(참고 자료). create 기본 learning"),
    skills: z
      .array(z.enum(SKILL_IDS))
      .max(SKILL_IDS.length)
      .optional()
      .describe("이 항목을 쓸 스킬(태그). 고르면 바로 연결. chat 챗봇, syllabus-draft 수업, evaluation-draft 평가, archive-draft 기록, document-draft 문서, document-review 문서 점검, form-response-draft 응답, activity-draft 활동, form-draft 양식, deck-draft 발표, sheet-draft 시트, site-draft 홈페이지, search 검색, assessment-grade 채점, agent 에이전트"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();
const pinOf = (item) => createHash("sha1").update(JSON.stringify([item?.title, item?.content, item?.kind, item?.visibility, item?.skillTags])).digest("hex").slice(0, 12);
const quoted = (item) => `「${item.title}」`;
/** 「제목」에 맞는 조사(손으로 적은 조사는 소스 검사가 막는다). */
const quotedWith = (item, pair) => quoteWith(item.title, pair);
const withParticle = (word, pair) => `${word}${particle(word, pair)}`;
// 태그를 비우면 화면 배지 「모든 스킬」처럼 모든 스킬에 노출된다. 「연결 후보」라 적어 「어느 스킬에도 연결 안 됨」으로 답했다(#2428).
const skillsText = (tags = []) => (tags.length ? tags.map((tag) => LIBRARY_SKILL_LABELS[tag] || tag).join(", ") : "모든 스킬(태그를 고르지 않으면 모든 스킬에 노출)");
const preview = (text = "") => {
  const flat = String(text).replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW ? `${flat.slice(0, PREVIEW)}…` : flat || "(본문 없음)";
};
const itemLine = (item) => `${quoted(item)}(${KIND_LABELS[item.kind] || "학습정보"}, ${skillsText((item.skillTags || []).map(String))}${item.fileKey ? ", 파일" : ""})`;

/** 화면의 「학교 공식」·「공유」 목록. */
const loadItems = async (ctx, school, visibility) => {
  if (ctx.deps?.loadLibraryItems) return ctx.deps.loadLibraryItems(visibility);
  const { listLibraryItems } = await import("../../../services/aiLibrary.js");
  return listLibraryItems({ academyId: ctx.academyId, schoolId: idText(school), userId: ctx.user?._id, visibility });
};

/** 제목으로 항목 하나. 같은 제목이 먼저, 없으면 제목 일부. */
const pickItem = (items, said, where) => {
  const key = squash(said);
  const exact = items.filter((item) => squash(item.title) === key);
  const hits = exact.length ? exact : items.filter((item) => squash(item.title).includes(key));
  if (hits.length === 1) return { item: hits[0] };
  if (hits.length > 1) return { error: `「${said}」에 맞는 ${where} 항목이 여럿입니다: ${hits.slice(0, 8).map(quoted).join(", ")}. 어느 것인지 사용자에게 물으세요.` };
  const list = items.length ? ` ${where} 항목: ${items.slice(0, SHOW_ITEMS).map(quoted).join(", ")}.` : ` ${where} 항목이 없습니다.`;
  return { error: `「${said}」 ${where} 항목을 찾지 못했습니다.${list}` };
};

const listText = (official, shared) => {
  const part = (rows, word) =>
    rows.length ? `${word} ${rows.length}개: ${rows.slice(0, SHOW_ITEMS).map(itemLine).join(", ")}${rows.length > SHOW_ITEMS ? ` 외 ${rows.length - SHOW_ITEMS}개` : ""}.` : `${word} 항목이 없습니다.`;
  return `${part(official, "학교 공식")} ${part(shared, "교사 공유(학교 공식으로 올릴 수 있음)")}`;
};

const LINK_NOTE = "태그(스킬)를 고른 학교 공식 항목은 저장하면 그 스킬에 바로 연결돼 Alter 작성 지침·참고 자료로 들어갑니다.";

/** 카드·저장이 같이 쓰는 판정. 바꿀 것이 없으면 same. */
const plan = async (ctx, data) => {
  const gate = await schoolAiGate(ctx, { notManager: NOT_MANAGER, alterOff: ALTER_OFF });
  if (gate.error) return { error: gate.error };
  const { school } = gate;
  const schoolName = String(school.schoolName || "이 학교");
  const official = (await loadItems(ctx, school, "school")) || [];
  const base = { school, schoolName };

  if (data.action === "list") {
    const shared = (await loadItems(ctx, school, "shared")) || [];
    // names: 목록 글은 앞 몇 개만 보이므로 미리 읽기가 따옴표 이름을 견줄 때 쓰는 전체 제목(readPreread).
    const names = [...official, ...shared].map((item) => String(item?.title || ""));
    return { ...base, same: true, names, summary: `${schoolName} AI 라이브러리. ${listText(official, shared)}` };
  }

  if (data.action === "create") {
    if (!data.title || !data.content) return { error: "create에는 title(제목)과 content(본문)를 넣어 다시 부르세요. 사용자가 본문을 주지 않았으면 무엇을 담을지 물으세요." };
    const same = official.find((item) => squash(item.title) === squash(data.title));
    if (same) return { error: `학교 공식 항목에 ${quotedWith(same, "이/가")} 이미 있습니다. 그 항목을 고치려면 action update, item에 그 제목을 넣어 다시 부르세요.` };
    const kind = data.kind || "learning";
    const tags = [...new Set(data.skills || [])];
    return {
      ...base,
      body: { title: data.title, content: data.content, kind, skillTags: tags },
      title: "학교 AI 자료 만들기",
      // 태그를 고르면 저장할 때 그 스킬에 바로 연결된다(services/aiLibrary.js 동기화). 「(평가)」만 적었더니 모델이
      // 연결을 따로 해야 한다고 보고 없는 항목으로 manage_school_ai link를 불렀다(newtools 8회차 lib-create 6.29 Alt).
      summary: tags.length
        ? `학교 공식 ${KIND_LABELS[kind]} ${quoteWith(data.title, "을/를")} 만들고, 저장하면 ${skillsText(tags)} 스킬에 바로 연결됩니다(연결을 따로 부르지 않음).`
        : `학교 공식 ${KIND_LABELS[kind]} ${quoteWith(data.title, "을/를")} 만듭니다(${skillsText(tags)}).`,
      did: sayDone(`학교 공식 ${KIND_LABELS[kind]} ${quoteWith(data.title, "을/를")} 만들었습니다.`, `say.done.libraryCreated.${kind}`, { title: data.title }),
      card: {
        fields: [
          { label: "학교", value: schoolName },
          sayField("종류", sayWord(`say.word.libKind.${kind}`)),
          { label: "제목", value: data.title },
          { label: "스킬", value: skillsText(tags) },
          { label: "본문", value: preview(data.content) },
        ],
        note: `Alter 라이브러리에 학교 공식 항목으로 저장합니다. ${LINK_NOTE}`,
      },
    };
  }

  if (data.action === "promote") {
    if (!data.item) return { error: "학교 공식으로 올릴 공유 항목 제목을 item에 넣어 다시 부르세요." };
    const shared = (await loadItems(ctx, school, "shared")) || [];
    const picked = pickItem(shared, data.item, "교사 공유");
    if (picked.error) {
      const already = pickItem(official, data.item, "학교 공식");
      return already.item ? { ...base, same: true, summary: `${quotedWith(already.item, "은/는")} 이미 학교 공식 항목입니다.` } : { error: picked.error };
    }
    const { item } = picked;
    return {
      ...base,
      item,
      body: { visibility: "school" },
      itemId: idText(item),
      title: "학교 공식으로 올리기",
      summary: `교사 공유 항목 ${quotedWith(item, "을/를")} 학교 공식 항목으로 올립니다.`,
      did: sayDone(`${quotedWith(item, "을/를")} 학교 공식 항목으로 올렸습니다.`, "say.done.libraryPromoted", { title: item.title }),
      card: {
        fields: [
          { label: "학교", value: schoolName },
          { label: "항목", value: itemLine(item) },
          saidField({ label: "바뀜", value: "교사 공유 → 학교 공식" }),
        ],
        note: `학교 공식이 되면 교사는 고칠 수 없고 학교 관리자만 고칩니다. ${LINK_NOTE}`,
      },
    };
  }

  if (!data.item) return { error: `${data.action === "delete" ? "지울" : "고칠"} 학교 공식 항목 제목을 item에 넣어 다시 부르세요.` };
  const picked = pickItem(official, data.item, "학교 공식");
  if (picked.error) return { error: picked.error };
  const { item } = picked;
  const linked = Object.entries(school.aiConfig?.skills || {})
    .filter(([, slot]) => (slot?.libraryItemIds || []).map(String).includes(idText(item)))
    .map(([skill]) => LIBRARY_SKILL_LABELS[skill] || skill);

  if (data.action === "delete") {
    return {
      ...base,
      item,
      itemId: idText(item),
      remove: true,
      title: "학교 AI 자료 지우기",
      summary: `학교 공식 항목 ${quotedWith(item, "을/를")} 지웁니다.`,
      did: sayDone(`학교 공식 항목 ${quotedWith(item, "을/를")} 지웠습니다.`, "say.done.libraryDeleted", { title: item.title }),
      card: {
        fields: [
          { label: "학교", value: schoolName },
          { label: "항목", value: itemLine(item) },
          linked.length ? { label: "연결된 스킬", value: linked.join(", ") } : sayField("연결된 스킬", sayWord("say.word.none")),
        ],
        note: `지우면 되살릴 수 없습니다. 연결된 스킬에서도 빠지고${item.fileKey ? " 올린 파일도 함께 지워집니다" : " 검색 자료에서도 빠집니다"}.`,
      },
    };
  }

  // update
  const body = {};
  const changes = [];
  if (data.title && data.title !== item.title) {
    if (official.some((one) => idText(one) !== idText(item) && squash(one.title) === squash(data.title))) return { error: `학교 공식 항목에 ${quoteWith(data.title, "이/가")} 이미 있습니다. 다른 제목을 사용자에게 물으세요.` };
    body.title = data.title;
    changes.push({ label: "제목", value: `${item.title} → ${data.title}` });
  }
  if (data.content && data.content !== String(item.content || "")) {
    body.content = data.content;
    changes.push({ label: "본문", value: preview(data.content) });
  }
  if (data.kind && data.kind !== (item.kind || "learning")) {
    body.kind = data.kind;
    changes.push({ label: "종류", value: `${KIND_LABELS[item.kind] || "학습정보"} → ${KIND_LABELS[data.kind]}` });
  }
  const tagsBefore = (item.skillTags || []).map(String);
  const tags = data.skills ? [...new Set(data.skills)] : null;
  if (tags && (tags.length !== tagsBefore.length || tags.some((tag) => !tagsBefore.includes(tag)))) {
    body.skillTags = tags;
    changes.push({ label: "스킬", value: `${skillsText(tagsBefore)} → ${skillsText(tags)}` });
  }
  if (!changes.length) {
    if (!data.title && !data.content && !data.kind && !data.skills) return { error: "무엇을 고칠지 title·content·kind·skills 가운데 넣어 다시 부르세요." };
    return { ...base, same: true, summary: `${quotedWith(item, "은/는")} 이미 요청한 내용과 같습니다.` };
  }
  const notes = [];
  if (body.content && item.fileKey) notes.push("파일로 올린 항목입니다. 본문을 바꿔도 올린 파일은 그대로입니다.");
  if (body.skillTags) notes.push("새로 고른 스킬에는 바로 연결되고, 뺀 스킬에서는 연결이 빠집니다.");
  return {
    ...base,
    item,
    itemId: idText(item),
    body,
    title: "학교 AI 자료 고치기",
    summary: `학교 공식 항목 ${quoted(item)}의 ${withParticle(changes.map((one) => one.label).join("·"), "을/를")} 고칩니다.`,
    did: sayDone(`${quoted(item)}의 ${withParticle(changes.map((one) => one.label).join("·"), "을/를")} 고쳤습니다.`, "say.done.libraryEdited", { title: item.title }, true),
    card: { fields: [{ label: "학교", value: schoolName }, { label: "항목", value: quoted(item) }, ...changes], note: sayJoin(notes, " ") || "Alter 라이브러리의 학교 공식 항목을 고칩니다." },
  };
};

const schoolsApi = async (ctx) => ctx.deps?.schoolControllers || (await import("../../../controllers/schools.js"));

export default defineTool({
  name: "manage_ai_library", mcp: "off",
  label: "학교 AI 자료",
  activity: "학교 AI 자료를 준비하는 중",
  description:
    "학교 공식 지침·학습정보(Alter 라이브러리) 보기·만들기·고치기·지우기, 교사 공유 항목을 학교 공식으로 올리기(promote). skills로 고른 스킬에 연결. 파일 올리기는 화면에서만.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "library,school",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: ["학교 공식 지침·학습정보: manage_ai_library."],
  include: (deps = {}) => wantsBoardWork(deps, "schoolAi"),
  preread: readPreread({ plan, read: { action: "list" }, heading: "학교 AI 라이브러리 지금 항목" }),
  async verify(ctx, data, done = {}) {
    if (!done.expect) return null;
    const gate = await schoolAiGate(ctx, { notManager: NOT_MANAGER, alterOff: ALTER_OFF });
    if (gate.error) return null;
    const rows = (await loadItems(ctx, gate.school, "school")) || [];
    const found = rows.find((one) => (done.expect.itemId ? idText(one) === done.expect.itemId : squash(one.title) === squash(done.expect.title)));
    if (done.expect.gone) return found ? { ok: false, note: "항목이 아직 학교 공식 목록에 있습니다." } : { ok: true };
    return found ? { ok: true } : { ok: false, note: "학교 공식 목록에서 항목을 찾지 못했습니다." };
  },
  async propose(ctx, data) {
    // 「학교 맥락에 추가해 줘」를 라이브러리 지침으로 저장하려 했다(2026-12-27 rg-school-context-add). 저장소가 다르다. 한 턴에 한 번만 돌린다.
    if (data.action === "create" && !ctx.turnFacts?.schoolStoreTold && saysSchoolStore(withoutQuoted(ctx.userMessage ?? ctx.message ?? ""))) {
      if (ctx.turnFacts) ctx.turnFacts.schoolStoreTold = true;
      return { error: "OTHER_STORE", summary: SCHOOL_STORE_IS_MEMORY, redo: true, redoWith: "remember" };
    }
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, title: result.title, input: data, pin: result.item ? pinOf(result.item) : undefined, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    if (pin && result.item && pinOf(result.item) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 라이브러리 항목이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await schoolsApi(ctx);
    const params = { _id: idText(result.school), ...(result.itemId ? { itemId: result.itemId } : {}) };
    const call = { user: ctx.user, params, label: "AI 라이브러리 저장", forbidden: NOT_MANAGER };
    let expect;
    if (result.remove) {
      await callController(api.deleteAiLibraryItem, call);
      expect = { itemId: result.itemId, gone: true };
    } else if (result.itemId) {
      await callController(api.updateAiLibraryItem, { ...call, body: result.body });
      expect = { itemId: result.itemId };
    } else {
      const saved = await callController(api.createAiLibraryItem, { ...call, body: result.body });
      expect = saved?.item?._id ? { itemId: idText(saved.item) } : { title: result.body.title };
    }
    return {
      summary: result.did,
      expect,
      links: [{ kind: "page", title: "Alter 라이브러리", path: "/library" }],
      refresh: "library,school",
    };
  },
});
