/**
 * 저장한 기억·학교 맥락을 말로 고치거나 지우기(#878 46R). remember 도구의 action edit·remove가 쓴다.
 * 설정 › Alter › 기억 화면의 항목별 「고치기·지우기」와 같은 서비스(services/alterMemories.js, alterSchoolMemories.js)를 부른다.
 * 대상은 지금 저장된 목록에서 사용자가 준 글로 하나만 고른다: 똑같은 글이 먼저, 없으면 그 글을 품은 항목.
 * 여럿이 맞으면 고르지 않고 후보를 돌려준다(다른 기억을 지우지 않게).
 * 카드에 싣는 값은 도구 입력 형식(remember의 zod)에 있는 칸뿐이다. 항목 id를 실으면 카드를 만들 때 입력 검사에서 막혔다(#1768).
 * 그래서 카드에는 고른 항목의 원문을 target으로 싣고, 누를 때 같은 원문의 항목을 다시 찾는다(그사이 바뀌었으면 막는다).
 */
import { listMemories, updateMemory, deleteMemory, checkMemoryContent } from "../../../services/alterMemories.js";
import { canWriteSchoolMemory, deleteSchoolMemory, listSchoolMemories, updateSchoolMemory } from "../../../services/alterSchoolMemories.js";
import { schoolOf, storeName } from "./memoryStores.js";
import { quoteWith } from "../../core/particle.js";
import { AlterError } from "../../core/errors.js";
import { sayAs, sayDone, sayField, sayWord } from "../../core/say.js";

const squash = (text) => String(text || "").replace(/[「」'"]/g, "").replace(/\s+/g, "").toLowerCase();

const listOf = (ctx, store) =>
  store === "school"
    ? listSchoolMemories({ academyId: ctx.academyId, user: ctx.user, schoolId: schoolOf(ctx) })
    : listMemories({ academyId: ctx.academyId, userId: ctx.user?._id });

/** 목록에서 target으로 하나 고른다. @returns {{ one?: object, candidates?: object[] }} */
export const pickMemory = (rows, target) => {
  const key = squash(target);
  if (!key) return { candidates: rows };
  const same = rows.filter((row) => squash(row.content) === key);
  if (same.length === 1) return { one: same[0] };
  const holds = rows.filter((row) => squash(row.content).includes(key));
  return holds.length === 1 ? { one: holds[0] } : { candidates: holds };
};

const clip = (text) => (String(text).length > 60 ? `${String(text).slice(0, 60)}…` : String(text));

/** 확인 카드 전: 대상을 고르고 권한·새 글을 검사한다. 실패면 { error, summary }. */
export const proposeMemoryEdit = async (ctx, data, store) => {
  const where = storeName(store);
  if (store === "school" && !canWriteSchoolMemory(ctx.user, schoolOf(ctx))) {
    return { error: "PERMISSION_DENIED", summary: "학교 맥락은 이 학교 관리자만 고치거나 지울 수 있습니다." };
  }
  const rows = await listOf(ctx, store);
  const picked = pickMemory(rows, data.target);
  if (!picked.one) {
    const list = (picked.candidates || []).slice(0, 8).map((row) => `「${clip(row.content)}」`).join(", ");
    return {
      error: "NO_TARGET",
      summary: picked.candidates?.length
        ? `${where}에서 「${clip(data.target || "")}」에 맞는 항목이 ${picked.candidates.length}개입니다: ${list}. 어느 것인지 사용자에게 물으세요.`
        : `${where}에 「${clip(data.target || "")}」에 맞는 항목이 없습니다. 지금 ${where} ${rows.length}개. 다른 저장소(개인 기억·학교 맥락)에 있는지 보고, 없으면 없다고 답하세요.`,
    };
  }
  const old = picked.one;
  // 저장소 이름이 정한 낱말일 때만 종류를 붙인다(글자는 그대로).
  const storeKey = `say.word.store.${store === "school" ? "school" : "personal"}`;
  const whereSaid = sayWord(storeKey).text === where ? sayWord(storeKey) : where;
  const titled = (text, kind) => (whereSaid === where ? text : sayAs(text, `say.title.${kind}.${store === "school" ? "school" : "personal"}`).text);
  if (data.action === "remove") {
    return {
      title: titled(`${where} 지우기`, "memoryRemove"),
      summary: sayAs(`${where}의 ${quoteWith(clip(old.content), "을/를")} 지웁니다(되돌릴 수 없음).`, "say.summary.memoryRemove", { storeSay: storeKey, content: clip(old.content) }).text,
      input: { ...data, store, target: old.content },
      card: { fields: [sayField("지울 곳", whereSaid), { label: "지울 내용", value: old.content }] },
    };
  }
  const text = await checkMemoryContent({ academyId: ctx.academyId, content: data.content || "" });
  return {
    title: titled(`${where} 고치기`, "memoryEdit"),
    summary: sayAs(`${where}의 ${quoteWith(clip(old.content), "을/를")} ${quoteWith(clip(text), "으로/로")} 고칩니다.`, "say.summary.memoryEdit", { storeSay: storeKey, content: clip(old.content), next: clip(text) }).text,
    input: { ...data, store, target: old.content, content: text },
    card: { fields: [sayField("고칠 곳", whereSaid), { label: "지금", value: old.content }, { label: "바꿀 내용", value: text }] },
  };
};

/** 카드를 누른 뒤 저장. 카드에 적힌 원문과 똑같은 항목 하나를 다시 찾는다. */
export const commitMemoryEdit = async (ctx, data) => {
  const where = storeName(data.store);
  const key = squash(data.target);
  const same = (await listOf(ctx, data.store)).filter((row) => squash(row.content) === key);
  if (same.length !== 1) {
    throw new AlterError("INVALID_INPUT", 409, `카드를 만든 뒤 ${quoteWith(where, "이/가")} 바뀌어 고칠 항목을 하나로 정하지 못했습니다. 다시 요청해 주세요.`);
  }
  const id = same[0]._id;
  const base = { academyId: ctx.academyId, id };
  if (data.action === "remove") {
    if (data.store === "school") await deleteSchoolMemory({ ...base, user: ctx.user, schoolId: schoolOf(ctx) });
    else await deleteMemory({ ...base, userId: ctx.user?._id });
    return { summary: sayDone(`${where}에서 ${quoteWith(clip(data.target), "을/를")} 지웠습니다.`, "say.done.memoryRemoved", { storeSay: `say.word.store.${data.store === "school" ? "school" : "personal"}`, content: clip(data.target) }), expect: { id, removed: true, store: data.store } };
  }
  const saved =
    data.store === "school"
      ? await updateSchoolMemory({ ...base, user: ctx.user, schoolId: schoolOf(ctx), content: data.content })
      : await updateMemory({ ...base, userId: ctx.user?._id, content: data.content });
  return { summary: sayDone(`${where}의 항목을 ${quoteWith(clip(saved.content), "으로/로")} 고쳤습니다.`, "say.done.memoryEdited", { storeSay: `say.word.store.${data.store === "school" ? "school" : "personal"}`, content: clip(saved.content) }), expect: { id, content: saved.content, store: data.store } };
};
