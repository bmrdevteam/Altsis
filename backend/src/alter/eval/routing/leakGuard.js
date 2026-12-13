/**
 * 보류 세트 누출 방지(#862): 보류 파일과 라우터 코드를 한 PR에서 함께 고치면 실패한다.
 * 보류 결과를 보며 라우터를 고친 흔적이기 때문이다. 바뀐 파일 목록(줄마다 하나)을 받아 판정한다.
 */

export const HELDOUT_FILE = "backend/src/alter/eval/routing/golden.heldout.json";

/** 라우터 코드: 의도·스킬·정책·러너·턴 처리(pr-checks.yml의 라우팅 경로와 같은 범위, eval 제외). */
export const ROUTER_CODE_RE =
  /^backend\/src\/alter\/(skills|policy)\/|^backend\/src\/alter\/runners\/(chat|skill)\/|^backend\/src\/alter\/agent\/|^backend\/src\/alter\/core\/(taskRequest|notFor|afterSave)\.js$|^backend\/src\/routes\/alterTurn(Skill|Handler|Input)\.js$|^backend\/src\/services\/aiSkills\.js$/;

export const checkChangedFiles = (files = []) => {
  const list = files.map((file) => String(file || "").trim()).filter(Boolean);
  if (!list.includes(HELDOUT_FILE)) return { ok: true, router: [] };
  const router = list.filter((file) => ROUTER_CODE_RE.test(file) && !/__tests__\//.test(file));
  return router.length
    ? { ok: false, router, message: `보류 세트와 라우터 코드를 한 PR에서 함께 고쳤습니다: ${router.join(", ")}. 보류 세트 교체는 따로 PR로 올립니다(README.md).` }
    : { ok: true, router: [] };
};
