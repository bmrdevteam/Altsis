/**
 * AI 작업 요청(2026-12-19 선생님 결정, 시안 「AI 작업 요청」).
 *
 * 선생님이 「AI 작업 요청」을 켜고 보낸 턴은 턴 처리기(routes/alterTurnHandler.js)가 스킬·에이전트 어느 길로도
 * 보내기 전에 여기로 갈라진다. 그래서 문서·활동을 어느 길로 만들든 같은 한 곳에서 갈리고, Alter는 모델을 부르지 않아
 * 초안을 쓰지 않는다(Alt도 쓰지 않는다). 답 말풍선에는 요청(aiTask: 요청 번호·글 하나로 지은 요청, 큰 자료만 파일)만 남는다.
 * 요청 글은 모든 길이 요청 묶음(alter/aiTask/bundle.js) 하나로 짓는다(2026-12-20 1a).
 * 선생님은 화면의 「AI 작업 보내기」로 휴대폰 공유 창을 열어 자기 AI 앱에 보내고, 앱의 답변을 「답변 가져오기」로
 * 돌려준다. 돌아온 답변은 같은 대화의 초안 카드로 놓이고 확인을 눌러야 저장된다. 서버에 따로 저장소·링크·알림은 없다.
 *
 * 고치기: 초안 카드의 「AI 작업으로 고치기」(Alter가 낸 초안)나 칩의 「이 화면 고치기」(연 문서·활동)는 지금 내용을
 * 함께 실어 보낸다. 돌아온 답변은 같은 것을 고치는 초안이 된다.
 */
import mongoose from "mongoose";
import { AI_TASK_KINDS, isAiTaskKind, hideOutgoing, newTaskCode, answerCodeIn, restoreAliases } from "../alter/aiTask/contract.js";
import { peopleList } from "../alter/aiTask/people.js";
import { askFromConversation, readerParts, taskTitle } from "../alter/aiTask/request.js";
import { planAiTaskFrom } from "../alter/agent/planReply.js";
import { assembleRequest, missingText, PART_MAX } from "../alter/aiTask/bundle.js";
import { activityRead, cleanAnswer, readDocumentAnswer } from "../alter/aiTask/answer.js";
import { WEB_DOC_MAX_BYTES } from "../alter/core/webPage.js";
import { buildKindRequest, readKindAnswer, screenMaterial } from "./alterAiTaskKinds.js";
import { particle } from "../alter/core/particle.js";
import { schoolOfPlace } from "../alter/core/place.js";
import { attachApplyConfirmation } from "../alter/skills/dispatch.js";
import { AlterConversation, AlterMessage, Registration, School, Season, User } from "../models/index.js";
import { SKILL_IDS } from "./aiDrafts/kernel/ids.js";
import { resolveLibraryGuidelines } from "./aiDrafts/kernel/guidelines.js";
import { normalizeActivityDraft, parseActivityDraftResponse } from "./aiSkills.js";
import { readActivityFieldType } from "./activityFieldType.js";

