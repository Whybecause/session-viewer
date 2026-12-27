import { describe, expect, test } from "vitest";
import { SMALL_DARK_TEXT_FROM, contrastText } from "./color.ts";
import { MACRO_COLORS, macroColor } from "./macro-color.ts";

const sameColor = (...names: string[]) => {
  const colors = new Set(names.map(macroColor));
  expect(colors.size).toBe(1);
  expect(colors).not.toContain(null);
};

describe("macroColor", () => {
  test("names of one family share a colour, whatever their case or spelling", () => {
    sameColor("Delay", "DELAYSS", "delay 1/8", "Echo", "del feed");
    sameColor("Reverb", "REV", "REV -> Freeze", "Space", "Verb Size");
    sameColor("LC", "hc", "Low Cut", "Hi-Cut", "LOWCUT");
    sameColor("Attack", "atk", "Sustain", "Release", "Env Decay");
    sameColor("Drive", "Disto", "CRUSH", "Redux");
  });

  test("a name with two known words takes the one that says the most", () => {
    expect(macroColor("Filter reso")).toBe(macroColor("Reso"));
    expect(macroColor("Filter delay")).toBe(macroColor("Delay"));
    expect(macroColor("Delay wash")).toBe(macroColor("Delay"));
    expect(macroColor("Echo rate")).toBe(macroColor("Echo"));
    expect(macroColor("LFO rate")).toBe(macroColor("LFO"));
    expect(macroColor("Reverb mix")).toBe(macroColor("Reverb"));
  });

  test("a short word only counts as a whole word", () => {
    expect(macroColor("Release")).not.toBe(macroColor("Res"));
    expect(macroColor("Distance")).not.toBe(macroColor("Dist"));
    expect(macroColor("Reverse")).toBeNull();
  });

  test.each(["", " ", "Macro 5", "7", "constructor"])("no colour for %j", (name) => {
    expect(macroColor(name)).toBeNull();
  });

  test("small text keeps a contrast of 3 on every colour", () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((at) => {
        const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (light + 0.05) / (dark + 0.05);
    };
    const inks: Record<string, string> = { "#111": "#111111", "#fff": "#ffffff" };
    const unreadable = MACRO_COLORS.filter(([, color]) => contrast(color, inks[contrastText(color, SMALL_DARK_TEXT_FROM)]) < 3);
    expect(unreadable).toEqual([]);
  });
});
