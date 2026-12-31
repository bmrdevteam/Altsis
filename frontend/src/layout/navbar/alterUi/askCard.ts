import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { AI_TASK_NAME, aiTaskName, KIND_LABEL, type TAiTaskKind } from "./aiTask";
import { skillDisplayName } from "./draftLabels";
import { hasHangul, koreanScreen, sayText, type TSay } from "./say";
import words from "./serverWords.json";

/** 에이전트가 되묻는 선택지 카드(ask_user). 대화 안에 문장 + 작은 선택지로 보인다. */
export type TAlterAskCard = {
  id?: string;
  question: string;
  /**
   * 고르는 데 필요한 사실 한 줄(서버 ask_user가 붙임: 후보 수, 지금 설정 값). 보기 위에 보인다.
   * 전에는 이 값을 버려 "후보가 17명이라 6명만 보기로 보입니다"가 화면에 나오지 않았다(#796).
   */
  facts?: string;
  /** 시스템(도구)이 만든 카드의 질문·사실 줄 종류(서버 core/say.js). Alter가 지은 카드에는 없고, 그 글은 그대로 보인다. */
  i18n?: { question?: TSay; facts?: TSay };
  /** ref: 보기가 가리키는 대상 id. 화면에 보이지 않고, 다음 턴 기록에만 남는다(#772). */
  /** i18n: 도구가 만든 보기의 이름·설명 종류. 화면 이름만 바꾸고, 누르면 보내는 값은 label 그대로다. */
  options: { label: string; description?: string; ref?: string; skill?: string; i18n?: { label?: TSay; description?: TSay } }[];
  multiple?: boolean;
  allowText?: boolean;
  /** "알아서 정해 줘" 버튼을 함께 보인다(서버 core/decideForMe.js). */
  decideForMe?: boolean;
  /** 계획 카드의 「AI 작업 요청」으로 맡길 결과물(서버 agent/agentPlan.js planAiTaskKind). 없으면 단추가 없다. */
  aiTask?: TAiTaskKind;
  /** 계획 카드 줄(서버 agent/agentPlan.js planRows, 시안 「에이전트 계획」): 할 일·자리·자료. 있으면 질문 자리에 할 일을 보이고, 단계는 질문 글의 나머지 줄에서 읽는다. */
  plan?: { task: string; place?: string; sources?: string };
};

/** 서버 core/decideForMe.js와 같은 글자. 누르면 이 말을 보내고, 그 턴은 다시 묻지 않는다. */
export const DECIDE_FOR_ME_LABEL = "알아서 정해 줘";
export const DECIDE_FOR_ME_TEXT = "알아서 정해 주세요";

const planRowsOf = (value: unknown): { plan?: TAlterAskCard["plan"] } => {
  const row = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const clip = (v: unknown, max: number) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
  const task = clip(row.task, 60);
  if (!task) return {};
  const place = clip(row.place, 40);
  const sources = clip(row.sources, 40);
  return { plan: { task, ...(place ? { place } : {}), ...(sources ? { sources } : {}) } };
};

/** 챗봇·스킬 칩이 에이전트로 넘기는 카드(서버 routes/alterTurnSkill.js handoffAsk). */
export const isHandoffAsk = (ask: unknown): boolean => String((ask as TAlterAskCard | null)?.id || "").startsWith("handoff-");

/** 넘김 카드에서 에이전트를 쓰지 않는 보기(서버 core/handoffWords.js HANDOFF_STAY)를 골랐는가. 그 답은 챗봇이 받는다. */
export const staysInChat = (ask: unknown, answer: string): boolean =>
  isHandoffAsk(ask) &&
  (ask as TAlterAskCard).options.some(({ label }) => (words.askWord as Record<string, string>)[label] === "handoffStay" && answer.startsWith(label));

