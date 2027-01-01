/** 데이터 연결 창의 「발급 정보」 가지: 문서번호·날짜·서명 */
import i18n from "i18n";
import { TreeItem } from "components/tree/Tree";
import { useDocSetting } from "editor/functions/useDocSetting";
import { useAuth } from "contexts/authContext";
import { ISSUE_FIELDS, issueDateExamples, issueLabelOf, issueLocation, signLocation, TIssueField } from "editor/functions/issueFields";

type Props = {
  school: { _id: string; schoolId: string };
  onPick: (picked: { location: string; label: string }) => void;
};

const IssueTreeItem = ({ school, onPick }: Props) => {
  const { setting } = useDocSetting(school._id);
  const { currentSchool } = useAuth();
  const examples: Partial<Record<TIssueField, string>> = { ...issueDateExamples(), school: currentSchool?.schoolName };
  const item = (location: string, example?: string) => {
    const label = issueLabelOf(location) || "";
    return <TreeItem key={location} text={example ? `${label} (${example})` : label} onClick={() => onPick({ location, label })} />;
  };

  return (
    <TreeItem
      text={i18n.t("editor:issue.title")}
      subItem={[
        ...ISSUE_FIELDS.map((field) => item(issueLocation(school.schoolId, field), examples[field])),
        ...(setting?.signs || []).map((sign) => item(signLocation(school.schoolId, sign.label))),
      ]}
    />
  );
};

export default IssueTreeItem;
