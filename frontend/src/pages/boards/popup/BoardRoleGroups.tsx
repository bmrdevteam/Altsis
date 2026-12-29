import { useTranslation } from "react-i18next";

import { TBoardMembers } from "types/board";
import style from "./boardRoleGroups.module.scss";

export type TBoardRole = keyof TBoardMembers["groups"];

const ROLES: TBoardRole[] = ["manager", "teacher", "student", "parent"];

type Props = {
  groups?: TBoardMembers["groups"];
  onRemove: (role: TBoardRole) => void;
};

/** 역할 전체로 열린 묶음(「교사 전체」 등). 보드 템플릿·복제로 만든 보드에 있다. 켜진 것만 보이고 뺄 수 있다. */
const BoardRoleGroups = ({ groups, onRemove }: Props) => {
  const { t } = useTranslation("boards");
  const open = ROLES.filter((role) => groups?.[role]);
  if (open.length === 0) return null;

  return (
    <ul className={style.groups}>
      {open.map((role) => (
        <li key={role} className={style.group}>
          {t(`manage.everyone.${role}`)}
          <button
            type="button"
            onClick={() => onRemove(role)}
            aria-label={t("manage.removeEveryone", { name: t(`manage.everyone.${role}`) })}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  );
};

export default BoardRoleGroups;
