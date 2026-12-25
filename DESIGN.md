# FocusForge DESIGN.md

Version: alpha (Supabase-inspired dark)
FocusForge — free local-first Pomodoro timer + analytics. Near-black canvas, near-white ink, single emerald accent (`#3ecf8e`). Minimal chrome: hairline borders, weight-500 typography, square-ish buttons. UI recedes so the timer, heatmap, and sessions glow.

## 1. Visual Theme & Atmosphere

Near-black (`#0a0a0f`) canvas, slate surfaces (`#0f0f13`), near-white ink (`#e6eaf2`). Single chromatic event — emerald green `#3ecf8e` for active states, primary CTAs, timer ring. Everything else is a calibrated grey ladder from `#1e293b` hairline to `#e6eaf2` ink. Weight-500 display typography with tight negative tracking. No gradients, no heavy glows, no pill buttons everywhere.

## 2. Color Palette & Roles

### Surface
- **Canvas** (`#0a0a0f`): Page background
- **Surface** (`#0f0f13`): Cards, containers
- **Surface dim** (`#141822`): Elevated surfaces
- **Surface glow** (`rgba(62,207,142,0.08)`): Emerald hover/active wash

### Text
- **Text base** (`#e6eaf2`): Primary text
- **Text muted** (`#94a3b8`): Secondary labels, captions
- **Text faint** (`#475569`): Tertiary / disabled text

### Accent
- **Primary emerald** (`#3ecf8e`): Active states, primary CTAs, timer ring, progress
- **Emerald deep** (`#24b47e`): Pressed state
- **Emerald soft** (`#4ade80`): Lighter state on dark
- **Danger** (`#f472b6`): Delete, stop — used sparingly

### Border & Shadow
- **Hairline** (`#1e293b`): Card borders, input borders
- **Hairline bright** (`#334155`): Hovered/focused borders
- **Separator** (`#141822`): Divider lines
- **Shadow level 1** (`0 1px 3px rgba(0,0,0,0.06)`): Subtle card lift
- **Shadow level 2** (`0 8px 24px rgba(0,0,0,0.08)`): Floating panels

## 3. Typography Rules

Font family: `system-ui, -apple-system, Segoe UI, Roboto, sans-serif`

| Role | Size | Weight | Line Height | Letter Spacing | Use |
|------|------|--------|-------------|----------------|-----|
| Display XL | 48px | 500 | 1.1 | -1.44px | Timer time display |
| Display L | 28px | 500 | 1.15 | -0.72px | Section opener |
| Display M | 22px | 500 | 1.2 | -0.42px | Card title |
| Body LG | 18px | 400 | 1.55 | 0 | Default UI body |
| Body MD | 16px | 400 | 1.5 | 0 | Helper text |
| Button MD | 14px | 500 | 1.0 | 0 | Button label |
| Caption | 13px | 400 | 1.45 | 0 | Helper, footnote |
| Micro | 12px | 400 | 1.45 | 0 | Pill label, fine print |

Principles:
- Weight 500 on displays — engineered, not decorative
- Negative tracking on display sizes
- Body at 400 weight — readable, quiet

## 4. Component Stylings

### Buttons
**Primary Emerald**
- Background: `#3ecf8e`, Text: `#171717` (near-black on green — Supabase signature)
- Padding: 8px 16px, Radius: 6px (square-ish, NOT pill)
- Pressed: `#24b47e`

**Surface Button**
- Background: `#141822`, Text: `#e6eaf2`
- Border: `1px solid #1e293b`, Radius: 6px
- Hover: border `#334155`

**Ghost**
- Transparent, text `#94a3b8`, hairline border
- Hover: border `#334155`, text `#e6eaf2`

**Danger**
- Background: `#f472b6`, Text: `#000`
- Radius: 6px

### Cards
**Feature Card**
- Background: `#0f0f13`, Border: `1px solid #1e293b`, Radius: 12px
- Shadow: level 1
- Padding: 24px

## 5. Layout Principles

Spacing: base unit 8px. Scale: 2, 4, 8, 12, 16, 24, 32, 64.

- Single column app, max-width 1180px centered
- Section gaps 24px desktop, 16px mobile
- Cards 20px internal padding
- Touch targets ≥ 36×36px

## 6. Depth & Elevation

| Level | Treatment | Use |
|-------|-----------|-----|
| 0 | Flat, 1px hairline | Default cards |
| 1 | `0 1px 3px rgba(0,0,0,0.06)` | Subtle card lift |
| 2 | `0 8px 24px rgba(0,0,0,0.08)` | Floating panels |

## 7. Do's and Don'ts

### Do
- Reserve emerald for primary CTAs and timer ring only — one chromatic event
- Use 6px square buttons — never pill-shaped everywhere
- Weight 500 display with negative tracking
- Hairline 1px borders before any shadow
- Near-white ink on dark canvas

### Don't
- Don't add more brand colors — emerald + greyscale only
- Don't use pill buttons for everything — square-ish is the identity
- Don't pile on heavy shadows — whisper shadows only
- Don't use light backgrounds — dark immersion is core

## 8. Responsive Behavior

Breakpoints: 980px / 560px

- Desktop: 2-column timer layout
- Mobile: 1-column, timer full width

## 9. Agent Prompt Guide

Quick colors: Canvas #0a0a0f · Surface #0f0f13 · Ink #e6eaf2 · Muted #94a3b8 · Emerald #3ecf8e · Border #1e293b

Example prompts:
- "Feature card: #0f0f13 bg, 1px #1e293b border, 12px radius, level-1 shadow, 24px padding"
- "Emerald primary button: #3ecf8e bg, #171717 text, 6px radius, 8px 16px padding, 14px weight 500"
- "Timer ring: 8px stroke, #3ecf8e dashed progress, system-ui font"
- "Hairline input: #0f0f13 bg, #e6eaf2 text, 1px #1e293b border, 6px radius"
