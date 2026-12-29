import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { alterErrorText } from "./alterError";
/**
 * AI 작업 요청(2026-12-19 선생님 결정, 시안 「AI 작업 요청」). 화면 코드 없이 값·공유·복사·가져오기만.
 *
 * Alter는 요청(할 일·자료·지침·모양을 담은 글 하나, 큰 자료만 파일)만 꾸리고, 나르는 일은 휴대폰 공유 창이 한다(Mintlify 「Open in ChatGPT」처럼 한 단추).
 * 지침과 돌려줄 모양은 늘 요청 글 안에 있다. 큰 자료 파일은 공유 창이 받으면 파일로, 못 받거나 복사할 때는 요청문
 * 뒤에 붙인다. 답변은 앱에서 복사한 것을 「답변 가져오기」로 읽는다(서버 services/alterAiTask.js가 초안으로 읽음).
 */
/** 맡길 수 있는 일(서버 backend/src/alter/aiTask/contract.js AI_TASK_KINDS와 같다). 교사만(2026-12-19 결정). */
export type TAiTaskKind = "document" | "activity" | "response" | "syllabus" | "form" | "deck" | "sheet" | "site" | "image" | "research";
export type TAiTaskFormType = "timetable" | "syllabus" | "print";
export type TAiTaskFile = { name: string; text: string; role?: "rules" | "source" | "attachment" };
export type TAiTask = {
  code: string;
  kind: TAiTaskKind;
  title: string;
  text: string;
  files: TAiTaskFile[];
  revise?: "draft" | "screen";
  formType?: TAiTaskFormType;
  answeredAt?: string;
  messageId?: string;
};
type TReviseContent = { document?: { title: string; content: string }; activity?: Record<string, unknown> };
export type TAiTaskMode =
  | { kind: TAiTaskKind; formType?: TAiTaskFormType; revise?: undefined; draftValues?: Record<string, unknown> }
  | { kind?: undefined; revise: ({ from: "draft" | "screen" } & TReviseContent) };

export const AI_TASK_NAME = "AI 작업 요청";
/** 계획 카드의 시작 단추(시안). 서버 alter/agent/planReply.js PLAN_GO와 같다. */
export const PLAN_GO_LABEL = "진행";
/** 계획 카드 시작 단추에 보일 이름. 한국어 화면은 서버와 같은 글자 그대로, 다른 언어 화면만 사전. */
export const planGoName = () => (i18n.language === DEFAULT_LOCALE ? PLAN_GO_LABEL : i18n.t("alter:askWord.planGo"));
/** 화면에 보이는 이름(언어에 따라). AI_TASK_NAME은 대화에 남는 값이라 따로 둔다. */
export const aiTaskName = () => i18n.t("alter:aiTask.name");
export const KIND_LABEL = { document: "aiTask.kind.document", activity: "aiTask.kind.activity", response: "aiTask.kind.response", syllabus: "aiTask.kind.syllabus", form: "aiTask.kind.form", deck: "aiTask.kind.deck", sheet: "aiTask.kind.sheet", site: "aiTask.kind.site", image: "aiTask.kind.image", research: "aiTask.kind.research" } as const satisfies Record<TAiTaskKind, string>;
export const FORM_TYPE_LABEL = { timetable: "aiTask.formType.timetable", syllabus: "aiTask.formType.syllabus", print: "aiTask.formType.print" } as const satisfies Record<TAiTaskFormType, string>;
export const formTypeLabel = (t: TAiTaskFormType) => i18n.t(`alter:${FORM_TYPE_LABEL[t]}`);
const KINDS = Object.keys(KIND_LABEL) as TAiTaskKind[];

/** 이 일을 보낼 때 쓰는 초안 스킬(화면 문맥을 그 스킬 것으로 싣는다). 없으면 평소 길. */
export const modeSkill = (mode: TAiTaskMode | null) =>
  mode?.kind === "response" ? "form-response-draft" : mode?.kind === "syllabus" ? "syllabus-draft" : mode?.kind === "form" ? "form-draft" : mode?.kind === "deck" ? "deck-draft" : mode?.kind === "sheet" ? "sheet-draft" : mode?.kind === "site" ? "site-draft" : null;

/** 계획 카드(스킬 준비)에서 「AI 작업 요청」으로 맡길 일. 바깥 AI가 받을 수 없는 스킬이면 null. */
export const planAiTaskMode = (
  prepKind: string | null,
  { refine = false, screen = null, formType }: { refine?: boolean; screen?: TAiTaskMode | null; formType?: string }
): TAiTaskMode | null => {
  if (prepKind === "form-response") return { kind: "response" };
  if (prepKind === "syllabus") return { kind: "syllabus" };
  if (prepKind === "deck" || prepKind === "sheet" || prepKind === "site") return { kind: prepKind };
  if (prepKind === "form") return formType && formType in FORM_TYPE_LABEL ? { kind: "form", formType: formType as TAiTaskFormType } : null;
  if (prepKind === "document" || prepKind === "activity") return (refine && screen) || { kind: prepKind };
  return null;
};

