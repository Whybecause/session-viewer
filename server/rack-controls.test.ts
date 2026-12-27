import { describe, expect, test, vi } from "vitest";
import { type Musician, panelKey } from "./protocol.ts";
import { ControlsState, chosenTracks, rackTargets } from "./rack-controls.ts";

const view = { first: "ALEX 1", last: "ALEX 4" };
const alex: Musician = {
  name: "ALEX",
  view,
  cue: null,
  controls: [
    { track: "ALEX 1", rack: "ALEX 1", mode: "chain" },
    { track: "ALEX 4", rack: "DRUMS", mode: "rack" },
  ],
};

describe("rackTargets", () => {
  test("one target per control, plus the chain labels, merged when they name the same rack", () => {
    const targets = rackTargets({ musicians: [alex], chainLabels: { "ALEX 1": "ALEX 1", "ALEX 2": "ALEX 2" }, macroFlags: {} });
    expect(targets).toEqual([
      { track: "ALEX 1", rack: "ALEX 1", label: true, mode: "chain", musicians: ["ALEX"], flags: [] },
      { track: "ALEX 4", rack: "DRUMS", label: false, mode: "rack", musicians: ["ALEX"], flags: [] },
      { track: "ALEX 2", rack: "ALEX 2", label: true, mode: null, musicians: [], flags: [] },
    ]);
  });

  test("a label on another rack of a controlled track is a target of its own", () => {
    const targets = rackTargets({ musicians: [alex], chainLabels: { "ALEX 1": "ARP" }, macroFlags: {} });
    expect(targets.filter((t) => t.track === "ALEX 1").map((t) => [t.rack, t.label, t.mode])).toEqual([
      ["ALEX 1", false, "chain"],
      ["ARP", true, null],
    ]);
  });

  test("a second musician on the same rack shares its panel; another rack of that track has its own", () => {
    const ben: Musician = { name: "BEN", view, cue: null, controls: [{ track: "ALEX 1", rack: "ALEX 1", mode: "rack" }] };
    const max: Musician = { name: "CAM", view, cue: null, controls: [{ track: "ALEX 1", rack: "ARP", mode: "rack" }] };
    const [first, ...others] = rackTargets({ musicians: [alex, ben, max], chainLabels: {}, macroFlags: {} });
    expect(first).toEqual({ track: "ALEX 1", rack: "ALEX 1", label: false, mode: "chain", musicians: ["ALEX", "BEN"], flags: [] });
    expect(others.find((t) => t.rack === "ARP")).toEqual({
      track: "ALEX 1",
      rack: "ARP",
      label: false,
      mode: "rack",
      musicians: ["CAM"],
      flags: [],
    });
  });

  test("macro flags on one rack share a target; on a rack already followed they join it", () => {
    const macroFlags = {
      "synth 1": { track: "FX", rack: "SFX", macro: 1 },
      "synth 2": { track: "FX", rack: "SFX", macro: 2 },
      "ALEX 1 bis": { track: "ALEX 1", rack: "ALEX 1", macro: 3 },
    };
    const targets = rackTargets({ musicians: [alex], chainLabels: {}, macroFlags });
    expect(targets.find((t) => t.track === "FX")).toEqual({
      track: "FX",
      rack: "SFX",
      label: false,
      mode: null,
      musicians: [],
      flags: [
        { track: "synth 1", macro: 1 },
        { track: "synth 2", macro: 2 },
      ],
    });
    expect(targets.find((t) => t.track === "ALEX 1")?.flags).toEqual([{ track: "ALEX 1 bis", macro: 3 }]);
    expect(targets.filter((t) => t.track === "ALEX 1")).toHaveLength(1);
  });
});

describe("chosenTracks", () => {
  const arp = { track: "ALEX 1", rack: "ARP", mode: "rack" as const };
  const withArp: Musician = { ...alex, controls: [...(alex.controls ?? []), arp] };
  const ben: Musician = {
    name: "BEN",
    view,
    cue: null,
    controls: [arp, { track: "ALEX 1", rack: "ALEX 1", mode: "chain" }, { track: "BEN 4", rack: "BEN 4", mode: "rack" }],
  };
  const band = [ben, withArp];

  test("gives the first rack of the chosen track, whatever else the clip does", () => {
    const name = '[ALEX_1_SEL] %ALEX% = "ALEX 1"; %ALEX_CLIPS% = "ALEX 4"; REC_SELECT ALEX TRACK "ALEX 4"';
    expect(chosenTracks(name, band)).toEqual([{ musician: "ALEX", track: "ALEX 1", rack: "ALEX 1" }]);
  });

  test("follows each musician's own order on a track they share", () => {
    expect(chosenTracks('%BEN% = "ALEX 1"', band)).toEqual([{ musician: "BEN", track: "ALEX 1", rack: "ARP" }]);
  });

  test("one clip can choose for several musicians, over several lines", () => {
    expect(chosenTracks('[INIT]\n%alex% = "ALEX 4";\n%BEN% = "BEN 4";', band)).toEqual([
      { musician: "ALEX", track: "ALEX 4", rack: "DRUMS" },
      { musician: "BEN", track: "BEN 4", rack: "BEN 4" },
    ]);
  });

  test("a track the musician does not control is still their choice, without a rack to show", () => {
    expect(chosenTracks('%ALEX% = "ALEX 2"', band)).toEqual([{ musician: "ALEX", track: "ALEX 2", rack: null }]);
    expect(chosenTracks('%ALEX% = "BEN 4"', band)).toEqual([{ musician: "ALEX", track: "BEN 4", rack: null }]);
  });

  test("ignores a clip that only uses the variable, and plain names", () => {
    expect(chosenTracks("[ALEX_ARP] TRACK_ARP %ALEX%", band)).toEqual([]);
    expect(chosenTracks("Riff", band)).toEqual([]);
  });
});