type TAskOption = TAlterAskCard["options"][number];
type TAskWord = keyof typeof words.askWord;
const isAskWord = (text: string): text is TAskWord => Object.prototype.hasOwnProperty.call(words.askWord, text);
const askWord = (text: TAskWord) => i18n.t(`alter:askWord.${words.askWord[text]}` as "alter:askWord.planGo");
/**
 * 시스템(코드)이 만든 카드인가: 계획 카드(서버 agent/agentPlan.js `plan-`)와 챗봇의 모드 넘김 카드(routes/alterTurnSkill.js `handoff-`).
 * 이 카드의 물음과 단추 글은 서버의 고정 글이고 **다음 요청을 읽는 표시**이기도 하다 — 보내고 기록하는 값은 그 글자 그대로 두고,
 * 다른 언어 화면은 보이는 이름만 대응표(serverWords.json의 askWord)로 바꾼다. Alter가 지은 카드의 글은 건드리지 않는다.
 */
const systemAsk = (card: Pick<TAlterAskCard, "id"> | null | undefined) => /^(plan|handoff)-/.test(String(card?.id || ""));
/** 시스템 카드의 물음: 고정 글로 시작하면 그 글만 화면 언어로(뒤의 단계 글은 Alter가 지은 글이라 그대로). 아니면 빈 글자. */
const systemQuestion = (card: Pick<TAlterAskCard, "id" | "question">): string => {
  if (!systemAsk(card)) return "";
  const head = Object.keys(words.askWord).find((word) => card.question === word || card.question.startsWith(`${word} `) || card.question.startsWith(`${word}\n`));
  return head && isAskWord(head) ? `${askWord(head)}${card.question.slice(head.length)}` : "";
};

/** 카드의 질문·사실 줄. 한국어 화면과 Alter가 지은 카드는 글 그대로, 시스템이 만든 카드는 다른 언어 화면에서 그 종류의 글로. */
export const askQuestionText = (card: Pick<TAlterAskCard, "id" | "question" | "i18n">) =>
  koreanScreen() ? card.question : sayText(card.i18n?.question) || systemQuestion(card) || card.question;
/**
 * 보기 단추에 보일 이름. **누르면 보내는 값은 option.label 그대로다**(서버가 그 글자로 다음 요청을 읽는다).
 * 한국어 화면은 서버 글 그대로. 다른 언어 화면은 스킬 칩 보기면 그 스킬 이름, 시스템 카드의 고정 단추면 사전 글.
 */
export const askOptionName = (card: Pick<TAlterAskCard, "id">, option: TAskOption): string => {
  if (koreanScreen()) return option.label;
  const skill = option.skill ? skillDisplayName(option.skill) : "";
  if (skill && skill !== option.skill && !hasHangul(skill)) return skill;
  return sayText(option.i18n?.label) || (systemAsk(card) && isAskWord(option.label) ? askWord(option.label) : option.label);
};
/** 보기 설명. 도구가 종류를 붙인 설명만 다른 언어 화면에서 그 글로, 그 밖(Alter가 지은 설명·사용자 자료)은 그대로. */
export const askOptionDesc = (option: TAskOption): string => (koreanScreen() ? option.description || "" : sayText(option.i18n?.description) || option.description || "");
/**
 * 카드의 단추를 눌러 생긴 내 말풍선에 보일 글. 대화와 Alter에 가는 기록에는 누른 값(한국어) 그대로 남고, 그릴 때만 바꾼다.
 * before는 바로 앞 답의 카드. 직접 쓴 말이나 Alter가 지은 카드의 보기는 그대로다.
 */
export const askAnswerShown = (content: string, before: TAlterAskCard | null | undefined): string => {
  if (koreanScreen() || !before) return content;
  const said = content.trim();
  if (said === AI_TASK_NAME && before.aiTask) return aiTaskName();
  const option = before.options.find((one) => one.label === said && (systemAsk(before) || one.i18n?.label));
  return option ? askOptionName(before, option) : content;
};
/**
 * 대화 목록의 미리보기(마지막 내 말). 시스템 카드의 단추를 누른 말(「진행」「에이전트로」「알아서 정해 주세요」)이면 다른 언어 화면에서
 * 그 단추의 이름으로 그린다 — 목록에는 앞의 카드가 없어 askAnswerShown이 닿지 않는다. 저장된 값과 그 밖의 글은 그대로다.
 */
