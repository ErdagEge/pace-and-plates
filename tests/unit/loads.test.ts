import { describe, expect, it } from "vitest";
import {
  describeLoad,
  loadNumber,
  loadUnitLabel,
  readLoad,
  readReps,
  toKg,
  readRepRange,
} from "@/domain/loads";

describe("typing a load", () => {
  it.each([
    ["24", 24],
    ["24.5", 24.5],
    ["24,5", 24.5],
    [" 52,50 ", 52.5],
    [".5", 0.5],
    ["24.", 24],
    ["0", 0],
  ])("reads %j as %d kg", (text, value) => {
    expect(readLoad(text, "metric")).toEqual({ ok: true, value });
  });

  it("treats an empty field as unknown, not as zero", () => {
    expect(readLoad("  ", "metric")).toEqual({ ok: true, value: null });
    expect(readReps("")).toEqual({ ok: true, value: null });
  });

  it.each(["-5", "abc", "1.2.3", "1,000.5", "2001", "24 kg", "1e3"])("refuses %j", (text) => {
    expect(readLoad(text, "metric")).toEqual({ ok: false });
  });

  it("stores pounds as kilograms and shows the same pounds again", () => {
    for (const pounds of ["2.5", "45", "50", "62.5", "135", "227.5"]) {
      const typed = readLoad(pounds, "imperial");
      expect(typed.ok && typed.value).toBeGreaterThan(0);
      if (typed.ok) expect(loadNumber(typed.value!, "imperial")).toBe(pounds);
    }
    expect(toKg(50, "imperial")).toBe(22.67962);
  });
});

describe("typing reps", () => {
  it("reads whole numbers only", () => {
    expect(readReps("11")).toEqual({ ok: true, value: 11 });
    expect(readReps("0")).toEqual({ ok: true, value: 0 });
    for (const text of ["8.5", "-1", "ten", "1001"]) expect(readReps(text)).toEqual({ ok: false });
  });
});

describe("typing a rep range", () => {
  it("takes one number, two numbers in any order, or none", () => {
    const range = (rep_min: number | null, rep_max: number | null) => ({
      ok: true,
      rep_min,
      rep_max,
    });
    expect(readRepRange("8", "12")).toEqual(range(8, 12));
    expect(readRepRange("12", "8")).toEqual(range(8, 12));
    expect(readRepRange("5", "")).toEqual(range(5, 5));
    expect(readRepRange("", " 5 ")).toEqual(range(5, 5));
    expect(readRepRange("", "")).toEqual(range(null, null));
  });

  it("refuses zero and everything that is not a whole number", () => {
    for (const text of ["0", "8.5", "-3", "eight", "1001"]) {
      expect(readRepRange(text, "12"), text).toEqual({ ok: false });
      expect(readRepRange("", text), text).toEqual({ ok: false });
    }
  });
});

describe("showing a load", () => {
  it("says what the number means", () => {
    expect(describeLoad(24, "per_hand", "metric")).toBe("24 kg per hand");
    expect(describeLoad(52.5, "total", "metric")).toBe("52.5 kg");
    expect(describeLoad(10, "bodyweight_added", "metric")).toBe("Bodyweight + 10 kg");
    expect(describeLoad(20, "assisted", "metric")).toBe("Bodyweight − 20 kg");
    expect(describeLoad(null, "bodyweight", "metric")).toBe("Bodyweight");
    expect(describeLoad(22.67962, "per_hand", "imperial")).toBe("50 lb per hand");
  });

  it("does not turn an unknown load into zero", () => {
    expect(describeLoad(null, "total", "metric")).toBeNull();
    expect(describeLoad(0, "total", "metric")).toBe("0 kg");
  });

  it("has no load field for bodyweight exercises", () => {
    expect(loadUnitLabel("bodyweight", "metric")).toBeNull();
    expect(loadUnitLabel("per_hand", "imperial")).toBe("lb per hand");
  });
});