describe("ControlsState", () => {
  test("a musician starts on their first control, then follows touches", () => {
    const onChange = vi.fn();
    const state = new ControlsState(onChange);
    expect(state.message([alex]).focus).toEqual({ ALEX: { track: "ALEX 1", rack: "ALEX 1", macro: null, touch: 0 } });

    state.touch(["ALEX"], "ALEX 4", "DRUMS", 3);
    expect(state.message([alex]).focus.ALEX).toEqual({ track: "ALEX 4", rack: "DRUMS", macro: 3, touch: 1 });
    expect(onChange).toHaveBeenCalled();
  });

  test("two racks of one track keep their own panel, and a touch says which one to show", () => {
    const state = new ControlsState(() => undefined);
    const arp = { track: "ALEX 1", rack: "ARP", mode: "rack" as const };
    const both = { ...alex, controls: [...(alex.controls ?? []), arp] };
    const sound = { track: "ALEX 1", rack: "ALEX 1", macros: [{ name: "Cutoff", value: 1 }] };
    const rate = { track: "ALEX 1", rack: "ARP", macros: [{ name: "Rate", value: 88 }] };
    state.setPanel(sound);
    state.setPanel(rate);
    state.touch(["ALEX"], "ALEX 1", "ARP", 1);

    const { panels, focus } = state.message([both]);
    expect(panels).toEqual({ [panelKey(sound)]: sound, [panelKey(rate)]: rate });
    expect(focus.ALEX).toEqual({ track: "ALEX 1", rack: "ARP", macro: 1, touch: 1 });
    expect(state.message([alex]).focus.ALEX.rack).toBe("ALEX 1");
  });

  test("a choice moves the panel and stays known while a knob shows another track", () => {
    const state = new ControlsState(() => undefined);
    expect(state.message([alex]).focus.ALEX.chosen).toBeUndefined();
    state.choose({ musician: "ALEX", track: "ALEX 4", rack: "DRUMS" });
    expect(state.message([alex]).focus.ALEX).toEqual({ track: "ALEX 4", rack: "DRUMS", macro: null, touch: 1, chosen: "ALEX 4" });

    state.touch(["ALEX"], "ALEX 1", "ALEX 1", 2);
    expect(state.message([alex]).focus.ALEX).toMatchObject({ track: "ALEX 1", macro: 2, chosen: "ALEX 4" });
  });

  test("choosing a track without a rack leaves the panel where it is, and the previous choice does not linger", () => {
    const onChange = vi.fn();
    const state = new ControlsState(onChange);
    state.choose({ musician: "ALEX", track: "ALEX 4", rack: "DRUMS" });
    onChange.mockClear();
    state.choose({ musician: "ALEX", track: "ALEX 2", rack: null });
    expect(onChange).toHaveBeenCalledOnce();
    expect(state.message([alex]).focus.ALEX).toMatchObject({ track: "ALEX 4", chosen: "ALEX 2" });
  });

  test("a new load of the set keeps the choice, losing Live forgets it", () => {
    const state = new ControlsState(() => undefined);
    state.choose({ musician: "ALEX", track: "ALEX 4", rack: "DRUMS" });
    state.reset();
    expect(state.message([alex]).focus.ALEX.chosen).toBe("ALEX 4");
    state.forgetChosen();
    expect(state.message([alex]).focus.ALEX).toEqual({ track: "ALEX 4", rack: "DRUMS", macro: null, touch: 1 });
  });

  test("a focus on a track the musician no longer controls falls back to their first control", () => {
    const state = new ControlsState(() => undefined);
    state.touch(["ALEX"], "ALEX 4", "DRUMS", 1);
    const withoutDrums = { ...alex, controls: alex.controls?.slice(0, 1) };
    expect(state.message([withoutDrums]).focus.ALEX.track).toBe("ALEX 1");
  });

  test("musicians without controls get no focus, and reset clears the panels", () => {
    const state = new ControlsState(() => undefined);
    state.setPanel({ track: "ALEX 4", rack: "DRUMS", macros: [] });
    const ben: Musician = { name: "BEN", view, cue: null };
    expect(state.message([ben])).toEqual({
      type: "controls",
      full: true,
      panels: { [panelKey({ track: "ALEX 4", rack: "DRUMS" })]: { track: "ALEX 4", rack: "DRUMS", macros: [] } },
      focus: {},
    });
    state.reset();
    expect(state.message([ben]).panels).toEqual({});
  });

  test("after a first full message, only the panels set since then are taken", () => {
    const state = new ControlsState(() => undefined);
    const drums = { track: "ALEX 4", rack: "DRUMS", macros: [] };
    const keys = { track: "ALEX 1", rack: "ALEX 1", macros: [] };
    state.setPanel(drums);
    state.setPanel(keys);
    expect(state.takeChanges([alex])).toMatchObject({ full: true, panels: { [panelKey(drums)]: drums, [panelKey(keys)]: keys } });

    const moved = { ...drums, macros: [{ name: "LC", value: 64 }] };
    state.setPanel(moved);
    expect(state.takeChanges([alex])).toMatchObject({ full: false, panels: { [panelKey(drums)]: moved } });
    expect(state.takeChanges([alex]).panels).toEqual({});

    state.reset();
    expect(state.takeChanges([alex])).toMatchObject({ full: true, panels: {} });
  });
});
