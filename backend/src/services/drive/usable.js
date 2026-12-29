/** 학원이 자료 드라이브를 쓰는가. 화면의 길(middleware/drive.js)과 Alter의 도구가 함께 본다. */
import { normalizePlans } from "../entitlement.js";

export const driveUsable = (academy) => academy?.driveEnabled === true && normalizePlans(academy).shift.enabled === true;

/** 보드 자료와 받은 파일에 어디까지 닿는지(access.js의 DriveContext) */
export const driveFeaturesOf = (academy) => ({ board: academy?.boardEnabled !== false, chat: Boolean(academy?.chatEnabled) });
