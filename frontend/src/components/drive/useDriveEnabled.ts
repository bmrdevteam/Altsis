/** 학원이 자료 드라이브를 켰는가(소유자 스위치). 꺼져 있으면 자료 탭은 받은 파일 목록만 보인다. */
import { useAuthMaybe } from "contexts/authContext";

const useDriveEnabled = (): boolean => useAuthMaybe()?.currentSchool?.academyFeatures?.driveEnabled === true;

export default useDriveEnabled;
