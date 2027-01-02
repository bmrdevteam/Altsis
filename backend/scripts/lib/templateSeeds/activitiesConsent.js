/**
 * 기본 보드 활동: 동의서. 「동의서 보드」(boards.js)가 한데 담는다.
 *
 * 서식의 근거
 *  - 개인정보 보호법: 수집·이용은 목적, 항목, 보유 기간, 거부할 권리와 불이익(제15조), 제3자 제공은 받는 곳까지(제17조),
 *    서로 다른 동의는 나누어 받기(제22조), 만 14세 미만은 법정대리인(제22조의2), 건강 정보는 따로(제23조),
 *    국외 이전은 항목·나라·시기와 방법·받는 곳과 연락처·목적과 기간·거부 방법(제28조의8).
 *  - 교육부·과기정통부 「학교에서의 안전한 생성형 AI 활용 가이드」(2026. 12.): 이름·사진·성적·상담 기록을 넣지 않기, 쓴 도구와 방법 밝히기.
 * 선택해서 동의하는 것은 하지 않아도 불이익이 없다고 적고, 미리 골라 두지 않는다.
 * 괄호로 적은 것(「(서비스 이름)」)은 받은 학교가 채운다. 보유 기간은 보기이니 학교의 기준에 맞춘다.
 */
import { ONCE, REPEATED, REPLY, REQUIRED, choice, field, guide, row, student, when } from "./fields.js";

/** 머리 줄과 줄들로 된 안내 표 */
const sheet = (heads, ...lines) => [row(heads), row(heads.map(() => "---")), ...lines.map(row)].join("\n");
const purpose = (...lines) => sheet(["목적", "항목", "보유 기간"], ...lines);
const list = (...lines) => lines.map((line) => `- ${line}`).join("\n");
const agree = (label, extra) => choice("radio", label, ["동의합니다", "동의하지 않습니다"], { ...REQUIRED, ...extra });
const SIGNED = [field("signature", "학생 서명", REQUIRED), field("text", "보호자 성명", REQUIRED), field("signature", "보호자 서명", REQUIRED)];
const FREE = "동의하지 않아도 불이익이 없고, 동의한 뒤에도 언제든 거둘 수 있습니다.";
const YEAR = "학년이 끝날 때까지";
const consent = (title, description, ...fields) => ({ title, description, category: "survey", settings: ONCE, fields: [student("학생", REQUIRED), ...fields, ...SIGNED] });

