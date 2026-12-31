import { describe, expect, it } from "vitest";
import { PracticeSession } from "./practiceSession";

describe("PracticeSession", () => {
  it("starts empty, with nowhere to go back to", () => {
    const session = new PracticeSession();
    expect(session.current).toBeUndefined();
    expect(session.last).toBeUndefined();
    expect(session.canGoBack).toBe(false);
    expect(session.forward()).toBe(false);
  });

  it("shows each newly drawn question as the current one", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.add("2", { record: true });
    expect(session.current).toEqual({ number: "2", record: true });
    expect(session.last).toBe("2");
    expect(session.canGoBack).toBe(true);
  });

  it("goes back to earlier questions and remembers how each was answered", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.answer("b");
    session.add("2", { record: true }); // skipped
    session.add("3", { record: false });

    expect(session.back()).toBe(true);
    expect(session.current).toEqual({ number: "2", record: true });
    expect(session.back()).toBe(true);
    expect(session.current).toEqual({ number: "1", record: true, chosen: "b" });
    expect(session.canGoBack).toBe(false);
    expect(session.back()).toBe(false);
  });

  it("steps forward through visited questions before asking for a new one", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.add("2", { record: true });
    session.back();

    expect(session.forward()).toBe(true);
    expect(session.current?.number).toBe("2");
    expect(session.forward()).toBe(false);
    expect(session.current?.number).toBe("2");
  });

  it("lets a skipped question be answered after going back to it", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.add("2", { record: true });
    session.back();
    session.answer("c");
    session.forward();
    session.back();
    expect(session.current).toEqual({ number: "1", record: true, chosen: "c" });
  });

  it("adds a new question at the end, even after going back", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.add("2", { record: true });
    session.back();
    session.add("3", { record: true });
    expect(session.current?.number).toBe("3");
    session.back();
    expect(session.current?.number).toBe("2");
  });

  it("forgets everything on reset", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.reset();
    expect(session.current).toBeUndefined();
    expect(session.canGoBack).toBe(false);
  });

  it("keeps the first answer to a question", () => {
    const session = new PracticeSession();
    session.add("1", { record: true });
    session.answer("a");
    session.answer("d");
    expect(session.current?.chosen).toBe("a");
  });
});
