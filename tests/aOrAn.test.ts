import { describe, expect, it } from "vitest";
import { aOrAn } from "../src/format.js";

describe("aOrAn", () => {
  it("reads acronyms by their letter sound", () => {
    expect(aOrAn("SBI")).toBe("an");
    expect(aOrAn("HDFC Bank")).toBe("an");
    expect(aOrAn("ICICI Bank")).toBe("an");
    expect(aOrAn("PNB")).toBe("a");
    expect(aOrAn("UCO Bank")).toBe("a");
  });
  it("reads words by their first vowel", () => {
    expect(aOrAn("Axis Bank")).toBe("an");
    expect(aOrAn("Kotak Bank")).toBe("a");
  });
});
