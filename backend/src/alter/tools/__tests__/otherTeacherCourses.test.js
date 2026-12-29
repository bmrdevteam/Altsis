import getMyCourses, { otherTeacherAsked } from "../defs/getMyCourses.tool.js";

// #906: 「선생님02가 맡은 수업 알려줘」를 내 수업으로 읽어 "볼 수 없습니다"라고 답했다.
describe("다른 선생님 수업 묻기", () => {
  const me = { userName: "김교사", userId: "teacher01" };

  test("다른 선생님 이름이면 그 이름을, 나를 가리키면 빈 문자열을 낸다", () => {
    expect(otherTeacherAsked("선생님02가 맡은 수업 알려줘", me)).toBe("선생님02");
    expect(otherTeacherAsked("홍길동 선생님이 맡은 수업 뭐야?", me)).toBe("홍길동");
    expect(otherTeacherAsked("박민수 선생님의 수업 시간 알려줘", me)).toBe("박민수");
    expect(otherTeacherAsked("내가 맡은 수업 알려줘", me)).toBe("");
    expect(otherTeacherAsked("제가 맡은 수업", me)).toBe("");
    expect(otherTeacherAsked("선생님이 맡은 수업 알려줘", me)).toBe("");
    expect(otherTeacherAsked("김교사가 맡은 수업", me)).toBe("");
    expect(otherTeacherAsked("teacher01이 맡은 수업", me)).toBe("");
    expect(otherTeacherAsked("이번 주 수업 알려줘", me)).toBe("");
    expect(otherTeacherAsked("오늘 내 수업 몇 교시야?", me)).toBe("");
    // #2641: 조사와 「맡은」 사이에 「이번 학기」가 끼어도 다른 선생님이다.
    expect(otherTeacherAsked("선생님02 선생님이 이번 학기 맡은 수업과 수업 시간표를 알려 줘. 아무것도 바꾸지 마.", me)).toBe("선생님02");
    expect(otherTeacherAsked("내가 이번 학기 맡은 수업 알려줘", me)).toBe("");
    expect(otherTeacherAsked("우리 반 학생이 듣는 수업", me)).toBe("");
  });

  test("get_my_courses는 다른 선생님 수업을 내 수업으로 답하지 않고 학사 데이터 찾기로 넘긴다", async () => {
    let loaded = false;
    const out = await getMyCourses.handler(
      {
        academyId: "a",
        school: { _id: "s" },
        seasonId: "season",
        user: { _id: "u1", ...me, auth: "member", schools: [{ school: "s", schoolAuth: "manager" }] },
        registration: { role: "teacher" },
        userMessage: "선생님02가 맡은 수업 알려줘",
        listMyCourses: async () => {
          loaded = true;
          return [];
        },
      },
      {}
    );
    expect(out.error).toBeUndefined();
    expect(loaded).toBe(false);
    expect(out.summary).not.toContain("search_school_data");
    expect(out.followUp).toContain("search_school_data");
    expect(out.summary).toContain("선생님02");
  });
});
