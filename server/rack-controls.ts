import {
  type ControlFocus,
  type ControlMode,
  type ControlPanel,
  type ControlsMessage,
  type Musician,
  type Settings,
  panelKey,
  sameRack,
} from "./protocol.ts";

/** A rack to follow: for the chain label under its track, for a musician's panel, or both. */
export interface RackTarget {
  track: string;
  rack: string;
  label: boolean;
  mode: ControlMode | null;
  /** Whose focus a touch on this rack moves. */
  musicians: string[];
  /** Tracks whose header lights up while one of this rack's macros is at 127. */
  flags: MacroFlagTarget[];
}

export interface MacroFlagTarget {
  track: string;
  macro: number;
}

/** One panel per rack: the first musician to claim a rack sets its mode. */
export function rackTargets({
  musicians,
  chainLabels,
  macroFlags,
}: Pick<Settings, "musicians" | "chainLabels" | "macroFlags">): RackTarget[] {
  const controlled = musicians.reduce<RackTarget[]>(
    (targets, musician) =>
      (musician.controls ?? []).reduce((acc, { track, rack, mode }) => {
        const owner = acc.find((t) => sameRack(t, { track, rack }));
        if (!owner) return [...acc, { track, rack, label: false, mode, musicians: [musician.name], flags: [] }];
        return acc.map((t) => (t === owner ? { ...t, musicians: [...t.musicians, musician.name] } : t));
      }, targets),
    [],
  );
  const labelled = Object.entries(chainLabels).reduce((acc, [track, rack]) => {
    const shared = acc.find((t) => sameRack(t, { track, rack }));
    if (!shared) return [...acc, { track, rack, label: true, mode: null, musicians: [], flags: [] }];
    return acc.map((t) => (t === shared ? { ...t, label: true } : t));
  }, controlled);
  return Object.entries(macroFlags).reduce((acc, [flagged, { track, rack, macro }]) => {
    const flag = { track: flagged, macro };
    const shared = acc.find((t) => sameRack(t, { track, rack }));
    if (!shared) return [...acc, { track, rack, label: false, mode: null, musicians: [], flags: [flag] }];
    return acc.map((t) => (t === shared ? { ...t, flags: [...t.flags, flag] } : t));
  }, labelled);
}

// A ClyphX variable named like a musician holds the track they chose: an X-Clip sets it with %ALEX% = "ALEX 2".
const CHOSEN_TRACK = /%(\w+)%\s*=\s*"([^"]+)"/g;

export interface ChosenTrack {
  musician: string;
  track: string;
  /** The first rack of that track in the musician's own list, null when it has none there. */
  rack: string | null;
}

/** The track the clip's name chooses, for each musician it names. */
export const chosenTracks = (clipName: string, musicians: readonly Musician[]): ChosenTrack[] =>
  [...clipName.matchAll(CHOSEN_TRACK)].flatMap(([, variable, track]) =>
    musicians
      .filter(({ name }) => name.toLowerCase() === variable.toLowerCase())
      .map(({ name, controls }) => ({
        musician: name,
        track,
        rack: controls?.find((c) => c.track === track)?.rack ?? null,
      })),
  );

export interface ControlsSink {
  /** A new load of the set: panels of racks no longer followed must go. */
  reset(): void;
  setPanel(panel: ControlPanel): void;
  touch(musicians: readonly string[], track: string, rack: string, macro: number | null): void;
}

/** Panels and focus; the focus outlives a reload of the set, so a phone keeps its track while the set is re-read. */
export class ControlsState implements ControlsSink {
  private panels: Record<string, ControlPanel> = {};
  private focus: Record<string, ControlFocus> = {};
  private chosen: ReadonlyMap<string, string> = new Map();
  private touches = 0;
  // A knob or an automation moves one panel at a time: phones get that panel, not every musician's.
  private changed = new Set<string>();
  private isReplaced = true;

  constructor(private readonly onChange: () => void) {}

  reset(): void {
    this.panels = {};
    this.isReplaced = true;
    this.onChange();
  }

  /** The settings changed: the focus a phone shows may now start elsewhere. */
  refresh(): void {
    this.onChange();
  }

  setPanel(panel: ControlPanel): void {
    const key = panelKey(panel);
    this.panels = { ...this.panels, [key]: panel };
    this.changed.add(key);
    this.onChange();
  }

  touch(musicians: readonly string[], track: string, rack: string, macro: number | null): void {
    if (musicians.length === 0) return;
    this.touches += 1;
    const focus: ControlFocus = { track, rack, macro, touch: this.touches };
    this.focus = { ...this.focus, ...Object.fromEntries(musicians.map((name) => [name, focus])) };
    this.onChange();
  }

  choose({ musician, track, rack }: ChosenTrack): void {
    this.chosen = new Map([...this.chosen, [musician, track]]);
    if (rack === null) this.onChange();
    else this.touch([musician], track, rack, null);
  }

  /** For a lost connection: choices made meanwhile are not seen, and a wrong track is worse than none. */
  forgetChosen(): void {
    this.chosen = new Map();
    this.onChange();
  }

  /** Everything, for a phone that just connected. */
  message(musicians: readonly Musician[]): ControlsMessage {
    return { type: "controls", full: true, panels: this.panels, focus: this.focusOf(musicians) };
  }

  /** What changed since the last call, for the phones already in sync. */
  takeChanges(musicians: readonly Musician[]): ControlsMessage {
    const full = this.isReplaced;
    const panels = full ? this.panels : Object.fromEntries([...this.changed].flatMap((key) => (this.panels[key] ? [[key, this.panels[key]]] : [])));
    this.changed = new Set();
    this.isReplaced = false;
    return { type: "controls", full, panels, focus: this.focusOf(musicians) };
  }

  /** A musician nobody has touched yet starts on their first control. */
  private focusOf(musicians: readonly Musician[]): Record<string, ControlFocus> {
    return Object.fromEntries(
      musicians.flatMap((m) => {
        const [first] = m.controls ?? [];
        if (!first) return [];
        const kept = this.focus[m.name];
        const isKept = kept && m.controls?.some((c) => sameRack(c, kept));
        const shown = isKept ? kept : { track: first.track, rack: first.rack, macro: null, touch: 0 };
        return [[m.name, { ...shown, chosen: this.chosen.get(m.name) }]];
      }),
    );
  }
}
