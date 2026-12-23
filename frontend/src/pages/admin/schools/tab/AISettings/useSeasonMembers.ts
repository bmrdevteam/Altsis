import i18n from "i18n";
import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";

export type TSeasonMember = {
  user: string;
  userId: string;
  userName: string;
  role: "teacher" | "student";
};

const roleLabel = (role: TSeasonMember["role"]) =>
  role === "teacher" ? i18n.t("admin:ai.teacher") : i18n.t("admin:goals.student");

/**
 * AI 권한 예외에 고를 수 있는 사람: 이번 학기에 등록된 선생님·학생 모두(#1198).
 * 예전에는 선생님만 읽어 학생에게 개인 예외를 줄 수 없었다. 고르기 칸 보기도 여기서 만든다.
 */
export const useSeasonMembers = (schoolId?: string, seasonId?: string) => {
  const { RegistrationAPI } = useAPIv2();
  const [members, setMembers] = useState<TSeasonMember[]>([]);

  useEffect(() => {
    if (!schoolId || !seasonId) {
      setMembers([]);
      return;
    }
    let cancelled = false;
    RegistrationAPI.RRegistrations({ query: { school: schoolId, season: seasonId } })
      .then(({ registrations }) => {
        if (cancelled) return;
        setMembers(
          (registrations || []).map((reg: any) => ({
            user: String(reg.user || ""),
            userId: String(reg.userId || ""),
            userName: String(reg.userName || ""),
            role: reg.role === "teacher" ? "teacher" : "student",
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setMembers([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schoolId, seasonId]);

  const options = [
    { text: "", value: "" },
    ...members.map((member) => ({
      text: `${member.userName}(${member.userId}) · ${roleLabel(member.role)}`,
      value: JSON.stringify(member),
    })),
  ];
  return { members, options };
};
