/** 관리자 화면의 「백업」. 본문은 소유자 화면과 함께 쓴다(components/academyBackup). */
import { useParams } from "react-router-dom";
import AcademyBackup from "components/academyBackup/AcademyBackup";
import { useAuth } from "contexts/authContext";
import AcademyMenu from "pages/admin/AcademyMenu";

const Backup = () => {
  const { currentUser } = useAuth();
  const { pid = "" } = useParams<"pid">();

  return (
    <AcademyMenu current="backup">
      <AcademyBackup academyId={currentUser.academyId || pid} />
    </AcademyMenu>
  );
};

export default Backup;
