/**
 * 내가 고칠 수 있는 활동 하나 고르기(활동 고치기·채점 방식 정하기가 같이 쓴다).
 * 이름이 여럿에 맞으면 고를 말을, 없으면 이유를 돌려준다. 카드를 누를 때 그사이 바뀌었는지는 formStamp로 견준다.
 */

import { quoteWith } from "../../core/particle.js";
import { findEditableActivities } from "./settingsCatalog.js";

export const findActivities = (ctx, target) => (ctx.deps?.findEditableActivities || findEditableActivities)(ctx, target);

/** 활동 id와 마지막 저장 시각. 카드를 만든 뒤 활동이 바뀌었으면 저장하지 않는다. */
export const formStamp = (form) => {
  const time = form?.updatedAt ? new Date(form.updatedAt).getTime() : 0;
  return `${String(form?._id || "")}:${Number.isFinite(time) ? time : 0}`;
};

/**
 * @param {string} target 활동 이름, 「보드/활동」, 또는 활동 id
 * @param {{ tool?: string }} [options] 여럿일 때 다시 부를 도구 이름
 * @returns {Promise<{ row?: object, error?: string }>}
 */
export const pickEditableActivity = async (ctx, target, { tool = "" } = {}) => {
  const text = String(target || "").trim();
  const rows = await findActivities(ctx, text);
  if (!rows.length) {
    return {
      missing: true,
      error: `${quoteWith(text.slice(0, 40), "이/가")} 들어간, 내가 고칠 수 있는 활동이 없습니다. 활동은 작성자·보드 관리자·학교 관리자가 고칠 수 있고, 비공개 활동은 작성자만 고칠 수 있습니다.`,
    };
  }
  if (rows.length > 1) {
    return {
      error: `같은 이름의 활동이 ${rows.length}개입니다: ${rows
        .slice(0, 5)
        .map((row) => `「${row.pick}」(${row.state})`)
        .join(", ")}. 사용자에게 어느 것인지 묻고, activity에 「보드/활동」 꼴로 ${tool ? `${tool} 도구를 ` : ""}다시 부르세요.`,
    };
  }
  return rows[0].note ? { row: rows[0], note: rows[0].note } : { row: rows[0] };
};
