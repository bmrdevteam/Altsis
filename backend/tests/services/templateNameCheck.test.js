/**
 * 이름 검사(#2801)의 셈: 글 모으기와 찾기. DB 없이 본다. 사람·번호는 모두 지어낸 것이다.
 */
import { NAME_CHECK_MAX_FINDINGS, collectTexts, scanTexts } from "../../src/services/templateNameCheck.js";

const PEOPLE = [
  { userId: "sample-teacher-11", userName: "가람솔" },
  { userId: "kim", userName: "Dana Kim" },
  { userId: "ab", userName: "솔" },
];
const scan = (text, people = PEOPLE) => scanTexts([{ text, where: "안내" }], people).findings.map(({ type, text: found }) => `${type}:${found}`);

describe("글 모으기", () => {
  test("본문의 글(칸 이름·선택지·안내 칸)을 가장 가까운 이름과 함께 모으고, 번호·그림은 건너뛴다", () => {
    const texts = collectTexts({
      title: "[시험] 신청서",
      payload: {
        fields: [
          { _id: "field-가람솔", label: "신청 안내", type: "content", content: "문의는 가람솔 선생님", options: ["가온실", "나래실"] },
          { label: "그림", image: "data:image/png;base64,01012345678", ref: "5f1d7f3a9b3e2c0012345678" },
        ],
      },
    });
    expect(texts).toContainEqual({ text: "문의는 가람솔 선생님", where: "신청 안내" });
    expect(texts).toContainEqual({ text: "가온실", where: "신청 안내" });
    expect(texts.map((one) => one.text)).not.toContain("field-가람솔");
    expect(texts.some((one) => one.text.startsWith("data:") || one.text === "5f1d7f3a9b3e2c0012345678")).toBe(false);
  });

  test("띄어쓰기 없는 긴 자료는 글로 보지 않고, 긴 글자 줄에서도 오래 걸리지 않는다", () => {
    const blob = "a1".repeat(200000);
    expect(collectTexts({ blob, note: `${"가".repeat(3000)} 끝` }).map((one) => one.text.length)).toEqual([3002]);
    const started = Date.now();
    expect(scanTexts([{ text: `${"a.b-".repeat(50000)} sample@example.com`, where: "" }], [{ userId: "sample-teacher-11", userName: "가람솔" }]).findings.map((one) => one.text)).toEqual(["sample@example.com"]);
    expect(Date.now() - started).toBeLessThan(3000);
  });
});

describe("찾기", () => {
  test("지어낸 사용자의 이름과 아이디를 찾는다(조사가 붙어도, 영문은 대소문자를 가리지 않고)", () => {
    expect(scan("문의는 가람솔에게 하세요")).toEqual(["userName:가람솔"]);
    expect(scan("담당: sample-teacher-11")).toEqual(["userId:sample-teacher-11"]);
    expect(scan("Ask dana kim or KIM.")).toEqual(["userName:dana kim", "userId:KIM"]);
  });

  test("영문·숫자 이름과 아이디는 더 긴 낱말의 일부면 찾지 않고, 너무 짧은 이름·아이디는 보지 않는다", () => {
    expect(scan("kimchi와 skim, kim1")).toEqual([]);
    expect(scan("솔밭에서 ab 조와 만납니다")).toEqual([]);
  });

  test("두 글자 이하 이름과 역할 낱말과 같은 이름은 한글 글에서 떨어진 자리에서만 찾는다(#2809)", () => {
    const people = [
      { userId: "sample-teacher-21", userName: "교사" },
      { userId: "sample-manager-21", userName: "관리자" },
      { userId: "sample-student-21", userName: "한솔" },
      { userId: "sample-teacher-22", userName: "가람솔" },
    ];
    // 보통 글 안의 역할 낱말: 띄어 써도(앞뒤가 한글), 붙여 써도 그 계정이 아니다
    expect(scan("담당 교사", people)).toEqual([]);
    expect(scan("김교사 선생님께", people)).toEqual([]);
    expect(scan("교사 확인란, 학교 관리자에게 문의, 관리자용", people)).toEqual([]);
    expect(scan("한솔반 학생은 한솔 선생님께", people)).toEqual([]);
    // 한글 글에서 떨어져 있으면 찾는다: 칸에 이름만, 구분 글자·숫자·영문 사이, 줄 바꿈 사이
    expect(scan("교사", people)).toEqual(["userName:교사"]);
    expect(scan("작성: 한솔 (2031-03-02)", people)).toEqual(["userName:한솔"]);
    expect(scan("1. 관리자 / 2. 교사", people)).toEqual(["userName:관리자", "userName:교사"]);
    expect(scan("Contact:\n 한솔 \n", people)).toEqual(["userName:한솔"]);
    // 세 글자 이상 이름은 전과 같다: 조사가 붙어도, 다른 글에 붙어 있어도 찾는다
    expect(scan("담당 가람솔 선생님께, 가람솔에게", people)).toEqual(["userName:가람솔"]);
    expect(scan("김가람솔선생님", people)).toEqual(["userName:가람솔"]);
  });

  test("전화번호·이메일·주민등록번호 모양을 찾고, 주민등록번호 뒷자리는 싣지 않는다", () => {
    expect(scan("연락처 010-1234-5678")).toEqual(["phone:010-1234-5678"]);
    expect(scan("01012345678 / +82 10-1234-5678 / 02-123-4567 / (041) 123-4567")).toEqual(["phone:01012345678", "phone:+82 10-1234-5678", "phone:02-123-4567", "phone:041) 123-4567"]);
    expect(scan("메일 sample.teacher@example.com 로")).toEqual(["email:sample.teacher@example.com"]);
    const { findings } = scanTexts([{ text: "주민번호 900101-1234567 입니다", where: "" }], []);
    expect(findings).toEqual([{ type: "rrn", text: "900101-1******", where: "", excerpt: "주민번호 900101-1****** 입니다", count: 1 }]);
    expect(JSON.stringify(findings)).not.toContain("234567");
  });

  test("날짜·시각·긴 번호·수는 전화번호나 주민등록번호로 보지 않는다", () => {
    expect(scan("2031-03-02 09:00, 1234567890123456, 3,000원, 12-3456-7890, 0.5")).toEqual([]);
    expect(scan("A01012345678")).toEqual([]);
  });

  test("이메일 안의 아이디는 또 알리지 않고, 같은 글자는 한 줄로 묶어 센다", () => {
    expect(scan("kim@example.com")).toEqual(["email:kim@example.com"]);
    const { findings, total } = scanTexts(
      [
        { text: "가람솔 선생님", where: "신청 안내" },
        { text: "담당 가람솔", where: "결재" },
      ],
      PEOPLE
    );
    expect(total).toBe(1);
    expect(findings[0]).toMatchObject({ type: "userName", text: "가람솔", where: "신청 안내", excerpt: "가람솔 선생님", count: 2 });
  });

  test("찾은 것이 많으면 상한까지만 싣고 수는 그대로 알린다", () => {
    const texts = Array.from({ length: NAME_CHECK_MAX_FINDINGS + 5 }, (_, n) => ({ text: `sample${n}@example.com`, where: "" }));
    const { findings, total } = scanTexts(texts, []);
    expect(findings).toHaveLength(NAME_CHECK_MAX_FINDINGS);
    expect(total).toBe(NAME_CHECK_MAX_FINDINGS + 5);
  });
});
