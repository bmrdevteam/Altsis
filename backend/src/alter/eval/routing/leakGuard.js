/**
 * 보류 세트 누출 방지(#862): 보류 파일과 라우터 코드를 한 PR에서 함께 고치면 실패한다.
 * 보류 결과를 보며 라우터를 고친 흔적이기 때문이다. 바뀐 파일 목록(줄마다 하나)을 받아 판정한다.
 */

export const HELDOUT_FILE = "backend/src/alter/eval/routing/golden.heldout.json";

/** 라우터 코드: 의도·스킬·정책·러너·턴 처리(pr-checks.yml의 라우팅 경로와 같은 범위, eval 제외). */
export const ROUTER_CODE_RE =
  /^backend\/src\/alter\/(skills|policy)\/|^backend\/src\/alter\/runners\/(chat|skill)\/|^backend\/src\/alter\/agent\/|^backend\/src\/alter\/routing\/|^backend\/src\/routes\/alterTurn(Skill|Handler|Input)\.js$|^backend\/src\/services\/aiSkills\.js$/;

export const checkChangedFiles = (files = []) => {
  const list = files.map((file) => String(file || "").trim()).filter(Boolean);
  if (!list.includes(HELDOUT_FILE)) return { ok: true, router: [] };
  const router = list.filter((file) => ROUTER_CODE_RE.test(file) && !/__tests__\//.test(file));
  return router.length
    ? { ok: false, router, message: `보류 세트와 라우터 코드를 한 PR에서 함께 고쳤습니다: ${router.join(", ")}. 보류 세트 교체는 따로 PR로 올립니다(README.md).` }
    : { ok: true, router: [] };
};

/**
 * 반영 PR(작업 브랜치 → v20·dev·main)은 이미 이 검사를 통과한 작업 PR 여럿을 합친 것이다.
 * 전체 차이로 보면 서로 다른 PR의 보류 파일과 라우터 코드가 한데 섞여 늘 실패하므로, 합친 단위마다 따로 본다.
 * 입력은 "### 이름" 줄로 단위를 나눈 바뀐 파일 목록이다. 첫 "###" 앞의 줄은 이름 없는 단위 하나로 본다.
 */
export const parseUnits = (text = "") => {
  const units = [];
  let current = { label: "", files: [] };
  for (const line of String(text).split("\n")) {
    if (line.startsWith("### ")) {
      if (current.label || current.files.length) units.push(current);
      current = { label: line.slice(4).trim(), files: [] };
    } else if (line.trim()) current.files.push(line.trim());
  }
  if (current.label || current.files.length) units.push(current);
  return units;
};

export const checkUnits = (units = []) => {
  const failed = units
    .map((unit) => ({ label: unit.label, ...checkChangedFiles(unit.files) }))
    .filter((result) => !result.ok);
  return failed.length
    ? { ok: false, failed, message: failed.map((result) => `${result.label || "(이름 없음)"}: ${result.message}`).join("\n") }
    : { ok: true, failed: [] };
};
