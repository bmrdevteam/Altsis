/** 지금 학교에서 이 사람이 활동을 계정 없이 받게 할 수 있는가. 규칙은 useCanShare와 같고 스위치만 다르다. */
import { useAuth } from "contexts/authContext";
import { isSchoolManager } from "utils/schoolManager";

const useCanGuest = (): boolean => {
  const auth = useAuth() as ReturnType<typeof useAuth> | null;
  const school = auth?.currentSchool;
  if (!school) return false;
  if (isSchoolManager(auth.currentUser, school._id)) return true;
  return school.guestSubmitEnabled === true && auth.currentRegistration?.role === "teacher";
};

export default useCanGuest;
