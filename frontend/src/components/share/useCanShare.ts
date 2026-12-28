/** 지금 학교에서 이 사람에게 외부 공유가 열려 있는가. 대상마다의 권한은 부르는 쪽과 서버가 본다. */
import { useAuthMaybe } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";

const useCanShare = (): boolean => {
  const auth = useAuthMaybe();
  const school = auth?.currentSchool;
  if (school?.shareEnabled !== true) return false;
  return auth?.currentRegistration?.role === "teacher" || isSchoolManager(auth?.currentUser, school._id);
};

export default useCanShare;
