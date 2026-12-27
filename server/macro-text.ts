import { setTimeout } from "node:timers/promises";
import type { DeviceParameter } from "ableton-js/ns/device-parameter";
import { warnRead } from "./live-read.ts";
import { MACRO_MAX } from "./protocol.ts";

// Live answers on its main thread, which also runs the show.
export const TEXT_INTERVAL_MS = 100;

// ableton-js has no typed method for it; Live takes the value by position.
const textFor = (param: DeviceParameter, value: number): Promise<string> => param.sendCommand("str_for_value", [value]);

/**
 * Follows what Live writes under a macro ("1/8", "55.4 Hz") when it stands for one parameter. A macro shown as a bare
 * number is asked about once, and each macro has one request at a time, then a pause: automation moves them dozens of
 * times a second.
 * ponytail: a macro mapped while the viewer runs gets its text at the next read of the set.
 */
export function followText(
  isLive: () => boolean,
  param: DeviceParameter,
  label: string,
  onText: (text: string | undefined) => void,
): (value: number) => void {
  let hasText: boolean | undefined;
  let wanted: number | null = null;
  let isAsking = false;

  const ask = async () => {
    isAsking = true;
    try {
      hasText ??= (await textFor(param, MACRO_MAX)) !== String(MACRO_MAX);
      while (hasText && wanted !== null && isLive()) {
        const value = wanted;
        wanted = null;
        const text = await textFor(param, value);
        if (isLive()) onText(text);
        await setTimeout(TEXT_INTERVAL_MS);
      }
    } catch (err) {
      // The last text belongs to another value: the bare number is right, if less telling.
      onText(undefined);
      warnRead(label)(err);
    } finally {
      isAsking = false;
    }
  };

  return (value) => {
    wanted = value;
    if (!isAsking && hasText !== false) void ask();
  };
}
