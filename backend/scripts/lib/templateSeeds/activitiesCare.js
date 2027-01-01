/**
 * 기본 보드 활동: 건강·학적·상담 예약과, 과목을 가리지 않는 수업 활동.
 * 서식의 근거: 투약 의뢰서와 증명서 신청서는 학교가 공개한 서식의 공통 칸, 수업 마무리 쪽지는 여러 나라에서 쓰는 exit ticket.
 */
import { PRIVATE, REPEATED, REPLY, REQUIRED, WEEKDAYS, approval, choice, field, guide, limit, when } from "./fields.js";

/** 교사가 표에 바로 적고 응답자에게 보이지 않는 기록 */
const STAFF_ONLY = { directInputMode: true, showOwnResponse: false };
const NOTE = { ...PRIVATE, ...REQUIRED };

export const CARE_ACTIVITIES = Object.freeze({
  "activity-medication.json": {
    title: "투약 의뢰서",
    description: "학교에서 먹을 약의 이름, 양, 시간을 보호자가 적어 맡깁니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "학생 이름과 반", REQUIRED),
      field("text", "증상 또는 진단", REQUIRED),
      field("text", "약 이름", REQUIRED),
      field("text", "한 번에 먹는 양", REQUIRED),
      field("multiDate", "먹는 날", REQUIRED),
      choice("multiSelect", "먹는 때", ["아침", "점심 먹기 전", "점심 먹은 뒤", "저녁", "증상이 있을 때"], REQUIRED),
      choice("radio", "보관 방법", ["실온", "냉장"], REQUIRED),
      field("textarea", "알레르기와 주의할 점"),
      field("file", "처방전 또는 약 봉투 사진", REQUIRED),
      field("text", "급할 때 연락처", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
      choice("select", "확인", ["접수", "보호자와 통화 필요", "투약 마침"], REPLY),
      field("textarea", "투약 기록", REPLY),
    ],
  },
  "activity-health-visit.json": {
    title: "보건실 방문 기록",
    description: "방문한 학생의 증상과 처치, 보호자 연락을 표에 바로 적습니다.",
    category: "record",
    settings: STAFF_ONLY,
    fields: [
      field("date", "날짜", NOTE),
      field("time", "시각", NOTE),
      field("text", "학생", NOTE),
      choice("select", "증상", ["두통·발열", "복통·소화기", "호흡기", "다침", "피부·알레르기", "마음이 힘듦", "기타"], NOTE),
      field("textarea", "상태", PRIVATE),
      choice("multiSelect", "처치", ["휴식", "약", "상처 치료", "냉온 찜질", "상담", "병원 안내"], NOTE),
      choice("select", "보낸 곳", ["수업 복귀", "조퇴", "병원", "응급 이송"], NOTE),
      choice("radio", "보호자 연락", ["필요 없음", "연락함", "연락 안 됨"], NOTE),
    ],
  },
  "activity-certificate.json": {
    title: "증명서 발급 신청",
    description: "재학, 졸업, 성적 증명서를 신청하고 발급 상태를 봅니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      choice("select", "증명서", ["재학 증명서", "졸업 증명서", "졸업 예정 증명서", "성적 증명서", "학교생활기록부", "교육비 납입 증명서"], REQUIRED),
      choice("radio", "언어", ["한국어", "영어"], REQUIRED),
      field("text", "영문 이름(여권과 같게)", { ...REQUIRED, ...when("언어", "영어") }),
      field("number", "부수", REQUIRED),
      field("text", "쓸 곳", REQUIRED),
      field("date", "필요한 날", REQUIRED),
      choice("radio", "받는 방법", ["직접 받기", "파일로 받기", "우편"], REQUIRED),
      field("text", "받을 주소", { ...REQUIRED, ...when("받는 방법", "우편") }),
      choice("select", "발급 상태", ["접수", "발급 중", "받아 가세요", "마침"], REPLY),
      field("file", "발급한 파일", REPLY),
    ],
  },
  "activity-enrollment-change.json": {
    title: "학적 변동 신청",
    description: "휴학, 복학, 전학, 자퇴를 상담과 보호자 확인을 거쳐 신청합니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      choice("radio", "종류", ["휴학", "복학", "전학", "자퇴"], REQUIRED),
      field("date", "바라는 날", REQUIRED),
      field("date", "돌아올 날", { ...REQUIRED, ...when("종류", "휴학") }),
      field("text", "옮길 학교와 지역", { ...REQUIRED, ...when("종류", "전학") }),
      { ...guide("숙려 기간과 상담을 먼저 안내받습니다.", "자퇴를 생각한다면"), ...when("종류", "자퇴") },
      field("textarea", "까닭", REQUIRED),
      choice("radio", "담임과 상담했나요", ["했어요", "아직이에요"], REQUIRED),
      field("file", "증빙 서류"),
      field("signature", "학생 서명", REQUIRED),
      field("text", "보호자 성명과 연락처", REQUIRED),
      field("signature", "보호자 서명", REQUIRED),
      approval("결재", "담임", "교감", "교장"),
    ],
  },
  "activity-conference.json": {
    title: "학부모 상담 예약",
    description: "빈 시간을 골라 바로 예약합니다. 한 시간에 한 가정만 받습니다.",
    category: "request",
    settings: { allowResubmit: true, showOwnResponse: true },
    fields: [
      field("text", "학생 이름", REQUIRED),
      field("date", "날짜", { ...REQUIRED, ...WEEKDAYS, ...limit(1) }),
      choice("radio", "시간", ["14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30"], { ...REQUIRED, ...limit(1) }),
      choice("radio", "방법", ["만나서", "전화", "화상"], REQUIRED),
      field("text", "전화번호", REQUIRED),
      choice("multiSelect", "나누고 싶은 이야기", ["공부", "진로·진학", "친구 관계", "생활 습관", "마음 건강", "기타"], REQUIRED),
      field("textarea", "미리 알려 주실 것"),
      field("text", "만날 곳 또는 접속 주소", REPLY),
    ],
  },
  "activity-contest.json": {
    title: "대회·활동 참가 신청",
    description: "교외 대회나 활동의 일정과 준비를 적어 참가 허락을 받습니다.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "대회 또는 활동 이름", REQUIRED),
      field("text", "여는 곳", REQUIRED),
      field("multiDate", "날짜", REQUIRED),
      choice("radio", "참가 방법", ["혼자", "팀"], REQUIRED),
      field("textarea", "팀원", { ...REQUIRED, ...when("참가 방법", "팀") }),
      choice("radio", "수업에 빠지나요", ["아니요", "네"], REQUIRED),
      field("text", "빠지는 수업", { ...REQUIRED, ...when("수업에 빠지나요", "네") }),
      field("textarea", "참가하는 까닭과 준비", REQUIRED),
      field("file", "안내문"),
      field("signature", "보호자 서명", REQUIRED),
      approval("확인", "지도교사", "담임"),
    ],
  },
  "activity-exit-ticket.json": {
    title: "수업 마무리 쪽지",
    description: "수업 끝 2분, 이해한 것과 헷갈리는 것을 받아 다음 수업을 정합니다.",
    category: "lesson",
    settings: REPEATED,
    fields: [
      field("date", "수업한 날", REQUIRED),
      field("textarea", "오늘 배운 것을 한 문장으로", REQUIRED),
      field("scale", "얼마나 이해했나요", { ...REQUIRED, validation: { min: 1, max: 5, minLabel: "아직 모르겠다", maxLabel: "설명할 수 있다" } }),
      field("textarea", "아직 헷갈리는 것"),
      field("textarea", "선생님의 답", REPLY),
    ],
  },
  "activity-peer-review.json": {
    title: "동료 평가",
    description: "친구의 결과물에서 좋은 점과 고칠 점을 근거를 들어 적습니다.",
    category: "lesson",
    settings: REPEATED,
    fields: [
      field("text", "평가할 친구 또는 모둠", REQUIRED),
      ...["주제가 분명하다", "근거가 충분하다", "이해하기 쉽다"].map((label) =>
        field("scale", label, { ...REQUIRED, validation: { min: 1, max: 5, minLabel: "아니다", maxLabel: "그렇다" } })
      ),
      field("textarea", "가장 좋았던 부분과 그 까닭", REQUIRED),
      field("textarea", "이렇게 바꾸면 더 좋겠어요", REQUIRED),
      field("textarea", "궁금한 점"),
    ],
  },
});
