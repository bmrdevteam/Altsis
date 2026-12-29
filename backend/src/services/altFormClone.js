import { AltApp } from "../models/AltApp.js";
import { AltAppCollection } from "../models/AltAppCollection.js";
import { defaultNameFor } from "./creatorLocale.js";
import { createBoardActivity } from "./boardActivityTransfer.js";
import { exportForTransfer, importFromTransfer } from "./templateConverter/index.js";
import { BOARD_ACTIVITY } from "../constants/templates.js";

// 조건부 표시의 칸 id 바꾸기는 변환기가 한다(#2582에서 여기 있던 것). 예전 가져오기 경로를 위해 다시 내보낸다.
export { remapDisplayCondition } from "./templateConverter/boardActivity.js";

/**
 * Alt Form 구조만 다른 보드로 복제 (응답/기록 행 없음). 빈 AltSheet 생성.
 * 항목은 변환기(services/templateConverter)가 옮긴다: 칸마다 새 id를 붙이고 조건부 표시가 가리키는 칸 id도 새 id로 바꾼다(#2582).
 * 같은 학원 안이라 사람 정보·첨부·날짜·멤버 제한을 그대로 옮긴다(#2582: 멤버 제한이 복제로 풀리지 않게).
 * @param {string} academyId
 * @param {Object} original - AltForm document/lean
 * @param {Object} targetBoard - Board document
 * @param {Object} user - req.user
 * @param {{ keepTitle?: boolean, forceDraft?: boolean, title?: string }} [options] title: 복사본 이름(비거나 120자 넘으면 「원래 이름 (복사)」)
 * @returns {Promise<{ form: Object, sheet: Object }>}
 */
export const cloneAltFormToBoard = async (
  academyId,
  original,
  targetBoard,
  user,
  options = {}
) => {
  const keepTitle = options.keepTitle === true;
  const forceDraft = options.forceDraft === true;
  const asked = typeof options.title === "string" ? options.title.trim() : "";
  const named = asked && asked.length <= 120 ? asked : "";

  const values = importFromTransfer(BOARD_ACTIVITY, exportForTransfer(BOARD_ACTIVITY, original, "clone"), { academyId, trusted: true });
  const { form, sheet } = await createBoardActivity(academyId, targetBoard, user, {
    ...values,
    title: named || (keepTitle ? original.title : (await defaultNameFor(user, "copy", { title: original.title }))),
    isDraft: forceDraft ? true : values.isDraft,
  });

  if (original.kind === "app") {
    const source = await AltApp(academyId).findOne({ form: original._id, isActive: true }).lean();
    if (source) {
      const app = await AltApp(academyId).create({
        form: form._id,
        board: targetBoard._id,
        school: targetBoard.school,
        html: source.html || "",
        policyTemplate: source.policyTemplate || "submission",
        sdkVersion: source.sdkVersion || "1",
        status: "draft",
      });
      const collections = await AltAppCollection(academyId)
        .find({ app: source._id, isActive: true })
        .lean();
      for (const collection of collections) {
        await AltAppCollection(academyId).create({
          app: app._id,
          form: form._id,
          name: collection.name,
          label: collection.label,
          fields: collection.fields || [],
        });
      }
    }
  }

  return { form, sheet };
};
