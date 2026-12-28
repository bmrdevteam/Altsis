/** 소유자 화면의 옛 탭 주소가 계속 열리는지 */
import { matchTabKey } from "components/tab/tabItems";
import { OwnerTabKey, ownerTab } from "./ownerTabs";

const KEYS: OwnerTabKey[] = ["schools", "users", "features", "boards", "ai", "plans", "alterAudit", "academy", "backup", "remove"];
const items = KEYS.map((key) => ownerTab(key, null));

test.each([
  ["플랜", "plans"],
  ["아카데미", "academy"],
  ["학교", "schools"],
  ["보드", "boards"],
  ["Alter 감사", "alterAudit"],
  ["삭제", "remove"],
  // 「켜고 끄기」로 모은 탭: 예전 키와 예전 이름 모두
  ["chat", "features"],
  ["site", "features"],
  ["email", "features"],
  ["채팅", "features"],
  ["웹사이트", "features"],
  ["이메일", "features"],
])("#%s → %s", (hash, key) => {
  expect(matchTabKey(items, hash)).toBe(key);
});
