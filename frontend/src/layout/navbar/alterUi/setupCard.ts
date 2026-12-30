import i18n from "i18n";
import { TAlterSkillId } from "contexts/alterContext";
import type { PrepKind } from "./draftUi";
import type { TSearchSeasonScope } from "./types";
import { asksInsteadOfDrafting } from "./resolveSendSkill";

/**
 * 설정 카드(대화 속 prep 카드)의 순수 로직.
 * 서버 계약: POST /api/ai/alter 의 선택 필드 `setup` (docs/plans/2026-12-10-alter-agent-style-settings-cards.md §2.7)
 */

export type TAlterSetupOptionKey =
  | "seasonScope"
  | "writeMode"
  | "docType"
  | "formType"
  | "deckMode"
  | "deckMood"
  | "deckPictures"
  | "sheetPlace"
  | "look"
  | "scope"
  | "fillEmptyOnly"
  | "targetFields"
  | "contextFields"
  | "targetFieldCount"
  | "studentCount"
  | "guidelineCount"
  | "learningCount";

export type TAlterSetupOption = {
  key: TAlterSetupOptionKey;
  label: string;
  value: string;
};

/** 사용자 메시지에 붙어 저장되는 설정 요약 (서버가 정리한 값과 같은 모양) */
export type TAlterSetup = {
  skill: string;
  prepKind: string;
  title: string;
  parts: string[];
  options: TAlterSetupOption[];
  guidelineIds: string[];
};

type ActivePrepKind = NonNullable<PrepKind>;

/** 서버 normalizeAlterSetup 과 같은 길이·개수 제한 */
export const SETUP_LIMITS = {
  title: 40,
  part: 40,
  parts: 8,
  options: 12,
  optionLabel: 30,
  optionValue: 80,
  guidelineIds: 30,
} as const;

export const SETUP_CARD_TITLE: Record<ActivePrepKind, string> = {
  search: "검색 준비",
  syllabus: "수업 계획 초안",
  evaluation: "평가 초안",
  archive: "기록 초안",
  document: "문서 초안",
  "document-review": "문서 점검",
  "form-response": "응답 초안",
  activity: "활동 초안",
  form: "양식 초안",
  deck: "발표",
  sheet: "시트",
  site: "홈페이지",
  "assessment-grade": "채점 초안",
};

/** 카드 머리에 보이는 이름(언어에 따라). SETUP_CARD_TITLE은 설정 기록에 저장되는 값이라 그대로 둔다. */
export const setupCardTitle = (prepKind: ActivePrepKind) => i18n.t(`alter:setupTitle.${prepKind}`);

/** 시작 단추에 보이는 말. 무엇을 쓰는지는 바로 옆 이름에 있다. */
export const setupGoName = (prepKind: ActivePrepKind) => {
  if (prepKind === "search" || prepKind === "deck" || prepKind === "sheet" || prepKind === "site" || prepKind === "form" || prepKind === "activity") return i18n.t(prepKind === "search" ? "alter:setup.go.search" : "alter:setup.go.make");
  if (prepKind === "document-review") return i18n.t("alter:setup.go.review");
  return i18n.t(prepKind === "assessment-grade" ? "alter:setup.go.grade" : "alter:setup.go.write");
};

/** prepKind ↔ 실행 skill (서버가 짝을 검사한다) */
export const PREP_KIND_SKILL: Record<ActivePrepKind, TAlterSkillId> = {
  search: "search",
  syllabus: "syllabus-draft",
  evaluation: "evaluation-draft",
  archive: "archive-draft",
  document: "document-draft",
  "document-review": "document-review",
  "form-response": "form-response-draft",
  activity: "activity-draft",
  form: "form-draft",
  deck: "deck-draft",
  sheet: "sheet-draft",
  site: "site-draft",
  "assessment-grade": "assessment-grade",
};

/** 입력(요청문 또는 첨부)이 꼭 있어야 시작할 수 있는 prep인지 */
export const prepRequiresInput = (
  prepKind: PrepKind,
  writeMode?: string
): boolean => {
  if (prepKind === "syllabus" || prepKind === "search" || prepKind === "deck" || prepKind === "sheet" || prepKind === "site") return true;
  if (
    prepKind === "document" ||
    prepKind === "form-response" ||
    prepKind === "activity" ||
    prepKind === "form"
  ) {
    return writeMode === "create";
  }
  return false;
};

export type StartGateInput = {
  /** null이면 질문(챗봇) 모드 */
  prepKind: PrepKind;
  /** 문서·응답·활동·양식의 작성 방식 (`create` | `refine`) */
  writeMode?: string;
  /** 입력창 글 또는 첨부가 있는지 */
  hasInput: boolean;
  isWorking: boolean;
  attachUploading: boolean;
  usageLimitExceeded: boolean;
};

/**
 * 시작(보내기) 가능 여부. 입력창 보내기와 설정 카드 주 버튼이 같이 쓴다.
 * 기존 AlterPanel의 `sendDisabled`/`sendActive` 삼항식과 같은 결과다(진리표 테스트로 고정).
 */
