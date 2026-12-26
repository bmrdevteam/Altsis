import { useAuthMaybe } from "contexts/authContext";
import { canShowAlter } from "pages/boards/altBoard/formAiPermission";

/** 지금 학교·학기에서 이 사람이 Alter를 쓸 수 있는가. 상단의 Alter 단추와 같은 기준이다. */
const useAlterEnabled = (): boolean => {
  const auth = useAuthMaybe();
  if (!auth || auth.currentUser?.isParent) return false;
  return canShowAlter(auth.currentSchool, auth.currentSeason, {
    role: auth.currentRegistration?.role,
    auth: auth.currentUser?.auth,
    userId: auth.currentUser?._id,
    user: auth.currentUser,
    schoolId: auth.currentSchool?._id,
  });
};

export default useAlterEnabled;