export const listPreviewShown = (preview: string | undefined): string => {
  const said = String(preview || "").trim();
  if (koreanScreen() || !said) return preview || "";
  if (said === DECIDE_FOR_ME_TEXT) return i18n.t("alter:ask.decideForMe");
  return isAskWord(said) && !said.endsWith("?") ? askWord(said) : preview || "";
};
export const askFactsText = (card: Pick<TAlterAskCard, "facts" | "i18n">) => (koreanScreen() ? card.facts || "" : sayText(card.i18n?.facts) || card.facts || "");

/** 서버가 준 값을 카드 모양으로 확인한다. 모양이 틀리면 카드를 보이지 않는다. */
export const askCardOf = (value: unknown): TAlterAskCard | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const question = String(raw.question || "").trim();
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((item) => {
      const row = (item || {}) as Record<string, unknown>;
      const label = String(row.label || "").trim();
      const description = String(row.description || "").trim();
      const ref = String(row.ref || "").trim();
      // 챗봇 넘김 카드의 스킬 칩 보기(서버 routes/alterTurnSkill.js screenSkillOffer): 누르면 그 칩의 계획 카드를 띄운다.
      const skill = /^[a-z][a-z-]{1,40}$/.test(String(row.skill || "")) ? String(row.skill) : "";
      const said = row.i18n && typeof row.i18n === "object" ? (row.i18n as TAskOption["i18n"]) : undefined;
      return label
        ? { label, ...(description ? { description } : {}), ...(ref ? { ref } : {}), ...(skill ? { skill } : {}), ...(said ? { i18n: said } : {}) }
        : null;
    })
    .filter((item): item is TAskOption => !!item)
    .slice(0, 6);
  // 보기 하나도 카드가 된다(응답 초안의 「견본으로 먼저 써 줘」, 챗봇의 「에이전트로」).
  if (!question || options.length < 1) return null;
  const facts = String(raw.facts || "").replace(/\s+/g, " ").trim().slice(0, 300);
  return {
    ...(raw.id ? { id: String(raw.id) } : {}),
    question,
    ...(facts ? { facts } : {}),
    ...(raw.i18n && typeof raw.i18n === "object" ? { i18n: raw.i18n as TAlterAskCard["i18n"] } : {}),
    options,
    multiple: raw.multiple === true,
    allowText: raw.allowText !== false,
    ...(raw.decideForMe === true ? { decideForMe: true } : {}),
    ...(typeof raw.aiTask === "string" && Object.hasOwn(KIND_LABEL, raw.aiTask) ? { aiTask: raw.aiTask as TAiTaskKind } : {}),
    ...planRowsOf(raw.plan),
  };
};

/** 고른 답을 사용자 메시지 한 줄로 만든다. 아무것도 없으면 빈 문자열. */
export const askAnswerText = (selected: string[], text: string): string => {
  const picked = selected.map((s) => s.trim()).filter(Boolean);
  const extra = text.trim();
  if (!picked.length) return extra;
  return extra ? `${picked.join(", ")} — ${extra}` : picked.join(", ");
};

/**
 * 되묻기 카드가 보인 보기를 모델 기록에 남길 한 줄. 사용자가 고른 답은 보기 이름만 오므로, 보기마다 가리킨
 * 대상(ref)을 함께 적어 둬야 다음 턴이 그 대상을 다시 찾지 않는다(#772: 고른 "댓글이 달린 글"을 제목으로 재검색).
 */
const ASK_HISTORY_HEAD = "[보인 보기]";
export const askHistoryLine = (ask: TAlterAskCard | null | undefined): string => {
  if (!ask?.options?.length) return "";
  const items = ask.options.map((o) => (o.ref ? `${o.label}(ref ${o.ref})` : o.label));
  return `${ASK_HISTORY_HEAD} ${items.join(" / ")}`;
};

