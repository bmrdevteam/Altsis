/**
 * 양식 열람 권한의 역할 단추(교사·학생·학부모).
 * 양식 목록의 권한 팝업과 편집기의 양식 설정이 같이 쓴다.
 * 학부모는 자녀의 문서를 볼 때 이 권한을 따른다(#2363). 학생 권한과는 따로 켠다.
 */
import i18n from "i18n";
import style from "./roleToggles.module.scss";

export type FormPermissionRole = "teacher" | "student" | "parent";

export const FORM_PERMISSION_ROLES: FormPermissionRole[] = ["teacher", "student", "parent"];

type Props = {
  value: Partial<Record<FormPermissionRole, boolean>>;
  onToggle: (role: FormPermissionRole) => void;
};

const RoleToggles = ({ value, onToggle }: Props) => (
  <div className={style.roles} role="group" aria-label={i18n.t("common:ui.defaultPermission")}>
    {FORM_PERMISSION_ROLES.map((role) => (
      <button
        key={role}
        type="button"
        className={style.role}
        aria-pressed={value[role] === true}
        onClick={() => onToggle(role)}
      >
        {i18n.t(`common:ui.role.${role}`)}
      </button>
    ))}
  </div>
);

export default RoleToggles;
