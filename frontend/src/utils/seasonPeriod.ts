import i18n from "i18n";

/** 끝이 시작보다 앞서는 학기 기간인가(#2567). 서버 services/seasonLifecycle.periodBackwards와 같은 규칙. */
export const periodBackwards = (p?: { start?: string; end?: string }) => !!(p?.start && p?.end && p.end < p.start);
export const periodBackwardsMessage = (): string => i18n.t("common:periodBackwards");
