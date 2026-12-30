import i18n from "i18n";
import { confirmTitle } from "./confirmLabels";
/** 카드에 표로 보일 항목(#706). before가 있으면 바뀌는 항목이다. */
type TSaid = { key?: unknown; params?: unknown };
/** i18n: 서버가 덧붙인 종류와 값(다른 언어 화면용, alterUi/say.ts). 글(label·value 등)은 한국어 그대로다. */
/** long: 줄이지 않고 전부 보일 글(기안 본문). 마크다운으로 그린다. */
export type AlterConfirmationField = { label: string; value: string; before?: string; long?: boolean; i18n?: { label?: TSaid; value?: TSaid; before?: TSaid } };
export type AlterConfirmationDetail = {
  title?: string;
  danger?: boolean;
  note?: string;
  /** 그 일의 도구 id(묶음 카드). 제목을 그 언어의 도구 이름으로 그릴 때 쓴다. */
  tool?: string;
  i18n?: { title?: TSaid; note?: TSaid };
  fields: AlterConfirmationField[];
};

export type AlterConfirmationCard = {
  id: string;
  stage: string;
  skillId?: string;
  title?: string;
  status?: string;
  expiresAt?: string;
  summary?: string;
  i18n?: { title?: TSaid; summary?: TSaid };
  details?: AlterConfirmationDetail[];
  /** 누른 카드인데 결과가 아직 대화에 없다. running: 서버가 하는 중, unknown: 끝내 결과가 적히지 않음(services/alterConfirmations.js withSpentCards). */
  unfinished?: "running" | "unknown";
  /** 저장 뒤 다시 읽은 결과(#879). failed·error면 "확인 안 됨"과 다시 확인·되돌리기를 보인다. */
  saveCheck?: "ok" | "failed" | "error" | "none";
  /** 쓴 카드가 저장한 화면 범위. 응답이 끊겨 대화 기록으로 결과를 볼 때 화면을 다시 읽게 한다. */
  refresh?: string;
  /** 사람이 카드에서 고르는 칸(공개 범위 등). 확인을 누를 때 고른 보기를 보낸다(cardChoice.ts). */
  choice?: unknown;
  /** 사람이 카드에서 고치는 칸(받는 사람·보낼 글). 확인을 누를 때 고친 값을 보낸다(cardEdits.ts). */
  edits?: unknown;
  /** 이 카드가 고쳐서 대신하는 앞 카드의 id. 앞 카드는 서버에서 이미 닫혔다. */
  replaces?: string;
  /** 고친 새 카드로 바뀌어 닫힌 카드. status는 cancelled다. */
  replaced?: boolean;
};

/** 마지막 답의 카드가 앞 카드를 대신하면 앞 카드를 닫는다. 두면 고치기 전 내용의 단추가 계속 눌린다(#2863). */
export const closeReplaced = <T extends { confirmation?: AlterConfirmationCard | null }>(messages: T[]): T[] => {
  const old = messages[messages.length - 1]?.confirmation?.replaces;
  if (!old) return messages;
  return messages.map((msg) => (msg.confirmation?.id === old ? { ...msg, confirmation: { ...msg.confirmation, status: "cancelled", replaced: true } } : msg));
};

/** 저장했지만 다시 읽어 확인되지 않은 카드인지. */
export const saveUnconfirmed = (check: string | null | undefined) => check === "failed" || check === "error";

/** 서버가 준 표 항목 중 그릴 수 있는 것만. 예전 대화의 카드나 모양이 어긋난 값은 글 요약으로 돌아간다. */
export const confirmationDetails = (card: AlterConfirmationCard | null | undefined): AlterConfirmationDetail[] => {
  if (!Array.isArray(card?.details)) return [];
  return card!.details
    .map((group) => ({
      ...group,
      fields: Array.isArray(group?.fields)
        ? group.fields.filter((field) => field && typeof field.label === "string" && typeof field.value === "string")
        : [],
    }))
    .filter((group) => group.fields.length > 0);
};

/** 지우기처럼 되돌릴 수 없는 일이 하나라도 담겼는지. */
export const confirmationIsDanger = (card: AlterConfirmationCard | null | undefined) =>
  confirmationDetails(card).some((group) => group.danger === true);

/** pending cards can be pressed. A spent or expired card cannot run the skill again. */
export const confirmationCardState = (
  card: AlterConfirmationCard | null | undefined,
  now = Date.now()
) => {
  if (!card?.id) return "absent";
  if (card.status === "consumed" && card.unfinished) return card.unfinished;
  if (card.status === "consumed" || card.status === "cancelled") return card.status;
  const expires = card.expiresAt ? new Date(card.expiresAt).getTime() : 0;
  if (expires && expires <= now) return "expired";
  if (card.stage === "before_apply") return "apply";
  return "pending";
};

/**
 * 확인을 누른 뒤 응답을 기다릴 한도(ms). 넘기면 요청을 끊고 대화 기록으로 결과를 확인한다(#753).
 * 쓰기 도구 카드(일정 지우기 등, 이름이 밑줄)는 몇 초면 끝나고, 스킬 초안은 수십 초 걸린다.
 * 그림은 이름에 밑줄이 있어도 1분 넘게 걸린다: 45초에 끊어 그리는 중에 멈췄다(2026-12-31).
 */
const IMAGE_CARD = "generate_image";
export const confirmationStallMs = (
  card: AlterConfirmationCard | null | undefined,
  action: "proceed" | "cancel" | "apply"
) => {
  if (action !== "proceed") return 20_000;
  const id = String(card?.skillId || "");
  return id !== IMAGE_CARD && /_/.test(id) ? 45_000 : 150_000;
};

/**
 * 응답이 끊긴 뒤 대화 기록에서 결과를 기다릴 횟수(5초 간격). 초안을 짓는 스킬 카드는 게이트웨이가 먼저 끊어도 서버가
 * 끝까지 만들므로 오래 기다린다. 몇 초면 끝나는 쓰기 카드에 게이트웨이 오류가 오면 서버가 다시 켜지는 중이라 요청이
 * 닿지 않은 것이다. 그런데도 2분 넘게 「저장하는 중」으로 잠겨 있었다(#753 42R·43R, 시험 서버 반영 시각과 겹침).
 */
export const confirmationWaitTries = (card: AlterConfirmationCard | null | undefined, gateway: boolean) =>
  gateway && confirmationStallMs(card, "proceed") > 60_000 ? 24 : 3;

/**
 * 확인을 누른 뒤 기다리는 동안 보일 한 줄. 모든 카드에 「30초쯤」이라 적어, 초안을 짓는 스킬 카드가 2~3분 걸릴 때
 * 멈춘 것처럼 보였다(#1159 35R). 기다리는 한도(confirmationStallMs)와 같은 기준으로 말한다.
 */
export const confirmationBusyLine = (card: AlterConfirmationCard | null | undefined) => {
  const name = confirmTitle(String(card?.title || "").trim(), card);
  if (card?.skillId === IMAGE_CARD) return i18n.t("alter:confirm.busyImage");
  const long = confirmationStallMs(card, "proceed") > 60_000;
  if (!name) return long ? i18n.t("alter:confirm.busyLongUnnamed") : i18n.t("alter:confirm.busySaveUnnamed");
  return long ? i18n.t("alter:confirm.busyLong", { name }) : i18n.t("alter:confirm.busySave", { name });
};
