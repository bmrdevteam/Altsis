/**
 * 수강 취소 전에 한 번 묻는다(#2552). 취소하는 네 곳(수강 신청·수강 현황·수업 명단·내 수강 목록)이 같이 쓴다.
 * 평가는 수강 기록 안에 있어 취소하면 함께 지워지므로 그것도 알린다.
 */
import i18n from "i18n";

export const confirmCancelEnrollment = (what: string | number) =>
  window.confirm(
    typeof what === "number"
      ? i18n.t("courses:enroll.cancelMany", { n: what })
      : i18n.t("courses:enroll.cancelOne", { title: what || i18n.t("courses:c.course") })
  );
