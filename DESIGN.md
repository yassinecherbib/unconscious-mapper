---
version: alpha
name: "Nocturnal Archive"
description: "A dark working archive that translates Jungian notebooks, analytical diagrams, and mandala structures into a precise interface for private self-observation."
colors:
  ink: "#090A09"
  ink-raised: "#0D0F0D"
  charcoal: "#121512"
  charcoal-raised: "#181C18"
  bone: "#E7E0D2"
  bone-dim: "#B8B1A5"
  bone-muted: "#918C82"
  brass: "#B49A62"
  brass-soft: "#D1BC8D"
  verdigris: "#5F817A"
  verdigris-soft: "#8EAAA4"
  rust: "#B9635A"
  rust-soft: "#D88A82"
typography:
  sans:
    fontFamily: "Manrope, system-ui, sans-serif"
  display:
    fontFamily: "Newsreader, Georgia, serif"
  mono:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
rounded:
  DEFAULT: "6px"
  control: "6px"
  panel: "12px"
  pill: "999px"
spacing:
  page-frame: "1200px"
  app-sidebar: "272px"
  routine-gap: "16px"
  section-gap: "34px"
components:
  button: { }
  icon-button: { }
  field: { }
  textarea: { }
  segmented-control: { }
  badge: { }
  progress: { }
  notice: { }
  loader: { }
  page-header: { }
  section: { }
  empty-state: { }
  navigation-drawer: { }
  map-inspector: { }
---

# Nocturnal Archive Design System

## Overview

### Creative North Star

Unconscious Mapper is a dark working archive, not a wellness dashboard. Its visual language translates Jung's black notebooks, marginal diagrams, and mandala structures into a precise contemporary instrument for self-observation. The interface should feel quiet, scholarly, and mysterious without becoming theatrical.

### Product context and register

- **Audience and primary job:** People using reflective journaling to record inner experiences, interpret recurring imagery, and observe relationships across time.
- **Target market and evidence:** The repository supports an English-language private beta with no locale or region-specific product behavior.
- **Locale and language policy:** English-only interface and content. No translation layer is present.
- **Usage scene:** Personal desktop and mobile journaling, occasional longer reading, and exploratory graph navigation. Forms favor calm concentration; the map favors inspection.
- **Register:** Hybrid. The public landing is the brand expression. Authenticated routes are product surfaces: clearer, denser, and task-led.
- **Memorable signature:** The living psyche map is the sole portfolio-level signature and the only place where motion becomes expressive.
- **Restraint:** Authentication, consent, forms, risk advisory, navigation, and recovery states use familiar interaction patterns and quiet utility.
- **Anti-references:** Purple/cyan gradients, glassmorphism, neon glow, generic wellness cards, fake metrics, broadsheet nostalgia, floating decoration, and mystical emoji iconography.
- **Token ownership/runtime mapping:** Model B. `frontend/app/globals.css` is the canonical runtime source. This file mirrors exact accepted values and records intent. Drift verification compares the frontmatter values and prose with `:root`, shared primitives in `frontend/app/components/ui.tsx`, and representative route implementations.

## Colors

`ink` is the page ground and `charcoal` is the primary panel. `bone` owns primary text; `bone-dim` and `bone-muted` establish secondary hierarchy. `brass` is reserved for selection, primary action, and interpretive emphasis. `verdigris` supports informational and constructive states. `rust` identifies failures and clinical-risk attention.

Supporting `*-soft` values provide sufficient contrast for small text and line work. Surfaces remain matte. Borders use translucent Bone or Brass derived from runtime variables; independent raw color systems are not allowed. Purple, cyan neon, gradient text, decorative gradients, glass panels, and colored glow are outside the system.

The product is dark-only. Focus uses Bone independent of fill color. Forced-colors mode maps structure and selected actions to system colors. Data graphics pair color with labels, patterns, values, or geometry so hue is never the only signal.

## Typography

`Newsreader` is used for display headings, thesis statements, source excerpts, and interpretive passages. `Manrope` owns navigation, controls, labels, and body copy. `IBM Plex Mono` owns dates, graph metadata, confidence values, identifiers, and technical labels.

Display type is used sparingly and generally at weight 390–500. Product headings prioritize clarity over drama. Body copy uses at least 1.55 line height and a readable measure. Metadata uses tabular numerals where values must compare. Uppercase is reserved for short monospace eyebrows and technical section labels; sentence case is the default elsewhere.

Fonts load once through `next/font` in the root layout with Latin subsets and CSS variables, preserving privacy and layout stability.

## Layout

Public pages use a centered `1200px` content frame with generous negative space. Authenticated pages use a `272px` archive index at desktop widths and an accessible modal drawer below `980px`. The app content frame grows fluidly and reflows without horizontal page scrolling.

Journal uses composer plus archive columns above `1180px`, then follows task order in one column. Analysis is a single editorial dossier with ruled sections and occasional paired modules. The map uses canvas plus a `310px` inspector when room allows and moves the inspector below the bounded canvas at narrower widths.