/** 받는 것이 그림인 일. */
export const takesImage = (task: Pick<TAiTask, "kind">) => task.kind === "image";

/** 저장된 메시지나 턴 응답의 aiTask. 모양이 맞지 않으면 null. */
export const aiTaskOf = (raw: any): TAiTask | null => {
  if (!raw || typeof raw !== "object" || typeof raw.code !== "string" || typeof raw.text !== "string") return null;
  const kind: TAiTaskKind = KINDS.includes(raw.kind) ? raw.kind : "document";
  const files = Array.isArray(raw.files)
    ? raw.files.filter((f: any) => f && typeof f.name === "string" && typeof f.text === "string").map((f: any) => ({ name: f.name, text: f.text, role: f.role }))
    : [];
  return {
    code: raw.code,
    kind,
    title: typeof raw.title === "string" ? raw.title : "",
    text: raw.text,
    files,
    ...(raw.revise === "draft" || raw.revise === "screen" ? { revise: raw.revise } : {}),
    ...(raw.formType in FORM_TYPE_LABEL ? { formType: raw.formType } : {}),
    ...(typeof raw.answeredAt === "string" ? { answeredAt: raw.answeredAt } : {}),
    ...(typeof raw.messageId === "string" && raw.messageId ? { messageId: raw.messageId } : {}),
  };
};

/** 칩에 붙는 짧은 이름. */
export const modeLabel = (mode: TAiTaskMode | null) =>
  !mode
    ? aiTaskName()
    : mode.revise
      ? `${aiTaskName()} · ${i18n.t("alter:aiTask.revise")}`
      : `${aiTaskName()} · ${mode.kind === "form" && mode.formType ? formTypeLabel(mode.formType) : i18n.t(`alter:${KIND_LABEL[mode.kind]}`)}`;

/** 초안 카드의 초안을 고칠 거리로(문서는 제목·본문, 활동은 활동 그대로, 응답은 칸 값). 다른 초안이면 null. */
export const reviseFromDraft = (draft: any): TAiTaskMode | null => {
  if (draft?.kind === "document" && typeof draft.content === "string") {
    return { revise: { from: "draft", document: { title: String(draft.title || ""), content: draft.content } } };
  }
  // 응답 초안: 그 초안 칸 값을 지금 응답으로 실어 응답 스킬로 다듬는다(서버 alterAiTaskKinds.skillContext).
  const byField = draft?.kind === "form-response" ? draft.rows?.[0]?.byField || draft.byField : null;
  if (byField && typeof byField === "object" && Object.keys(byField).length) return { kind: "response", draftValues: byField };
  if (draft?.kind === "activity" && Array.isArray(draft.fields)) {
    return { revise: { from: "draft", activity: { title: draft.title, description: draft.description, fields: draft.fields, settings: draft.settings } } };
  }
  return null;
};

/** 파일 내용까지 붙인 글(복사하거나 공유 창이 파일을 못 받을 때). */
export const fullText = (task: TAiTask, files: TAiTaskFile[] = task.files) =>
  [task.text, ...files.map((file) => `\n----- ${file.name} -----\n${file.text}`)].join("\n");

type TNav = Pick<Navigator, "share" | "canShare" | "clipboard">;
export type TShareResult = "shared" | "copied" | "cancelled" | "failed";

const textFile = (file: TAiTaskFile) => new File([file.text], file.name, { type: "text/plain" });

/**
 * 공유 창으로 보낸다. 파일을 받으면 글+파일, 못 받으면 글에 파일 내용을 붙여, 공유 창이 없으면 복사한다.
 * @param extra 선생님이 더 고른 기기 파일(그대로 간다. 가리지 못한다)
 */
export const shareAiTask = async (task: TAiTask, files: TAiTaskFile[], extra: File[] = [], nav: TNav = navigator): Promise<TShareResult> => {
  try {
    const all = [...files.map(textFile), ...extra];
    if (nav.share && all.length && nav.canShare?.({ files: all })) {
      await nav.share({ title: `${AI_TASK_NAME} ${task.code}`, text: task.text, files: all });
      return "shared";
    }
    if (nav.share) {
      await nav.share({ title: `${AI_TASK_NAME} ${task.code}`, text: fullText(task, files) });
      return "shared";
    }
    await nav.clipboard.writeText(fullText(task, files));
    return "copied";
  } catch (err: any) {
    if (err?.name === "AbortError") return "cancelled";
    return "failed";
  }
};

