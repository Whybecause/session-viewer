import { describe, expect, test } from "vitest";
import { type ControlsMessage, panelKey } from "../../../server/protocol.ts";
import { mergeControls, myControls } from "./controls.ts";

const panel = { track: "ALEX 1", rack: "ALEX 1", chain: { number: 1, name: "1 sub" }, macros: [{ name: "Cutoff", value: 64 }] };
const arp = { track: "ALEX 1", rack: "ARP", macros: [{ name: "Rate", value: 88 }] };
const message: ControlsMessage = {
  type: "controls",
  full: true,
  panels: { [panelKey(panel)]: panel, [panelKey(arp)]: arp },
  focus: { ALEX: { track: "ALEX 1", rack: "ALEX 1", macro: 1, touch: 3 }, BEN: { track: "BEN 2", rack: "BEN 2", macro: null, touch: 0 } },
};

describe("myControls", () => {
  test("gives the musician the panel of the rack they last touched, among those of the track", () => {
    expect(myControls(message, "ALEX")).toEqual({ focus: message.focus.ALEX, panel });
    const onArp = { ...message, focus: { ALEX: { track: "ALEX 1", rack: "ARP", macro: 1, touch: 4 } } };
    expect(myControls(onArp, "ALEX")?.panel).toEqual(arp);
  });

  test("finds no panel for a track named like an Object.prototype member", () => {
    const odd = { ...message, focus: { ALEX: { track: "constructor", rack: "constructor", macro: null, touch: 0 } } };
    expect(myControls(odd, "ALEX")).toEqual({ focus: odd.focus.ALEX, panel: null });
  });

  test("keeps the focus but no panel while the focused rack is missing", () => {
    expect(myControls(message, "BEN")).toEqual({ focus: message.focus.BEN, panel: null });
  });

  test("is null without a musician, without controls, or before the first message", () => {
    expect(myControls(message, null)).toBeNull();
    expect(myControls(message, "CAM")).toBeNull();
    expect(myControls(message, "toString")).toBeNull();
    expect(myControls(null, "ALEX")).toBeNull();
  });
});

describe("mergeControls", () => {
  const changed = { ...panel, macros: [{ name: "Cutoff", value: 90 }] };

  test("a partial message replaces only the panels it carries", () => {
    const partial: ControlsMessage = { type: "controls", full: false, panels: { [panelKey(panel)]: changed }, focus: message.focus };
    expect(mergeControls(message, partial)?.panels).toEqual({ ...message.panels, [panelKey(panel)]: changed });
  });

  test("a full message replaces everything, and a partial one before any full one is dropped", () => {
    const full: ControlsMessage = { type: "controls", full: true, panels: {}, focus: {} };
    expect(mergeControls(message, full)).toBe(full);
    expect(mergeControls(null, { ...full, full: false })).toBeNull();
  });
});
