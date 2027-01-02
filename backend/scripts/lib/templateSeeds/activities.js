/**
 * 기본 보드 활동 템플릿. 학교라면 어디나 쓰는 신청·기록·조사·수업 활동만 둔다.
 * 하는 일이 겹치는 것은 한 활동으로 합치고, 고른 답에 따라 필요한 칸만 보이게 한다(조건부 표시).
 *
 * 파일(`activity-*.json`)은 여기서 만든다: 고칠 때는 이 파일을 고치고 `npm run build-template-seeds`를 돌린다.
 * 보드 템플릿(boards.js)은 이름으로 같은 활동을 담는다. 두 벌로 두지 않는다.
 *
 * 서식의 근거(공개된 것만 견주었다):
 *  - 결석 신고서: 학교생활기록부 기재요령(5일 안에 내고, 이틀이 넘으면 진단서나 소견서)
 *  - 교외체험학습 신청서·보고서: 중·고등학교가 공개한 서식(3일 전 신청, 7일 안에 보고, 5일 이상이면 주 1회 통화)
 *  - 개인정보 동의서: 개인정보 보호법 제15조가 알리라고 한 네 가지(목적, 항목, 기간, 거부할 권리)
 * 기한은 학교마다 달라 안내 칸에만 적는다(받은 학교가 고친다). 실제 학교·사람 이름은 넣지 않는다.
 */

import { REQUIRED, REPLY, PRIVATE, field, choice, guide, paper, approval, circulation, when, limit, WEEKDAYS, GRADES, table, REPEATED, ONCE, journal, ASSESSED, rubric, graded, GUARDIAN, student, priced, total, nextActivity, STAFF_ONLY } from "./fields.js";
import { OPERATIONS_ACTIVITIES } from "./activitiesOperations.js";
import { CARE_ACTIVITIES } from "./activitiesCare.js";
import { OFFICE_ACTIVITIES } from "./activitiesOffice.js";
import { ADMISSION_ACTIVITIES } from "./activitiesAdmission.js";
import { ENGLISH_ACTIVITIES } from "./activitiesEnglish.js";
import { ENGLISH_MORE_ACTIVITIES } from "./activitiesEnglishMore.js";
import { SCHOOL_LIFE_ACTIVITIES } from "./activitiesSchoolLife.js";
import { renderOutput } from "./outputParts.js";
import { WORKSHEET_ACTIVITIES } from "./worksheets/index.js";

