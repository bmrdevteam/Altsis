/**
 * 확인 카드 누르기 요청(POST /ai/alter/confirmations/:id). AlterPanel에서 옮겼다(#866 3차).
 * 응답의 plan은 카드에 걸린 남은 단계이고, 화면은 plan.cardId로 다음 단계를 잇는다(useConfirmationResume).
 */
import type { AlterConfirmationCard } from "./confirmationCard";
import type { TAlterGuideLink } from "./normalizeGuideLinks";
import type { TAlterDocumentReviewResult, TAlterDraftResult } from "./types";

const alterApiBase = () => `${process.env.REACT_APP_SERVER_URL}/api/ai`;

/** 카드에 걸린 남은 단계. 모델이 적은 구절·도구 이름·저장 대상 id는 서버가 싣지 않는다. */
export type TAlterPlanStatus = {
  id: string;
  cardId: string;
  state: "open" | "closed" | "cancelled";
  steps: { n: number; purpose: string; status: "pending" | "done" | "failed" | "skipped"; reason?: string }[];
  lines: string[];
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
    body: JSON.stringify({ action, seasonId }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || "확인에 실패했습니다.") as Error & {
      gateway?: boolean;
      spent?: boolean;
    };
    // 그림처럼 오래 걸리는 작업은 앞단 게이트웨이가 먼저 끊는다(서버는 끝까지 만든다).
    err.gateway = !data.message && res.status >= 500;
    // 앞서 누른 요청이 서버에 닿아 이미 쓰인 카드. 그 결과가 대화에 남는다.
    err.spent = data.code === "CONSUMED";
    throw err;
  }
  return data as TConfirmationResult;
};
