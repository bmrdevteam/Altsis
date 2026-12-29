/**
 * 학교에서 실제로 쓰는 품의서 꼴의 시험 양식. 표·합친 칸·글꼴 서식은 실제 그대로이고, 학교·사람·연락처·그림은 지어낸 값이다.
 * 칸: 제목(text) · 기안문(docResponse: (제목 작성)·(본문작성)·견본 이름 홍길동·시행 번호와 날짜) · 첨부 파일 · 결재자(지정 2 + 고정 2) · 회람
 */
export const PROPOSAL_TEMPLATE = `<table style="width: 656px;"><colgroup><col style="width: 303px;"><col style="width: 63px;"><col style="width: 290px;"></colgroup><tbody><tr><td colspan="3" rowspan="1" colwidth="303,63,290" style="border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><strong>"오늘도 함께 자랍니다!"</strong></p></td></tr><tr><td colspan="1" rowspan="1" colwidth="303" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><img src="https://example.com/line.png" width="183" data-align="left" style="width: 183px; max-width: 100%; height: auto; display: block; margin-right: auto;"></td><td colspan="1" rowspan="1" colwidth="63" style="border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td><td colspan="1" rowspan="1" colwidth="290" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><img src="data:image/png;base64,iVBORw0KGgo=" width="149" data-align="right" style="width: 149px; max-width: 100%; height: auto; display: block; margin-left: auto; margin-right: 0px;"></td></tr></tbody></table>

<table style="width: 667px;"><colgroup><col style="width: 67px;"><col style="width: 600px;"></colgroup><tbody><tr><td colspan="1" rowspan="1" colwidth="67" style="vertical-align: top; border-width: 2px; border-style: none; border-color: currentcolor;"><p style="text-align: left;"><span style="color: rgb(0, 0, 0);">수신</span></p></td><td colspan="1" rowspan="1" colwidth="600" style="background-color: rgb(255, 255, 255); vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p><span style="color: rgb(0, 0, 0);">내부결재</span></p></td></tr><tr><td colspan="1" rowspan="1" colwidth="67" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p><span style="color: rgb(0, 0, 0);">경유</span></p></td><td colspan="1" rowspan="1" colwidth="600" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td></tr><tr><td colspan="1" rowspan="1" colwidth="67" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p><span style="color: rgb(0, 0, 0);">제목</span></p></td><td colspan="1" rowspan="1" colwidth="600" style="background-color: rgb(255, 255, 255); vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p><span style="font-size: 14px;">(제목 작성)</span></p></td></tr><tr><td colspan="2" rowspan="1" colwidth="67,600" style="border-width: 1px; border-style: none; border-color: currentcolor;"><img src="https://example.com/line.png" data-align="left" style="max-width: 100%; height: auto; display: block; margin-right: auto;"></td></tr><tr><td colspan="2" rowspan="1" colwidth="67,600" style="border-width: 1px; border-style: none; border-color: currentcolor;"><p>(본문작성)</p></td></tr></tbody></table>

<p style="text-align: center"><span style="color: rgb(0, 0, 0); font-size: 28px;">햇 살 학 교 장</span></p>

<table style="width: 667px;"><colgroup><col style="width: 67px;"><col style="width: 600px;"></colgroup><tbody><tr><td colspan="2" rowspan="1" colwidth="67,600" style="border-width: 1px; border-style: none; border-color: currentcolor;"><img src="https://example.com/line.png" data-align="left" style="max-width: 100%; height: auto; display: block; margin-right: auto;"></td></tr></tbody></table>

<table style="width: 652px;"><colgroup><col style="width: 92px;"><col style="width: 101px;"><col style="width: 94px;"><col style="width: 66px;"><col style="width: 89px;"><col style="width: 74px;"><col style="width: 84px;"><col style="width: 52px;"></colgroup><tbody><tr><td colspan="1" rowspan="1" colwidth="92" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">담당자</span></p></td><td colspan="1" rowspan="1" colwidth="101" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;"><strong>홍길동</strong></span></p></td><td colspan="1" rowspan="1" colwidth="94" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">부장</span></p></td><td colspan="1" rowspan="1" colwidth="66" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;"><strong>홍길동</strong></span></p></td><td colspan="1" rowspan="1" colwidth="89" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">교감</span></p></td><td colspan="1" rowspan="1" colwidth="74" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;"><strong>홍길동</strong></span></p></td><td colspan="1" rowspan="1" colwidth="84" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">교장</span></p></td><td colspan="1" rowspan="1" colwidth="52" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;"><strong>박교장</strong></span></p></td></tr><tr><td colspan="1" rowspan="1" colwidth="92" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">협조자</span></p></td><td colspan="1" rowspan="1" colwidth="101" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">교육지원실장</span></p></td><td colspan="1" rowspan="1" colwidth="94" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;"><strong>최실장</strong></span></p></td><td colspan="1" rowspan="1" colwidth="66" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td><td colspan="1" rowspan="1" colwidth="89" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td><td colspan="1" rowspan="1" colwidth="74" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td><td colspan="1" rowspan="1" colwidth="84" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td><td colspan="1" rowspan="1" colwidth="52" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td></tr><tr><td colspan="1" rowspan="1" colwidth="92" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">시행</span></p></td><td colspan="4" rowspan="1" colwidth="101,94,66,89" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p><span style="color: rgb(0, 0, 0); font-size: 10pt;">햇살학교-2026-&nbsp; &nbsp; &nbsp; (2026.09.01.)</span></p></td><td colspan="1" rowspan="1" colwidth="74" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">접수</span></p></td><td colspan="2" rowspan="1" colwidth="84,52" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><a target="_blank" rel="noopener noreferrer" href="mailto:office@example.com"><span style="color: rgb(0, 0, 0); font-size: 9pt;">office@example.com</span></a></p></td></tr><tr><td colspan="1" rowspan="1" colwidth="92" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">전화</span></p></td><td colspan="2" rowspan="1" colwidth="101,94" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">02-000-0000</span></p></td><td colspan="1" rowspan="1" colwidth="66" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">전송</span></p></td><td colspan="2" rowspan="1" colwidth="89,74" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0); font-size: 10pt;">02-000-0001</span></p></td><td colspan="1" rowspan="1" colwidth="84" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p><span style="color: rgb(0, 0, 0); font-size: 10pt;">공개</span></p></td><td colspan="1" rowspan="1" colwidth="52" style="vertical-align: top; border-width: 1px; border-style: none; border-color: currentcolor;"><p></p></td></tr><tr><td colspan="8" rowspan="1" colwidth="92,101,94,66,89,74,84,52" style="border-width: 1px; border-style: none; border-color: currentcolor;"><p style="text-align: center;"><span style="color: rgb(0, 0, 0);"><strong>‘함께 배우고 함께 자라는 학교’</strong></span></p></td></tr></tbody></table>

<p></p>`;