export const CONSENT_ACTIVITIES = Object.freeze({
  "activity-privacy-consent.json": consent(
    "개인정보 수집·이용 동의서",
    "학기 초에 필수, 건강 정보, 제3자 제공을 나누어 보호자의 동의를 받습니다.",
    guide(`${purpose(["학적과 출결 관리", "이름, 생년월일, 주소, 연락처", "법령이 정한 기간"], ["비상 연락", "보호자 이름, 관계, 연락처", YEAR])}\n\n동의하지 않을 수 있습니다. 동의하지 않으면 학적 관리와 비상 연락이 어렵습니다.`, "필수 항목"),
    agree("필수 항목 동의"),
    guide(`${purpose(["응급 대처와 급식", "알레르기, 앓는 병, 먹는 약", YEAR])}\n\n건강 정보는 민감정보라 따로 동의를 받습니다. 동의하지 않아도 불이익이 없지만, 급할 때 알맞게 돕기 어렵습니다.`, "건강 정보"),
    agree("건강 정보 동의"),
    guide(`${sheet(["받는 곳", "목적", "항목", "보유 기간"], ["(보험사 이름)", "체험학습 단체 보험", "이름, 생년월일", "보험이 끝날 때까지"])}\n\n동의하지 않을 수 있습니다. 동의하지 않으면 단체 보험에 들 수 없습니다.`, "제3자 제공"),
    agree("제3자 제공 동의")
  ),
  "activity-ai-consent.json": consent(
    "생성형 AI 활용 동의서",
    "수업에 쓰는 AI 서비스와 지킬 약속을 알리고 학생과 보호자의 동의를 받습니다.",
    guide(sheet(["서비스", "쓰는 수업과 하는 일", "쓸 수 있는 나이"], ["(서비스 이름)", "(과목, 자료 찾기와 글 다듬기)", "(약관의 나이 기준)"]), "쓰는 서비스"),
    guide(list("선생님이 정한 수업과 과제에서만 씁니다.", "이름, 학번, 사진, 성적, 상담 내용을 질문에 넣지 않습니다.", "AI의 답은 틀리거나 치우칠 수 있어 다른 자료로 확인합니다.", "과제에 쓴 도구와 방법, 내가 고친 것을 밝힙니다."), "함께 지킬 약속"),
    field("checkbox", "약속을 함께 읽었습니다", REQUIRED),
    agree("AI를 쓰는 수업 참여"),
    guide(purpose(["계정 만들기와 수업 활용", "이름, 학교 이메일, 쓴 질문과 받은 답", YEAR]), "개인정보 수집·이용"),
    agree("개인정보 수집·이용 동의"),
    guide(sheet(["받는 곳과 연락처", "나라", "항목", "시기와 방법", "목적과 보유 기간"], ["(회사, 이메일)", "(나라)", "이름, 이메일, 질문과 답", "쓸 때마다 인터넷으로", `서비스 제공, ${YEAR}`]), "개인정보 국외 이전"),
    agree("개인정보 국외 이전 동의"),
    guide(`동의하지 않으면 AI 없이 같은 목표를 배우며 불이익이 없습니다. 동의는 언제든 거둘 수 있습니다.`, "동의하지 않으면")
  ),
  "activity-photo-consent.json": consent(
    "사진·영상 촬영과 사용 동의서",
    "학교 활동 사진을 어디까지 써도 되는지 쓰는 곳마다 따로 묻습니다.",
    guide(purpose(["학교 활동의 기록과 소개", "얼굴이 나온 사진과 영상", "졸업할 때까지"]), "알려 드립니다"),
    agree("학급 안에서 나누기"),
    agree("학교 누리집과 소식지"),
    agree("학교 SNS"),
    agree("홍보 책자와 영상"),
    agree("졸업앨범"),
    guide(list("이름과 연락처가 함께 드러나지 않게 합니다.", "합성하거나 AI 학습 자료로 넘기지 않습니다.", "내려 달라고 하면 바로 내립니다. 이미 인쇄한 것은 거두기 어렵습니다."), "학교가 지킬 것"),
    guide(FREE, "동의하지 않으면")
  ),
  "activity-online-service-consent.json": consent(
    "온라인 학습 서비스 이용 동의서",
    "수업에 쓰는 학습 서비스의 가입과 계정 관리에 동의를 받습니다.",
    guide(sheet(["서비스", "목적", "항목", "보유 기간"], ["(서비스 이름)", "과제와 수업 자료", "이름, 학교 이메일", YEAR], ["(서비스 이름)", "퀴즈와 연습 문제", "이름, 학년, 학습 기록", YEAR]), "쓰는 서비스"),
    agree("서비스 가입과 개인정보 이용"),
    guide(list("학교가 계정을 만들고 학생에게 알려 줍니다.", "비밀번호를 잊었을 때 선생님이 다시 정해 줍니다.", "졸업하거나 전학하면 계정을 지웁니다."), "학교가 대신하는 계정 관리"),
    agree("계정 관리를 학교에 맡기기"),
    field("textarea", "빼고 싶은 서비스와 까닭"),
    guide(`${FREE} 동의하지 않은 학생에게는 종이 자료나 다른 방법을 마련합니다.`, "동의하지 않으면")
  ),
  "activity-work-consent.json": consent(
    "학생 작품 활용 동의서",
    "글, 그림, 영상 같은 학생 작품을 쓸 곳과 이름 표시 방법을 정합니다.",
    field("text", "작품 이름", REQUIRED),
    choice("select", "작품의 종류", ["글", "그림·조형", "사진·영상", "음악·공연", "프로그램·발명", "그 밖"], REQUIRED),
    guide(list("작품의 저작권은 학생에게 있습니다.", "고른 곳에만 쓰고, 다른 곳에 쓸 때는 다시 묻습니다.", "내용을 고치거나 AI 학습 자료로 넘기지 않습니다."), "학교가 지킬 것"),
    agree("학교 안 전시와 발표"),
    agree("학교 누리집과 소식지"),
    agree("작품집과 책으로 펴내기"),
    agree("대회와 바깥 전시에 내기"),
    choice("radio", "이름 표시", ["이름", "필명", "표시하지 않음"], REQUIRED),
    field("text", "필명", { ...REQUIRED, ...when("이름 표시", "필명") }),
    guide(FREE, "동의하지 않으면")
  ),
  "activity-health-consent.json": consent(
    "건강 정보와 응급 처치 동의서",
    "알레르기와 먹는 약을 받고, 급할 때 병원에 데려가는 것에 동의를 받습니다.",
    field("textarea", "알레르기와 못 먹는 음식"),
    field("textarea", "앓는 병과 먹는 약"),
    field("textarea", "증상이 나타날 때 할 일"),
    field("text", "다니는 병원"),
    field("text", "비상 연락처 1(이름, 관계, 전화)", REQUIRED),
    field("text", "비상 연락처 2(이름, 관계, 전화)"),
    guide(`${purpose(["응급 대처, 급식, 체험학습", "위에 적은 건강 정보", YEAR])}\n\n담임, 보건, 급식 담당만 봅니다. 동의하지 않아도 불이익이 없지만, 급할 때 알맞게 돕기 어렵습니다.`, "건강 정보 이용"),
    agree("건강 정보 이용 동의"),
    guide("급할 때 학교는 먼저 보호자에게 연락합니다. 연락이 닿지 않거나 기다릴 수 없으면 119를 부르거나 가까운 병원에 데려갑니다.", "응급 처치와 이송"),
    agree("응급 처치와 이송 동의")
  ),
  "activity-device-consent.json": {
    ...consent(
      "스마트기기 대여 동의서",
      "기기를 빌려주며 쓰는 약속, 관리 프로그램, 고장 처리를 확인합니다.",
      field("text", "기기와 관리 번호", REQUIRED),
      field("date", "돌려줄 날", REQUIRED),
      guide(list("수업과 과제에 쓰고, 다른 사람에게 빌려주지 않습니다.", "수업 시간에는 선생님의 안내에 따라 씁니다.", "비밀번호를 나누지 않고, 허락 없이 앱을 깔지 않습니다.", "잃어버리거나 고장 나면 바로 선생님에게 알립니다."), "쓰는 약속"),
      field("checkbox", "약속을 함께 읽었습니다", REQUIRED),
      guide("학교가 관리 프로그램을 깔아 앱과 접속을 관리합니다. 수업 시간에만 화면을 확인하고, 집에서 쓰는 내용은 보지 않습니다.", "관리 프로그램"),
      agree("관리 프로그램 설치"),
      guide("쓰다가 저절로 난 고장은 학교가 고칩니다. 일부러 망가뜨리거나 잃어버렸을 때의 비용은 (학교의 기준)에 따릅니다.", "고장과 분실"),
      agree("고장과 분실의 처리 기준")
    ),
    settings: REPEATED,
  },
  "activity-counsel-consent.json": consent(
    "상담·심리검사 동의서",
    "상담과 심리검사를 시작하기 전에 비밀 보장과 그 한계를 알리고 동의를 받습니다.",
    guide(list("상담에서 나눈 이야기는 학생의 허락 없이 알리지 않습니다.", "학생이나 다른 사람의 안전이 위험할 때, 법에 따라 신고하거나 내야 할 때는 꼭 필요한 만큼만 알립니다.", "학생과 보호자는 언제든 그만둘 수 있습니다."), "비밀 보장"),
    guide(`${purpose(["상담과 심리검사", "상담 내용, 검사 결과, 건강 정보", "졸업할 때까지"])}\n\n마음과 건강에 관한 민감정보라 따로 동의를 받습니다. ${FREE}`, "민감정보 이용"),
    agree("상담"),
    agree("심리검사"),
    agree("민감정보 이용 동의"),
    agree("필요한 내용을 담임과 나누기"),
    agree("바깥 전문 기관에 연결하기"),
    field("textarea", "상담 교사가 알아 두면 좋은 것")
  ),
  "activity-research-consent.json": consent(
    "연구 참여 동의서",
    "수업 연구나 설문에 학생이 참여하기 전에 목적과 권리를 알리고 동의를 받습니다.",
    guide(sheet(["알려 드립니다", "내용"], ["연구 이름", "(연구 이름)"], ["연구하는 사람", "(이름, 소속, 연락처)"], ["목적", "(무엇을 알아보려는 연구인지)"], ["하는 일과 걸리는 시간", "(설문 15분, 면담 30분)"], ["모으는 것", "설문 답, 면담 기록, 수업 결과물"], ["보관과 삭제", "연구가 끝나고 3년 뒤 지움"]), "연구 안내"),
    guide(list("참여는 자유이고, 하지 않아도 성적과 학교생활에 영향이 없습니다.", "하다가 그만두어도 되고, 그때까지 모은 자료를 지워 달라고 할 수 있습니다.", "이름은 번호로 바꾸어 보관하고, 누구인지 알 수 없게 발표합니다."), "참여하는 사람의 권리"),
    agree("연구 참여"),
    agree("녹음과 녹화"),
    agree("이름을 가린 글과 결과물의 인용"),
    field("textarea", "궁금한 점"),
    field("textarea", "답변", REPLY)
  ),
});

