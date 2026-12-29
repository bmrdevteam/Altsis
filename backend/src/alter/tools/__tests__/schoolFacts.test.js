import { asksSchoolInfo, schoolInfoNote } from "../lib/schoolFacts.js";
import { notForNote } from "../../routing/rules/notFor.js";
import { WORK_SKILLS } from "../../skills/work/skills.js";
import { GUIDE_DOCS } from "../../../data/guideDocs.generated.js";

const school = { schoolName: "시험용 햇살중학교", schoolId: "dayeval" };
const ask = "시험용 햇살중학교의 기본 정보(학교 이름, 학교 ID, 주소·연락처)를 알려주고, 관리자로서 학교 이름이나 기본 정보를 수정하려면 어디에서 해야 하는지 알려 줘.";

describe("#913 학교 기본 정보", () => {
  test("학교 정보를 물으면 학교 설정의 이름과 학교 ID를 건넨다", () => {
    const note = schoolInfoNote(ask, school);
    expect(note).toContain("학교 ID 「dayeval」");
    expect(note).toContain("학교 이름 「시험용 햇살중학교」");
    expect(note).toContain("주소·연락처는");
  });

  test("학교 정보를 묻지 않으면 싣지 않는다", () => {
    expect(asksSchoolInfo("내 수업 알려줘")).toBe(false);
    expect(schoolInfoNote("내 수업 알려줘", school)).toBe("");
    expect(schoolInfoNote(ask, {})).toBe("");
  });

  test("학교 이름·ID를 바꾸려 하면 바꾸는 화면이 없다고 알리고 없는 탭을 안내하지 않게 한다", () => {
    for (const message of [ask, "시험용 햇살중학교의 학교 이름을 'Alter 테스트 학교'로 바꿔 줘."]) {
      const note = notForNote(WORK_SKILLS, message);
      expect(note).toContain("Altsis 화면에도 바꾸는 곳이 없습니다");
    }
    expect(notForNote(WORK_SKILLS, "학교 정보 알려줘")).not.toContain("학교 이름과 학교 ID");
  });

  test("제품 안내 자료도 학교 이름을 바꾸는 「기본 정보」 탭이 있다고 적지 않는다(재검증 간헐 실패)", () => {
    const doc = GUIDE_DOCS["admin-guide/school-management.md"];
    expect(doc).toContain("「기본 정보」 탭이 없습니다");
    expect(doc).not.toMatch(/### 기본 정보 탭/);
    expect(doc).not.toMatch(/학교 이름 \(`schoolName`\) \| 학교 표시 이름 \| O/);
  });
});
