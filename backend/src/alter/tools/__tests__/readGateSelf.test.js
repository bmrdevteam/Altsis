import { gateSelf } from "../lib/readGate.js";

const student = (academy, mode = "chat") => ({
  user: { _id: "s1", auth: "member" },
  registration: { role: "student" },
  academy,
  mode,
});

describe("gateSelf", () => {
  it("lets a student read their own data only in a student-mode chat", async () => {
    expect((await gateSelf(student({ alterStudentModeEnabled: true }))).ok).toBe(true);
    expect((await gateSelf(student({ alterStudentModeEnabled: false }))).ok).toBe(false);
    expect((await gateSelf(student({}))).ok).toBe(false);
    expect((await gateSelf(student({ alterStudentModeEnabled: true }, "schedule"))).ok).toBe(false);
    expect((await gateSelf(student({ alterStudentModeEnabled: true }, "event"))).ok).toBe(false);
  });
});
