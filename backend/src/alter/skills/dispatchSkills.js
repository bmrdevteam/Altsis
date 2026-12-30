/**
 * 초안 스킬(dispatch 갈래) 목록. 도구 등록부를 읽지 않는 따로 된 모듈이라 도구 정의(use_skill)가
 * 고를 수 있는 스킬 id를 순환 import 없이 읽는다. catalog.js가 다시 내보낸다.
 */

import { resolveSkillMeta } from "../core/skillMeta.js";

// 새 수업을 여는 말의 조각(정규식 원문). 「개설한 수업 보여 줘」·「개설 승인해 줘」·「개설 안내문 써 줘」는 맞지 않는다.
const NEW_ONLY = "(?:새|새로운|신규)\\s*(?:수업|강좌)";
const NEW_COURSE = `(?:${NEW_ONLY}|수업|강좌)`;
const NOUN_TAIL = "(?:을|를)?(?:\\s*(?:하나|한\\s*개|더|새로|좀))*\\s*";
const DO_IT = "(?:어|고|하기|(?:하|할)(?:자|게|게요|래|래요|고)|하려고(?:\\s*(?:해|해요|합니다))?|해|좀|부탁(?:해|해요|드려요|드립니다|합니다))?(?:\\s*(?:줘|줘요|주세요|주라|줄래|싶어|싶어요|싶습니다|싶은데|부탁해|부탁해요|부탁드립니다))?";

const STAFF = ["owner", "admin", "manager", "teacher"];
const FORM_ROLES = ["owner", "admin", "manager"];

/**
 * needs: 실행기가 화면 문맥(pageContext)에서 꼭 읽는 값. "a|b"는 둘 중 하나면 된다.
 * needsWhere: 그 값이 없을 때 사용자에게 알려 줄, 이 일을 할 수 있는 화면.
 * 규칙 분기가 문맥 없이 실행기를 부르면 4xx 코드만 돌아와 "입력값을 확인해 주세요."로 끝났다(2026-12-11).
 * saveTool: 초안을 저장하는 쓰기 도구. 있으면 초안 뒤 카드가 "반영"(저장 없음)이 아니라 그 도구의 저장 카드다
 *   (부팅 경로의 registerDispatchSaver가 잇는다. 2026-12-12 세특 초안이 저장되지 않던 빈칸).
 */
const draft = ({ needs = [], needsWhere = "", applyOn = "", saveTool = "", evidence = [], covers = "", reports = false, opens = null, ...partial }) => ({
  ...resolveSkillMeta({
    kind: "draft",
    channel: "dispatch",
    costTier: "low",
    studentAllowed: false,
    requiredRoles: STAFF,
    reversible: true,
    piiSensitive: false,
    allowedTools: [],
    ...partial,
  }),
  needs,
  needsWhere,
  applyOn,
  ...(saveTool ? { saveTool } : {}),
  // 실행기가 초안 근거로 스스로 읽는 자료. courseActivity: 그 수업 보드 활동 결과(services/courseActivityEvidence.js).
  ...(evidence.length ? { evidence } : {}),
  // 이 칩이 맡는 일의 말(정규식 원문). 칩을 고른 대화에서 이 말이 나오면 다른 스킬 말이 섞여도 칩 일로 본다
  // (policy/chipScope.js). "평가계획 초안"이 평가 스킬 말로 읽혀 수업 칩이 늘 거절했다(#807).
  ...(covers ? { covers } : {}),
  // 글을 쓰지 않고 점검 결과만 내는 칩(문서 점검). 챗봇이 일을 넘길 때 쓰는 칩으로 권하지 않는다(routes/alterTurnSkill.js).
  ...(reports ? { reports } : {}),
  // 다른 화면에서 이 일을 시키면 열 화면(routing/screenSkill.js). when: 그 일을 시키는 말(정규식 원문), families: 그 말이 여는 업무 갈래
  // (다른 갈래가 섞이면 넘기지 않는다), permission: 학기 등록에서 볼 권한 칸, words: 답 글의 종류(core/sayings.js say.turn.<words>…).
  ...(opens ? { opens } : {}),
});

/**
 * 발표·시트·홈페이지. 초안 카드의 단추가 열린 것이나 새 글에 넣고 저장은 그 화면에서 하므로 확인 카드를 내지 않는다. 냈을 때는
 * 누를 카드가 화면에 없는데 턴이 「카드 대기」가 되어, 맞는 답이 「카드를 누르면 시트가 저장됩니다」로 바뀌었고(2026-12-27 시험 서버)
 * 같은 턴의 진짜 저장 카드를 덮거나 뒤의 쓰기 도구를 막았다.
 */
const sourceDraft = (partial) => draft({ confirmation: "none", ...partial });

/**
 * UI draft skills that are not defineSkill entries.
 * form-draft's HTTP path still checks admin and manager only.
 * Owner is listed here so stage 2 can follow the confirmed allow table.
 */
