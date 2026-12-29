/**
 * 지금 학교에서 이 사람에게 외부 공유가 보이는가. 대상마다의 권한은 부르는 쪽과 서버가 본다.
 * 학교가 꺼 두었어도 켤 수 있는 사람(학교 관리자)에게는 보이고, 공유 창에서 켠다. 말없이 숨기면 기능이 없는 줄 안다.
 */
import { useAuthMaybe } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";

const useCanShare = (): boolean => {
  const auth = useAuthMaybe();
  const school = auth?.currentSchool;
  if (!school) return false;
  if (isSchoolManager(auth.currentUser, school._id)) return true;
  return school.shareEnabled === true && auth.currentRegistration?.role === "teacher";
};

export default useCanShare;
