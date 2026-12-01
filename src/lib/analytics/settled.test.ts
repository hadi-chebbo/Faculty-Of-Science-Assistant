import { describe, expect, it } from "vitest";
import { createExamFilterTracker, createSearchTracker, type ExamFilterView, type SettledSearch } from "./settled";

function searches() {
  const sent: unknown[] = [];
  const settled = createSearchTracker((event, properties) => sent.push({ event, properties }));
  const search = (q: string, more: Partial<SettledSearch> = {}) =>
    settled({ q, chip: "all", resultCount: 4, hasYearOrTypeWords: false, ...more });
  return { sent, search };
}

describe("createSearchTracker", () => {
  it("sends how the search was used, without the words, when something was found", () => {
    const { sent, search } = searches();
    search("final 2024", { resultCount: 12, chip: "exam", hasYearOrTypeWords: true });
    expect(sent).toEqual([{ event: "search", properties: { resultCount: 12, chip: "exam", hasYearOrTypeWords: true } }]);
  });

  it("sends the words, trimmed and cut to 100 characters, when nothing was found", () => {
    const { sent, search } = searches();
    search("  compiler design ", { resultCount: 0 });
    search("z".repeat(130), { resultCount: 0 });
    expect(sent).toEqual([
      { event: "search", properties: { resultCount: 0, chip: "all", hasYearOrTypeWords: false, query: "compiler design" } },
      { event: "search", properties: { resultCount: 0, chip: "all", hasYearOrTypeWords: false, query: "z".repeat(100) } },
    ]);
  });

  it("sends each query and chip once, however often the page shows them", () => {
    const { sent, search } = searches();
    search("graphs");
    search("graphs");
    search("graphs", { chip: "exam" });
    search("trees");
    search("graphs");
    search("graphs", { chip: "exam" });
    expect(sent).toHaveLength(3);
  });

  it("treats case, accents and spacing as the same query, as the search does", () => {
    const { sent, search } = searches();
    search("Été  graphs");
    search("ete graphs");
    expect(sent).toHaveLength(1);
  });

  it("sends nothing under two characters", () => {
    const { sent, search } = searches();
    search("");
    search(" g ");
    search("😀");
    expect(sent).toEqual([]);
  });
});

function exams() {
  const sent: unknown[] = [];
  const tracker = createExamFilterTracker((event, properties) => sent.push({ event, properties }));
  return {
    sent,
    opened: (view: ExamFilterView) => tracker(view, true),
    changed: (view: ExamFilterView) => tracker(view, false),
  };
}

describe("createExamFilterTracker", () => {
  it("sends nothing when the page opens without filters", () => {
    const { sent, opened } = exams();
    opened({ page: 1 });
    expect(sent).toEqual([]);
  });

  it("sends the filters in effect on each change, leaving out the ones not set", () => {
    const { sent, opened, changed } = exams();
    opened({ page: 1 });
    changed({ semester: 3, page: 1 });
    changed({ semester: 3, course: "DEMO301", year: 2024, session: "final", lecturer: "ada-example", page: 1 });
    expect(sent).toEqual([
      { event: "exam_filters_applied", properties: { semester: 3, page: 1 } },
      {
        event: "exam_filters_applied",
        properties: { semester: 3, course: "DEMO301", academicYear: 2024, session: "final", lecturer: "ada-example", page: 1 },
      },
    ]);
  });

  it("sends the filters a link opened the page with", () => {
    const { sent, opened } = exams();
    opened({ session: "final", page: 1 });
    expect(sent).toEqual([{ event: "exam_filters_applied", properties: { session: "final", page: 1 } }]);
  });

  it("does not count another page of the results, or the same filters applied again", () => {
    const { sent, opened, changed } = exams();
    opened({ session: "final", page: 1 });
    changed({ session: "final", page: 2 });
    changed({ session: "final", page: 1 });
    expect(sent).toHaveLength(1);
  });

  it("counts clearing the filters as a change", () => {
    const { sent, opened, changed } = exams();
    opened({ session: "final", page: 1 });
    changed({ page: 1 });
    expect(sent.at(-1)).toEqual({ event: "exam_filters_applied", properties: { page: 1 } });
    expect(sent).toHaveLength(2);
  });

  it("does not count coming back from a file to the same filters", () => {
    const { sent, opened } = exams();
    opened({ session: "final", page: 1 });
    opened({ session: "final", page: 1 });
    expect(sent).toHaveLength(1);
  });

  it("does not count opening the plain page after a visit with filters, and counts the filters afresh after it", () => {
    const { sent, opened } = exams();
    opened({ session: "final", page: 1 });
    opened({ page: 1 });
    expect(sent).toHaveLength(1);
    opened({ session: "final", page: 1 });
    expect(sent).toHaveLength(2);
  });
});
