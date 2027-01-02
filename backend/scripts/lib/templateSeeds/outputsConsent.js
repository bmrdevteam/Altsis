/** 동의서의 「출력」. 안내와 답이 번갈아 나온다: 무엇에 동의했는지가 한 장에 남아야 한다. 규칙은 outputs.js와 같다. */
import { gap, heading, left, rows, say, sign, titled, to, whole } from "./outputParts.js";

const STUDENT = rows(["학생", undefined, "학년·반", "{학생@class}"]);
/** 안내와 그 아래의 답. 답은 `[이름, 칸]`. 보기 없는 체크는 고를 네모가 없어 `{칸}`으로 적는다 */
const part = (title, ...answers) => [heading(title), whole(title), ...(answers.length ? [rows(...answers.map(([name, label]) => [name, label.startsWith("{") ? label : `{${label}[]}`]))] : [])];
const ENDING = [gap, say("{@submittedAt}"), sign("학생 {학생} {학생 서명} \u00a0\u00a0\u00a0 보호자 {보호자 성명} {보호자 서명}"), to("{@school}장 귀하")];
const document = (title, ...parts) => [titled(title), STUDENT, ...parts, ...ENDING];

export const CONSENT_OUTPUTS = Object.freeze({
  "activity-privacy-consent.json": document(
    "개인정보 수집·이용 동의서",
    ...part("필수 항목", ["동의", "필수 항목 동의"]),
    ...part("건강 정보", ["동의", "건강 정보 동의"]),
    ...part("제3자 제공", ["동의", "제3자 제공 동의"])
  ),
  "activity-ai-consent.json": document(
    "생성형 AI 활용 동의서",
    whole("쓰는 서비스"),
    ...part("함께 지킬 약속"),
    rows(["함께 읽음", "{약속을 함께 읽었습니다}", "수업 참여", "{AI를 쓰는 수업 참여[]}"]),
    ...part("개인정보 수집·이용", ["동의", "개인정보 수집·이용 동의"]),
    ...part("개인정보 국외 이전", ["동의", "개인정보 국외 이전 동의"]),
    left("{동의하지 않으면}")
  ),
  "activity-photo-consent.json": document(
    "사진·영상 촬영과 사용 동의서",
    ...part("알려 드립니다"),
    heading("쓰는 곳"),
    rows(["학급 안", "{학급 안에서 나누기[]}"], ["누리집", "{학교 누리집과 소식지[]}"], ["SNS", "{학교 SNS[]}"], ["홍보물", "{홍보 책자와 영상[]}"], ["졸업앨범", "{졸업앨범[]}"]),
    ...part("학교가 지킬 것"),
    left("{동의하지 않으면}")
  ),
  "activity-online-service-consent.json": document(
    "온라인 학습 서비스 이용 동의서",
    ...part("쓰는 서비스", ["동의", "서비스 가입과 개인정보 이용"]),
    ...part("학교가 대신하는 계정 관리", ["동의", "계정 관리를 학교에 맡기기"]),
    rows(["뺄 서비스", "{빼고 싶은 서비스와 까닭}"]),
    left("{동의하지 않으면}")
  ),
  "activity-work-consent.json": document(
    "학생 작품 활용 동의서",
    rows(["작품", "{작품 이름}", "종류", "{작품의 종류}"], ["이름 표시", "{이름 표시[]}", "필명"]),
    ...part("학교가 지킬 것"),
    heading("쓰는 곳"),
    rows(["전시, 발표", "{학교 안 전시와 발표[]}"], ["누리집", "{학교 누리집과 소식지[]}"], ["작품집", "{작품집과 책으로 펴내기[]}"], ["대회", "{대회와 바깥 전시에 내기[]}"]),
    left("{동의하지 않으면}")
  ),
  "activity-health-consent.json": document(
    "건강 정보와 응급 처치 동의서",
    rows(["알레르기", "{알레르기와 못 먹는 음식}"], ["병과 약", "{앓는 병과 먹는 약}"], ["할 일", "{증상이 나타날 때 할 일}"], ["병원", "{다니는 병원}"], ["연락처 1", "{비상 연락처 1(이름, 관계, 전화)}"], ["연락처 2", "{비상 연락처 2(이름, 관계, 전화)}"]),
    ...part("건강 정보 이용", ["동의", "건강 정보 이용 동의"]),
    ...part("응급 처치와 이송", ["동의", "응급 처치와 이송 동의"])
  ),
  "activity-device-consent.json": document(
    "스마트기기 대여 동의서",
    rows(["기기", "{기기와 관리 번호}", "돌려줄 날"]),
    ...part("쓰는 약속", ["함께 읽음", "{약속을 함께 읽었습니다}"]),
    ...part("관리 프로그램", ["동의", "관리 프로그램 설치"]),
    ...part("고장과 분실", ["동의", "고장과 분실의 처리 기준"])
  ),
  "activity-counsel-consent.json": document(
    "상담·심리검사 동의서",
    ...part("비밀 보장"),
    ...part("민감정보 이용", ["동의", "민감정보 이용 동의"]),
    heading("하는 일"),
    rows(["상담", "{상담[]}"], ["심리검사", "{심리검사[]}"], ["담임과 공유", "{필요한 내용을 담임과 나누기[]}"], ["기관 연결", "{바깥 전문 기관에 연결하기[]}"], ["알아 둘 것", "{상담 교사가 알아 두면 좋은 것}"])
  ),
  "activity-research-consent.json": document(
    "연구 참여 동의서",
    ...part("연구 안내"),
    ...part("참여하는 사람의 권리", ["연구 참여", "연구 참여"], ["녹음, 녹화", "녹음과 녹화"], ["인용", "이름을 가린 글과 결과물의 인용"]),
    rows(["궁금한 점"])
  ),
  "activity-en-ai-permission.json": [
    titled("AI Tools Permission"),
    rows(["School", "{@school}", "Date", "{@submittedAt}"], ["Student", undefined, "Grade", "{Student@class}"]),
    ...part("Tools we use"),
    ...part("Class rules", ["Read", "{We have read the class rules together}"], ["AI in class", "Use of AI tools in class"], ["Account", "A student account for the tools listed"]),
    rows(["Questions", "{Questions for the teacher}"]),
    left("{If you say no}"),
    gap,
    sign("Student: {Student signature}"),
    sign("Parent or guardian: {Parent or guardian name} {Parent or guardian signature}"),
  ],
});