export const ENGLISH_CONSENT_ACTIVITIES = Object.freeze({
  "activity-en-ai-permission.json": {
    locale: "en",
    title: "AI Tools Permission",
    description: "Tells families which AI tools a class uses and asks for permission.",
    category: "survey",
    settings: ONCE,
    fields: [
      student("Student", REQUIRED),
      guide(sheet(["Tool", "Used for", "Age requirement", "Information collected"], ["(Tool name)", "(Class and task)", "(From the terms of use)", "Name, school email, prompts and responses"]), "Tools we use"),
      guide(list("Use AI only when the teacher says it is allowed.", "Never enter names, photos, grades or health information.", "Check AI answers against another source.", "Say which tool was used and how."), "Class rules"),
      field("checkbox", "We have read the class rules together", REQUIRED),
      choice("radio", "Use of AI tools in class", ["I give permission", "I do not give permission"], REQUIRED),
      choice("radio", "A student account for the tools listed", ["I give permission", "I do not give permission"], REQUIRED),
      guide("Your choice does not affect grades. Students without permission get another activity with the same goal. You can change your mind at any time.", "If you say no"),
      field("textarea", "Questions for the teacher"),
      field("signature", "Student signature", REQUIRED),
      field("text", "Parent or guardian name", REQUIRED),
      field("signature", "Parent or guardian signature", REQUIRED),
    ],
  },
});
