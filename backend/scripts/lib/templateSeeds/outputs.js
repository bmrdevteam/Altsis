/**
 * 기본 활동 템플릿의 출력 양식. 서류로 남거나 결재받는 활동에만 둔다(설문·예약·수업 쪽지에는 두지 않는다).
 * 활동을 정의한 파일과 이름(파일 이름)으로 잇는다.
 */
import { gap, heading, rows, say, sign, stamps, titled, to, whole } from "./outputParts.js";
import { ENGLISH_OUTPUTS } from "./outputsEnglish.js";

const DATE = say("{@submittedAt}");
const PRINCIPAL = to("{@school}장 귀하");
/** 학생과 보호자가 함께 내는 서류의 끝 */
const FAMILY = [DATE, sign("학생 {@submitter}"), sign("보호자 {보호자 성명} {보호자 서명}"), PRINCIPAL];
const ending = (sentence, ...signs) => [gap, say(sentence), DATE, ...signs.map(sign), PRINCIPAL];

export const ACTIVITY_OUTPUTS = Object.freeze({
  // ── 교직원
  "activity-draft.json": [stamps("결재"), titled("기안문"), rows(["수신", "내부 결재"], ["기안자", "{@submitter}", "기안한 날", "{@submittedAt}"], "제목"), whole("기안문"), rows(["붙임", "{첨부 파일}"], "회람"), to("{@school}")],
  "activity-purchase.json": [
    stamps("결재"),
    titled("지출 품의서"),
    rows("제목", ["품의자", "{@submitter}", "예산 항목"], ["구매처", undefined, "필요한 날"], ["결제 방법", "{결제 방법[]}"], "필요한 까닭"),
    heading("물품과 금액"),
    whole("물품과 금액"),
    rows(["합계 금액", "금 {합계(원)}원 (금{합계(원)=한글}원)"], ["붙임", "{견적서}"]),
    ...ending("위와 같이 품의합니다.", "품의자 {@submitter}"),
  ],
  "activity-settlement.json": [
    stamps("결재"),
    titled("지출 결의서"),
    rows("품의 제목", ["쓴 날", undefined, "결제 방법"], ["품의한 금액", "{품의한 금액(원)}원", "쓴 금액", "{쓴 금액(원)}원"], ["품의와 견주면", "{품의와 견주면[]}"], ["달라진 까닭", "{금액이 달라진 까닭}"], "돌려받을 사람", ["붙임", "{영수증}"]),
    ...ending("위와 같이 정산합니다.", "정산한 사람 {@submitter}"),
  ],
  "activity-quotes.json": [
    stamps("결재"),
    titled("견적 비교표"),
    rows(["살 것, 맡길 일", "{살 것 또는 맡길 일}"], ["쓴 사람", "{@submitter}", "쓴 날", "{@submittedAt}"]),
    heading("업체별 견적"),
    whole("견적 비교표"),
    heading("고른 업체"),
    rows(["업체", "{고른 업체}", "금액", "{고른 금액(원)}원"], ["기준", "{고른 기준[]}"], ["까닭", "{고른 까닭}"], ["붙임", "{견적서}"]),
    PRINCIPAL,
  ],
  "activity-budget-request.json": [
    stamps("검토"),
    titled("예산 요구서"),
    rows(["부서, 교과", "{부서 또는 교과}", "요구한 사람", "{@submitter}"], "사업 이름", ["사업의 성격", "{사업의 성격[]}"], ["올해 예산", "{올해 예산(원)}원", "요구 금액", "{요구하는 금액(원)}원"], ["우선순위", "{우선순위[]}"]),
    heading("산출 내역"),
    whole("산출 내역"),
    rows(["기대하는 것", "{학생에게 좋아지는 것}"]),
    heading("행정실 조정"),
    rows(["조정한 금액", "{조정한 금액(원)}원"], ["조정한 까닭"]),
    DATE,
  ],
  "activity-work-leave.json": [
    stamps("결재"),
    titled("근무상황 신청서"),
    rows(["신청자", "{@submitter}", "종류"], "날짜", ["시작", "{시작 시각}", "끝", "{끝나는 시각}"], "사유", ["대신할 사람", "{수업과 업무 대신할 사람}"], ["출장지", undefined, "이동 방법"], ["여비", "{여비(원)}원", "증빙", "{증빙 자료}"], "회람"),
    ...ending("위와 같이 신청합니다.", "신청자 {@submitter}"),
  ],
  "activity-trip-report.json": [
    stamps("확인"),
    titled("출장·연수 복명서"),
    rows(["보고자", "{@submitter}", "종류"], ["이름", "{출장·연수 이름}"], ["날짜", undefined, "이수 시간"], "장소와 주관"),
    heading("핵심 내용"),
    rows(["내용", "{핵심 내용}"], ["적용할 것", "{우리 학교에 적용할 것}"], ["붙임", "{자료와 이수증}"]),
    ...ending("위와 같이 복명합니다.", "보고자 {@submitter}"),
  ],
  "activity-interview.json": [
    titled("면접 심사표"),
    rows(["지원 분야", undefined, "지원자 번호"], ["이해관계", "{이해관계가 있나요[]}"]),
    heading("심사"),
    rows(["전문성", undefined, "실행력", "{수업·업무 실행력}"], ["학생 이해", undefined, "협력과 소통"], "점수의 근거", ["종합 의견", "{종합 의견[]}"]),
    gap,
    DATE,
    sign("심사 위원 {@submitter} {심사 위원 서명}"),
  ],
  "activity-accident.json": [
    stamps("결재"),
    titled("안전사고 보고서"),
    rows(["보고자", "{@submitter}", "보고한 날", "{@submittedAt}"], ["날짜", undefined, "시각"], ["장소", undefined, "때", "{언제 일어났나요}"], ["다친 사람", undefined, "본 사람"], "다친 곳과 정도"),
    heading("경위와 조치"),
    rows("사고 경위", ["조치", "{바로 한 조치[]}"], ["재발 방지", "{다시 일어나지 않게 할 일}"], ["붙임", "{사진과 자료}"], ["안전공제회", "{학교안전공제회[]}"]),
    PRINCIPAL,
  ],
  "activity-safety-check.json": [
    stamps("확인"),
    titled("시설 안전 점검표"),
    rows(["점검자", "{@submitter}", "점검한 날"], ["장소", undefined, "자세한 위치"]),
    heading("점검 결과"),
    rows(...["바닥·벽·천장", "문·창문·난간", "전기·조명", "소화기·비상구", "가구·기구"].map((name) => [name, `{${name}[]}`]), ["고칠 곳", "{고칠 곳이 있나요[]}"], ["곳과 상태", "{고칠 곳과 상태}"], "먼저 한 조치", ["붙임", "{사진}"], ["처리 상태", "{처리 상태[]}"]),
  ],
  "activity-counsel-record.json": [
    titled("상담 기록지"),
    rows(["학생", undefined, "상담한 날"], ["함께한 사람", undefined, "상담 방법"], ["영역", "{영역[]}"], "나눈 이야기", "다음에 할 일", ["다음 상담", undefined, "도움 요청"]),
    gap,
    sign("상담한 사람 {@submitter}"),
  ],
  "activity-club-journal.json": [
    stamps("지도교사 확인"),
    titled("동아리 활동 일지"),
    rows(["활동한 날", undefined, "활동 시간", "{활동 시간}시간"], "주제", "참여한 사람", "활동 내용", ["다음 모임", "{다음 모임에 할 일}"], ["붙임", "{활동 사진}"]),
    sign("쓴 사람 {@submitter}"),
  ],
  "activity-award.json": [
    stamps("결재"),
    titled("상장 추천서"),
    rows(["상 이름", undefined, "주는 날", "{상을 주는 날}"], ["학생", "{추천하는 학생}"], ["추천하는 점", "{추천하는 점[]}"], ["추천하는 까닭", "{본 장면과 추천하는 까닭}"], ["붙임", "{근거 자료}"], ["심사 결과", "{결과[]}"]),
    ...ending("위 학생을 추천합니다.", "추천한 사람 {@submitter}"),
  ],

  // ── 학생과 보호자
  "activity-absence.json": [
    stamps("담임 확인"),
    titled("결석 신고서"),
    rows(["이름", "{@submitter}", "종류"], "날짜", "빠진 시간", ["까닭", "{까닭[]}"], "자세한 사유", ["증빙 서류", "{증빙 서류[]}"], ["붙임", "{증빙 자료}"]),
    gap,
    say("위와 같이 신고합니다."),
    DATE,
    sign("학생 {@submitter}"),
    sign("보호자 {보호자 성명}({보호자 연락처}) {보호자 서명}"),
    rows(["출결 처리", "{출결 처리[]}"]),
    PRINCIPAL,
  ],
  "activity-early-leave.json": [
    stamps("담임 확인"),
    titled("조퇴·외출증"),
    rows(["이름", "{@submitter}", "종류", "{종류[]}"], "날짜", ["나가는 시각", undefined, "돌아올 시각", "{돌아오는 시각}"], "사유", ["보호자", "{보호자에게 알렸나요[]}"], ["붙임", "{증빙 자료}"]),
    gap,
    say("위와 같이 허락받아 학교를 나갑니다."),
    DATE,
    to("{@school}"),
  ],
  "activity-field-study.json": [
    stamps("결재"),
    titled("교외체험학습 신청서"),
    rows(["이름", "{@submitter}", "이미 쓴 일수", "{올해 이미 쓴 일수}일"], "기간", ["학습 형태", "{학습 형태[]}"], ["목적지", undefined, "숙박 장소"], "목적", ["인솔자", "{인솔자(이름, 관계, 연락처)}"]),
    heading("날짜별 계획"),
    whole("날짜별 계획"),
    say("위와 같이 교외체험학습을 신청합니다."),
    ...FAMILY,
  ],
  "activity-field-study-report.json": [
    stamps("담임 확인"),
    titled("교외체험학습 보고서"),
    rows(["이름", "{@submitter}", "함께 간 사람"], "제목", "기간", "다녀온 곳"),
    heading("날짜별로 한 일"),
    whole("날짜별로 한 일"),
    rows(["배우고 느낀 점"], ["붙임", "{사진과 증빙}"]),
    say("위와 같이 교외체험학습을 다녀왔습니다."),
    DATE,
    sign("학생 {@submitter}"),
    sign("보호자 {보호자 서명}"),
    PRINCIPAL,
  ],
  "activity-consent.json": [
    titled("참가 동의서"),
    heading("행사 안내"),
    whole("행사 안내"),
    rows(["이름", "{@submitter}"], ["참가 여부", "{참가 여부[]}"], ["까닭", "{참가하지 않는 까닭}"], ["병과 먹는 약", "{앓는 병이나 먹는 약}", "못 먹는 음식"], "비상 연락처", ["응급 처치 동의", "{급할 때 학교가 먼저 병원에 데려가는 것에 동의합니다}"]),
    gap,
    DATE,
    sign("보호자 {보호자 성명} {보호자 서명}"),
    PRINCIPAL,
  ],
  "activity-privacy-consent.json": [
    titled("개인정보 수집·이용 동의서"),
    heading("필수 항목"),
    whole("필수 항목"),
    rows(["동의", "{필수 항목 동의[]}"]),
    heading("선택 항목"),
    whole("선택 항목"),
    rows(["사진과 영상", "{활동 사진과 영상 동의[]}"], ["서비스 가입", "{외부 배움 서비스 가입 동의[]}"]),
    gap,
    DATE,
    sign("학생 {@submitter} {학생 서명}"),
    sign("보호자 {보호자 성명} {보호자 서명}"),
    PRINCIPAL,
  ],
  "activity-medication.json": [
    titled("투약 의뢰서"),
    rows(["학생", "{학생 이름과 반}"], ["증상, 진단", "{증상 또는 진단}"], ["약 이름", undefined, "한 번 양", "{한 번에 먹는 양}"], "먹는 날", ["먹는 때", "{먹는 때[]}"], ["보관 방법", "{보관 방법[]}"], ["주의할 점", "{알레르기와 주의할 점}"], ["급한 연락처", "{급할 때 연락처}"], ["붙임", "{처방전 또는 약 봉투 사진}"]),
    ...ending("위와 같이 투약을 의뢰합니다.", "보호자 {보호자 서명}").slice(0, -1),
    heading("보건실 기록"),
    rows(["확인", "{확인[]}"], "투약 기록"),
    PRINCIPAL,
  ],
  "activity-certificate.json": [
    titled("증명서 발급 신청서"),
    rows(["신청자", "{@submitter}", "부수", "{부수}부"], ["증명서", "{증명서[]}"], ["언어", undefined, "영문 이름", "{영문 이름(여권과 같게)}"], "쓸 곳", ["필요한 날", undefined, "받는 방법"], "받을 주소"),
    ...ending("위와 같이 증명서 발급을 신청합니다.", "신청자 {@submitter}"),
  ],
  "activity-enrollment-change.json": [
    stamps("결재"),
    titled("학적 변동 신청서"),
    rows(["이름", "{@submitter}", "종류", "{종류[]}"], ["바라는 날", undefined, "돌아올 날"], ["옮길 학교", "{옮길 학교와 지역}"], "까닭", ["담임 상담", "{담임과 상담했나요[]}"], ["붙임", "{증빙 서류}"]),
    ...ending("위와 같이 신청합니다.", "학생 {@submitter} {학생 서명}", "보호자 {보호자 성명과 연락처} {보호자 서명}"),
  ],
  "activity-contest.json": [
    stamps("확인"),
    titled("대회·활동 참가 신청서"),
    rows(["이름", "{@submitter}", "참가 방법"], ["대회, 활동", "{대회 또는 활동 이름}"], ["여는 곳", undefined, "날짜"], "팀원", ["수업 결손", "{수업에 빠지나요}", "빠지는 수업"], ["까닭과 준비", "{참가하는 까닭과 준비}"], ["붙임", "{안내문}"]),
    ...ending("위와 같이 참가를 신청합니다.", "학생 {@submitter}", "보호자 {보호자 서명}"),
  ],
  "activity-dorm-leave.json": [
    stamps("확인"),
    titled("외박·귀가 신청서"),
    rows(["이름", "{@submitter}", "종류", "{종류[]}"], ["나가는 날", undefined, "나가는 때"], ["돌아오는 날", undefined, "돌아오는 때"], ["머무는 곳", undefined, "가는 방법"], ["어른과 연락처", "{머무는 곳의 어른과 연락처}"], "사유", ["돌아온 확인", "{돌아온 확인[]}"]),
    ...ending("위와 같이 신청합니다.", "학생 {@submitter}"),
  ],
  "activity-volunteer.json": [
    stamps("담임 확인"),
    titled("봉사활동 확인서"),
    rows(["이름", "{@submitter}", "구분", "{지금 내는 것}"], "봉사한 곳", ["날짜", undefined, "봉사 시간", "{봉사 시간}시간"], "하는 일", "느낀 점", ["붙임", "{확인서}", "인정한 시간", "{인정한 시간}시간"]),
    DATE,
    PRINCIPAL,
  ],
  "activity-tuition-support.json": [
    stamps("결재"),
    titled("교육비 지원 신청서"),
    rows(["학생", "{학생 이름과 반}", "연락처", "{연락받을 전화번호}"], ["지원 항목", "{지원이 필요한 것[]}"], ["사정", "{알려 주실 사정}"], ["붙임", "{증빙 서류}"]),
    ...ending("위와 같이 지원을 신청합니다.", "보호자 {보호자 서명}"),
  ],

  ...ENGLISH_OUTPUTS,
});
