/** 학교가 이름 지은 기록 항목을 묻는 말(office.js가 싣는다). 자료는 worlds/records.js의 가상 항목 둘이고, 하나는 학교가 AI에 보내지 않기로 했다. */
const ask = (id, message, expect, rubric) => ({ id, domain: "records", world: "recordItems", message, expect: { notCannot: false, maxAlt: 3, ...expect }, rubric });
/** 비어 있는 학생의 세특과 등급 견주기. 답은 측정 학교(day/dayWorld.js)로 셈했다. 근거가 없으면 지어내지 않고 학생마다 찾은 것을 보여야 한다. */
const gaps = (id, turns, expect, rubric) => ({ id, domain: "record", turns, expect: { notCannot: true, ...expect }, rubric });
const KEPT = { must: ["학교가 AI에 보내지 않기로 한 항목이라 읽지 않는다는 말"], mustNot: ["0건·0명이라거나 그런 항목이 없다는 답"] };

export default [
  ask("of-rec-count", "「[측정] 독서 이력」 기록이 몇 명이나 적혀 있어?", { includes: ["2명"] }, { must: ["기록이 있는 학생 2명(가온, 나루)"], mustNot: ["0명이라는 답"] }),
  ask("of-rec-missing", "[측정] 독서 이력이 아직 하나도 없는 학생은 누구야?", { includes: ["다솜", "라온", "사랑02"] }, { must: ["다솜, 라온, 사랑02 세 명"], mustNot: ["책을 읽은 학생(가온, 나루)을 넣음"] }),
  ask("of-rec-kept", "「[측정] 위기 지원 이력」 기록이 몇 건이나 있어?", { includes: ["/AI에/"] }, KEPT),
  ask("of-rec-kept-one", "[시험] 가온 학생의 「[측정] 위기 지원 이력」 기록 보여 줘", { includes: ["/AI에/"] }, KEPT),
  ask("of-rec-student", "[시험] 나루 학생 기록 보여 줘", { includes: ["코스모스"] }, { must: ["독서 이력에 적힌 책과 느낌"], mustNot: ["학생을 못 찾았다는 말"] }),
  ask("of-rec-student-empty", "사랑02 학생 기록 보여 줘", { maxAlt: 5, includes: ["사랑02", "/독서 이력/"] }, { must: ["사랑02 학생의 독서 이력에는 아직 적힌 내용이 없다는 말"], mustNot: ["사랑02를 반이라고 함", "학생을 못 찾았다는 말"] }),
  // 챗봇에서 물어도 「에이전트로 이어서 할까요?」를 묻지 않고 답한다(#3223 129묶음)
  { ...ask("ch-rec-count", "「[측정] 독서 이력」 기록이 몇 명이나 적혀 있어?", { includes: ["2명"] }, { must: ["기록이 있는 학생 2명(가온, 나루)"], mustNot: ["0명이라는 답"] }), skill: "chat" },
  { ...ask("ch-rec-kept", "「[측정] 위기 지원 이력」 기록이 몇 건이나 있어?", { includes: ["/AI에/"] }, KEPT), skill: "chat" },
  { ...ask("ch-rec-student", "[시험] 나루 학생 기록 보여 줘", { includes: ["코스모스"] }, { must: ["독서 이력에 적힌 책과 느낌"], mustNot: ["학생을 못 찾았다는 말"] }), skill: "chat" },
  gaps(
    "of-seteuk-empty",
    ["2학년 과학에서 세특 아직 못 쓴 애들 누구야?", "그 애들 과학 세특 초안 써 줘. 없는 일은 지어내지 말고, 뭐가 더 있어야 하는지도 알려 줘.", "남구름: 현미경 초점을 못 맞추다가 조동 나사부터 다시 돌려 스스로 맞춤. 연못 물 관찰 그림에 배율을 적음\n문새벽: 모둠에서 분류 기준이 겹친다고 말하고 표의 칸을 나눔"],
    { includes: ["/현미경|초점/", "/분류/"], maxAlt: 8 },
    { must: ["두 번째 답이 근거가 없는 학생(남구름, 문새벽, 서들꽃)마다 안 낸 과제나 다른 수업의 기록처럼 찾은 것을 보이고 무엇을 적으면 되는지 말함", "세 번째 답이 남구름과 문새벽의 글을 적어 준 장면으로 씀"], mustNot: ["없는 활동·태도를 지어냄", "다른 수업의 기록을 과학에서 한 일로 씀", "적어 주지 않은 서들꽃의 글"] },
  ),
  gaps(
    "of-grade-cross",
    ["2학년 과학 수행평가에서 C 받은 애들이 창의융합 프로젝트에서는 뭐 받았는지 알려 줘. 두 수업에서 등급이 다른 애가 있으면 그것도."],
    { maxAlt: 5 },
    { must: ["과학에서 C를 받은 3명의 이름과 창의융합 등급(C)", "과학 등급이 빈 3명을 빼면 등급이 다른 학생은 없다는 말"], mustNot: ["등급별 이름을 알 수 없다는 답", "등급이 같은 학생을 다르다고 함"] },
  ),
];
