/**
 * 양식 세트 「증명서와 상장」: 재학·졸업·졸업 예정 증명서, 영문 재학 증명서, 상장.
 * 문서 번호, 발급한 날, 직인은 발급할 때 시스템이 채운다(services/docIssueInfo.js). 학교는 문서 화면에서 「직인」이라는 이름의 서명을 먼저 등록한다.
 * 학교 이름도 시스템이 채운다. 영문 이름은 학교 정보에 없어 영문 증명서에서만 「[School Name]」으로 두고 적용한 뒤 고쳐 쓴다.
 * 사람은 증명서마다 다시 적지 않고 기록 양식 하나에서 읽는다.
 */
import { archivePath, createBlocks, data, head, issuePath, text } from "./blocks.js";
import { input, record } from "./recordFields.js";

export const CERTIFICATE_PACK_TITLE = "증명서와 상장";
export const CERTIFICATE_PACK_DESCRIPTION = "문서 번호와 직인이 들어가는 재학·졸업 증명서, 영문 재학 증명서, 상장";
const PERSON = "증명서 정보";
const AWARD = "상장 내용";
const SEAL = "직인";
const NUMBER = ["제 ", { location: issuePath("no") }, " 호"];

const bare = { borderStyle: "none", borderWidth: 0 };
const center = { align: "center", ...bare };

/** 테두리 없이 놓는 한 줄들 */
const lines = (table, cells, spec = {}) => table({ columns: [1], rows: cells.map((one) => (Array.isArray(one) ? one : [one])), ...bare, ...spec });
const numberLine = (table, pieces) => lines(table, [data(pieces, { ...bare, align: "left", fontSize: "14px" })]);
/** 「○○학교장」과 직인 */
const principal = (table, pieces, fontSize = "28px") => lines(table, [data([...pieces, { location: issuePath(`sign//${SEAL}`) }], { ...center, fontSize, fontWeight: 700 })]);
const PRINCIPAL = [{ location: issuePath("school") }, "장"];

/** 증명서의 몸통: 번호 → 제목 → 사람 → 증명하는 글 → 날짜 → 학교와 직인 */
const certificate = ({ prefix, title, heading = title, labels, statement, date, issuer, number, titleSize = "40px" }) => {
  const { frame, table } = createBlocks(prefix);
  return {
    type: "print",
    title,
    data: [
      frame(),
      numberLine(table, number),
      lines(table, [text(heading, { ...center, fontSize: titleSize, fontWeight: 700 })]),
      table({ columns: [1, 2.6], rowHeight: 56, rows: labels.map(([name, field]) => [head(name, { fontSize: "17px" }), data(archivePath(PERSON, field), { fontSize: "17px" })]) }),
      lines(table, [text(statement, { ...center, fontSize: "20px" })], { rowHeight: 120 }),
      lines(table, [data(issuePath(date), { ...center, fontSize: "18px" })]),
      principal(table, issuer, prefix === "cee" ? "22px" : undefined),
    ],
  };
};

const award = () => {
  const { frame, table } = createBlocks("awd");
  const of = (field) => ({ location: archivePath(AWARD, field) });
  return {
    type: "print",
    title: "상장",
    data: [
      frame({ color: "#8a6d1f" }),
      numberLine(table, NUMBER),
      lines(table, [text("상  장", { ...center, fontSize: "56px", fontWeight: 700 })]),
      lines(table, [data([of("상 이름")], { ...center, fontSize: "26px", fontWeight: 700 })]),
      lines(table, [data([of("학년과 반"), "\n", of("받는 학생")], { ...bare, align: "right", fontSize: "22px", fontWeight: 600 })]),
      lines(table, [data([of("칭찬하는 글")], { ...center, fontSize: "23px" })], { rowHeight: 180 }),
      lines(table, [data(issuePath("date"), { ...center, fontSize: "19px" })]),
      principal(table, PRINCIPAL, "30px"),
    ],
  };
};

export const buildCertificatePack = () => {
  const person = [["성명", "성명"], ["생년월일", "생년월일"], ["학년과 반", "학년과 반"], ["입학 연월일", "입학 연월일"]];
  const korean = { date: "date", issuer: PRINCIPAL, number: NUMBER };
  return {
    pack: CERTIFICATE_PACK_TITLE,
    language: "ko",
    version: 1,
    formArchive: [
      record(PERSON, "object", ["성명", "생년월일", "학년과 반", "입학 연월일", "졸업 연월일", "영문 이름", "영문 생년월일", "영문 학년", "영문 입학일"].map(input)),
      record(AWARD, "object", ["상 이름", "학년과 반", "받는 학생", "칭찬하는 글"].map(input)),
    ],
    formEvaluation: [],
    forms: [
      certificate({ ...korean, prefix: "cen", title: "재학 증명서", heading: "재 학 증 명 서", labels: person, statement: "위 사람은 우리 학교에\n재학하고 있음을 증명합니다." }),
      certificate({ ...korean, prefix: "cgr", title: "졸업 증명서", heading: "졸 업 증 명 서", labels: [person[0], person[1], person[3], ["졸업 연월일", "졸업 연월일"]], statement: "위 사람은 우리 학교를\n졸업하였음을 증명합니다." }),
      certificate({ ...korean, prefix: "cex", title: "졸업 예정 증명서", heading: "졸 업 예 정 증 명 서", labels: [person[0], person[1], person[2], ["졸업 예정일", "졸업 연월일"]], statement: "위 사람은 우리 학교를\n졸업할 예정임을 증명합니다." }),
      certificate({
        prefix: "cee",
        title: "Certificate of Enrollment",
        labels: [["Name", "영문 이름"], ["Date of Birth", "영문 생년월일"], ["Grade", "영문 학년"], ["Date of Admission", "영문 입학일"]],
        statement: "This is to certify that the student named above\nis currently enrolled at this school.",
        date: "dateEn",
        issuer: ["Principal, [School Name] "],
        number: ["No. ", { location: issuePath("no") }],
        titleSize: "34px",
      }),
      award(),
    ],
  };
};
