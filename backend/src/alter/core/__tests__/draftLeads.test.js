import { answersLeads, leadsText } from "../draftLeads.js";

const rows = [{ studentId: "s3", studentName: "남구름" }, { studentId: "s6", studentName: "문새벽" }];
const said = (extra = {}) =>
  leadsText({
    rows,
    title: "2학년 과학",
    labels: ["세부 능력 및 특기 사항"],
    missed: new Map([["s3", ["생태계 보고서", "실험 일지"]]]),
    elsewhere: new Map([["s6", [{ from: "프로젝트", text: "자료를 | 표로 정리함" }, { from: "수학", text: "자료를 | 표로 정리함" }]]]),
    ...extra,
  });

describe("근거가 없는 학생의 실마리", () => {
  test("학생마다 다른 것을 보이고, 다른 수업의 기록은 근거가 아니라고 알린다", () => {
    const text = said();
    expect(text).toContain("| 남구름 | 생태계 보고서<br>실험 일지 | 없음 |");
    expect(text).toContain("| 문새벽 | 없음 | 프로젝트, 수학: 자료를 / 표로 정리함 |");
    expect(text).toContain("이 수업의 글에 넣지 않았습니다");
    expect(text).toContain("- 남구름: 「생태계 보고서」의 내용을 [무엇으로 확인했는지] 통해 보여 줌. / 수업에서 [");
    expect(text).toContain("- 문새벽: [이 수업의 어느 활동에서] 자료를 | 표로 정리함. / 수업에서 ["); // 안 낸 활동이 없으면 그 문장도 없다
    expect(text).not.toContain("- 남구름: [이 수업의"); // 다른 수업의 기록이 없으면 지어내지 않는다
  });
  test("찾은 것이 없으면 아무 말도 더하지 않는다", () => {
    expect(said({ missed: new Map(), elsewhere: new Map() })).toBe("");
  });
});

describe("메모 틀에 답한 말", () => {
  const prior = `남구름, 문새벽 학생은 근거가 없습니다.\n\n${said()}`;
  test("채운 조각만 남기고 앞의 수업과 항목을 잇는다", () => {
    expect(answersLeads("- 남구름: 「생태계 보고서」 대신 확인한 것 ___ / 수업에서 한 일 현미경 초점을 맞춤 / 어떻게 했는지 ___\n- 문새벽: 수업에서 한 일 ___", prior)).toEqual({
      course: "2학년 과학",
      request: "「2학년 과학」 세부 능력 및 특기 사항 초안 써 줘.\n- 남구름: 수업에서 한 일 현미경 초점을 맞춤",
      memo: true,
    });
  });
  test("빈칸 초안에서 채운 문장만 남기고, 일부만 채운 문장의 남은 자리는 모르는 것으로 적는다", () => {
    const line = said().split("\n").find((one) => one.startsWith("- 남구름"));
    expect(answersLeads(line.replace("[무엇을 살펴보거나 다루었는지]", "양파 세포를"), prior).request).toBe(
      "「2학년 과학」 세부 능력 및 특기 사항 초안 써 줘.\n- 남구름: 수업에서 양파 세포를 살피고, (모름) 정리함.",
    );
    expect(answersLeads(line, prior)).toBeNull();
  });
  test("다른 수업의 모습은 이 수업의 활동을 채웠을 때만 글에 든다", () => {
    const line = said().split("\n").find((one) => one.startsWith("- 문새벽"));
    expect(answersLeads(line, prior)).toBeNull();
    expect(answersLeads(line.replace("[이 수업의 어느 활동에서]", "세포 관찰 때"), prior).request).toMatch(/- 문새벽: 세포 관찰 때 자료를 \| 표로 정리함\.$/);
  });
  test("줄글로 적으면 틀의 꼴이 아니라고 알리고, 이름이 없거나 앞 답이 다르면 잇지 않는다", () => {
    expect(answersLeads("남구름은 현미경 초점을 스스로 맞췄어", prior).memo).toBe(false);
    expect(answersLeads("고마워", prior)).toBeNull();
    expect(answersLeads("남구름: 발표함", "다른 답입니다.")).toBeNull();
  });
});
