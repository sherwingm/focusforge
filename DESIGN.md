# FocusForge DESIGN.md

Version: alpha
FocusForge — free local-first Pomodoro timer + analytics. Dark, immersive, content-first darkness with a single warm amber accent. Built for focus: the UI recedes so the timer, heatmap, and your sessions glow.

## 1. Visual Theme & Atmosphere

Near-black immersive dark theme (`#0a0a0f`–`#161823`) where the UI disappears behind the content. Single accent color — warm amber (`#f59e0b`) for focus energy — used only for active states, primary CTAs, and progress rings. Violet secondary (`#8b5cf6`) for long break / calm states. Glassmorphism cards with backdrop-filter and heavy shadows on elevated elements. Typography is system-ui at sub-default weights (460 / 540 / 600) with tight tracking on displays. Pill buttons (500px–9999px) and circular controls (50% radius) for tactile, touch-optimized feel.

Key characteristics:
- Content-first darkness — UI recedes, data glows
- Amber primary accent — functional only (active states, CTAs, rings), never decorative
- Violet secondary for long-break / calm context
- Pill and circle geometry — rounded, touch-optimized
- Heavy shadows (0.4–0.6 opacity) for elevation — light shadows vanish on dark
- Micro-interactions: hover scales, button presses, active rings
- Confetti on session completion

## 2. Color Palette & Roles

### Surface
- **Canvas** (`#0a0a0f`): Page background — deepest layer
- **Surface** (`#111118`): Cards, containers, main surfaces
- **Surface dim** (`#161823`): Elevated surfaces, active containers
- **Surface glow** (`rgba(245,158,11,0.10)`): Amber glow on hover/active

### Text
- **Text base** (`#ffffff`): Primary text
- **Text muted** (`#b3b3b3`): Secondary labels, captions
- **Text faint** (`#5b6478`): Tertiary / disabled text
- **On accent** (`#ffffff`): Text on amber surfaces

### Accent
- **Primary amber** (`#f59e0b`): Active states, primary CTAs, timer progress ring
- **Secondary violet** (`#8b5cf6`): Long break mode, calm accents
- **Success emerald** (`#1ed760`): Completed sessions, OK states
- **Danger rose** (`#f3727f`): Delete, stop, errors

### Surface & Border
- **Border** (`#232a38`): Card borders, input borders
- **Border bright** (`#333a4a`): Hovered/focused borders
- **Separator** (`#1a1c24`): Divider lines
- **Inset border** (`rgb(10,10,15) 0 1px 0, rgb(60,60,75) 0 0 0 1px inset`): Inputs

### Shadows
- **Heavy** (`rgba(0,0,0,0.6) 0 24px 48px`): Modals, pop-out timer
- **Medium** (`rgba(0,0,0,0.4) 0 12px 24px`): Cards, drawer
- **Soft** (`rgba(0,0,0,0.3) 0 8px 16px`): Buttons active

## 3. Typography Rules

Font family: `system-ui, -apple-system, Segoe UI, Roboto, sans-serif`

| Role | Size | Weight | Line Height | Letter Spacing | Use |
|------|------|--------|-------------|----------------|-----|
| Display XL | 48px | 540 | 0.96 | -0.63px | Timer time display |
| Display L | 28px | 540 | 1.14 | -0.63px | Section opener |
| Display M | 22px | 460 | 1.10 | -0.315px | Card title |
| Body LG | 18px | 540 | 1.50 | -0.135px | Marketing lead |
| Body MD | 16px | 460 | 1.50 | 0 | Default UI body |
| Button MD | 14px | 600 | 1.00 | 0.4px | Button label |
| Button Cap | 12px | 600 | 1.00 | 0.6px | Compact button label |
| Caption | 12px | 460 | 1.40 | 0 | Helper, footnote |
| Micro | 10px | 540 | 1.40 | 0.4px | Pill label, fine print |

Principles:
- Sub-default weights (460 / 540 / 600) for warmth vs default SaaS
- Tight display leading (0.96) on timer display
- Uppercase + wide tracking (0.4px+) on button labels — systematic label voice

## 4. Component Stylings

### Buttons
**Primary Amber Pill**
- Background: `#f59e0b`, Text: `#ffffff`
- Padding: 8px 20px, Radius: 9999px
- Hover: lift to `#fbbf24`, glow `rgba(245,158,11,0.3)`
- Pressed: scale 0.96

**Surface Pill**
- Background: `#161823`, Text: `#e6eaf2`
- Border: `1px solid #232a38`, Radius: 9999px
- Hover: border `#333a4a`, bg `#1c212e`

**Danger Rose**
- Background: `#f3727f`, Text: `#ffffff`
- Radius: 9999px
- Hover: `#fca5a5`

### Cards
**Glass Card**
- Background: `rgba(17,17,24,0.6)` with backdrop-filter blur(12px)
- Border: `1px solid #232a38`, Radius: 16px
- Shadow: medium

**Elevated Card**
- Background: `#111118`, Border: `1px solid #232a38`, Radius: 16px
- Shadow: heavy

### Inputs
- Background: `#111118`, Text: `#ffffff`
- Border: `1px solid #232a38`, Radius: 10px
- Focus: border `#f59e0b`, ring `rgba(245,158,11,0.2)`

### Tabs / Navigation
- Active: amber text, amber bottom ring, bg `#161823`
- Inactive: `#8b94a7`, hover `#b3b3b3`

## 5. Layout Principles

Spacing: base unit 8px. Scale: 2, 4, 8, 12, 16, 24, 32, 64.

- Sidebar-less single-column app; max-width 1180px centered
- Section gaps 32px on desktop, 20px mobile
- Cards 24px internal padding
- Touch targets ≥ 44×44px

## 6. Depth & Elevation

| Level | Treatment | Use |
|-------|-----------|-----|
| Base | `#0a0a0f` | Page background |
| Surface | `#111118` | Cards, main containers |
| Elevated | `#161823` + medium shadow | Active cards, drawer |
| Dialog | heavy shadow + glass | Pop-out timer, modals |

## 7. Do's and Don'ts

### Do
- Keep UI achromatic except amber primary and violet secondary
- Use amber for focus-active states only
- Pill everything — 9999px for buttons, 50% for circular controls
- Tight leading on timer display; generously spaced elsewhere
- Micro-interaction on every button (scale on press, lift on hover)
- Confetti on session completion

### Don't
- Don't add more brand colors — amber + violet + grayscale only
- Don't use square buttons — breaks the tactile identity
- Don't skip heavy shadows — invisible on dark backgrounds
- Don't use light backgrounds — immersion is core

## 8. Responsive Behavior

Breakpoints: 980px / 560px

- Desktop: 2-column timer layout (timer left, ambient right), full-width year heatmap
- Mobile: 1-column, timer full width, ambient below, heatmap wraps

## 9. Agent Prompt Guide

Quick colors: Canvas #0a0a0f · Surface #111118 · Text #ffffff · Muted #b3b3b3 · Amber #f59e0b · Violet #8b5cf6 · Border #232a38

Example prompts:
- "Dark glass card: rgba(17,17,24,0.6) bg, backdrop-blur-12, 1px #232a38 border, 16px radius, medium shadow"
- "Amber pill button: #f59e0b bg, white text, 9999px radius, 8px 20px padding, 14px weight 600, 0.4px letter-spacing, hover #fbbf24 with glow"
- "Circular timer ring: 280px diameter, 8px stroke, #f59e0b dashed progress, system-ui font"
- "Confetti burst: canvas overlay, 100 particles, amber/violet/white, 1.5s duration"