const person = (userId, userName) => ({ user: `oid-${userId}`, userId, userName });
export const PEOPLE = {
  me: person("kim", "김하늘"),
  head: person("lee", "이바다"),
  vice: person("jung", "정나무"),
  office: person("choi", "최실장"),
  principal: person("park", "박교장"),
  other: person("han", "한마루"),
};

/** 활동(AltForm) 꼴. */
export const proposalForm = (extra = {}) => ({
  _id: "f".repeat(24),
  board: "b".repeat(24),
  title: "햇살학교 결재 시스템",
  isActive: true,
  isDraft: false,
  settings: { allowResubmit: true, allowMultipleResponses: true },
  fields: [
    { _id: "title", label: "제목", type: "text", permission: "respondent", required: false },
    { _id: "doc", label: "기안문", type: "docResponse", permission: "respondent", required: false, content: PROPOSAL_TEMPLATE },
    { _id: "file", label: "첨부 파일", type: "file", permission: "respondent", required: false },
    {
      _id: "line",
      label: "결재자",
      type: "approval",
      permission: "respondent",
      required: true,
      approvalLine: {
        steps: [
          { order: 0, label: "부장", mode: "pick" },
          { order: 1, label: "교감/연구소장", mode: "pick" },
          { order: 2, label: "교육지원실장", mode: "fixed", approver: PEOPLE.office },
          { order: 3, label: "교장", mode: "fixed", approver: PEOPLE.principal },
        ],
        circulation: { mode: "off", users: [] },
      },
    },
    { _id: "circ", label: "회람", type: "circulation", permission: "respondent", required: false, circulation: { mode: "pick", users: [] } },
  ],
  approvalGroups: [
    { id: "g1", title: "고등 교무부", kind: "both", members: [{ label: "부장", user: PEOPLE.head }, { label: "교감", user: PEOPLE.vice }] },
    { id: "g2", title: "고등(회람)", kind: "circulation", members: [{ user: PEOPLE.other }, { user: PEOPLE.head }] },
  ],
  ...extra,
});