export const canStartPrep = ({
  prepKind,
  writeMode,
  hasInput,
  isWorking,
  attachUploading,
  usageLimitExceeded,
}: StartGateInput): boolean => {
  if (usageLimitExceeded || isWorking || attachUploading) {
    return false;
  }
  if (prepKind && !prepRequiresInput(prepKind, writeMode)) return true;
  return hasInput;
};

/**
 * 입력창 보내기(버튼·Enter)가 할 일.
 * - send: 질문 모드의 보통 보내기
 * - startPrep: 설정 카드의 결과가 아직 없을 때 → 카드 주 버튼과 같은 시작
 * - refineResult: 결과가 이미 있고 그 스킬이 앞 결과를 바탕으로 고칠 수 있을 때 → 이어 쓴 말로 스킬이 그 결과를 다시 다듬는다(#2527).
 *   예전에는 챗봇으로 가 「둘째 문단만 바꿔 줘」가 문서를 고치지 않았다. 문서는 앞 초안(documentDraftBase)을, 시트는 지금 열린 시트를 바탕으로 한다.
 * - askChat: 결과가 이미 있고 그 결과를 고치는 길이 없을 때(점검·검색 등) → 결과에 대한 질문(chat)
 * - none: 보낼 수 없음 (빈 입력 등)
 */
export type ComposerAction = "none" | "send" | "startPrep" | "askChat" | "refineResult";

/**
 * 응답·평가·기록·활동 초안 뒤의 말은 에이전트가 받는다. 챗봇에는 도구가 없어 「첨부는 안들어 갔어요」·「박도윤 것만 짧게」에 직접 하라고 답했다(2026-12-30).
 * 묻기만 한 말도 있어 초안 스킬로 바로 보내지 않는다. 수업 계획은 스킬이 앞 초안에서 말한 칸만 고친다(#2953).
 */
const REFINES_RESULT: Partial<Record<string, TAlterSkillId>> = {
  "form-response": "agent", evaluation: "agent", archive: "agent", activity: "agent",
  syllabus: "syllabus-draft", document: "document-draft", sheet: "sheet-draft", deck: "deck-draft", site: "site-draft",
};
/** 결과 뒤에 이어 쓴 말을 받을 스킬. 그 결과를 고치는 길이 없으면 챗봇이다. 수업 계획에 묻기만 한 말은 계획을 다시 쓰지 않고 에이전트가 답한다. */
export const followUpSkill = (prepKind: StartGateInput["prepKind"], text = ""): TAlterSkillId =>
  prepKind === "syllabus" && asksInsteadOfDrafting(text) ? "agent" : REFINES_RESULT[prepKind || ""] || "chat";

export const composerAction = (
  input: StartGateInput & { hasResult: boolean }
): ComposerAction => {
  const { hasResult, ...gate } = input;
  const followUp = !!gate.prepKind && hasResult;
  if (!canStartPrep(followUp ? { ...gate, prepKind: null } : gate)) {
    return "none";
  }
  if (!gate.prepKind) return "send";
  if (!followUp) return "startPrep";
  return followUpSkill(gate.prepKind) === "chat" ? "askChat" : "refineResult";
};

/** 시작할 수 없을 때 카드에 보여 줄 이유. 시작할 수 있으면 null */
export const startBlockReason = (input: StartGateInput): string | null => {
  if (canStartPrep(input)) return null;
  if (input.usageLimitExceeded) return i18n.t("alter:setup.block.usage");
  if (input.isWorking) return i18n.t("alter:setup.block.working");
  if (input.attachUploading) return i18n.t("alter:setup.block.uploading");
  if (input.prepKind === "search") return i18n.t("alter:setup.block.search");
  return i18n.t("alter:setup.block.input");
};

const clip = (value: string, max: number) => {
  const s = String(value ?? "").replace(/\s+/g, " ").trim();
  return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
};

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const writeModeLabel = (mode?: string) =>
  mode === "refine"
    ? "다듬기"
    : mode === "sameText"
      ? "선택 학생 동일 문구"
      : mode === "perStudent"
        ? "학생별 차별 작성"
        : "새 작성";

/** 설정 카드에 기록할 화면 상태. 학생은 개수만 받는다(이름·id 없음). */
export type SetupSnapshot = {
  searchSeasonScope?: TSearchSeasonScope;
  writeMode?: string;
  docTypeLabel?: string;
  formTypeLabel?: string;
  deck?: { mode: string; mood: string; pictures: string };
  sheetPlace?: string;
  look?: string;
  targetLabels?: string[];
  contextLabels?: string[];
  /** 학생 범위: 미작성 행만 / 전체 */
  scope?: "empty" | "all";
  fillEmptyOnly?: boolean;
  targetFieldCount?: number;
  studentCount?: number;
  guidelineIds?: string[];
  learningIds?: string[];
};

