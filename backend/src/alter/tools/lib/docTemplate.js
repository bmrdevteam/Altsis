/**
 * 문서를 새로 써 달라는 말이면 쓸 틀을 턴 앞에 찾아 준다: 학교(나만·아카데미)에 저장된 같은 종류의 문서 템플릿, 없으면 기본 틀(잴 때 나아진 종류만).
 * 가정통신문·보고서·수업안은 기본 틀 대신 잘 쓴 견본 한 편을 준다(core/exemplars.js).
 * 틀이 있으면 모델은 꼴을 정하지 않고 채우기만 한다(core/docSkeletons.js). write_document의 preread다.
 * 다른 학원이 「전체」로 나눈 템플릿은 우리 학교 꼴이 아니라 여기서 고르지 않는다(이름을 말하면 find_templates로 쓴다).
 */
import { BOARD_POST } from "../../../constants/templates.js";
import { findVisibleTemplate } from "../../../services/templates.js";
import { isBriefRequest } from "../../core/docContracts.js";
import { keepChoicesNote } from "../../core/givenChoices.js";
import { docKindName, docKindOf, readerNoteOf, skeletonOf } from "../../core/docSkeletons.js";
import { exemplarNote } from "../../core/exemplars.js";
import { asksToWrite, postsToBoard } from "../../routing/rules/intent.js";
import { designOf, MARK_RULE } from "./openDesign.js";
import { docOf } from "./templateDoc.js";
import { loadTemplates } from "./templateFind.js";
import { docResponseReadingText } from "../../../services/docResponseText.js";

const TEXT_MAX = 1100;
/** 꾸민 템플릿은 덩어리마다 번호가 있어 잘라 싣지 않는다. 이보다 길면 글만 앞부분을 싣는다. */
const DESIGNED_MAX = 5000;
/** 견본은 중간에 자르면 본받을 것이 사라지므로 통째로 싣는다. */
const EXEMPLAR_MAX = 8000;
const TEMPLATE = "템플릿";

const RULE =
  "사용자가 꼴이나 항목을 정했으면 그것이 먼저입니다. 틀의 제목·표·순서를 지키고 줄은 필요한 만큼 늘립니다. 여러 차시·여러 형이면 차시·형마다 이 틀을 되풀이합니다. 받은 자료로 채울 수 없는 줄이나 갈래는 빈칸으로 남기지 말고 빼세요. 사용자에게 할 말(확인할 점, 빠진 정보)은 문서가 아니라 답에 씁니다.";

/** 2026-12-28 teacher 24차 tc-test-items: 정답 보기가 굵은 글씨이고 해설이 문항마다 붙어, 학생에게 나눠 주려면 다시 편집해야 했다. */
const FOR_STUDENTS =
  "문항은 학생에게 그대로 나눠 줄 수 있게 씁니다. 보기의 정답을 굵게 하거나 표시하지 말고, 문항 밑에 해설·모범 답안·채점 기준을 붙이지 마세요. 정답·해설·모범 답안·채점 기준은 모두 문서 끝의 「정답과 해설 (교사용)」에 번호대로 모읍니다.";
/** 2026-12-26 측정: 영어 A·B형 문서 넷의 객관식 정답이 모두 ②②②였다. 문항을 다시 쓰는 턴에도 싣는다. */
const SPREAD_KEYS = "객관식 문항은 정답 번호가 한 번호에 몰리지 않게 보기 순서를 섞고, 여러 형이면 형마다 정답 배열을 다르게 하세요.";
const EXAM_NOTE = "말한 학년의 그 단원에서 배우는 개념과 공식으로만 내세요. 이름이 이어지는 내용이라도 뒤 학년에서 배우는 것이면 내지 않습니다.";
/** 2026-12-28 teacher 24차: 모둠마다 2분 발표를 7분에, 모둠마다 5분 토론을 18분에 넣었다(tc-lesson-next·tc-doc-append). */
const LESSON_NOTE =
  "모둠이 차례로 하는 발표·토론은 모둠 수에 한 모둠의 시간을 곱한 값이 그 단계의 시간 안에 들어야 합니다. 넘으면 동시에 하게 하거나(옆 모둠과 짝 발표, 갤러리 워크) 일부 모둠만 발표한다고 적으세요. 모둠 수를 모르면 6모둠으로 셈합니다.";
