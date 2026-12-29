/**
 * 측정용 가상 자료(read_materials): 시험 서버의 「드라이브」에 파일을 만들어 두지 않고, 읽는 다섯 함수가 이 값을 돌려준다.
 * 권한은 재지 않는다(tools/__tests__/readMaterialsDb.test.js가 본다). 학교·행사·수는 모두 지어낸 값이다.
 */
const ME = "me";
const file = (n, name, text, more = {}) => ({
  id: String(n).repeat(24), name, kind: "file", ext: name.split(".").pop(), space: ME, spaceName: "", path: [],
  modifiedAt: new Date("2026-12-01T03:00:00Z"), modifiedByName: "김하늘", text, ...more,
});

const BOARD = { id: "b".repeat(24), name: "2학년 교사 보드" };
const FILES = [
  file(1, "가을 현장학습 계획.docx", "가을 현장학습 계획\n일시: 2026년 10월 14일 수요일 9시~15시 30분\n장소: 별빛과학관\n인원: 2학년 47명, 인솔 교사 5명\n버스: 28인승 2대, 한 대 385,000원\n준비물: 도시락, 물통, 필기도구\n비가 오면 10월 21일로 미룬다."),
  file(2, "현장학습 안전 점검표.xlsx", "점검 항목\t담당\n출발 전 인원 확인\t담임\n안전띠 확인\t인솔 교사\n비상 약품\t보건 교사", { space: BOARD.id, spaceName: BOARD.name }),
  { ...file(4, "수련회 사진", "", { space: BOARD.id, spaceName: BOARD.name }), kind: "folder", ext: "" },
  file(5, "수련회 단체 사진 목록.md", "단체 사진 12장", { space: BOARD.id, spaceName: BOARD.name, path: [{ id: "4".repeat(24), name: "수련회 사진" }] }),
  file(3, "독서 모임 기록.md", "# 독서 모임 기록\n11월에는 모두 세 번 모였다."),
];

const seen = ({ text: _text, ...item }) => item;
const byId = (id) => {
  const found = FILES.find((one) => one.id === id);
  if (!found) throw Object.assign(new Error("DRIVE_NOT_FOUND"), { code: "DRIVE_NOT_FOUND" });
  return found;
};

export const materials = () => ({
  context: { pageType: "calendar" },
  deps: {
    driveEnabled: true,
    driveReads: {
      readSpaces: async () => ({ me: { id: ME, name: "" }, boards: [BOARD] }),
      readFolder: async (_drive, { space = ME, parent = null } = {}) => ({ space: space === BOARD.id ? BOARD : { id: ME, name: "" }, path: [], items: FILES.filter((one) => one.space === space && (one.path.at(-1)?.id || null) === parent).map(seen), nextCursor: null }),
      readItem: async (_drive, id) => {
        const item = byId(id);
        return { item: seen(item), space: { id: item.space, name: item.spaceName }, path: [] };
      },
      searchItems: async (_drive, { q }) => ({ items: FILES.filter((one) => `${one.name}\n${one.text}`.replace(/\s/g, "").includes(q.replace(/\s/g, ""))).map(seen), more: false }),
      readText: async (_drive, id) => ({ text: byId(id).text, cut: false }),
    },
  },
});
