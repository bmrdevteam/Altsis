import i18n from "i18n";
import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";

export type TSchoolMember = {
  user: string;
  userId: string;
  userName: string;
  /** member는 진행 중인 학기에 등록되지 않은 구성원 */
  role: "teacher" | "student" | "member";
};

type TSeason = { _id: string; isActivated?: boolean };

const ROLE_KEY = { teacher: "admin:ai.teacher", student: "admin:goals.student", member: "admin:ai.member" } as const;

/**
 * AI 권한 예외와 사람별 한도에 고를 수 있는 사람: 이 학교에 속한 사람 모두. 고르기 칸 보기도 여기서 만든다.
 * 학기는 반드시 이 학교의 것(seasons)을 넘긴다. 지금 들어가 있는 학기(authContext)는 다른 학교의 것일 수 있어,
 * 그것으로 찾으면 다른 학교를 관리할 때 아무도 나오지 않는다. 학기에 등록된 사람은 역할을 함께 적는다.
 */
export const useSchoolMembers = (schoolId?: string, seasons?: readonly TSeason[]) => {
  const { RegistrationAPI, UserAPI } = useAPIv2();
  const [members, setMembers] = useState<TSchoolMember[]>([]);
  const activeSeasons = (seasons ?? []).filter((season) => season.isActivated).map((season) => season._id).join(",");

  useEffect(() => {
    if (!schoolId) {
      setMembers([]);
      return;
    }
    let cancelled = false;
    const loadMembers = async (): Promise<TSchoolMember[]> => {
      const [{ users }, ...lists] = await Promise.all([
        UserAPI.RUsers({ query: { sid: schoolId } }),
        ...activeSeasons
          .split(",")
          .filter(Boolean)
          .map((season) => RegistrationAPI.RRegistrations({ query: { school: schoolId, season } })),
      ]);
      const found = new Map<string, TSchoolMember>();
      lists.forEach(({ registrations }) =>
        (registrations || []).forEach((reg: any) => {
          const user = String(reg.user || "");
          if (!user || found.get(user)?.role === "teacher") return;
          found.set(user, {
            user,
            userId: String(reg.userId || ""),
            userName: String(reg.userName || ""),
            role: reg.role === "teacher" ? "teacher" : "student",
          });
        })
      );
      users.forEach((user) => {
        const id = String(user._id);
        if (found.has(id) || user.isParent || user.isActive === false) return;
        found.set(id, { user: id, userId: user.userId, userName: user.userName, role: "member" });
      });
      return Array.from(found.values()).sort((a, b) => a.userName.localeCompare(b.userName, "ko"));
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
  }, [schoolId, activeSeasons]);

  const options = [
    { text: "", value: "" },
    ...members.map((member) => ({
      text: `${member.userName}(${member.userId}) · ${i18n.t(ROLE_KEY[member.role])}`,
      value: JSON.stringify(member),
    })),
  ];
  return { members, options };
};
