/** 출력 양식의 「학생 정보」와 「발급 정보」: 누르면 고른 칸에 이름·학년이나 문서번호·날짜·서명 자리가 들어간다. */
import i18n from "i18n";
import { useState } from "react";
import { useAuth } from "contexts/authContext";
import DocNumberPopup from "pages/docs/DocNumberPopup";
import { previewDocNo } from "utils/docNumber";
import { isSchoolManager } from "utils/schoolManager";
import { insertIssueField } from "../../../functions/insertIssueField";
import { issueDateExamples, issueFieldName, issueLocation, signLocation, TIssueField } from "../../../functions/issueFields";
import { STUDENT_FIELDS, studentFieldName, studentLocation } from "../../../functions/studentFields";
import { useDocSetting } from "../../../functions/useDocSetting";
import useEditorStore from "../../../store/useEditorStore";
import Menu from "../Menu";
import style from "./issuePanel.module.scss";

const DATES = ["date", "dateDot", "dateEn"] as const;
const PARTS = ["year", "month", "day"] as const;

const IssuePanel = () => {
  const { currentSchool, currentUser } = useAuth();
  const title = useEditorStore((s) => s.title);
  const setModalOpen = useEditorStore((s) => s.setModalOpen);
  const { setting, setSetting } = useDocSetting(currentSchool?.school);
  const [popup, setPopup] = useState(false);
  if (!currentSchool?.school) return null;

  const { schoolId } = currentSchool;
  const examples = issueDateExamples();
  const upcoming = setting?.next[setting.rule.startMonth];
  const nextNo = setting && upcoming ? previewDocNo(setting.rule, { ...upcoming, form: title }) : "";
  const openPopup = (open: boolean) => {
    setPopup(open);
    setModalOpen(open);
  };
  const row = (field: TIssueField, example: string) => (
    <button type="button" className={style.row} key={field} onClick={() => insertIssueField(issueLocation(schoolId, field))}>
      <span>{issueFieldName(field)}</span>
      <em>{example}</em>
    </button>
  );

  return (
    <>
    <Menu name={i18n.t("editor:student.title")}>
      <div className={style.panel}>
        <div className={style.parts}>
          {STUDENT_FIELDS.map((field) => (
            <button type="button" key={field} onClick={() => insertIssueField(studentLocation(schoolId, field))}>
              {studentFieldName(field)}
            </button>
          ))}
        </div>
      </div>
    </Menu>
    <Menu name={i18n.t("editor:issue.title")}>
      <div className={style.panel}>
        {isSchoolManager(currentUser, currentSchool.school) && (
          <button type="button" className={style.settings} onClick={() => openPopup(true)}>
            {i18n.t("pages:docNo.title")}
          </button>
        )}
        {row("no", nextNo)}
        {row("school", currentSchool.schoolName)}
        {DATES.map((field) => row(field, examples[field]))}
        <div className={style.parts}>
          {PARTS.map((field) => (
            <button type="button" key={field} onClick={() => insertIssueField(issueLocation(schoolId, field))}>
              {issueFieldName(field)}
            </button>
          ))}
        </div>
        {setting && setting.signs.length > 0 && (
          <div className={style.signs}>
            {setting.signs.map((sign) => (
              <button
                type="button"
                key={sign.label}
                aria-label={i18n.t("editor:issue.signOf", { name: sign.label })}
                onClick={() => insertIssueField(signLocation(schoolId, sign.label))}
              >
                <img src={sign.url} alt="" />
                <span>{sign.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Menu>
    {popup && <DocNumberPopup school={currentSchool.school} setState={openPopup} onChange={setSetting} />}
    </>
  );
};

export default IssuePanel;