const plain = (text, extra = {}) => ({ skill: "agent", text, review: null, draft: null, tokenUsage: null, links: [], confirmation: null, ...extra });
const textOf = (value) => (typeof value === "string" ? value.trim() : "");
// 보내는 파일 한 개의 한도: 받을 수 있는 가장 큰 결과(웹 문서)와 같다. 넘으면 잘랐다고 파일 끝과 카드에 밝힌다.
export const SOURCE_MAX = WEB_DOC_MAX_BYTES;
const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max)}\n\n(여기서 잘렸어요: 전체 ${text.length.toLocaleString("ko-KR")}자)`);

export const STUDENT_TEXT = "AI 작업 요청은 선생님만 쓸 수 있어요.";
export const NO_SOURCE_TEXT = "고칠 내용을 찾지 못했어요. 초안이나 문서·활동 화면에서 다시 골라 주세요.";

const isStudentIn = async (academyId, user, seasonId) =>
  mongoose.isValidObjectId(String(seasonId || ""))
    ? Boolean(await Registration(academyId).exists({ season: seasonId, user: user._id, role: "student" }))
    : false;

/** 가릴 사람이 너무 많은 학원에서도 요청 하나를 짓는 데 드는 읽기를 묶어 둔다. */
const PEOPLE_MAX = 20_000;

/**
 * 요청에서 가릴 사람: 학원 사용자 전체의 이름과 아이디, 역할은 이 학기 등록을 따른다(alter/aiTask/people.js).
 * 학기 학생 이름만 가리던 것은 화면의 교사·관리자·학기 밖 사용자와 아이디를 그대로 내보냈다(2026-12-20 휴대폰 확인).
 */
const schoolPeople = async (academyId, seasonId) => {
  const regs = mongoose.isValidObjectId(String(seasonId || ""))
    ? await Registration(academyId).find({ season: seasonId }).select("userId userName role").lean()
    : [];
  const users = await User(academyId).find({}).select("userId userName").limit(PEOPLE_MAX).lean();
  return peopleList([
    ...regs.map((row) => ({ name: row?.userName, userId: row?.userId, role: row?.role })),
    ...users.map((row) => ({ name: row?.userName, userId: row?.userId })),
  ]);
};

/** 가린 곳 안내(요청을 만든 뒤 한 줄). */
const hiddenNote = (masked) => (masked ? ` 사람 이름·아이디·메일·번호 ${masked}곳을 「학생1」처럼 바꿔 실었어요. 이름과 연락처는 답을 받으면 되돌려요.` : "");

/** 학교 지침(스킬에 연결한 학교 라이브러리 지침, 없으면 기본 지침). 못 읽어도 요청은 만든다. */
const schoolGuidelines = async (academyId, seasonId, kind) => {
  try {
    const placeSchool = schoolOfPlace(seasonId);
    if (!placeSchool && !mongoose.isValidObjectId(String(seasonId || ""))) return "";
    const season = placeSchool ? null : await Season(academyId).findById(seasonId).lean();
    const schoolId = placeSchool || season?.school;
    const school = schoolId ? await School(academyId).findById(schoolId).lean() : null;
    if (!school) return "";
    const skill = kind === "activity" ? SKILL_IDS.ACTIVITY_DRAFT : SKILL_IDS.DOCUMENT_DRAFT;
    return await resolveLibraryGuidelines(academyId, school, season, skill, {});
  } catch {
    return "";
  }
};

/** 내 대화의 답 말풍선(초안 또는 요청이 달린 것). */
export const ownAssistantMessage = async (academyId, user, messageId) => {
  if (!mongoose.isValidObjectId(String(messageId || ""))) return null;
  const msg = await AlterMessage(academyId).findOne({ _id: messageId, role: "assistant", isDeleted: false }).select("+aiTaskPartial +aiTaskReplay").lean();
  if (!msg) return null;
  const conv = await AlterConversation(academyId).findOne({ _id: msg.conversation, user: user._id, isDeleted: false }).select("season school").lean();
  return conv ? { msg, conv } : null;
};

/** 활동 초안을 고칠 거리로: 바깥 AI가 읽기 좋은 칸만 남긴 JSON. */
export const activitySourceText = (activity = {}) =>
  JSON.stringify(
    {
      title: activity.title || "",
      description: activity.description || "",
      fields: (Array.isArray(activity.fields) ? activity.fields : []).map((field) => ({
        label: field?.label || "",
        type: field?.type || "",
        ...(Array.isArray(field?.options) && field.options.length ? { options: field.options } : {}),
        ...(field?.required ? { required: true } : {}),
        ...(field?.content ? { content: field.content } : {}),
        ...(field?.correctAnswer !== undefined && field?.correctAnswer !== null ? { correctAnswer: field.correctAnswer } : {}),
        ...(typeof field?.points === "number" ? { points: field.points } : {}),
      })),
      settings: { quizMode: Boolean(activity.settings?.quizMode) },
    },
    null,
    2
  );

/**
 * 고칠 대상: Alter가 낸 초안(from "draft") 또는 화면에 연 문서·활동(from "screen"). 화면이 지금 내용(document·activity)을
 * 보내면 그것을 쓴다(방금 받은 초안은 아직 서버 id가 화면에 없을 수 있다). 내용 없이 초안 id만 오면 저장된 초안을 읽는다.
 */
const reviseSource = async (academyId, user, revise) => {
  const from = revise?.from === "screen" ? "screen" : "draft";
  const doc = revise?.document && typeof revise.document === "object" ? revise.document : null;
  const act = revise?.activity && typeof revise.activity === "object" ? revise.activity : null;
  if (!doc && !act && from === "draft") {
    const draft = (await ownAssistantMessage(academyId, user, revise?.messageId))?.msg?.draft;
    if (draft?.kind === "document") return reviseSource(academyId, user, { from, document: draft });
    if (draft?.kind === "activity") return reviseSource(academyId, user, { from, activity: draft });
    return null;
  }
  if (doc) return { kind: "document", title: textOf(doc.title), text: `# ${textOf(doc.title)}\n\n${String(doc.content || "")}`, from };
  if (act) return { kind: "activity", title: textOf(act.title), text: activitySourceText(act), from };
  return null;
};