/** 파일 이름 → { title, description, category, settings, fields, rubrics } */
export const ACTIVITY_TEMPLATES = Object.freeze({
  // ── 신청·결재: 교직원
  "activity-draft.json": {
    title: "기안",
    description: "결재가 필요한 문서를 써서 올립니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "제목", REQUIRED),
      paper("기안문", "1. 관련 근거: \n2. 내용: \n3. 요청 사항: ", REQUIRED),
      field("file", "첨부 파일"),
      approval("결재", "부장", "교감", "교장"),
      circulation(),
      field("text", "문서 번호", REPLY),
    ],
  },
  "activity-purchase.json": {
    title: "지출 품의",
    description: "살 물품과 금액, 예산을 적어 결재를 받습니다.",
    category: "request",
    settings: { ...REPEATED, ...nextActivity("지출 정산", "정산 쓰기", "approved", { 제목: "품의 제목", "물품과 금액": "쓴 내역", "합계(원)": "품의한 금액(원)" }) },
    fields: [
      field("text", "제목", REQUIRED),
      choice("select", "예산 항목", ["학교 운영비", "교육 활동비", "학생 활동비", "시설비", "기타"], REQUIRED),
      field("date", "필요한 날", REQUIRED),
      field("text", "구매처"),
      priced("물품과 금액", ["품목", "규격", "수량", "단가", "금액"], 4, REQUIRED),
      total("합계(원)", "물품과 금액", "금액", REQUIRED),
      field("textarea", "필요한 까닭", REQUIRED),
      choice("radio", "결제 방법", ["카드", "계좌 이체", "현금"], REQUIRED),
      field("file", "견적서"),
      approval("결재", "부장", "행정실장", "교장"),
      choice("select", "처리 상태", ["확인 중", "구입함", "정산 마침"], REPLY),
      field("file", "영수증", REPLY),
    ],
  },
  "activity-work-leave.json": {
    title: "근무 신청",
    description: "교직원의 휴가, 지각, 조퇴, 외출, 출장을 한곳에서 신청합니다.",
    category: "request",
    settings: { ...REPEATED, ...nextActivity("출장·연수 보고", "출장 보고 쓰기", "approved", { 출장지: "장소와 주관", 사유: "출장·연수 이름", 날짜: "날짜" }) },
    fields: [
      choice("select", "종류", ["연가", "반차(오전)", "반차(오후)", "병가", "공가", "경조 휴가", "지각", "조퇴", "외출", "출장"], REQUIRED),
      field("multiDate", "날짜", REQUIRED),
      field("time", "시작 시각", { ...REQUIRED, ...when("종류", "지각", "조퇴", "외출", "출장") }),
      field("time", "끝나는 시각", { ...REQUIRED, ...when("종류", "지각", "외출", "출장") }),
      field("text", "출장지", { ...REQUIRED, ...when("종류", "출장") }),
      choice("radio", "이동 방법", ["대중교통", "학교 차", "자기 차"], { ...REQUIRED, ...when("종류", "출장") }),
      field("number", "여비(원)", when("종류", "출장")),
      field("textarea", "사유", REQUIRED),
      field("textarea", "수업과 업무 대신할 사람", REQUIRED),
      field("file", "증빙 자료", when("종류", "병가", "공가", "경조 휴가", "출장")),
      approval("결재", "부장", "교감"),
      circulation(),
    ],
  },
  "activity-reservation.json": {
    title: "시설·기자재 예약",
    description: "날짜와 교시를 골라 예약합니다. 같은 시간에는 한 건만 됩니다.",
    category: "request",
    settings: { ...REPEATED, shareResponses: true },
    fields: [
      choice("select", "빌릴 것", ["강당", "체육관", "과학실", "컴퓨터실", "회의실", "노트북 묶음", "태블릿 묶음", "카메라"], { ...REQUIRED, ...limit(1) }),
      field("multiDate", "날짜", { ...REQUIRED, ...WEEKDAYS, ...limit(1) }),
      choice("multiSelect", "교시", ["1교시", "2교시", "3교시", "4교시", "5교시", "6교시", "7교시", "8교시", "방과후"], { ...REQUIRED, ...limit(1) }),
      field("text", "사용 목적", REQUIRED),
      field("number", "인원"),
      approval("담당 교사", "담당 교사"),
    ],
  },
  "activity-repair.json": {
    title: "고장 수리 요청",
    description: "고장 난 곳을 사진과 함께 알리고 처리 상태를 봅니다.",
    category: "request",
    settings: { ...REPEATED, shareResponses: true, showOwnerFields: true },
    fields: [
      field("text", "장소", REQUIRED),
      choice("select", "고장 난 것", ["전기·조명", "수도·화장실", "냉난방", "문·창문", "책걸상·가구", "컴퓨터·인터넷", "기타"], REQUIRED),
      field("textarea", "어떤 상태인가요", REQUIRED),
      field("file", "사진"),
      choice("radio", "급한 정도", ["다칠 위험이 있어요", "수업에 지장이 있어요", "천천히 해도 돼요"], REQUIRED),
      choice("select", "처리 상태", ["접수", "수리 중", "마침", "수리 어려움"], REPLY),
      field("textarea", "처리 내용", REPLY),
    ],
  },

  // ── 신청·결재: 학생과 보호자
  "activity-absence.json": {
    title: "결석 신고서",
    description: "결석, 지각, 조퇴, 결과의 까닭과 증빙을 냅니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      student("학생", REQUIRED),
      guide("- 결석한 날부터 5일 안에 냅니다.\n- 아파서 사흘 이상 결석하면 진단서나 의사 소견서를 붙입니다.\n- 이틀까지는 처방전, 보호자 의견서로 대신할 수 있습니다."),
      choice("radio", "종류", ["결석", "지각", "조퇴", "결과"], REQUIRED),
      field("multiDate", "날짜", REQUIRED),
      field("text", "빠진 시간", { ...REQUIRED, ...when("종류", "지각", "조퇴", "결과") }),
      choice("radio", "까닭", ["질병", "출석 인정(경조사, 대회 등)", "기타"], REQUIRED),
      field("textarea", "자세한 사유", REQUIRED),
      choice("select", "증빙 서류", ["진단서·소견서", "진료 확인서", "처방전·약 봉투", "보호자 의견서", "경조사·대회 확인 서류"], REQUIRED),
      field("file", "증빙 자료"),
      field("text", "보호자 성명", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
      approval("담임 확인", "담임"),
      choice("select", "출결 처리", ["질병", "출석 인정", "기타", "미인정"], REPLY),
    ],
  },
  "activity-early-leave.json": {
    title: "조퇴·외출 신청",
    description: "학생이 학교를 나가기 전에 담임의 허락을 받습니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      student("학생", REQUIRED),
      choice("radio", "종류", ["조퇴", "외출"], REQUIRED),
      field("date", "날짜", REQUIRED),
      field("time", "나가는 시각", REQUIRED),
      field("time", "돌아오는 시각", { ...REQUIRED, ...when("종류", "외출") }),
      field("textarea", "사유", REQUIRED),
      choice("radio", "보호자에게 알렸나요", ["알렸어요", "아직이에요"], REQUIRED),
      field("file", "증빙 자료"),
      approval("담임 확인", "담임"),
    ],
  },
  "activity-field-study.json": {
    title: "교외체험학습 신청서",
    description: "체험학습의 기간, 계획, 인솔자를 적어 학교의 허가를 받습니다.",
    category: "request",
    settings: { ...REPEATED, ...nextActivity("교외체험학습 보고서", "보고서 쓰기", "approved", { 학생: "학생", 기간: "기간", 목적지: "다녀온 곳" }) },
    fields: [
      student("학생", REQUIRED),
      guide("- 떠나기 3일 전까지 냅니다.\n- 허가를 받은 뒤에 떠납니다.\n- 다녀와서 7일 안에 보고서를 냅니다.\n- 5일 이상이면 일주일에 한 번 담임과 통화합니다."),
      field("multiDate", "기간", REQUIRED),
      field("number", "올해 이미 쓴 일수", REQUIRED),
      choice("radio", "학습 형태", ["가족 여행", "친인척 방문", "답사·견학", "체험 활동"], REQUIRED),
      field("text", "목적지", REQUIRED),
      field("text", "숙박 장소"),
      field("textarea", "목적", REQUIRED),
      paper("날짜별 계획", table(["날짜", "장소", "할 일"], 4), REQUIRED),
      field("text", "인솔자(이름, 관계, 연락처)", REQUIRED),
      field("text", "보호자 성명", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
      approval("결재", "담임", "교감"),
    ],
  },
  "activity-field-study-report.json": {
    title: "교외체험학습 보고서",
    description: "다녀온 곳과 배운 점을 사진과 함께 정리해 냅니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      student("학생", REQUIRED),
      field("text", "제목", REQUIRED),
      field("multiDate", "기간", REQUIRED),
      field("text", "다녀온 곳", REQUIRED),
      field("text", "함께 간 사람", REQUIRED),
      paper("날짜별로 한 일", table(["날짜", "장소", "한 일"], 4), REQUIRED),
      field("textarea", "배우고 느낀 점", REQUIRED),
      field("file", "사진과 증빙", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
      approval("담임 확인", "담임"),
    ],
  },
  "activity-counsel-request.json": {
    title: "상담 신청",
    description: "학생과 보호자가 바라는 때와 이야기할 것을 적어 상담을 신청합니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      choice("radio", "상담 받는 사람", ["학생", "보호자", "학생과 보호자"], REQUIRED),
      field("multiDate", "바라는 날짜", { ...REQUIRED, ...WEEKDAYS }),
      choice("multiSelect", "바라는 시간", ["점심시간", "방과후", "저녁"], REQUIRED),
      choice("radio", "상담 방법", ["만나서", "전화", "화상"], REQUIRED),
      choice("multiSelect", "이야기할 것", ["공부", "진로·진학", "친구 관계", "학교생활", "마음 건강", "기타"], REQUIRED),
      field("textarea", "미리 알리고 싶은 것"),
      field("text", "정한 날짜와 시간", REPLY),
    ],
  },
  "activity-after-school.json": {
    title: "방과후 강좌 신청",
    description: "강좌마다 정한 인원까지만 받습니다.",
    category: "request",
    settings: { allowResubmit: true, showOwnResponse: true },
    fields: [
      student("학생", REQUIRED),
      guide("| 강좌 | 요일과 시간 | 장소 | 정원 |\n| --- | --- | --- | --- |\n| 강좌 가 |   |   | 20명 |\n| 강좌 나 |   |   | 20명 |\n| 강좌 다 |   |   | 20명 |", "강좌 안내"),
      choice("select", "강좌", ["강좌 가", "강좌 나", "강좌 다"], { ...REQUIRED, ...limit(20) }),
      field("textarea", "신청한 까닭"),
      choice("radio", "마친 뒤 집에 가는 방법", ["걸어서", "대중교통", "보호자 차", "학교 차"], REQUIRED),
    ],
  },

  // ── 조사·동의
  "activity-student-survey.json": {
    title: "학생 기초 조사",
    description: "학기를 시작하며 담임이 알아 둘 것을 모읍니다.",
    category: "survey",
    settings: ONCE,
    fields: [
      field("text", "불러 주면 좋은 이름"),
      field("text", "비상 연락처 1(이름, 관계, 전화)", REQUIRED),
      field("text", "비상 연락처 2(이름, 관계, 전화)"),
      choice("select", "학교에 오는 방법", ["걸어서", "자전거", "대중교통", "보호자 차", "학교 차", "기숙사"], REQUIRED),
      field("textarea", "알레르기나 알아 두어야 할 건강 정보"),
      field("textarea", "좋아하는 것과 잘하는 것", REQUIRED),
      field("textarea", "어렵거나 도움이 필요한 과목"),
      field("text", "관심 있는 진로"),
      field("textarea", "올해 꼭 해 보고 싶은 것", REQUIRED),
      field("textarea", "담임에게 하고 싶은 말"),
    ],
  },
  "activity-consent.json": {
    title: "행사·체험학습 참가 동의서",
    description: "참가 여부, 건강 정보, 비상 연락처를 받고 보호자가 서명합니다.",
    category: "survey",
    settings: ONCE,
    fields: [
      student("학생", REQUIRED),
      guide("- **행사**: \n- **날짜와 시간**: \n- **장소**: \n- **비용**: \n- **준비물**: ", "행사 안내"),
      choice("radio", "참가 여부", ["참가합니다", "참가하지 않습니다"], REQUIRED),
      field("textarea", "참가하지 않는 까닭", { ...REQUIRED, ...when("참가 여부", "참가하지 않습니다") }),
      field("textarea", "앓는 병이나 먹는 약", when("참가 여부", "참가합니다")),
      field("text", "못 먹는 음식", when("참가 여부", "참가합니다")),
      field("text", "비상 연락처", { ...REQUIRED, ...when("참가 여부", "참가합니다") }),
      field("checkbox", "급할 때 학교가 먼저 병원에 데려가는 것에 동의합니다", { ...REQUIRED, ...when("참가 여부", "참가합니다") }),
      field("text", "보호자 성명", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
    ],
  },
  "activity-privacy-consent.json": {
    title: "개인정보 수집·이용 동의서",
    description: "학기 초에 필수와 선택으로 나누어 보호자의 동의를 받습니다.",
    category: "survey",
    settings: ONCE,
    fields: [
      student("학생", REQUIRED),
      guide("| 목적 | 항목 | 보유 기간 |\n| --- | --- | --- |\n| 학적과 출결 관리 | 이름, 생년월일, 주소, 연락처 |   |\n| 비상 연락 | 보호자 이름, 관계, 연락처 |   |\n\n동의하지 않을 수 있습니다. 동의하지 않으면 학적 관리와 비상 연락이 어렵습니다.", "필수 항목"),
      choice("radio", "필수 항목 동의", ["동의합니다", "동의하지 않습니다"], REQUIRED),
      guide("| 목적 | 항목 | 보유 기간 |\n| --- | --- | --- |\n| 학교 활동 소개 | 활동 사진, 영상 |   |\n| 외부 배움 서비스 가입 | 이름, 이메일 |   |\n\n동의하지 않아도 불이익이 없습니다.", "선택 항목"),
      choice("radio", "활동 사진과 영상 동의", ["동의합니다", "동의하지 않습니다"], REQUIRED),
      choice("radio", "외부 배움 서비스 가입 동의", ["동의합니다", "동의하지 않습니다"], REQUIRED),
      field("signature", "학생 서명", REQUIRED),
      field("text", "보호자 성명", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
    ],
  },
  "activity-class-feedback.json": {
    title: "수업 설문",
    description: "수업을 어떻게 느끼는지 묻고 다음 수업에 반영합니다.",
    category: "survey",
    settings: { ...ONCE, allowResubmit: false },
    fields: [
      ...["무엇을 배우는지 알고 참여했다", "설명을 이해할 수 있었다", "질문하고 의견을 말하기 편했다", "배운 것이 나에게 도움이 되었다"].map((label) =>
        field("scale", label, { ...REQUIRED, validation: { min: 1, max: 5, minLabel: "전혀 아니다", maxLabel: "매우 그렇다" } })
      ),
      choice("radio", "수업의 빠르기", ["느리다", "알맞다", "빠르다"], REQUIRED),
      field("textarea", "가장 도움이 된 활동", REQUIRED),
      field("textarea", "바꾸면 좋을 점"),
    ],
  },

  // ── 기록: 교직원
  "activity-counsel-record.json": {
    title: "상담 기록",
    description: "상담한 내용과 다음에 할 일을 적어 상담 기록지로 남깁니다.",
    category: "record",
    settings: REPEATED,
    ...STAFF_ONLY,
    fields: [
      student("학생", REQUIRED),
      field("date", "상담한 날", REQUIRED),
      choice("select", "함께한 사람", ["학생", "보호자", "학생과 보호자", "동료 교사"]),
      choice("select", "상담 방법", ["만나서", "전화", "화상", "글"]),
      choice("multiSelect", "영역", ["공부", "진로·진학", "친구 관계", "학교생활", "마음 건강", "가정"]),
      field("textarea", "나눈 이야기", REQUIRED),
      field("textarea", "다음에 할 일"),
      field("date", "다음 상담"),
      choice("select", "도움 요청", ["필요 없음", "상담 교사", "보건 교사", "외부 기관"]),
    ],
  },
  "activity-accident.json": {
    title: "안전사고 보고",
    description: "사고의 경위와 조치를 바로 적어 보고합니다.",
    category: "record",
    settings: REPEATED,
    fields: [
      field("date", "날짜", REQUIRED),
      field("time", "시각", REQUIRED),
      field("text", "장소", REQUIRED),
      choice("select", "언제 일어났나요", ["수업 중", "체육 수업", "실험·실습", "쉬는 시간·점심시간", "체험학습·행사", "등하교", "기타"], REQUIRED),
      field("text", "다친 사람", REQUIRED),
      field("text", "다친 곳과 정도", REQUIRED),
      field("textarea", "사고 경위", REQUIRED),
      choice("multiSelect", "바로 한 조치", ["보건실 처치", "119 신고", "병원 이송", "보호자 연락", "현장 통제"], REQUIRED),
      field("text", "본 사람"),
      field("file", "사진과 자료"),
      field("textarea", "다시 일어나지 않게 할 일", REQUIRED),
      approval("결재", "안전 담당", "교감", "교장"),
      choice("select", "학교안전공제회", ["대상 아님", "사고 알림", "청구 마침"], REPLY),
    ],
  },
  "activity-club-journal.json": {
    title: "동아리 활동 일지",
    description: "모일 때마다 한 일과 참여한 사람을 남깁니다.",
    category: "record",
    settings: REPEATED,
    fields: [
      field("date", "활동한 날", REQUIRED),
      field("text", "주제", REQUIRED),
      field("number", "활동 시간", REQUIRED),
      field("textarea", "참여한 사람", REQUIRED),
      field("textarea", "활동 내용", REQUIRED),
      field("file", "활동 사진"),
      field("textarea", "다음 모임에 할 일"),
      approval("지도교사 확인", "지도교사"),
    ],
  },

  // ── 수업 활동
  "activity-performance-task.json": {
    title: "수행평가 제출",
    description: "과제를 내고 채점 기준표로 평가받습니다.",
    category: "lesson",
    settings: ASSESSED,
    rubrics: [
      rubric("r-content", "내용 이해", "핵심 개념을 정확히 쓰고 자기 말로 설명함", "핵심 개념을 썼으나 설명이 부족함", "핵심 개념이 빠지거나 틀림"),
      rubric("r-evidence", "근거와 자료", "믿을 만한 근거를 둘 이상 들고 출처를 밝힘", "근거를 들었으나 수나 출처가 부족함", "근거 없이 주장만 있음"),
      rubric("r-quality", "완성도", "조건을 모두 지키고 짜임이 분명함", "조건을 대부분 지킴", "조건을 지키지 못했거나 미완성임"),
    ],
    fields: [
      guide("- **과제**: \n- **조건**: \n- **반영 비율**: ", "과제 안내"),
      paper("과제물", "", { ...REQUIRED, ...graded("r-content", "r-evidence", "r-quality") }),
      field("file", "과제물 파일"),
      field("link", "과제물 링크"),
      field("textarea", "참고한 자료", REQUIRED),
      choice("radio", "AI를 썼나요", ["쓰지 않았어요", "썼어요"], REQUIRED),
      field("textarea", "AI를 쓴 곳과 방법", { ...REQUIRED, ...when("AI를 썼나요", "썼어요") }),
      field("checkbox", "스스로 했고, 출처를 밝혔습니다", REQUIRED),
    ],
  },
  "activity-self-review.json": {
    title: "교과 활동 자기평가서",
    description: "학기 말에 배우고 자란 것을 근거와 함께 적습니다. 학교생활기록부를 쓸 때 참고합니다.",
    category: "lesson",
    settings: ONCE,
    fields: [
      field("textarea", "가장 기억에 남는 활동과 내가 한 일", REQUIRED),
      field("textarea", "새로 알게 되거나 할 수 있게 된 것", REQUIRED),
      field("textarea", "어려웠던 점과 해결한 방법"),
      field("textarea", "더 알고 싶어서 스스로 찾아본 것"),
      field("textarea", "친구와 함께하며 맡은 역할"),
      field("scale", "나의 참여 정도", { ...REQUIRED, validation: { min: 1, max: 5, minLabel: "아쉽다", maxLabel: "만족한다" } }),
      field("file", "근거 자료"),
      field("textarea", "교사 메모", PRIVATE),
    ],
  },
  "activity-project-journal.json": {
    title: "프로젝트 활동 일지",
    description: "활동할 때마다 한 일과 다음 할 일을 남기고 피드백을 받습니다.",
    category: "lesson",
    settings: journal(8),
    fields: [
      field("date", "활동한 날", REQUIRED),
      field("textarea", "오늘 한 일", REQUIRED),
      field("textarea", "내가 맡은 역할"),
      field("textarea", "알게 된 것과 막힌 것", REQUIRED),
      field("textarea", "다음에 할 일"),
      field("file", "활동 사진"),
      field("textarea", "피드백", REPLY),
    ],
  },
  "activity-learn-with-ai.json": {
    title: "AI와 배우기",
    description: "AI 도우미에게 질문하며 개념을 익히고, 결과물과 성찰을 냅니다.",
    category: "lesson",
    settings: ASSESSED,
    rubrics: [
      rubric("r-result", "결과물", "목표를 모두 이루고 스스로 바꾼 부분이 있음", "목표를 대부분 이룸", "목표를 이루지 못했거나 미완성임"),
      rubric("r-reflect", "성찰", "어려웠던 점과 해결 과정을 구체적으로 설명함", "배운 점을 적었으나 과정 설명이 부족함", "성찰이 한두 문장에 그침"),
    ],
    fields: [
      guide("### 핵심 질문\n\n> \n\n### 학습 내용\n\n- \n\n### 만들 결과물\n\n- ", "학습 안내"),
      field("aiChat", "AI 학습 도우미", {
        ...REQUIRED,
        content:
          "당신은 이 수업의 학습 도우미입니다.\n\n- 학생이 스스로 답을 찾도록 질문으로 안내합니다. 정답이나 완성된 결과물을 바로 주지 않습니다.\n- 막힌 부분이 어디인지 먼저 묻고, 한 번에 한 단계씩 힌트를 줍니다.\n- 학생의 수준에 맞는 쉬운 말과 짧은 예시를 씁니다.\n- 이 수업의 학습 내용에서 벗어난 요청은 수업 주제로 되돌립니다.\n- 틀린 부분은 왜 틀렸는지 생각해 보게 한 뒤 설명합니다.",
      }),
      paper("결과물", "", { ...REQUIRED, ...graded("r-result") }),
      paper("성찰", "- 가장 어려웠던 점은 무엇이고 어떻게 해결했나요?\n- 새로 알게 된 것은 무엇인가요?\n- AI의 답에서 틀리거나 부족한 곳은 무엇이었나요?", { ...REQUIRED, ...graded("r-reflect") }),
    ],
  },

  ...OPERATIONS_ACTIVITIES,
  ...CARE_ACTIVITIES,
  ...SCHOOL_LIFE_ACTIVITIES,
  ...OFFICE_ACTIVITIES,
  ...ADMISSION_ACTIVITIES,
  ...ENGLISH_ACTIVITIES,
  ...ENGLISH_MORE_ACTIVITIES,
  ...WORKSHEET_ACTIVITIES,
});

