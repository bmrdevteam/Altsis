/** 소유자 화면에서 연 아카데미의 「백업」. 본문은 관리자 화면과 함께 쓴다(components/academyBackup). */
import { useParams } from "react-router-dom";
import AcademyBackup from "components/academyBackup/AcademyBackup";

const Backup = () => {
  const { pid = "" } = useParams<"pid">();
  return <AcademyBackup academyId={pid} />;
};

export default Backup;