/** 넓힌 일(응답·학습계획서·양식·그림·웹 조사)의 요청 턴. 다시 돌릴 재료는 replay로 넘겨 턴 처리기가 숨겨 저장한다. */
const kindTurn = async ({ academyId, user, seasonId, mode, message, history, context }, deps) => {
  // said는 선생님 말 줄의 배열이다. 글자로 그대로 끼우면 쉼표로 이어져 「선생님 요청」·카드 제목이 됐다(2026-12-22 #DPNVR).
  const said = askFromConversation(message, history).said.join("\n");
  const people = await (deps.people || schoolPeople)(academyId, seasonId);
  const code = (deps.code || newTaskCode)();
  const built = await buildKindRequest({ academyId, user, seasonId, kind: mode.kind, mode, message, history, context, said, code, people }, deps);
  if (built.direct) return built.direct;
  return plain(`AI 작업 요청을 만들었어요.${hiddenNote(built.masked)}`, { aiTask: built.aiTask, ...(built.replay ? { aiTaskReplay: built.replay } : {}) });
};

/**
 * 「AI 작업 요청」을 켜고 보낸 턴: 모델 없이 요청을 꾸린다.
 * @param {object} p mode: { kind: "document"|"activity", revise?: { from: "draft"|"screen", messageId?, document?, activity? } }
 * @param {object} [deps] 시험용: { isStudent, studentNames, guidelines, findSource, code }
 */