const KIND_NOTES = Object.freeze({ exam: `${FOR_STUDENTS}\n${EXAM_NOTE}`, "lesson-plan": LESSON_NOTE });
const withKindNote = (kind, facts, text) => [facts, KIND_NOTES[kind], kind === "exam" && (keepChoicesNote(text) || SPREAD_KEYS)].filter(Boolean).join("\n");

/** 같은 종류의 학교 템플릿 하나. 여럿이면 새로 고친 것(loadTemplates가 새것부터 준다). */
const schoolTemplate = async (ctx, kind) => {
  const rows = (await loadTemplates(ctx, { ours: true })).filter((row) => row.kind === BOARD_POST && docKindOf(row.title) === kind);
  return rows.length ? findVisibleTemplate(ctx.user, String(rows[0]._id)) : null;
};

/** 이 종류의 학교 템플릿이 있는가. 못 읽었으면 있다고 보아 문서 스킬에 맡기지 않는다(runners/chat/docDelegate.js). */
export const hasSchoolTemplate = async (ctx, kind) => Boolean(await schoolTemplate(ctx, kind).catch(() => true));

const loadKindTemplate = async (ctx, message) => {
  const text = String(message || "");
  // 템플릿을 말한 턴은 find_templates가 한다. 보드 글은 write_post가 쓴다.
  if (text.includes(TEMPLATE) || !asksToWrite(text) || isBriefRequest(text) || postsToBoard(text)) return "";
  const kind = docKindOf(text);
  if (!kind) return "";
  // 꾸민 문서를 열어 두고 쓰는 턴은 그 문서가 틀이다(openDesign.js).
  if (ctx?.docDesign) return withKindNote(kind, "", text);
  // 앞에서 만든 같은 종류의 문서가 있으면 그 문서의 꼴을 지킨다.
  if (ctx?.priorDoc && docKindOf(ctx.priorDoc.title) === kind) return withKindNote(kind, "", text);
  const saved = await schoolTemplate(ctx, kind).catch(() => null);
  const source = saved ? docOf(saved).content : "";
  const design = designOf(source);
  const designed = Boolean(design && ctx?.turnFacts && design.outline.length <= DESIGNED_MAX);
  if (designed) ctx.turnFacts.templateDesign = design; // 다 쓴 문서에 이 템플릿의 디자인을 입힌다
  const content = designed ? design.outline : docResponseReadingText(source).slice(0, TEXT_MAX);
  if (content) {
    return {
      facts: withKindNote(
        kind,
        `이번 문서는 우리 학교 템플릿의 틀로 씁니다(틀은 아래 자료의 write_document 칸). ${RULE} 답에 어느 템플릿의 틀로 썼는지 한 번 밝히세요.${designed ? ` ${MARK_RULE}` : ""}`,
        text,
      ),
      dataMax: DESIGNED_MAX,
      data: `템플릿 「${saved.title}」의 틀:\n${content}`,
    };
  }
  const exemplar = exemplarNote(text);
  if (exemplar) return { facts: withKindNote(kind, exemplar, text), factsMax: EXEMPLAR_MAX };
  const skeleton = skeletonOf(kind);
  return withKindNote(kind, skeleton ? `이번 문서(${docKindName(kind)})는 아래 틀로 씁니다. ${RULE}\n${skeleton}` : "", text);
};

/**
 * @returns {Promise<string | { facts: string, data: string, dataMax: number }>} data는 다른 사람이 쓴 템플릿 글이라 데이터 칸으로 싣는다(agent/toolPrereads.js).
 */
export const loadDocTemplate = async (ctx, message) => {
  const found = await loadKindTemplate(ctx, message);
  const reader = asksToWrite(String(message || "")) ? readerNoteOf(message) : "";
  if (!reader) return found;
  const join = (facts) => [facts, reader].filter(Boolean).join("\n");
  return typeof found === "string" ? join(found) : { ...found, facts: join(found.facts) };
};