const optionsFor = (
  prepKind: ActivePrepKind,
  s: SetupSnapshot
): TAlterSetupOption[] => {
  const out: TAlterSetupOption[] = [];
  const add = (key: TAlterSetupOptionKey, label: string, value?: string) => {
    if (value == null || value === "") return;
    out.push({ key, label, value });
  };
  const guidelineCount = (s.guidelineIds || []).length;
  const addGuidelines = () =>
    guidelineCount > 0 && add("guidelineCount", "지침", String(guidelineCount));
  const addLabels = () => {
    add("targetFields", "작성 항목", (s.targetLabels || []).join(", "));
    add("contextFields", "참고 항목", (s.contextLabels || []).join(", "));
  };
  const addScope = () =>
    s.scope && add("scope", "범위", s.scope === "empty" ? "미작성 행만" : "전체");
  const addStudents = () =>
    s.studentCount != null && add("studentCount", "학생", String(s.studentCount));

  switch (prepKind) {
    case "search":
      add(
        "seasonScope",
        "학기 범위",
        s.searchSeasonScope === "activated" ? "활성 학기 전부" : "현재 학기"
      );
      break;
    case "syllabus":
      addGuidelines();
      break;
    case "evaluation":
      addLabels();
      addScope();
      add(
        "fillEmptyOnly",
        "빈 칸만",
        s.fillEmptyOnly ? "예" : "아니요 · 종합 재작성"
      );
      addStudents();
      addGuidelines();
      break;
    case "archive":
      addLabels();
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      addScope();
      add(
        "fillEmptyOnly",
        "빈 칸만",
        s.fillEmptyOnly ? "예" : "아니요 · 덮어쓰기 가능"
      );
      addStudents();
      addGuidelines();
      break;
    case "document":
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      add("docType", "문서 종류", s.docTypeLabel);
      add("look", "스타일", s.look);
      addGuidelines();
      break;
    case "document-review": {
      addGuidelines();
      const learning = (s.learningIds || []).length;
      if (learning > 0) add("learningCount", "학습정보", String(learning));
      break;
    }
    case "form-response":
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      if (s.targetFieldCount != null) {
        add("targetFieldCount", "필드", String(s.targetFieldCount));
      }
      if (s.fillEmptyOnly) add("fillEmptyOnly", "빈 칸만", "예");
      addGuidelines();
      break;
    case "activity":
    case "form":
      add("writeMode", "작성 방식", writeModeLabel(s.writeMode));
      add("formType", "양식 종류", s.formTypeLabel);
      addGuidelines();
      break;
    case "deck":
      add("deckMode", "디자인", s.deck?.mode);
      add("look", "스타일", s.look);
      add("deckMood", "느낌", s.deck?.mood);
      add("deckPictures", "그림", s.deck?.pictures);
      break;
    case "sheet":
      add("sheetPlace", "자리", s.sheetPlace);
      add("look", "스타일", s.look);
      break;
    case "site":
      add("look", "스타일", s.look);
      break;
    case "assessment-grade":
      addScope();
      add(
        "fillEmptyOnly",
        "빈 칸만",
        s.fillEmptyOnly ? "예" : "아니요 · 덮어쓰기"
      );
      addStudents();
      break;
    default:
      break;
  }
  return out;
};

/**
 * 요청 본문 `setup`을 만든다. 서버와 같은 길이로 미리 자르므로 화면 값과 저장값이 같다.
 * skill과 prepKind가 짝이 맞지 않으면 null (서버도 버린다).
 */
export const buildSetupPayload = ({
  skill,
  prepKind,
  parts,
  snapshot,
}: {
  skill: TAlterSkillId;
  prepKind: PrepKind;
  parts: string[];
  snapshot: SetupSnapshot;
}): TAlterSetup | null => {
  if (!prepKind || PREP_KIND_SKILL[prepKind] !== skill) return null;
  const ids = [...(snapshot.guidelineIds || []), ...(snapshot.learningIds || [])];
  return {
    skill,
    prepKind,
    title: clip(SETUP_CARD_TITLE[prepKind], SETUP_LIMITS.title),
    parts: parts
      .map((p) => clip(p, SETUP_LIMITS.part))
      .filter(Boolean)
      .slice(0, SETUP_LIMITS.parts),
    options: optionsFor(prepKind, snapshot)
      .slice(0, SETUP_LIMITS.options)
      .map((o) => ({
        key: o.key,
        label: clip(o.label, SETUP_LIMITS.optionLabel),
        value: clip(o.value, SETUP_LIMITS.optionValue),
      })),
    guidelineIds: Array.from(new Set(ids))
      .filter((id) => OBJECT_ID_RE.test(id))
      .slice(0, SETUP_LIMITS.guidelineIds),
  };
};

/**
 * 서버 응답의 `setup`을 화면 값에 반영할 값으로 바꾼다.
 * 응답에 필드가 없으면(이전 서버) 화면 값을 그대로 두고, null이면 카드를 지운다.
 */
export const resolveServerSetup = (
  response: { setup?: TAlterSetup | null } | null | undefined,
  clientValue: TAlterSetup | null
): TAlterSetup | null => {
  if (!response || !("setup" in response) || response.setup === undefined) {
    return clientValue;
  }
  return response.setup ?? null;
};