export const buildAiTaskTurn = async ({ academyId, user, seasonId, mode = {}, message, history, context = {} }, deps = {}) => {
  if (await (deps.isStudent || isStudentIn)(academyId, user, seasonId)) return plain(STUDENT_TEXT);
  if (AI_TASK_KINDS[mode.kind] && AI_TASK_KINDS[mode.kind].via !== "reader" && !mode.revise) return kindTurn({ academyId, user, seasonId, mode, message, history, context }, deps);
  let source = null;
  if (mode.revise) {
    source = await (deps.findSource || reviseSource)(academyId, user, mode.revise);
    if (!source) return plain(NO_SOURCE_TEXT);
  }
  const kind = source?.kind || (isAiTaskKind(mode.kind) ? mode.kind : "document");
  const code = (deps.code || newTaskCode)();
  const people = await (deps.people || schoolPeople)(academyId, seasonId);
  const guidelines = await (deps.guidelines || schoolGuidelines)(academyId, seasonId, kind);
  const { lines, said } = askFromConversation(message, history);
  // 자료는 글 하나에 싣는다. 크기가 묶음 한 칸 상한(PART_MAX)을 넘는 것만 파일로 따로 보낸다(2026-12-20 1a).
  const extra = [];
  const files = [];
  const cut = [];
  const carry = (label, fileName, role, text) => {
    if (text.length <= PART_MAX) return extra.push({ label, text });
    if (text.length > SOURCE_MAX) cut.push(label);
    files.push({ name: fileName, text: clip(text, SOURCE_MAX), role });
  };
  if (source) carry(kind === "activity" ? "지금 활동" : "지금 문서", kind === "activity" ? "지금 활동.txt" : "지금 문서.txt", "source", source.text);
  else extra.push(screenMaterial(context));
  for (const att of Array.isArray(context.attachments) ? context.attachments : []) {
    if (att?.kind !== "text" || !textOf(att.text)) continue;
    const name = textOf(att.name).replace(/\.[^.]+$/, "") || "첨부";
    carry(`첨부: ${name}`, `${name}.txt`, "attachment", String(att.text));
  }
  const built = assembleRequest({ code, ...readerParts({ kind, lines, revise: source ? { title: source.title } : null, extra, guidelines }) });
  if (built.missing) return plain(missingText(built.missing));
  const aliases = {};
  const ask = hideOutgoing(built.text, people, aliases);
  let masked = ask.masked;
  for (const file of files) {
    const body = hideOutgoing(file.text, people, aliases);
    masked += body.masked;
    file.text = body.text;
  }
  const title = hideOutgoing(source ? `${source.title || AI_TASK_KINDS[kind].label} 고치기` : taskTitle(said, AI_TASK_KINDS[kind].label), people, aliases).text;
  const clipped = cut.length ? ` ${cut.join(", ")} 파일은 길어서 앞부분 ${SOURCE_MAX.toLocaleString("ko-KR")}자만 실었어요.` : "";
  return plain(`AI 작업 요청을 만들었어요.${hiddenNote(masked)}${clipped}`, {
    aiTask: { code, kind, title, text: ask.text, sections: built.sections, files, ...(source ? { revise: source.from } : {}), createdAt: new Date().toISOString() },
    aiTaskReplay: { aliases },
  });
};

/**
 * 가져온 답변을 초안으로 읽는다(모델 없음).
 * @returns {{ result: object } | { error: string }}
 */
export const readAiTaskAnswer = async ({ academyId, user, task, text, schoolId, partial = null, image = "", replay = null, conversationId = "", timeZone }, deps = {}) => {
  const kind = await readKindAnswer({ academyId, user, task, text, image, replay, conversationId }, deps);
  if (kind) return kind;
  const raw = restoreAliases(String(text ?? ""), replay?.aliases); // 바꿔 보낸 사람 이름과 연락처를 되돌린다
  const refine = task?.revise === "screen";
  if (task?.kind === "activity") {
    const parsed = parseActivityDraftResponse(cleanAnswer(raw));
    if (!parsed) return { error: "활동 JSON을 찾지 못했어요. 앱의 답변 전체를 복사했는지 봐 주세요." };
    const formType = parsed.settings?.quizMode ? "quiz" : "general";
    const draft = normalizeActivityDraft(parsed, { formType, zone: timeZone, known: Object.keys(replay?.aliases || {}).join("\n") }); // 시간대 없는 열림·마감 시각은 학교 시간대로(없으면 서울)
    if (!draft.fields?.length) return { error: "활동 문항을 읽지 못했어요. 앱에 작성 규칙의 모양대로 다시 달라고 해 주세요." };
    const full = { kind: "activity", writeMode: refine ? "refine" : "create", formType, title: draft.title || task.title, description: draft.description, fields: draft.fields, settings: draft.settings, rubrics: draft.rubrics, source: "aiTask" };
    const read = activityRead(full);
    const guessed = (Array.isArray(parsed.fields) ? parsed.fields : []).filter((f) => readActivityFieldType(f).guessed).length;
    const typeNote = guessed ? ` 문항 ${guessed}개는 종류 이름이 달라 가까운 종류로 읽었으니 봐 주세요.` : "";
    const summary = `AI가 쓴 활동 초안을 받았어요. ${read}${particle(read, "을/를")} 읽었어요.${typeNote} 확인을 눌러야 저장돼요.`;
    const attached = await (deps.attach || attachApplyConfirmation)({ academyId, actorId: user._id, schoolId, skillId: SKILL_IDS.ACTIVITY_DRAFT, request: task.title, draft: full, summary });
    return { result: { ...plain(summary), skill: SKILL_IDS.ACTIVITY_DRAFT, draft: attached.draft, confirmation: attached.confirmation } };
  }
  const doc = readDocumentAnswer(raw, { partial: textOf(partial?.content) });
  if (doc.error) return { error: doc.error };
  if (doc.docType === "web" && !doc.complete) {
    // 앱이 긴 HTML을 끝까지 못 쓰고 끊은 답. 망가진 페이지를 초안으로 놓지 않고, 앞부분을 두었다가 이어 받은 답을 붙인다.
    const summary = `웹 문서 끝이 잘려 왔어요(${doc.read}, 끝맺는 줄이 없어요). 앱에 「이어서 써 줘」라고 한 뒤 이어진 답을 다시 가져오시면 앞부분에 붙여요.`;
    return { result: plain(summary), partial: { content: doc.content, title: doc.title } };
  }
  const kindName = doc.docType === "web" ? "웹 문서" : "문서";
  const summary = `AI가 쓴 ${kindName} 초안을 받았어요. ${doc.read}${particle(doc.read, "을/를")} 읽었어요.`;
  const draft = { kind: "document", writeMode: refine ? "refine" : "create", docType: doc.docType || "general", title: doc.title, content: doc.content, source: "aiTask" };
  return { result: { ...plain(summary), skill: SKILL_IDS.DOCUMENT_DRAFT, draft } };
};