export const DISPATCH_SKILLS = [
  draft({
    id: "syllabus-draft",
    covers: "강의\\s*계획|수업\\s*계획|학습\\s*(내용|목표)|주\\s*차|차시|평가\\s*(계획|방법|기준|비율)|개설\\s*배경|총괄\\s*목표|교재|수업\\s*(소개|개요|초안)",
    title: "수업",
    description: "강의계획서 항목 초안",
    screens: ["syllabus-edit"],
    opens: {
      path: "/courses/design",
      words: "openCourse",
      permission: "permissionSyllabusV2",
      families: ["course", "syllabus"],
      when: `(?:${NEW_COURSE}${NOUN_TAIL}개설|${NEW_ONLY}${NOUN_TAIL}(?:열|만들))${DO_IT}(?=\\s*(?:[.!~,\\n]|$))`,
    },
    // 수업 개설·수정 화면이 아니어도 dispatch 문맥 단계가 수업과 양식을 찾아 채운다(syllabusDraftTarget).
    // 화면 밖 초안만 저장 카드를 낸다. 화면 안 초안은 화면에 반영해 화면에서 저장한다(syllabusDraftSave).
    needs: ["formSyllabus"],
    needsWhere: "수업 개설·수정 화면",
    saveTool: "save_syllabus_info",
  }),
  draft({
    id: "evaluation-draft",
    covers: "세특|세부\\s*능력|특기\\s*사항|평가\\s*(글|의견|문구|초안)|멘토\\s*(평가|의견)",
    title: "평가",
    description: "평가 항목 초안(그 수업 보드 활동 결과를 근거로 읽음)",
    screens: ["evaluation"],
    // 평가 탭이 아니어도 dispatch 문맥 단계가 수업을 찾아 채운다(evaluationDraftTarget).
    needs: ["syllabusId"],
    needsWhere: "그 수업의 평가 화면",
    saveTool: "save_course_evaluations",
    evidence: ["courseActivity"],
  }),
  draft({
    id: "archive-draft",
    covers: "기록|관찰|생활\\s*기록|행특|행동\\s*특성",
    title: "기록",
    description: "학생 기록 초안",
    screens: ["archive"],
    // 학생 기록 화면이 아니어도 dispatch 문맥 단계가 항목과 학생을 찾아 채운다(archiveDraftTarget).
    needs: ["archiveLabel|label"],
    needsWhere: "학생 기록 화면에서 기록 항목을 연 상태",
    piiSensitive: true,
    saveTool: "save_student_records",
  }),
  draft({
    id: "document-draft",
    title: "문서",
    description: "보드 문서 초안",
    screens: ["document"],
    // 이 초안은 문서 편집 화면의 본문에 넣는 것이다. 다른 화면의 「방금 정리한 내용으로 문서 초안 만들어 줘」를 규칙이 넘기면
    // 앞 대화를 모르는 실행기가 모든 칸이 「(선생님이 채움)」인 빈 문서를 냈다(#2857). 대화를 아는 모델이 write_document로 쓴다.
    applyOn: "document",
  }),
  draft({
    id: "document-review",
    reports: true,
    covers: "점검|검토|맞춤법|띄어\\s*쓰기|교정|오탈자|어색|다듬|고쳐|고칠|확인|살펴|봐\\s*(줘|주)",
    title: "문서 점검",
    description: "문서 점검 리포트",
    screens: ["docs"],
  }),
  draft({
    id: "form-response-draft",
    // 응답 화면의 문서 칸(docResponse)을 채우는 말(「표의 빈 칸을 채워 문서 초안을 작성해 줘」)도 이 칩의 일이다(#2407).
    covers: "응답|신청서|기안|사유|문서|초안|빈\\s*칸|채워",
    title: "응답",
    description: "이미 있는 양식(신청서·기안 등)에 낼 응답 초안(제목·본문·결재자·회람 칸 채우기). 그 양식 응답 화면에서만 쓸 수 있음",
    screens: ["form-response"],
  }),
  draft({
    id: "activity-draft",
    covers: "활동|퀴즈|과제|문항|설문|루브릭",
    title: "활동",
    description: "활동 양식 초안",
    screens: ["activity"],
    // 활동 초안은 활동 편집 화면에서만 반영된다. 다른 화면에서는 보드에 바로 만드는 쓰기 도구로 간다.
    applyOn: "activity",
  }),
  draft({
    id: "form-draft",
    covers: "양식|서식|문항|칸|신청서|설문",
    title: "양식",
    // 모델이 use_skill에서 고르는 기준이다. "조퇴 기안 써 줘"를 새 양식 설계로 오해하지 않게 한다.
    description: "새 양식(서식 틀) 설계 초안. 신청서·기안·결재 문서를 써서 내는 요청에는 쓰지 않음",
    requiredRoles: FORM_ROLES,
    screens: ["form-editor"],
  }),
  sourceDraft({
    id: "deck-draft",
    covers: "발표|슬라이드|피피티|ppt|프레젠테이션|쪽",
    title: "발표",
    description: "발표(슬라이드·PPT)를 새로 만들거나, 열린 발표의 글·모양·쪽을 고치는 초안",
    screens: ["deck"],
    applyOn: "deck",
  }),
  sourceDraft({
    id: "sheet-draft",
    covers: "시트|엑셀|표|수식|합계|평균|정렬|셀",
    title: "시트",
    description: "수식이 든 표(시트·엑셀)를 새로 만들거나, 열린 시트를 고치는 초안",
    screens: ["spreadsheet"],
    applyOn: "spreadsheet",
  }),
  sourceDraft({
    id: "site-draft",
    covers: "홈페이지|누리집|웹\\s*사이트|페이지|메뉴|스타일|첫\\s*화면",
    title: "홈페이지",
    description: "소개·안내하는 홈페이지(주제 무관)를 새로 만들거나 열린 것을 고치는 초안. 눌러서 쓰는 앱·게임은 아님",
    screens: ["site"],
    applyOn: "site",
  }),
  draft({
    id: "assessment-grade",
    covers: "채점|점수|배점|피드백",
    title: "채점",
    description: "채점 초안",
    screens: ["assessment-grade"],
    needs: ["formId"],
    needsWhere: "그 활동의 채점 화면",
    piiSensitive: true,
  }),
];

/** use_skill이 부를 수 있는 id: 초안 스킬과 이미지 생성(dispatch 갈래 도구). */
export const USE_SKILL_IDS = Object.freeze([...DISPATCH_SKILLS.map((skill) => skill.id), "generate_image"]);
