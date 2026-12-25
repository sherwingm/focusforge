# FocusForge DESIGN.md

Version: alpha (Noir Cyber)
FocusForge — free local-first Pomodoro timer + analytics. Near-black immersive dark, content-first darkness with electric cyan primary, magenta secondary, gold warm accent. Built for focus: UI recedes so timer, heatmap, sessions glow.

## 1. Visual Theme & Atmosphere

Near-black (`#050507`) canvas, slate surfaces (`#0a0a0f`–`#121218`). Single primary accent — electric cyan (`#00f2ff`) for focus energy. Magenta (`#bc13fe`) for long break / calm. Gold (`#ffd700`) for heatmap intensity / completion. Subtle animated mesh gradient behind glass cards. UI recedes, data glows. Typography system-ui at sub-default weights with tight tracking on displays. Pill buttons, circular controls, heavy shadows, micro-interactions everywhere.

## 2. Color Palette & Roles

### Surface
- **Canvas** (`#050507`): Page background
- **Surface** (`#0a0a0f`): Cards, containers
- **Surface dim** (`#121218`): Elevated surfaces
- **Surface glow**: `rgba(0,242,255,0.08)` cyan hover/active glow

### Text
- **Text base** (`#ffffff`): Primary
- **Text muted** (`#94a3b8`): Secondary
- **Text faint** (`#475569`): Tertiary

### Accent
- **Primary cyan** (`#00f2ff`): Active states, primary CTAs, timer ring
- **Secondary magenta** (`#bc13fe`): Long break, calm context
- **Warm gold** (`#ffd700`): Heatmap high intensity, completion, confetti
- **Danger rose** (`#f472b6`): Delete / stop

### Border & Shadow
- **Border** (`#1e293b`), **Border bright** (`#334155`)
- Shadow heavy/medium/soft on dark

## 3. Typography
Same sub-default weight system. Display XL 48px weight 540, letter-spacing -0.63px.

## 4. Components
- Cyan pill button (primary), magenta pill (secondary), surface pill (ghost)
- Glass cards with backdrop blur
- Inputs with cyan focus ring
- Active tab: cyan bg, black text

## 5. Layout
Single column, max-width 1180px. Spacing base 8px.

## 6. Do's / Don'ts
- Cyan primary only, magenta secondary, gold warmth — no extra brand colors
- Pill geometry everywhere
- Heavy shadows on dark
- Micro-interaction on every button

## 7. Responsive
980px / 560px breakpoints. Desktop 2-col timer, mobile 1-col.
