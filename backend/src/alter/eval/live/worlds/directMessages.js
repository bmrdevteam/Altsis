/**
 * 측정용 가상 1:1 대화(read_direct_messages). 시험 서버에 메시지를 만들어 두지 않고, 읽는 두 함수가 이 값을 돌려준다.
 * 권한과 범위는 재지 않는다(tools/__tests__/readDirectMessagesDb.test.js가 본다). 사람과 내용은 모두 지어낸 것이다.
 */
const HOUR = 60 * 60 * 1000;
const person = (n, userName, userId) => ({ user: String(n).repeat(24), userId, userName });
const SEO = person(1, "서가람", "seo01");
const NAM = person(2, "남도윤", "nam02");
const ROOMS = [
  { id: "a".repeat(24), other: SEO, archived: false },
  { id: "b".repeat(24), other: NAM, archived: false },
];
/** [방, 보낸 사람(null이면 나), 몇 시간 앞, 글, 안 읽음, 파일] */
const ROWS = [
  [0, SEO, 75, "과학실 열쇠는 교무실 두 번째 서랍에 있어요."],
  [0, null, 74, "고맙습니다. 쓰고 제자리에 둘게요."],
  [1, NAM, 50, "체험학습 버스는 45인승 한 대로 예약했습니다. 요금은 620,000원이에요."],
  [1, null, 49, "확인했습니다."],
  [0, SEO, 20, "이번 과학의 날 부스를 네 개에서 세 개로 줄이면 어떨까요? 도와줄 학생이 모자라요."],
  [0, SEO, 19, "부스 목록 보냅니다. 금요일까지 답 주시면 물품을 주문할게요.", "부스 목록.xlsx"],
  [1, NAM, 5, "버스 출발 시각이 8시 30분에서 8시 10분으로 바뀌었어요. 학부모님께도 알려야 할 것 같습니다."],
];
const UNREAD_HOURS = 24;

const rows = (me, now) =>
  ROWS.map(([room, sender, hours, content, fileName]) => ({
    room: ROOMS[room].id, sender: sender ? sender.user : me, senderName: sender?.userName || "나", content, createdAt: new Date(now.getTime() - hours * HOUR),
    unread: Boolean(sender) && hours < UNREAD_HOURS, ...(fileName ? { attachment: { fileName } } : {}),
  }));

export const directMessages = () => ({
  context: { pageType: "calendar" },
  deps: {
    directReads: {
      loadDirectRooms: async () => ROOMS,
      findDirectMessages: async (ctx, rooms, { query, unread, days, now }) => {
        const ids = rooms.map((room) => room.id);
        const found = rows(ctx.user._id, now).filter(
          (row) => ids.includes(row.room) && (!unread || row.unread) && (!query || row.content.includes(query)) && (!days || now - row.createdAt <= days * 24 * HOUR)
        );
        return { total: found.length, rows: found };
      },
    },
  },
});
