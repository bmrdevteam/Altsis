import i18n from "i18n";

/* 영어 사전의 값에는 한글이 없어야 한다(영어 화면에 한국어가 섞이지 않게).
 * 일부러 둔 것만 아래에 까닭과 함께 적는다: 파일 머리글·저장 키·판별 낱말처럼 글자 그대로 써야 하는 값이다.
 * 목록에 있어도 한글이 없어진 항목은 통과한다(고친 뒤 목록에서 지우면 된다). */
const ALLOWED: Record<string, string> = {
  "common:language.ko": "언어 고르기에서 그 언어의 제 이름으로 보인다",
  "admin:users.bulk.help": "일괄 등록 엑셀 양식의 머리글(이름·비밀번호…)은 파일 형식이라 한국어 그대로다",
  "pages:archive.excel.helpCopyKey": "기록 엑셀의 학생 식별키 머리글(#학년, #이름)은 파일 형식이다",
  "pages:archive.excel.helpKeyFixed": "기록 엑셀의 학생 식별키 머리글(#학년, #이름)은 파일 형식이다",
  "forms:builder.doc.responseHint": "Alter가 채울 자리를 가리는 판별 낱말 「작성」은 양식에 그 글자로 적어야 한다",
  "alter:prep.responseModeHint": "판별 낱말 「작성」",
  "alter:prep.responseNote": "판별 낱말 「작성」",
  "alter:prep.gradeNote": "Alter 패널 갈래가 고친다(단추 이름)",
  "alter:prep.archiveNote": "Alter 패널 갈래가 고친다(단추 이름)",
};

const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
type TNode = { [key: string]: string | TNode };
const flat = (node: TNode, prefix = ""): [string, string][] =>
  Object.entries(node).flatMap(([key, value]) => (typeof value === "string" ? [[prefix + key, value] as [string, string]] : flat(value, `${prefix}${key}.`)));

describe("영어 사전에 한글이 없다", () => {
  const namespaces = Object.keys(i18n.store.data.en ?? {});

  test("모든 영역을 본다", () => {
    expect(namespaces.length).toBeGreaterThan(8);
    expect(namespaces).toEqual(expect.arrayContaining(["common", "admin", "forms", "pages", "notice"]));
  });

  test("허용 목록 밖의 값에 한글이 없다", () => {
    const found = namespaces.flatMap((ns) =>
      flat(i18n.getResourceBundle("en", ns) as TNode)
        .filter(([key, value]) => HANGUL.test(value) && !(`${ns}:${key}` in ALLOWED))
        .map(([key, value]) => `${ns}:${key} = ${value}`)
    );
    expect(found).toEqual([]);
  });
});