/** 채팅에 「[Altsis #코드]」째 붙여 보낸 말이면 그 대화의 요청을 찾는다. */
export const findTaskByCode = async (academyId, conversationId, code) => {
  if (!code || !mongoose.isValidObjectId(String(conversationId || ""))) return null;
  return AlterMessage(academyId).findOne({ conversation: conversationId, role: "assistant", isDeleted: false, "aiTask.code": code }).select("+aiTaskPartial +aiTaskReplay").lean();
};

/** 답변을 받은 때를 요청에 적는다(카드가 「받았어요」로 바뀐다). */
export const markAnswered = (academyId, messageId) =>
  AlterMessage(academyId).updateOne({ _id: messageId }, { $set: { "aiTask.answeredAt": new Date().toISOString() }, $unset: { aiTaskPartial: 1 } });

/** 끝이 잘려 온 웹 문서 앞부분을 요청에 둔다(이어 받은 답을 붙일 곳). */
export const savePartial = (academyId, messageId, partial) =>
  AlterMessage(academyId).updateOne({ _id: messageId }, { $set: { aiTaskPartial: partial } });

/** 받은 답을 요청에 적는다: 다 받았으면 받은 때, 끝이 잘렸으면 앞부분. 다 받았는지 돌려준다. */
export const recordAnswer = async (academyId, messageId, read) => {
  if (read.partial) await savePartial(academyId, messageId, read.partial);
  else await markAnswered(academyId, messageId);
  return !read.partial;
};

/**
 * 턴 처리기의 갈림: 요청 만들기(모드를 켠 턴) 또는 답변 받기(답변 표시를 붙인 말). 둘 다 아니면 null.
 */
export const aiTaskTurn = async ({ academyId, user, seasonId, conversationId, mode, message, history, context }) => {
  // 계획 카드의 「AI 작업 요청」: 단추 이름이 아니라 처음 요청과 그 앞 대화로 요청을 짓는다(「진행」과 같은 계획, agent/planReply.js).
  const planned = mode ? planAiTaskFrom(message, history) : null;
  if (mode) return buildAiTaskTurn({ academyId, user, seasonId, mode, message: planned?.request ?? message, history: planned?.before ?? history, context });
  const code = answerCodeIn(message);
  if (!code) return null;
  const msg = await findTaskByCode(academyId, conversationId, code);
  if (!msg?.aiTask) return null;
  const read = await readAiTaskAnswer({ academyId, user, task: msg.aiTask, text: message, partial: msg.aiTaskPartial, replay: msg.aiTaskReplay, conversationId });
  if (read.error) return plain(read.error);
  await recordAnswer(academyId, msg._id, read);
  return read.result;
};