/** 담임은 학급 보드의 관리자라 보드에서 고른다. 다른 결재자는 보드의 사람이 아닐 때가 많아 학교 전체에서 고른다 */
const picksFromSchool = (fields) => fields.some(({ approvalLine }) => approvalLine?.steps.some(({ label }) => label !== "담임"));

/** 활동 하나를 옮길 모양으로(templateConverter/boardActivity.js의 「템플릿」 쓰임이 내는 모양). 칸 번호는 순서대로 붙인다 */
export const buildActivityPayload = ({ title, description, settings, fields, rubrics = [], locale, members }, output, look) => {
  const ids = new Map(fields.map((one, index) => [one.label, `f${index + 1}`]));
  if (ids.size !== fields.length) throw new Error(`「${title}」: 이름이 같은 칸이 있습니다`);
  const idOf = (label) => {
    if (!ids.has(label)) throw new Error(`「${title}」에 「${label}」이라는 칸이 없습니다`);
    return ids.get(label);
  };
  const { next, ...kept } = settings;
  return {
    title,
    description,
    fields: fields.map(({ when: shown, whenNotZero, calc, ...one }, order) => {
      const source = shown && fields.find(({ label }) => label === shown.name);
      if (shown && !shown.answers.every((answer) => source?.options?.includes(answer))) throw new Error(`「${title}」의 「${one.label}」: 「${shown.name}」에 없는 답을 가리킵니다`);
      return {
        _id: `f${order + 1}`,
        ...one,
        order,
        ...(calc ? { validation: { calc: Object.fromEntries(Object.entries(calc).map(([key, value]) => [key, ["field", "left", "right"].includes(key) ? idOf(value) : value])) } } : {}),
        ...(whenNotZero
          ? { displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: idOf(whenNotZero), operator: "isNotEmpty", value: "" }, { fieldId: idOf(whenNotZero), operator: "notEquals", value: "0" }] } }
          : {}),
        ...(shown ? { displayCondition: { enabled: true, logic: "or", conditions: shown.answers.map((value) => ({ fieldId: ids.get(shown.name), operator: "equals", value })) } } : {}),
      };
    }),
    rubrics,
    approvalGroups: [],
    ...(output ? { output: renderOutput(output, idOf, locale, { look, steps: fields.find(({ type }) => type === "approval")?.approvalLine.steps.length }) } : {}),
    settings: { ...kept, ...(picksFromSchool(fields) ? { approverRange: "school" } : {}), ...(next ? { next: { ...next, map: Object.entries(next.map).map(([from, toLabel]) => ({ from: idOf(from), toLabel })) } } : {}) },
    kind: "form",
    ...(members ? { members } : {}),
  };
};
