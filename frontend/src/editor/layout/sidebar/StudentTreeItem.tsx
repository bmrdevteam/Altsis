/** 데이터 연결 창의 「학생 정보」 가지 */
import i18n from "i18n";
import { TreeItem } from "components/tree/Tree";
import { STUDENT_FIELDS, studentFieldName, studentLocation } from "editor/functions/studentFields";

type Props = { schoolId: string; onPick: (picked: { location: string; label: string }) => void };

const StudentTreeItem = ({ schoolId, onPick }: Props) => (
  <TreeItem
    text={i18n.t("editor:student.title")}
    subItem={STUDENT_FIELDS.map((field) => {
      const label = studentFieldName(field);
      return <TreeItem key={field} text={label} onClick={() => onPick({ location: studentLocation(schoolId, field), label })} />;
    })}
  />
);

export default StudentTreeItem;
