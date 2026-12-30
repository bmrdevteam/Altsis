/**
 * 확인 카드 누르기 요청(POST /ai/alter/confirmations/:id). AlterPanel에서 옮겼다(#866 3차).
 * 응답의 plan은 카드에 걸린 남은 단계이고, 화면은 plan.cardId로 다음 단계를 잇는다(useConfirmationResume).
 */
import i18n from "i18n";
import { alterErrorText } from "./alterError";
import { hasHangul, koreanScreen } from "./say";
import type { AlterConfirmationCard } from "./confirmationCard";
import { cardChoiceOf } from "./cardChoice";
import { cardEditsOf } from "./cardEdits";
import type { TAlterGuideLink } from "./normalizeGuideLinks";
import type { TAlterDocumentReviewResult, TAlterDraftResult } from "./types";

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

/** 카드에 걸린 남은 단계. 모델이 적은 구절·도구 이름·저장 대상 id는 서버가 싣지 않는다. */
export type TAlterPlanStatus = {
  id: string;
  cardId: string;
  state: "open" | "closed" | "cancelled";
  steps: { n: number; purpose: string; status: "pending" | "awaiting" | "done" | "failed" | "skipped"; reason?: string }[];
  lines: string[];
};

/**
 * 단계는 차례대로 한다(서버 core/stepPlan.js planHead와 같은 규칙). 맨 앞 남은 단계가 확인 카드를 기다리면(awaiting)
 * 이어 할 단계는 없다. 이어 하기(useConfirmationResume)와 작업 목록(taskApi)이 같이 쓴다(#1494).
 */
export const stepHead = (steps: TAlterPlanStatus["steps"]) => {
  const head = steps.find((step) => step.status === "pending" || step.status === "awaiting") || null;
  return head?.status === "awaiting" ? { next: null, awaiting: head } : { next: head, awaiting: null };
};

export type TConfirmationResult = {
  message?: string;
  draft?: TAlterDraftResult | null;
  review?: TAlterDocumentReviewResult | null;
  images?: { url: string; alt?: string }[];
  confirmation?: AlterConfirmationCard | null;
  cancelled?: boolean;
  applied?: boolean;
  refresh?: string;
  links?: TAlterGuideLink[];
  plan?: TAlterPlanStatus | null;
  /** 저장 뒤 다시 읽은 결과(#879). recheck는 "다시 확인" 응답이다. */
  check?: "ok" | "failed" | "error" | "none";
  /** 결과 글(message)의 종류와 값(줄마다 하나). 다른 언어 화면이 그 언어로 그린다. */
  said?: { key?: unknown; params?: unknown; more?: unknown; check?: unknown }[];
  recheck?: boolean;
};

export const redeemConfirmation = async (
  id: string,
  action: "proceed" | "cancel" | "apply" | "recheck",
  seasonId: string | undefined,
  signal?: AbortSignal
): Promise<TConfirmationResult> => {
  const res = await fetch(`${alterApiBase()}/alter/confirmations/${id}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    // 카드에서 고른 칸(공개 범위 등)과 고친 칸(받는 사람·보낼 글)은 진행할 때만 보낸다(cardChoice.ts·cardEdits.ts).
    body: JSON.stringify({ action, seasonId, ...(action === "proceed" && cardChoiceOf(id) ? { choice: cardChoiceOf(id) } : {}), ...(action === "proceed" && cardEditsOf(id) ? { edits: cardEditsOf(id) } : {}) }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // 본문 없는 5xx는 앞단 게이트웨이 응답이다. 화면은 대화 기록에서 결과를 기다린 뒤에도 없을 때만 이 글을 보인다(#753).
    const gatewayText = i18n.t("alter:confirm.gateway");
    const err = new Error(alterErrorText(data, res.status >= 500 ? gatewayText : i18n.t("alter:confirm.failed"), "confirm")) as Error & {
      /** 서버가 준 한국어 문장(대화 기록에 남길 때 쓴다) */
      raw?: string;
      /** 다른 언어 화면에 옮길 글이 없어 자리별 문구로 보인 실패 까닭의 원문(펼쳐 볼 수 있게 한다) */
      original?: string;
      gateway?: boolean;
      spent?: boolean;
    };
    // 그림처럼 오래 걸리는 작업은 앞단 게이트웨이가 먼저 끊는다(서버는 끝까지 만든다).
    err.raw = typeof data.message === "string" ? data.message : undefined;
    err.original = err.raw && !koreanScreen() && hasHangul(err.raw) && !alterErrorText(data, "", "confirm") ? err.raw : undefined;
    err.gateway = !data.message && res.status >= 500;
    // 앞서 누른 요청이 서버에 닿아 이미 쓰인 카드. 그 결과가 대화에 남는다.
    err.spent = data.code === "CONSUMED";
    throw err;
  }
  return data as TConfirmationResult;
};

/**
 * 연결이 먼저 끊겼을 때 서버가 그 카드를 끝냈는지 대화 기록에서 기다려 본다(5초 간격, tries번).
 * 서버가 아직 하는 중(unfinished: running)이면 횟수를 세지 않고 더 기다린다. 서버가 6분 뒤에는 unknown으로 바꾸므로 끝이 있다.
 * 끝났으면 기록에 남은 카드(refresh: 저장 뒤 다시 읽을 화면 범위)를, 끝내 모르면 null을 돌려준다.
 */
export const waitForConfirmationResult = async (
  convId: string,
  cardId: string,
  tries = 24,
  waitMs = 5000,
  stopped: () => boolean = () => false
): Promise<AlterConfirmationCard | null> => {
  let left = tries;
  while (left > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    if (stopped()) return null;
    left -= 1;
    try {
      const res = await fetch(`${alterApiBase()}/alter/conversations/${convId}/messages`, { credentials: "include" });
      if (!res.ok) continue;
      const data = await res.json();
      const row = (data.messages || []).find((m: { confirmation?: { id?: string } }) => m.confirmation?.id === cardId);
      const card = row?.confirmation as AlterConfirmationCard | undefined;
      if (card?.unfinished === "running") {
        left = tries;
        continue;
      }
      if (card?.status && card.status !== "pending") return card;
    } catch {
      // 다음 번에 다시 본다.
    }
  }
  return null;
};