Stable minimum geometry is reserved for loading, empty, failure, and success states. Responsive checks target approximately 1440×900, 1024×768, 390×844, and 200% zoom. Mobile layouts retain 18–20px side padding and 44px interactive targets.

## Elevation & Depth

Hierarchy comes from tonal surfaces and fine diagrammatic borders. Routine cards and panels do not use shadows. Blur is not a surface treatment. Shadows appear only on the modal navigation drawer, supplementary map tooltip, and service-status notice because those elements genuinely float over content.

Sticky behavior is limited to the desktop archive index and wide-screen entry composer. Overlay backdrops are opaque enough to separate the modal layer and never become the primary aesthetic.

## Shapes

Controls use the `6px` control radius. Major panels use the `12px` panel radius. Pills are reserved for compact status and taxonomy badges. Mandala marks, graph nodes, avatars, and icon containers may be circular because geometry carries meaning there.

Borders are generally 1px diagrammatic rules. The map selection halo uses 2px Brass. Icons use consistent rounded line caps and joins. Controls do not become pill-shaped, and routine content panels do not use oversized radii.

## Components

### Foundational visual states

Shared components own default, hover, focus-visible, pressed, selected, disabled, busy, success, information, warning/risk, and error treatments. Focus always uses a 2px Bone outline or an equivalent high-contrast field ring. Disabled controls remain readable and non-interactive. Busy actions replace the icon with a spinner while preserving control dimensions.

The default loader is an orbital line mark with a text status. Skeletons are not used. Async regions reserve geometry so state changes do not shift adjacent content. Status announcements use `role="status"`; actionable failures use `role="alert"` or an associated error.

### Buttons and actions

Buttons are modeled as intent × emphasis × size × busy. Brass solid is the primary action. Neutral outline is secondary. Quiet actions preserve low hierarchy. Rust solid is reserved for failure recovery or genuinely high-attention operations, never decorative emphasis.

Labels remain visible for unfamiliar actions. Icon-only controls require an accessible name and title. Touch targets are at least 44px except compact desktop map controls, which remain 38px inside a grouped view toolbar with accessible names.

### Navigation and data display

The desktop archive index combines product mark, numbered route navigation, unlock progress, account identity, and sign-out. Active state uses `aria-current="page"`, a tonal surface, and a border rather than color alone. Mobile navigation is a modal drawer with backdrop dismissal, Escape support, focus containment, scroll lock, and focus restoration.

Journal entries are articles containing semantic stretched links. Badges are deliberately limited to type, a few leading symbols, and one archetype. Dates and identifiers use monospace. Progress and confidence always display readable values.

The map uses a fixed inspector as the primary detail surface. Hover tooltips are supplementary. Co-occurrence edges are solid; attribution edges are patterned. Node size continues to encode the loaded quantitative value.

### Forms and overlays

Forms use `noValidate` and app-owned inline validation. Every field has a persistent associated label and connects hints/errors through `aria-describedby`. Submit focuses the first invalid field. Password inputs include named show/hide controls. Textareas are adequately sized, non-resizable, and preserve authored line breaks where relevant.

Consent disclosure copy, external policy link, version handling, and acceptance request remain authoritative. The navigation drawer is the only modal overlay. Native browser dialogs and transient toast systems are not used.

### Iconography

One internal `Icon` component supplies a consistent 24×24 outline family, normally rendered at 15–20px with 1.6px round strokes. Icons never replace an accessible name. Product marks are separate diagrammatic SVGs. Emoji and improvised symbolic glyphs are not part of the interface.

### Motion

Routine transitions last 160–220ms and affect color, border, opacity, or small state changes. There is no ambient floating decoration. The map may reveal and settle its topology and is the only expressive motion surface.

`prefers-reduced-motion: reduce` removes transform-based UI motion, stagger, smooth scrolling, and graph settling. The graph pre-ticks to a stable state. Interaction remains fully understandable without animation.

### Content and data visualization

The voice is observant, precise, and non-diagnostic. It does not invent statistics, testimonials, clinical claims, or personal data. Actions use concrete verbs: Record, Interpret, Connect, Retry, Reset, and Clear selection.

Graph values, confidence, intensity, thresholds, and dates use readable numeric labels. Mineral archetype colors are muted and backed by text labels, edge patterns, inspector data, selection halos, and connection lists. The public preview remains abstract and unlabeled and never queries personal graph data.

## Do's and Don'ts

- **Do:** Keep the public landing expressive through scale, typography, line diagrams, and negative space.
- **Do:** Reuse shared primitives and the canonical runtime variables for every repeated state.
- **Do:** Keep the map as the one memorable signature and every other workflow calm and familiar.
- **Do:** Preserve psychological, consent, privacy, API, and unlock meanings exactly.
- **Don't:** Add gradients, glass blur, neon glow, purple/cyan accents, floating decoration, or emoji icons.
- **Don't:** use color as the only status signal or hide values behind hover-only surfaces.
- **Don't:** invent demo entries, metrics, medical promises, or capabilities the product does not implement.
- **Don't:** create screen-local button, field, loader, notice, or scrollbar systems that drift from shared ownership.
