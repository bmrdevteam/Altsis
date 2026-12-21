/**
 * 출력 양식의 발급 설정 API. forms.js가 커서(큰 파일 래칫) 따로 둔다.
 */
import { logger } from "../log/logger.js";
import { __NOT_FOUND } from "../messages/index.js";
import { Form, User } from "../models/index.js";
import { issueSettingsPeople, sanitizeIssueSettings } from "../services/printForms.js";

/**
 * @memberof APIs.FormAPI
 * @function UFormIssue API
 * @description 출력 양식의 발급 설정 저장(보기 방식·신청·바로 발급·결재선).
 * 지정 결재자·회람자는 아이디로 실제 사용자를 다시 찾아 서버 값으로 저장한다.
 *
 * @param {"PUT"} req.method
 * @param {"/forms/:_id/issue"} req.url
 * @param {Object} req.body - { view, request, direct, approvalLine: { steps, circulation } }
 */
export const updateIssue = async (req, res) => {
  try {
    const form = await Form(req.user.academyId).findById(req.params._id).select("type");
    if (!form) {
      return res.status(404).send({ message: __NOT_FOUND("form") });
    }
    if (form.type !== "print") {
      return res.status(400).send({ message: "출력 양식만 발급을 설정할 수 있습니다." });
    }
    const checked = sanitizeIssueSettings(req.body);
    if (!checked.ok) {
      return res.status(400).send({ message: checked.message });
    }
    const people = issueSettingsPeople(checked.value);
    if (people.length > 0) {
      const found = await User(req.user.academyId)
        .find({ userId: { $in: people.map((p) => p.userId) } })
        .select("userId userName")
        .lean();
      const byId = new Map(found.map((u) => [u.userId, u]));
      for (const person of people) {
        const user = byId.get(person.userId);
        if (!user) {
          return res.status(400).send({ message: `찾을 수 없는 사용자: ${person.userId}` });
        }
        person.user = user._id;
        person.userName = user.userName;
      }
    }
    const updatedForm = await Form(req.user.academyId).findByIdAndUpdate(
      req.params._id,
      { $set: { issue: checked.value } },
      { new: true }
    );
    return res.status(200).send({ form: updatedForm });
  } catch (err) {
    logger.error(err.message);
    return res.status(500).send({ message: "서버 오류가 발생했습니다." });
  }
};
