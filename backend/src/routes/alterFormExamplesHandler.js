/**
 * 응답 초안 계획 카드의 「지난 응답 N건」(2026-12-22). 이 사용자가 같은 양식(복제본 포함)에 낸 제출본 가운데
 * 초안이 참고할 건수만 돌려준다. 글은 돌려주지 않고 남의 응답은 읽지 않는다(formResponseExamples.js).
 */
import { loadOwnResponseExamples } from "../services/formResponseExamples.js";

/** @route GET /ai/alter/form-response/examples?formId= → { count } */
export const countFormResponseExamples = async (req, res) => {
  try {
    const formId = String(req.query?.formId || "").trim();
    if (!formId) return res.status(400).send({ message: "FORM_ID_REQUIRED" });
    const examples = await loadOwnResponseExamples({
      academyId: req.user.academyId,
      user: req.user,
      formId,
      countOnly: true,
    });
    return res.status(200).send({ count: examples.length });
  } catch (err) {
    return res.status(500).send({ message: err.message });
  }
};
