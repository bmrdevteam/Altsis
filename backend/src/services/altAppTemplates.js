/**
 * 바로 실행해 볼 수 있는 웹앱 예제.
 * 화면은 저장소의 SDK만 사용하고, 기록 정의와 함께 앱에 넣는다.
 */

const style = `
  body { margin: 0; font-family: "Pretendard", "Apple SD Gothic Neo", sans-serif; color: #243447; background: #f7f8fa; }
  main { max-width: 640px; margin: 0 auto; padding: 28px 20px 48px; }
  h1 { margin: 0 0 8px; font-size: 28px; }
  p.lead { margin: 0 0 20px; color: #52606d; }
  form, section { background: #fff; border: 1px solid #e4e7eb; border-radius: 12px; padding: 16px; }
  section { margin-top: 16px; }
  label { display: block; margin-bottom: 12px; font-size: 14px; }
  input, textarea { width: 100%; box-sizing: border-box; margin-top: 6px; padding: 10px 12px; border: 1px solid #cbd2d9; border-radius: 8px; font: inherit; }
  button { border: 0; border-radius: 8px; padding: 10px 14px; background: #1f6feb; color: #fff; font: inherit; cursor: pointer; }
  button[disabled] { opacity: .45; cursor: default; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  li { padding: 10px 12px; border-radius: 8px; background: #f5f7fa; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; }
  .seat { min-width: 72px; background: #fff; color: #1f6feb; border: 1px solid #1f6feb; }
  .seat.taken { background: #e4e7eb; color: #7b8794; border-color: #e4e7eb; }
  .status { min-height: 1.4em; margin: 10px 0 0; color: #9b1c1c; font-size: 14px; }
`;

