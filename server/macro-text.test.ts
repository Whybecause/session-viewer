import type { DeviceParameter } from "ableton-js/ns/device-parameter";
import { describe, expect, test, vi } from "vitest";
import { TEXT_INTERVAL_MS, followText } from "./macro-text.ts";
import { FakeObject, deferred } from "./testing/fake-live.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const settle = () => wait(0);
const pause = () => wait(TEXT_INTERVAL_MS + 20);

function follow(textOf: (value: number) => string | Promise<string>, isLive = () => true) {
  const param = new FakeObject({ textOf });
  const asked = vi.spyOn(param, "sendCommand");
  const texts: (string | undefined)[] = [];
  const onValue = followText(isLive, param as unknown as DeviceParameter, "macro", (text) => texts.push(text));
  return { onValue, texts, values: () => asked.mock.calls.map(([, args]) => args[0]) };
}

describe("followText", () => {
  test("gives Live's text for the exact value, not the rounded one", async () => {
    const f = follow((v) => (v === 95.25 ? "+12 st" : "other"));
    f.onValue(95.25);
    await settle();
    expect(f.texts).toEqual(["+12 st"]);
  });

  test("a macro shown as a bare number is asked about once, then left alone", async () => {
    const f = follow((v) => String(Math.round(v)));
    f.onValue(10);
    await settle();
    f.onValue(20);
    f.onValue(30);
    await settle();
    expect(f.values()).toEqual([127]);
    expect(f.texts).toEqual([]);
  });

  test("a sweep only asks for its last value, after a pause", async () => {
    const slow = deferred<string>();
    const f = follow((v) => (v === 1 ? slow.promise : `${v} ms`));
    f.onValue(1);
    await settle();
    [2, 3, 4].forEach(f.onValue);
    slow.resolve("1 ms");
    await settle();
    f.onValue(5);
    expect(f.values()).toEqual([127, 1]);
    await pause();
    expect(f.values()).toEqual([127, 1, 5]);
    expect(f.texts).toEqual(["1 ms", "5 ms"]);
  });

  test("a failed read falls back to the number, and the next value is asked again", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const f = follow((v) => (v === 1 ? Promise.reject(new Error("timed out")) : `${v} ms`));
    f.onValue(1);
    await settle();
    expect(f.texts).toEqual([undefined]);
    f.onValue(2);
    await settle();
    expect(f.texts).toEqual([undefined, "2 ms"]);
  });

  test("says nothing once the set was read again", async () => {
    let isLive = true;
    const slow = deferred<string>();
    const f = follow((v) => (v === 127 ? "1/32" : slow.promise), () => isLive);
    f.onValue(1);
    await settle();
    isLive = false;
    slow.resolve("1/4");
    await settle();
    expect(f.texts).toEqual([]);
  });
});
