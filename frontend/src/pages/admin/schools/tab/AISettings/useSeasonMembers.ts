import i18n from "i18n";
import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";

export type TSeasonMember = {
  user: string;
  userId: string;
  userName: string;
  role: "teacher" | "student" | "member";
};

const ROLE_KEY = { teacher: "admin:ai.teacher", student: "admin:goals.student", member: "admin:ai.member" } as const;

/**
 * AI 권한 예외에 고를 수 있는 사람: 이번 학기에 등록된 선생님·학생 모두(#1198).
 * 활성 학기가 없는 학교(seasonId 없음)에서는 학교에 속한 사람 모두다.
 * 예전에는 선생님만 읽어 학생에게 개인 예외를 줄 수 없었다. 고르기 칸 보기도 여기서 만든다.
 */
export const useSeasonMembers = (schoolId?: string, seasonId?: string) => {
  const { RegistrationAPI, UserAPI } = useAPIv2();
  const [members, setMembers] = useState<TSeasonMember[]>([]);

  useEffect(() => {
    if (!schoolId) {
      setMembers([]);
      return;
    }
    let cancelled = false;
    const loadMembers = async (): Promise<TSeasonMember[]> => {
      if (!seasonId) {
        const { users } = await UserAPI.RUsers({ query: { sid: schoolId } });
        return users.map((user) => ({ user: String(user._id), userId: user.userId, userName: user.userName, role: "member" }));
      }
      const { registrations } = await RegistrationAPI.RRegistrations({ query: { school: schoolId, season: seasonId } });
      return (registrations || []).map((reg: any) => ({
        user: String(reg.user || ""),
        userId: String(reg.userId || ""),
        userName: String(reg.userName || ""),
        role: reg.role === "teacher" ? "teacher" : "student",
      }));
    };
    loadMembers()
      .then((rows) => {
        if (!cancelled) setMembers(rows);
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
      text: `${member.userName}(${member.userId}) · ${i18n.t(ROLE_KEY[member.role])}`,
      value: JSON.stringify(member),
    })),
  ];
  return { members, options };
};
