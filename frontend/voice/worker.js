/**
 * 말을 글로 바꾸는 일꾼(웹 워커). 소리도 글도 이 기기 밖으로 나가지 않는다. 쓰는 곳은 src/components/voice/voiceEngine.ts.
 * 판단(말 끝, 다시 듣기, 문장 부호)은 모두 TinyASR의 것이고, 여기서는 파일을 받아 두고 소리와 글을 나른다.
 *
 * 받는 말: load { files, lite } · start { turn } · audio { pcm } · stop { turn } · drop { turn }
 * 보내는 말: progress { done, total } · ready · events { turn, events } · stopped { turn } · error { code }
 */
/* eslint-env worker */
/* eslint-disable no-restricted-globals */
const CACHE = "altsis-voice";
const LANGUAGE = "ko";
/** 한 번에 한 길만 본다. 넓게 보면 조금 더 맞지만 휴대폰에서 말을 못 따라간다. */
const BEAM = 1;
const SAY = 512;

let engine = null;
let models = 0;
let session = 0;
let turn = 0;
let lite = 0;

const memory = () => new Uint8Array(engine.memory.buffer);
const read = (at) => {
  if (!at) return "";
  const bytes = memory();
  return new TextDecoder().decode(bytes.slice(at, bytes.indexOf(0, at)));
};
/** 글자들을 엔진의 메모리에 잠깐 두고 쓴다 */
const lend = (bytes, use) => {
  const at = engine.tinyasr_alloc(bytes.length);
  try {
    memory().set(bytes, at);
    return use(at, bytes.length);
  } finally {
    engine.tinyasr_dealloc(at, bytes.length);
  }
};
/** 안 되면 0을 주고 까닭을 적는 함수를 부른다 */
const must = (call) =>
  lend(new Uint8Array(SAY), (at, size) => {
    const made = call(at, size);
    if (!made) throw new Error(read(at) || "VOICE_ENGINE");
    return made;
  });

const fail = (code) => Object.assign(new Error(code), { code });

/** 받아 둔 것이 있으면 그것을, 없으면 받아서 이 기기에 둔다 */
const take = async (shelf, { url, bytes }, tell) => {
  const kept = shelf && (await shelf.match(url));
  if (kept) {
    const body = new Uint8Array(await kept.arrayBuffer());
    if (body.length === bytes) {
      tell(bytes);
      return body;
    }
    await shelf.delete(url);
  }
  const answer = await fetch(url).catch(() => null);
  if (!answer || !answer.ok || !answer.body) throw fail("download");
  const body = new Uint8Array(bytes);
  const reader = answer.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw fail("download");
    });
    if (done) break;
    // 없는 파일을 물으면 앱의 첫 화면이 오기도 한다
    if (at + value.length > bytes) throw fail("download");
    body.set(value, at);
    at += value.length;
    tell(at);
  }
  if (at !== bytes) throw fail("download");
  // 둘 자리가 모자라도 이번에는 쓴다
  if (shelf) await shelf.put(url, new Response(body)).catch(() => {});
  return body;
};

const inflate = async (packed) => new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());

const load = async (files) => {
  const shelf = await self.caches?.open(CACHE).catch(() => null);
  const total = files.reduce((sum, { bytes }) => sum + bytes, 0);
  const got = files.map(() => 0);
  let last = -1;
  const bodies = await Promise.all(
    files.map((file, index) =>
      take(shelf, file, (done) => {
        got[index] = done;
        const sum = got.reduce((a, b) => a + b, 0);
        if (sum - last < total / 200 && sum < total) return;
        last = sum;
        postMessage({ type: "progress", done: sum, total });
      }),
    ),
  );
  const [model, vad, wasm] = bodies;
  const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
  engine = instance.exports;
  const [unpacked, ears] = await Promise.all([inflate(model), inflate(vad)]);
  models = lend(unpacked, (a, aSize) => lend(ears, (b, bSize) => must((say, size) => engine.tinyasr_load(a, aSize, b, bSize, say, size))));
  // 옛 판의 파일은 지운다
  const urls = new Set(files.map(({ url }) => new URL(url, self.location.href).href));
  const old = shelf ? (await shelf.keys()).filter(({ url }) => !urls.has(url)) : [];
  await Promise.all(old.map((request) => shelf.delete(request)));
};

const send = (found) => {
  const events = JSON.parse(found || "[]");
  if (events.length) postMessage({ type: "events", turn, events });
};
const drop = () => {
  if (session) engine.tinyasr_session_free(session);
  session = 0;
};

const jobs = {
  load: async (job) => {
    lite = job.lite ? 1 : 0;
    if (!models) await load(job.files);
    postMessage({ type: "ready" });
  },
  start: (job) => {
    drop();
    turn = job.turn;
    session = lend(new TextEncoder().encode(`${LANGUAGE}\0`), (name) => must((say, size) => engine.tinyasr_session_new(models, name, engine.tinyasr_clock(), BEAM, lite, say, size)));
  },
  audio: ({ pcm }) => {
    if (!session) return;
    send(lend(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength), (at) => read(engine.tinyasr_session_push(session, at, pcm.length))));
  },
  stop: (job) => {
    if (session) send(read(engine.tinyasr_session_finish(session)));
    drop();
    postMessage({ type: "stopped", turn: job.turn });
  },
  drop: (job) => {
    if (job.turn === turn) drop();
  },
};

/** 받는 동안 온 소리도 순서대로 듣는다 */
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue
    .then(() => jobs[data.type]?.(data))
    .catch((error) => {
      console.error(error);
      drop();
      postMessage({ type: "error", code: error.code || "failed" });
    });
};
