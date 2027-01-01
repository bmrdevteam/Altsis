/**
 * 양식 열람 권한 고치기: 기본 권한(역할)과 예외 사용자. 누르면 바로 저장한다.
 * 양식 목록의 권한 팝업과 편집기의 양식 설정이 같이 쓴다.
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import Autofill from "components/input/Autofill";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { alertReason } from "hooks/_message";
import RoleToggles, { FormPermissionRole } from "./RoleToggles";
import style from "./formPermissionEditor.module.scss";

type PermissionException = { user: string; userId: string; userName: string; isAllowed: boolean };

export type FormPermission = {
  teacher: boolean;
  student: boolean;
  parent?: boolean;
  exceptions: PermissionException[];
};

/** 권한을 저장한 적 없는 양식: 교사만 본다(서버 readPermissionView와 같은 기본값) */
export const DEFAULT_FORM_PERMISSION: FormPermission = { teacher: true, student: false, exceptions: [] };

type Props = {
  formId: string;
  value: FormPermission;
  /** 저장된 뒤의 권한 */
  onSaved: (permission: FormPermission) => void;
};

const FormPermissionEditor = ({ formId, value, onSaved }: Props) => {
  const { FormAPI, UserAPI } = useAPIv2();
  const { currentSchool } = useAuth();
  const [users, setUsers] = useState<any[]>([]);

  useEffect(() => {
    UserAPI.RUsers({ query: { sid: currentSchool?.school } })
      .then(({ users }) => setUsers(users))
      .catch(alertReason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (request: Promise<{ form: any }>) => {
    try {
      const { form } = await request;
      onSaved(form.permissionView);
    } catch (err) {
      alertReason(err);
    }
  };

  const params = { _id: formId };
  const toggleRole = (role: FormPermissionRole) =>
    save(FormAPI.UFormPermission({ params, data: { [role]: !value[role] } }));
  const putException = (exception: PermissionException) =>
    save(FormAPI.CFormPermissionException({ params, data: exception }));
  const removeException = (userId: string) =>
    save(FormAPI.DFormPermissionException({ params, query: { userId } }));

  const exceptedIds = new Set(value.exceptions.map((e) => e.userId));
  const options = users
    .filter((u) => !exceptedIds.has(u.userId))
    .map((u) => ({ text: `${u.userName} / ${u.userId}`, value: u.userId }));

  const addUser = (userId: string | number) => {
    const user = users.find((u) => u.userId === userId);
    if (user) putException({ user: user._id, userId: user.userId, userName: user.userName, isAllowed: true });
  };

  return (
    <>
      <div className={style.title}>{i18n.t("admin:forms.permP.base")}</div>
      <RoleToggles value={value} onToggle={toggleRole} />

      <div className={style.title}>{i18n.t("admin:forms.permP.exceptions")}</div>
      <div className={style.search}>
        <Autofill
          placeholder={i18n.t("admin:forms.permP.search")}
          style={{ borderRadius: "4px" }}
          options={options}
          onChange={addUser}
          resetOnClick
        />
      </div>

      {value.exceptions.length === 0 ? (
        <div className={style.none}>{i18n.t("admin:forms.permP.none")}</div>
      ) : (
        <ul className={style.list}>
          {value.exceptions.map((exception) => (
            <li key={exception.userId} className={style.item}>
              <span>
                {exception.userName} ({exception.userId})
              </span>
              <span className={style.actions}>
                <button
                  type="button"
                  className={`${style.state} ${exception.isAllowed ? style.allowed : style.denied}`}
                  onClick={() => putException({ ...exception, isAllowed: !exception.isAllowed })}
                >
                  {i18n.t(exception.isAllowed ? "admin:forms.permP.allow" : "admin:forms.permP.deny")}
                </button>
                <button type="button" className={style.remove} onClick={() => removeException(exception.userId)}>
                  {i18n.t("admin:c.delete")}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export default FormPermissionEditor;
