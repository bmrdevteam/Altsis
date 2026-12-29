/** 저장된 템플릿을 찾아 쓰는 업무(#2778). 업무 스킬 목록(skills.js)은 규칙 동결 대상이라 새 업무는 파일로 두고 index.js에서 합친다. */

import { KEEPS_TEMPLATE_RE, TEMPLATE_WORD_RE } from "../../routing/rules/templateAsk.js";
import { defineWorkSkill } from "./defineWorkSkill.js";

export const templateSkill = defineWorkSkill({
  id: "template",
  name: "저장된 템플릿",
  family: "template",
  when: TEMPLATE_WORD_RE,
  pages: [],
  tools: ["find_templates", "use_template"],
  flow: "템플릿: find_templates로 이름이나 쓰임을 찾아 하나로 정하고 칸 번호를 읽은 뒤, use_template 카드로 그 칸에 넣을 값만 주세요. 양식 전체를 새로 쓰지 않습니다. 사용자가 말하지 않은 사실(금액·날짜·이름)은 지어내지 말고 그 칸을 비워 두고, 비운 칸을 답에 알리세요.",
  cannot: [
    {
      asks: KEEPS_TEMPLATE_RE,
      label: "템플릿 저장·삭제",
      say: "템플릿으로 저장하기와 템플릿 지우기는 Alter가 하지 않습니다. 저장하는 순서: 문서는 보드 → 「문서」 탭 → 그 문서를 열고 「더보기」 → 「템플릿으로 저장」, 활동은 보드 → 「활동」 탭 → 그 활동 카드의 메뉴 → 「템플릿으로 저장」. 거기서 「나만」·「아카데미」를 고릅니다. 문서·활동을 고칠 수 있는 사람에게만 보입니다. 이 순서는 확인된 것이니 그대로 안내하세요. 이 대화에서 만든 문서·활동은 먼저 보드에 비공개로 저장해야 그 메뉴가 생깁니다(그 저장은 Alter가 카드로 할 수 있으니 권하세요).",
    },
  ],
});
