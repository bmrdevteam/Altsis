import { hostSchool, lacksSender, senderLine, signedSchool, unnamedSchool, withOfficialSender, withoutOwnSign } from "../docSender.js";

const OWN = "시험용 햇살중학교";
const LETTER = "수신  시청 공원과장\n제목  숲길 정비 협조 요청\n\n1. 아래와 같이 요청합니다.\n\n끝.";

describe("어느 학교의 문서인가", () => {
  const host = (said, over = {}) => hostSchool({ said, title: "푸른솔고등학교 걷기 대회 안내", content: "장소: 운동장", schoolName: OWN, ...over });
  test("결재 문서를 그 학교 이름으로 부탁한 대화의 문서는 그 학교 것이다", () => {
    expect(host("푸른솔고등학교 걷기 대회 내부결재 써 줘.\n안내문도 써 줘")).toBe("푸른솔고등학교");
  });
  test("찾아갈 학교, 이름만 말한 학교, 이 학교가 함께 나오는 말은 정하지 않는다", () => {
    expect(host("푸른솔고등학교 방문 내부결재 써 줘")).toBe("");
    expect(host("푸른솔고등학교 걷기 대회 내부결재 써 줘", { content: "장소: 푸른솔고등학교 운동장" })).toBe("");
    expect(host("푸른솔고등학교 걷기 대회 안내문 써 줘")).toBe("");
    expect(host("햇살중학교와 하는 푸른솔고등학교 걷기 대회 내부결재 써 줘")).toBe("");
  });
  test("말한 학교 이름으로 이미 맺은 글은 그 학교 것이다(chain ch-06d)", () => {
    const signed = (end, said = "푸른솔고등학교 걷기 대회 안내문 써 줘") => signedSchool({ said, content: `# 안내\n\n본문\n\n${end}\n`, schoolName: OWN });
    for (const end of ["푸른솔고등학교", "**푸른솔고등학교장**"]) expect(signed(end)).toBe("푸른솔고등학교");
    for (const end of ["푸른솔고등학교장 귀하", "문의: 푸른솔고등학교", OWN, "끝."]) expect(signed(end)).toBe("");
    expect(signed("푸른솔고등학교", "걷기 대회 안내문 써 줘")).toBe("");
  });
});

describe("밖으로 보내는 공문의 보내는 학교", () => {
  test("빠졌으면 끝에 적고, 내부 결재나 이미 있는 글은 그대로 둔다", () => {
    expect(withOfficialSender(LETTER, { schoolName: OWN, said: "공원과에 보낼 공문 써 줘" })).toBe(`${LETTER}\n\n${OWN}장`);
    expect(withOfficialSender(LETTER, { schoolName: OWN, said: "보내는 곳은 빼 줘", prior: `${LETTER}\n\n${OWN}장` })).toBe(LETTER);
    expect(lacksSender(LETTER.replace("시청 공원과장", "내부결재"), OWN)).toBe(false);
    expect(lacksSender(`${LETTER}\n햇살중학교장`, OWN)).toBe(false);
    expect(lacksSender("# 안내문\n수신자 부담 전화", OWN)).toBe(false);
  });
  test("다른 학교급을 말했으면 적지 않고 한 번 알린다", () => {
    const said = "공원과에 보낼 공문 써 줘. 초5 숲 체험이야";
    expect(withOfficialSender(LETTER, { schoolName: OWN, said })).toBe(LETTER);
    const line = { content: LETTER, said, schoolName: OWN };
    expect(senderLine(line)).toContain("적지 않았습니다");
    expect(senderLine({ ...line, prior: LETTER })).toBe("");
    expect(senderLine({ ...line, answer: "보내는 학교는 비워 두었습니다." })).toBe("");
  });
});

describe("로그인한 계정의 정보로 적은 것", () => {
  const notice = { content: "기숙사 안내\n작성 김가온\n시험용 햇살중학교장", schoolName: OWN, userName: "김가온" };
  test("다른 학교 이야기에 새로 들어갔을 때만 알린다", () => {
    const line = senderLine({ ...notice, said: "고등학교 기숙사 안내문 고쳐 줘" });
    expect(line).toContain("「시험용 햇살중학교」");
    expect(line).toContain("「김가온」");
    expect(senderLine({ ...notice, said: "고등학교 기숙사 안내문 고쳐 줘", prior: notice.content })).toBe("");
    expect(senderLine({ ...notice, said: "기숙사 안내문 고쳐 줘" })).toBe("");
    expect(senderLine({ ...notice, said: "중학교 기숙사 안내문 고쳐 줘" })).toBe("");
    expect(senderLine({ ...notice, said: "고등학교와 우리 햇살중학교가 같이 쓰는 기숙사 안내문" })).toBe("");
  });
});

describe("다른 학교급의 글인데 학교 이름을 듣지 못했을 때(chain ch-11c)", () => {
  const ask = "고등학교 기숙사 안내문이야. 신입생이 읽기 쉽게 고쳐 줘.";
  const doc = "# 기숙사 안내\n\n본문\n\n2026년 12월 29일(화)";
  const unnamed = (said, message = said) => unnamedSchool({ said, message, schoolName: OWN });
  test("학교급만 말했을 때만 그렇다고 본다", () => {
    expect(unnamed(ask)).toBe(true);
    for (const said of ["기숙사 안내문 고쳐 줘", "고등학교 진학 설명회 안내문 써 줘", "초등학교 방문 안내문 써 줘", "푸른솔고등학교 기숙사 안내문이야"]) expect(unnamed(said)).toBe(false);
    expect(unnamed(ask, "우리 학교 이름 넣어 줘")).toBe(false);
  });
  test("끝에 선 로그인한 학교 이름만 빼고, 앞 문서에 있던 서명은 둔다", () => {
    for (const end of [OWN, `${OWN}장`, "**햇살중학교장**", `발신: ${OWN}장`, `${OWN}장 (직인 생략)`, `${OWN} 드림`]) expect(withoutOwnSign(`${doc}\n\n${end}\n`, { schoolName: OWN })).toBe(doc);
    expect(withoutOwnSign(doc, { schoolName: OWN })).toBe(doc);
    expect(withoutOwnSign(`${doc}\n${OWN}`, { schoolName: OWN, prior: `앞 글\n${OWN}` })).toBe(`${doc}\n${OWN}`);
  });
  test("뺀 것은 처음 한 번 알린다", () => {
    const line = { content: doc, said: ask, message: ask, title: "기숙사 안내문", schoolName: OWN };
    expect(senderLine(line)).toContain("적지 않았습니다");
    expect(senderLine({ ...line, prior: doc })).toBe("");
  });
});