const boot = (body) => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${style}</style>
</head>
<body>
<script>
function boot(run) {
  if (!window.altsis) return setTimeout(function () { boot(run); }, 30);
  run().catch(function (error) {
    showStatus(error);
  });
}
function showStatus(error) {
  var status = document.getElementById("status");
  if (!status) return;
  status.textContent = error && error.message ? error.message : "";
}
</script>
<main>
${body}
<p class="status" id="status" role="status"></p>
</main>
</body>
</html>`;

export const APP_TEMPLATES = {
  request: {
    title: "현장학습 신청",
    description: "이름과 메모를 남기는 신청 앱입니다. 멤버는 자기 신청만 보고, 스태프는 전체를 봅니다.",
    policyTemplate: "submission",
    collections: [
      {
        name: "requests",
        label: "신청",
        fields: [
          { key: "name", label: "이름", type: "string", required: true },
          { key: "note", label: "메모", type: "string", required: false },
        ],
      },
    ],
    html: boot(`
      <h1>현장학습 신청</h1>
      <p class="lead">신청은 이 앱의 requests 기록에 저장됩니다. 파일은 이 앱 저장소의 파일 id로만 연결됩니다.</p>
      <form id="form">
        <label>이름<input id="name" required /></label>
        <label>메모<textarea id="note" rows="3"></textarea></label>
        <button type="submit">신청하기</button>
      </form>
      <section>
        <h2>신청 목록</h2>
        <ul id="list"></ul>
      </section>
      <script>
        boot(async function () {
          var list = document.getElementById("list");
          var seen = {};
          function add(row) {
            if (!row || !row.data || seen[row._id]) return;
            seen[row._id] = true;
            var item = document.createElement("li");
            item.textContent = (row.data.name || "") + (row.data.note ? " · " + row.data.note : "");
            list.prepend(item);
          }
          document.getElementById("form").onsubmit = async function (event) {
            event.preventDefault();
            showStatus(null);
            try {
              var created = await altsis.from("requests").insert({
                name: document.getElementById("name").value,
                note: document.getElementById("note").value
              });
              add(created && created.record);
              event.target.reset();
            } catch (error) {
              showStatus(error);
            }
          };
          try {
            var result = await altsis.from("requests").select();
            (result.records || []).forEach(add);
          } catch (error) {
            showStatus({ message: "목록을 불러오지 못했습니다. " + (error.message || "요청에 실패했습니다.") });
          }
          altsis.from("requests").on("insert", add);
        });
      </script>
    `),
  },
  booking: {
    title: "자리 예약",
    description: "같은 자리를 여러 사람이 동시에 보면, 예약된 칸이 바로 막힙니다.",
    policyTemplate: "shared",
    collections: [
      {
        name: "bookings",
        label: "예약",
        fields: [
          { key: "seat", label: "자리", type: "string", required: true },
          { key: "who", label: "예약자", type: "string", required: true },
        ],
      },
    ],
    html: boot(`
      <h1>자리 예약</h1>
      <p class="lead">예약은 이 앱의 bookings 기록에 남습니다. 새 데이터베이스를 열지 않습니다.</p>
      <section>
        <div class="row" id="seats"></div>
      </section>
      <section>
        <h2>예약</h2>
        <ul id="list"></ul>
      </section>
      <script>
        boot(async function () {
          var seats = ["A1", "A2", "A3", "B1", "B2", "B3"];
          var taken = {};
          var seen = {};
          var list = document.getElementById("list");
          var box = document.getElementById("seats");
          function bindSeats() {
            box.innerHTML = "";
            seats.forEach(function (seat) {
              var button = document.createElement("button");
              button.type = "button";
              button.className = "seat" + (taken[seat] ? " taken" : "");
              button.disabled = !!taken[seat];
              button.textContent = taken[seat] ? seat + " " + taken[seat] : seat;
              button.onclick = async function () {
                showStatus(null);
                try {
                  var me = await altsis.auth.getUser();
                  var created = await altsis.from("bookings").insert({ seat: seat, who: me.userName || "나" });
                  add(created && created.record);
                } catch (error) {
                  showStatus(error);
                }
              };
              box.appendChild(button);
            });
          }
          function add(row) {
            if (!row || !row.data || seen[row._id]) return;
            seen[row._id] = true;
            taken[row.data.seat] = row.data.who || "예약됨";
            var item = document.createElement("li");
            item.textContent = row.data.seat + " · " + (row.data.who || "");
            list.prepend(item);
            bindSeats();
          }
          bindSeats();
          try {
            var result = await altsis.from("bookings").select();
            (result.records || []).forEach(add);
          } catch (error) {
            showStatus({ message: "목록을 불러오지 못했습니다. " + (error.message || "요청에 실패했습니다.") });
          }
          altsis.from("bookings").on("insert", add);
        });
      </script>
    `),
  },
  chat: {
    title: "보드 채팅",
    description: "같은 앱을 연 멤버끼리 짧은 글을 바로 주고받습니다.",
    policyTemplate: "shared",
    collections: [
      {
        name: "messages",
        label: "메시지",
        fields: [
          { key: "text", label: "내용", type: "string", required: true },
          { key: "who", label: "작성자", type: "string", required: false },
        ],
      },
    ],
    html: boot(`
      <h1>보드 채팅</h1>
      <p class="lead">글은 이 앱의 messages 기록에 남고, 같은 앱을 연 사람에게 바로 보입니다.</p>
      <section><ul id="log"></ul></section>
      <form id="form">
        <label>메시지<input id="text" required /></label>
        <button type="submit">보내기</button>
      </form>
      <script>
        boot(async function () {
          var log = document.getElementById("log");
          var seen = {};
          function add(row) {
            if (!row || !row.data || seen[row._id]) return;
            seen[row._id] = true;
            var item = document.createElement("li");
            item.textContent = (row.data.who ? row.data.who + ": " : "") + (row.data.text || "");
            log.appendChild(item);
          }
          document.getElementById("form").onsubmit = async function (event) {
            event.preventDefault();
            showStatus(null);
            try {
              var input = document.getElementById("text");
              var me = await altsis.auth.getUser();
              var created = await altsis.from("messages").insert({ text: input.value, who: me.userName || "" });
              add(created && created.record);
              input.value = "";
            } catch (error) {
              showStatus(error);
            }
          };
          try {
            var result = await altsis.from("messages").select({ sort: "createdAt", descending: false });
            (result.records || []).forEach(add);
          } catch (error) {
            showStatus({ message: "목록을 불러오지 못했습니다. " + (error.message || "요청에 실패했습니다.") });
          }
          altsis.from("messages").on("insert", add);
        });
      </script>
    `),
  },
};

export function getAppTemplate(id) {
  return APP_TEMPLATES[id] || null;
}
