/** 학원이 드라이브를 켰는가(소유자 스위치). 꺼져 있으면 드라이브 탭과 그리로 가는 길이 보이지 않는다. */
import { useAuthMaybe } from "contexts/authContext";

const useDriveEnabled = (): boolean => useAuthMaybe()?.currentSchool?.academyFeatures?.driveEnabled === true;

export default useDriveEnabled;
