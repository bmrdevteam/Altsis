/**
 * @file 「공개 템플릿」의 묶음 한 줄: 머리(그림 · 묶음 이름 · 수)를 누르면 그 묶음의 템플릿이 펼쳐진다.
 * 묶음과 색은 템플릿 고르기 창과 같다(templateGroups, style/_templateTone.scss).
 */
import { ReactNode, useId } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TTemplate, TTemplateGroup } from "types/template";
import {
  groupLabel,
  // 이름이 use로 시작하지만 훅이 아니다(「12회 사용」)
  useCountLabel as countLabel,
} from "components/template/templateGroups";
import style from "./publicTemplates.module.scss";

const GROUP_ICON: Record<TTemplateGroup, string> = {
  request: "editNote",
  lesson: "menuBook",
  record: "write",
  survey: "checklist",
  etc: "horizontalDots",
  timetable: "calender",
  syllabus: "article",
  print: "print",
  pack: "folder",
  boardPost: "description",
  board: "dashboard",
};

/** 이름 아래 한 줄: 작성자 · 학원 ID · (화면과 다른 언어면) 언어 · 사용 횟수 */
const metaOf = (template: TTemplate) =>
  [
    template.createdByName,
    template.academyId,
    template.locale !== i18n.language && template.locale?.toUpperCase(),
    countLabel(template),
  ]
    .filter(Boolean)
    .join(" · ");

type Props = {
  group: TTemplateGroup;
  items: TTemplate[];
  open: boolean;
  onToggle: () => void;
  /** 줄 끝의 단추들 */
  renderActions: (template: TTemplate) => ReactNode;
};

const TemplateGroupCard = ({
  group,
  items,
  open,
  onToggle,
  renderActions,
}: Props) => {
  const listId = useId();
  const label = groupLabel(group);
  return (
    <li className={style.group} data-group={group}>
      <h4 className={style.groupHead}>
        <button
          type="button"
          className={style.groupToggle}
          aria-expanded={open}
          aria-controls={listId}
          onClick={onToggle}
        >
          <span className={style.groupIcon} aria-hidden="true">
            <Svg type={GROUP_ICON[group]} width="20px" height="20px" />
          </span>
          <span className={style.groupName}>{label}</span>
          <span className={style.groupCount}>{items.length}</span>
          <Svg
            type={open ? "chevronUp" : "chevronDown"}
            width="20px"
            height="20px"
          />
        </button>
      </h4>
      {open && (
        <ul id={listId} className={style.items} aria-label={label}>
          {items.map((template) => (
            <li key={template._id} className={style.item}>
              <span className={style.itemText}>
                <span className={style.itemTitle}>{template.title}</span>
                <span className={style.itemMeta}>{metaOf(template)}</span>
              </span>
              <span className={style.itemActions}>
                {renderActions(template)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};

export default TemplateGroupCard;
