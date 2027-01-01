/**
 * 기본 보드 활동: 돈·시설·민원·채용·연수. 교사가 부담이 크다고 답한 업무부터 넣었다
 * (전교조 2026년 5월 조사, 교사 1,902명: 회계·품의·정산 60.4%, 채용 41.5%, 민원 39.8%, 시설·안전점검 35.9%).
 * 금액 기준이나 처리 기한은 학교마다 달라 칸에 넣지 않는다.
 */
import { PRIVATE, REPEATED, REPLY, REQUIRED, approval, choice, field, guide, paper, table, when, priced, total, difference, whenNotZero } from "./fields.js";

const score = (label, minLabel, maxLabel) => field("scale", label, { ...REQUIRED, validation: { min: 1, max: 5, minLabel, maxLabel } });
const check = (label) => choice("radio", label, ["이상 없음", "고쳐야 함", "해당 없음"], REQUIRED);

export const OPERATIONS_ACTIVITIES = Object.freeze({
  "activity-settlement.json": {
    title: "지출 정산",
    description: "품의한 금액과 쓴 금액을 견주고 영수증을 붙여 정산합니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "품의 제목", REQUIRED),
      field("multiDate", "쓴 날", REQUIRED),
      priced("쓴 내역", ["품목", "규격", "수량", "단가", "금액"], 4, REQUIRED),
      field("number", "품의한 금액(원)", REQUIRED),
      total("쓴 금액(원)", "쓴 내역", "금액", REQUIRED),
      difference("남은 금액(원)", "품의한 금액(원)", "쓴 금액(원)"),
      field("textarea", "금액이 달라진 까닭", { ...REQUIRED, ...whenNotZero("남은 금액(원)") }),
      choice("radio", "결제 방법", ["학교 카드", "계좌 이체", "먼저 내고 돌려받기"], REQUIRED),
      field("text", "돌려받을 사람", { ...REQUIRED, ...when("결제 방법", "먼저 내고 돌려받기") }),
      field("file", "영수증", REQUIRED),
      approval("결재", "부장", "행정실장"),
      choice("select", "정산 상태", ["확인 중", "보완 필요", "정산 마침"], REPLY),
    ],
  },
  "activity-quotes.json": {
    title: "견적 비교",
    description: "업체 견적을 한 표로 견주고 고른 까닭을 남겨 결재를 받습니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "살 것 또는 맡길 일", REQUIRED),
      paper("견적 비교표", table(["업체", "금액", "포함된 것", "납품·완료일", "사후 관리"], 3), REQUIRED),
      field("file", "견적서", REQUIRED),
      field("text", "고른 업체", REQUIRED),
      field("number", "고른 금액(원)", REQUIRED),
      choice("multiSelect", "고른 기준", ["가격", "품질", "납품 시기", "안전 인증", "지난 거래", "사후 관리"], REQUIRED),
      field("textarea", "고른 까닭", REQUIRED),
      approval("결재", "부장", "행정실장", "교장"),
    ],
  },
  "activity-interview.json": {
    title: "채용 면접 심사표",
    description: "심사 위원이 지원자마다 같은 기준으로 점수와 근거를 남깁니다.",
    category: "record",
    settings: REPEATED,
    fields: [
      field("text", "지원 분야", REQUIRED),
      field("text", "지원자 번호", REQUIRED),
      choice("radio", "이해관계가 있나요", ["없습니다", "있습니다"], REQUIRED),
      guide("이 지원자는 심사하지 않습니다. 그대로 내면 담당자가 다른 위원으로 바꿉니다.", "심사 제외"),
      ...[
        ["전문성", "부족하다", "뛰어나다"],
        ["수업·업무 실행력", "부족하다", "뛰어나다"],
        ["학생 이해", "부족하다", "뛰어나다"],
        ["협력과 소통", "부족하다", "뛰어나다"],
      ].map((one) => ({ ...score(...one), ...when("이해관계가 있나요", "없습니다") })),
      field("textarea", "점수의 근거", { ...REQUIRED, ...when("이해관계가 있나요", "없습니다") }),
      choice("radio", "종합 의견", ["추천", "보류", "추천하지 않음"], { ...REQUIRED, ...when("이해관계가 있나요", "없습니다") }),
      field("signature", "심사 위원 서명", REQUIRED),
    ].map((one) => (one.label === "심사 제외" ? { ...one, ...when("이해관계가 있나요", "있습니다") } : one)),
  },
  "activity-complaint.json": {
    title: "민원·건의",
    description: "학생과 보호자의 의견을 한 창구로 받고 처리 결과를 답합니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      choice("radio", "종류", ["건의", "문의", "불편 신고", "칭찬"], REQUIRED),
      choice("select", "분야", ["수업·평가", "생활 지도", "급식", "시설·안전", "통학", "행정", "기타"], REQUIRED),
      field("text", "한 줄로 쓰면", REQUIRED),
      field("textarea", "내용", REQUIRED),
      field("textarea", "바라는 해결 방법"),
      field("file", "참고 자료"),
      choice("radio", "답변 받을 방법", ["여기에서", "전화", "만나서"], REQUIRED),
      field("text", "연락처", { ...REQUIRED, ...when("답변 받을 방법", "전화", "만나서") }),
      choice("select", "처리 상태", ["접수", "확인 중", "답변 마침"], REPLY),
      field("textarea", "답변", REPLY),
      field("textarea", "내부 메모", PRIVATE),
    ],
  },
  "activity-safety-check.json": {
    title: "시설 안전 점검",
    description: "맡은 곳을 같은 항목으로 점검하고 고칠 곳을 바로 알립니다.",
    category: "record",
    settings: REPEATED,
    fields: [
      field("date", "점검한 날", REQUIRED),
      choice("select", "장소", ["교실", "복도·계단", "화장실", "과학실·실습실", "체육관·운동장", "급식실", "기숙사", "기타"], REQUIRED),
      field("text", "자세한 위치", REQUIRED),
      check("바닥·벽·천장"),
      check("문·창문·난간"),
      check("전기·조명"),
      check("소화기·비상구"),
      check("가구·기구"),
      choice("radio", "고칠 곳이 있나요", ["없어요", "있어요", "바로 막아야 해요"], REQUIRED),
      field("textarea", "고칠 곳과 상태", { ...REQUIRED, ...when("고칠 곳이 있나요", "있어요", "바로 막아야 해요") }),
      field("file", "사진", { ...REQUIRED, ...when("고칠 곳이 있나요", "있어요", "바로 막아야 해요") }),
      field("textarea", "먼저 한 조치", { ...REQUIRED, ...when("고칠 곳이 있나요", "바로 막아야 해요") }),
      approval("확인", "안전 담당"),
      choice("select", "처리 상태", ["접수", "고치는 중", "마침"], REPLY),
    ],
  },
  "activity-trip-report.json": {
    title: "출장·연수 보고",
    description: "다녀온 내용과 학교에 적용할 것을 짧게 보고합니다.",
    category: "record",
    settings: REPEATED,
    fields: [
      choice("radio", "종류", ["출장", "연수"], REQUIRED),
      field("text", "출장·연수 이름", REQUIRED),
      field("multiDate", "날짜", REQUIRED),
      field("text", "장소와 주관", REQUIRED),
      field("number", "이수 시간", { ...REQUIRED, ...when("종류", "연수") }),
      field("textarea", "핵심 내용", REQUIRED),
      field("textarea", "우리 학교에 적용할 것", REQUIRED),
      field("file", "자료와 이수증"),
      approval("확인", "부장"),
    ],
  },
});