export const copyAiTask = async (task: TAiTask, files: TAiTaskFile[], nav: Pick<Navigator, "clipboard"> = navigator) => {
  try {
    await nav.clipboard.writeText(fullText(task, files));
    return true;
  } catch {
    return false;
  }
};

/** 복사해 둔 답변. 읽을 수 없으면(권한·브라우저) 빈 글이라 화면이 붙여 넣을 칸을 연다. */
export const readCopiedAnswer = async (nav: Pick<Navigator, "clipboard"> = navigator) => {
  try {
    return (await nav.clipboard?.readText?.()) || "";
  } catch {
    return "";
  }
};

/** 받은 답: 글 또는 그림(data URL). */
export type TAiTaskAnswer = { text?: string; image?: string };

/** 「답변 가져오기」: 서버가 초안으로 읽어 대화에 남긴 두 말(가져오기·초안). 글만 넘기면 글 답이다. */
export const postAiTaskAnswer = async (base: string, messageId: string, answer: string | TAiTaskAnswer) => {
  const res = await fetch(`${base}/alter/ai-task/${encodeURIComponent(messageId)}/answer`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(typeof answer === "string" ? { text: answer } : answer),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(alterErrorText(data, i18n.t("alter:aiTask.answerImportFailed")));
  return data as { conversationId: string; messages: any[]; answered?: boolean };
};

type TScreenLike = { getDocument?: () => { title: string; content: string }; getActivity?: () => Record<string, any> } | null | undefined;

/** 화면에 연 문서·활동을 고칠 거리로(칩의 「이 화면 고치기」). 둘 다 없으면 null. */
export const reviseFromScreen = (screen: TScreenLike): TAiTaskMode | null => {
  const doc = screen?.getDocument?.();
  if (doc && (doc.content || "").trim()) return { revise: { from: "screen", document: { title: doc.title || "", content: doc.content } } };
  const act = screen?.getActivity?.();
  if (act && Array.isArray(act.fields)) {
    return { revise: { from: "screen", activity: { title: act.title, description: act.description, fields: act.fields, settings: act.settings } } };
  }
  return null;
};

const ANSWER_CODE = /\[\s*altsis\s*#\s*([a-z0-9]{5})\s*\]/i;

/**
 * 채팅에 붙인 답이 이 대화의 어느 요청에 대한 것인지(답변 표시 [Altsis #코드]로). 그 요청 말의 id, 없으면 null.
 * 이 답은 채팅 입력 한도(20,000자)를 지나지 않고 「답변 가져오기」 길로 보낸다(긴 웹 문서가 막히거나 잘리지 않게).
 */
export const aiTaskMessageForAnswer = (messages: Array<{ id: string; aiTask?: TAiTask | null }>, text: string) => {
  const code = String(text || "").match(ANSWER_CODE)?.[1]?.toUpperCase();
  if (!code) return null;
  const msg = [...messages].reverse().find((m) => m.aiTask?.code === code);
  return msg ? msg.aiTask?.messageId || msg.id : null;
};

/** 글 속 그림(data URL)을 Blob으로. 앱이 그림을 HTML(<img src="data:…">)로 복사할 때가 있다. */
const DATA_IMAGE = /data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)/i;
export const imageFromDataUrlText = (text: string): Blob | null => {
  const match = String(text || "").match(DATA_IMAGE);
  if (!match) return null;
  try {
    const bin = atob(match[2].replace(/\s+/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: match[1].toLowerCase() });
  } catch {
    return null;
  }
};

const blobText = (blob: Blob) =>
  typeof blob.text === "function"
    ? blob.text()
    : new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => resolve("");
        reader.readAsText(blob);
      });

/**
 * 복사해 둔 그림(클립보드). 그림 종류는 모두 받고(image/*), 그림이 HTML 안에 data URL로 들어 있어도 꺼낸다.
 * 읽을 수 없으면 null이라 화면이 「그림 고르기」를 연다(브라우저가 클립보드 읽기를 막는 경우).
 */
export const readCopiedImage = async (nav: Pick<Navigator, "clipboard"> = navigator): Promise<Blob | null> => {
  try {
    const items = (await nav.clipboard?.read?.()) || [];
    for (const item of items) {
      const type = item.types.find((t) => /^image\//i.test(t));
      if (type) return await item.getType(type);
    }
    for (const item of items) {
      for (const type of item.types.filter((t) => t === "text/html" || t === "text/plain")) {
        const found = imageFromDataUrlText(await blobText(await item.getType(type)));
        if (found) return found;
      }
    }
    return null;
  } catch {
    return null;
  }
};

/** 그림을 data URL로(서버가 학교 저장소에 올린다). */
export const imageDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
