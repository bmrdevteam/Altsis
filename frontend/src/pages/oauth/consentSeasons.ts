import i18n from "i18n";
/**
 * 연결 동의에서 고를 학교·학기. 연결은 고른 학기의 학교로 묶인다(backend services/alterOAuthGrants.js).
 * 2026-12-19 커넥터 시험: 동의할 때 웹에서 열려 있던 학기로만 묶여, 다른 학교로 연결되고도 화면에서 알 수 없었다.
 * 활성 학기를 앞에, 지금 연 학기를 맨 앞에 둔다. MCP 도구는 교사용이라 학생으로 등록된 학기는 뺀다.
 */
import { TCurrentUser } from "types/auth";

export type TConsentSeason = { season: string; label: string };

export const consentSeasons = (user: TCurrentUser | undefined, currentSeasonId = ""): TConsentSeason[] => {
  if (!user) return [];
  const schoolName = (id: string) =>
    user.schools?.find((one) => String(one.school) === String(id))?.schoolName || i18n.t("pages:oauth.school");
  const seen = new Set<string>();
  return (user.registrations || [])
    .filter((reg) => reg.role !== "student" && reg.season && !seen.has(String(reg.season)) && seen.add(String(reg.season)))
    .sort(
      (a, b) =>
        Number(String(b.season) === String(currentSeasonId)) - Number(String(a.season) === String(currentSeasonId)) ||
        Number(b.isActivated) - Number(a.isActivated)
    )
    .map((reg) => {
      const label = `${schoolName(reg.school)} · ${reg.year} ${reg.term}`;
      return { season: String(reg.season), label: reg.isActivated ? label : i18n.t("pages:oauth.pastSeason", { label }) };
    });
};
