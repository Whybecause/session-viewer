<script lang="ts">
  import { t } from "./lib/i18n.ts";
  import { chainLabel } from "./lib/chain-label.ts";
  import { SMALL_DARK_TEXT_FROM, contrastText } from "./lib/color.ts";
  import type { MyControls } from "./lib/controls.ts";
  import { macroColor } from "./lib/macro-color.ts";
  import { MACRO_MAX } from "../../server/protocol.ts";

  let { controls, landscape }: { controls: MyControls; landscape: boolean } = $props();

  const MACRO_COUNT = 8;
  const FLASH_MS = 1500;

  const panel = $derived(controls.panel);
  // Always 8 cells, so the band keeps its height whatever the rack holds.
  const cells = $derived(Array.from({ length: MACRO_COUNT }, (_, i) => panel?.macros[i] ?? null));
  const subtitle = $derived.by(() => {
    if (!panel) return t("musician.panelNotFound");
    if (panel.chain === undefined) return panel.rack;
    return panel.chain ? chainLabel(panel.chain) : t("musician.panelNoChain");
  });

  /** The musician's own track, while the panel shows another one whose knob was turned. */
  const chosenElsewhere = $derived(controls.focus.chosen === controls.focus.track ? undefined : controls.focus.chosen);
  const chosenLabel = $derived(chosenElsewhere && t("musician.panelChosen", { track: chosenElsewhere }));
  const label = $derived([t("musician.panelMacros", { track: controls.focus.track }), chosenLabel].filter(Boolean).join(", "));

  // Primitives: every macro value update brings a new focus object, and only a new touch should flash again.
  const touch = $derived(controls.focus.touch);
  const touched = $derived(controls.focus.macro);
  let flashed = $state<number | null>(null);
  $effect(() => {
    const macro = touched;
    flashed = null;
    if (macro === null || touch === 0) return;
    flashed = macro;
    const timer = setTimeout(() => (flashed = null), FLASH_MS);
    return () => clearTimeout(timer);
  });
</script>

<section class="controls" class:landscape aria-label={label}>
  <header>
    <strong class:aside={chosenElsewhere}>{controls.focus.track}</strong>
    <span class="sub">{subtitle}</span>
    {#if chosenElsewhere}
      <span class="chosen" title={chosenLabel}>{chosenElsewhere}</span>
    {/if}
  </header>
  <ol class="macros">
    {#each cells as macro, i (i)}
      {@const color = macro && macroColor(macro.name)}
      <li
        class="macro"
        class:colored={color}
        class:flash={flashed === i + 1}
        class:empty={!macro}
        class:overridden={macro?.overridden}
        style:--fill={color}
        style:--ink={color && contrastText(color, SMALL_DARK_TEXT_FROM)}
      >
        {#if macro}
          <span class="name" title={macro.overridden ? t("musician.macroOverridden", { name: macro.name }) : macro.name}>{macro.name}</span>
          <span class="meter" aria-hidden="true"><span class="level" style:width="{(macro.value / MACRO_MAX) * 100}%"></span></span>
          <span class="value">{macro.text ?? macro.value}</span>
        {/if}
      </li>
    {/each}
  </ol>
</section>

<style>
  .controls {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 6px;
    padding: 6px;
    box-sizing: border-box;
    border-radius: var(--radius-cell);
    background: var(--surface);
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    font-size: 13px;
    white-space: nowrap;
  }
  .sub {
    overflow: hidden;
    color: var(--muted);
    font-weight: 600;
    text-overflow: ellipsis;
  }
  .aside {
    color: var(--muted);
  }
  .chosen {
    flex: none;
    margin-left: auto;
    color: var(--accent);
    font-weight: 700;
  }
  /* Drawn like the lit button of a controller, so it reads as "this one is on" without a word. */
  .chosen::before {
    content: "";
    display: inline-block;
    width: 12px;
    height: 7px;
    margin-right: 6px;
    border-radius: 2px;
    background: currentColor;
    vertical-align: 1px;
  }
  .macros {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .landscape .macros {
    grid-template-columns: repeat(8, minmax(0, 1fr));
  }
  .macro {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 36px;
    padding: 3px 6px 0;
    box-sizing: border-box;
    line-height: 14px;
    overflow: hidden;
    border-radius: 4px;
    background: var(--surface-2);
    transition: background-color 0.4s ease-out;
  }
  .macro.empty {
    background: var(--empty);
  }
  .macro.flash {
    background: var(--accent);
    color: var(--on-accent);
    transition: none;
  }
  /* After the flash, so a coloured macro keeps its colour and flashes with an outline instead. */
  .macro.colored {
    background: var(--fill);
    color: var(--ink);
  }
  .colored.flash {
    outline: 2px solid var(--text);
    outline-offset: 1px;
  }
  /* Live's own cue for an overridden automation is orange: same colour, so it reads the same. */
  .overridden {
    box-shadow: inset 0 0 0 1px var(--setting);
  }
  /* The dark line keeps the orange apart from a colour close to it. */
  .colored.overridden {
    box-shadow:
      inset 0 0 0 2px var(--setting),
      inset 0 0 0 3px var(--surface);
  }
  .name {
    overflow: hidden;
    font-size: 12px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .value {
    font-family: var(--font-mono);
    font-size: 11px;
    text-align: right;
    white-space: nowrap;
    opacity: 0.8;
  }
  .meter {
    position: absolute;
    inset: auto 0 0;
    height: 6px;
    padding: 1px 0;
    box-sizing: border-box;
    background: var(--line);
  }
  .level {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .colored .value {
    opacity: 1;
  }
  /* White in a dark groove, not the text colour: it reads the same on every fill, pale or dark. */
  .colored .meter,
  .flash .meter {
    background: color-mix(in srgb, var(--bg) 80%, transparent);
  }
  .colored .level,
  .flash .level {
    background: #fff;
  }
  @media (prefers-reduced-motion: reduce) {
    .macro {
      transition: none;
    }
  }
</style>
