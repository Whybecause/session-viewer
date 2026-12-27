/**
 * Colour of a macro from the words of its name. The first match wins, so the order matters: in "Filter reso",
 * "Echo rate" or "Delay wash", the word that says the most comes from the earlier line.
 */
export const MACRO_COLORS: readonly (readonly [words: RegExp, color: string])[] = [
  [/\b(delay\w*|del|echo|dub)\b/i, "#1a2f96"],
  [/\b(rev|reverb|verb|space|wash|freeze|hall|room|shimmer|diffus\w*)\b/i, "#cc2e6e"],
  [/\b(lc|hc|eq|(lo|low|hi|high)[ -]?(cut|pass))\b/i, "#ff3636"],
  [/\b(res|reso|resonance|q)\b/i, "#87ff67"],
  [/\b(filter|cutoff|freq|frequency|wah)\b/i, "#ffa529"],
  [/\b(stutter|chop|chopper|trem|tremolo)\b/i, "#fff034"],
  [/\b(slice|slicer|style)\b/i, "#a6be00"],
  [/\b(shift|shifter|pitch|bode|tune|detune|glide|unison|harmo\w*|fm|pm)\b/i, "#19e9ff"],
  [/\b(drive|overdrive|dist|disto|distortion|crush|crusher|redux|satur\w*|fuzz|dirt|grit|heat|destroy)\b/i, "#a95131"],
  [/\b(noise|atmos|vinyl)\b/i, "#624bad"],
  [/\b(lfo|sync|chorus|phaser|flanger|vibrato|flutter|motion|mod|pan|panning|wide|width|stereo)\b/i, "#8bc5ff"],
  [/\b(attack|atk|decay|sustain|release|env|envelope|length|short|pluck)\b/i, "#b677c6"],
  [/\b(tone|timbre|wave|morph|layer|osc|sub|sine|reese|metal|deeper|darken)\b/i, "#00bfaf"],
  [/\b(gate|interval)\b/i, "#edffae"],
  [/\b(steps?|distance)\b/i, "#d2e498"],
  [/\brepeats?\b/i, "#dbc300"],
  [/\boffset\b/i, "#85961f"],
  [/\b(rate|speed|arp)\b/i, "#f7f47c"],
  [/\b(vol|volume|level|gain|mix|dry|wet|amt|amount|comp|sidechain|pump|ott)\b/i, "#d0d0d0"],
];

/** null = no known word: the macro keeps the panel's plain look. */
export const macroColor = (name: string): string | null => MACRO_COLORS.find(([words]) => words.test(name))?.[1] ?? null;