/**
 * Alter의 답을 그릴 때 기록용 보기 줄을 뗀다. 이 줄은 모델에 보내는 기록에만 붙는데, 모델이 따라 써서 답 끝에
 * 「[보인 보기] 진행」이 보인 적이 있다(#2728). 새 답은 서버가 떼고(agent/pendingCard.js), 이미 저장된 답은 여기서 뗀다.
 */
export const withoutAskHistory = (content: string): string =>
  content.includes(ASK_HISTORY_HEAD)
    ? content.split("\n").map((line) => (line.includes(ASK_HISTORY_HEAD) ? line.slice(0, line.indexOf(ASK_HISTORY_HEAD)).trimEnd() : line)).join("\n").replace(/\n{3,}/g, "\n\n").trim()
    : content;

/** 이 답 메시지 바로 앞의 사용자 말(넘김 카드의 스킬 칩 보기를 누르면 그 말로 계획 카드를 띄운다). */
export const askedBefore = (messages: { id: string; role: string; content?: string }[], messageId: string): string => {
  const at = messages.findIndex((m) => m.id === messageId);
  for (let i = at - 1; i >= 0; i -= 1) if (messages[i].role === "user") return String(messages[i].content || "").trim();
  return "";
};

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
/** 예전에 저장한 질문의 글자 한도. 이보다 긴 질문은 앞부분만 남아 있다. */
const OLD_QUESTION_LIMIT = 200;

/**
 * 답 글이 카드의 질문으로 끝나면 그 부분을 떼어 카드로 보낸다(질문이 두 번 보이지 않게).
 * 예전에 저장한 질문은 줄이 이어 붙고 끝이 잘려 있으므로, 띄어쓰기를 맞춰 견주고 줄이 살아 있는 답 글 쪽을 질문으로 쓴다.
 */
export const splitAskQuestion = (content: string, ask: TAlterAskCard | null | undefined): { text: string; card: TAlterAskCard | null } => {
  if (!ask) return { text: content, card: null };
  const text = content.trimEnd();
  const shown = askQuestionText(ask);
  for (const question of [ask.question, shown]) {
    if (text.endsWith(question)) return { text: text.slice(0, -question.length).trimEnd(), card: ask };
    const asked = oneLine(question);
    const cut = asked.length >= OLD_QUESTION_LIMIT - 1;
    const lines = text.split("\n");
    let tail = "";
    for (let at = lines.length - 1; at >= 0 && tail.length < asked.length + 1000; at -= 1) {
      tail = oneLine(`${lines[at]} ${tail}`);
      if (tail === asked || (cut && tail.startsWith(asked))) {
        return { text: lines.slice(0, at).join("\n").trimEnd(), card: { ...ask, question: lines.slice(at).join("\n") } };
      }
    }
  }
  return { text: content, card: ask };
};

/** 카드 이름으로 읽히는 길이. 이보다 길면 이름이 아니라 내용이다. */
const TITLE_MAX = 60;
/**
 * 질문을 카드의 이름과 내용으로 나눈다. 이름은 짧은 한 문장이고, 나머지(물을 것의 목록·상황 설명)는 카드 안에 보통 글로 보인다.
 * 여러 줄이면 첫 줄이, 한 줄이면 물음표로 끝나는 마지막 문장이 이름이다.
 */
export const askParts = (question: string): { title: string; body: string[] } => {
  const lines = question.split("\n").map((line) => line.trim()).filter(Boolean);
  const parts = lines.length > 1 || question.length <= TITLE_MAX / 2 ? lines : (lines[0] || "").replace(/([.!?。？！])\s+/g, "$1\n").split("\n");
  const at = lines.length > 1 ? 0 : Math.max(0, parts.map((one) => /[?？]$/.test(one)).lastIndexOf(true));
  const title = parts[at] || "";
  if (title.length > TITLE_MAX) return { title: i18n.t("alter:ask.title"), body: lines };
  const rest = parts.filter((_, index) => index !== at);
  return { title, body: lines.length > 1 || !rest.length ? rest : [rest.join(" ")] };
};
