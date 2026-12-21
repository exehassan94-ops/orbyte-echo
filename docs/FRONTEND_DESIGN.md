# Orbyte Echo frontend design

This guide governs all surfaces alongside [motion](ANIMATION_GUIDE.md), [testing](TESTING.md) and the [roadmap](../README.md). The owner’s monthly pricing decision controls checkout and FAQ content. The numbered sections preserve the supplied brief across both guides.

Orbyte Echo is the AI Sales Automation Platform from ORBYTE Developer Infrastructure. The parent company is ORBYTE. Use **ORBYTE ECHO** for the wordmark and **Find. Call. Close.** as the tagline.

Use Orbyte Echo in browser titles, SEO, Open Graph, structured product data, authentication, dashboard text and emails. Use ORBYTE as the parent organization. Keep Orbyte Server distinct.

## Reference and scope

The [ORBYTE reference](https://orbyte-server.onrender.com/) is a developer framework site. Its homepage source declares the charcoal theme and its stylesheet uses a monospace token. Use technical index labels alongside expressive headlines. The M00.2 rendered reference review informed the wordmark, circuit details and type scale. The minimal status shell uses an SVG voice core. M02.1 adds the public website and keeps the original shell at /status.

Use charcoal text on lime controls and white body text on charcoal. Pair every chart series with labels and distinct line or marker shapes. Never rely on color alone. Apply tokens to admin, customer and public routes, including third-party component overrides and canvas materials.

M00 covers the minimal smoke shell only. Respect M01 identity contracts and M02 public and customer surfaces. F01–F17 order the work within authorized scope. Defer unavailable features until their owning milestone. Use clearly marked synthetic demos and omit unavailable links. Keep developer examples in a single configuration module and hide unconfigured external links before release. Obtain explicit frontend approval before writing UI code.

## Dependency plan

Use the README web stack for shared UI and CSS variables. Prefer native CSS and SVG for simple effects. Add GSAP with ScrollTrigger for marketing choreography, then lazy-load Three.js for F05 if the result merits its cost. React Three Fiber and Drei are optional integration choices. Add no second animation engine, smooth-scroll library or plugin without a concrete need. Use Playwright and component tests for behavior and screenshots. See the web package manifest for the current dependencies.

## 1. BRAND IDENTITY — STRICT REQUIREMENT

Reference website
<https://orbyte-server.onrender.com/>

The entire application must follow ORBYTE's brand identity.

ONLY THREE COLORS ARE PERMITTED.

Charcoal Black — #101211
Bright White   — #FFFFFF
Electric Lime  — #B6F500

Electric Lime is the primary signature brand color.

Define centralized CSS variables:

~~~css
:root {
  --color-charcoal: #101211;
  --color-white: #FFFFFF;
  --color-lime: #B6F500;
}
~~~

Use these variables throughout the entire application.

Transparency and opacity variations of these three colors
are permitted for visual hierarchy.

STRICTLY PROHIBITED:

- Purple
- Blue
- Violet
- Cyan
- Pink
- Orange
- Additional green shades
- Additional accent colors
- Rainbow gradients
- Generic AI-generated gradients
- Multicolored illustrations
- Excessive neon glow effects

These restrictions apply to every component, including charts,
icons, illustrations, animations, buttons, modals, notifications,
loading states and error messages.

Communicate errors and success through icons, typography,
patterns and labels using the approved palette.

## 2. DESIGN PHILOSOPHY

Create a visually distinctive, premium, highly animated,
human-designed website.

The design should feel like an experimental creative technology
company combined with professional developer infrastructure.

Visual characteristics:

- Bold oversized typography.
- Strong editorial composition.
- Intentional asymmetry.
- Generous negative space.
- Cinematic scrolling experiences.
- Carefully orchestrated animations.
- Custom interactive elements.
- Strong visual hierarchy.
- Technical details and subtle grid systems.
- Minimal but impactful design.
- Consistent brand personality.

Avoid predictable SaaS templates.

Avoid excessive rounded cards, floating glass panels,
unnecessary badges, generic bento grids and repetitive layouts.

Every section should have its own composition while maintaining
a consistent visual identity.

## 3. FRONTEND TECHNOLOGY STACK

Use appropriate technologies from the following:

- Next.js
- React
- TypeScript
- Tailwind CSS
- CSS Modules
- GSAP
- GSAP ScrollTrigger
- GSAP Flip
- GSAP SplitText
- Lenis
- Three.js
- React Three Fiber
- Drei
- Motion
- React Flow
- Lucide React
- Custom SVG animations
- WebGL
- Custom GLSL shaders where beneficial

GSAP should be the primary animation engine for the
marketing website.

Use Three.js or React Three Fiber for the central hero object
when it improves the experience.

Avoid redundant animation libraries and unnecessary dependencies.

## 4. HERO SECTION — MOST IMPORTANT

Create a full-viewport cinematic hero section.

The hero should immediately communicate the identity and
capabilities of Orbyte Echo.

Design direction:

- Full-screen charcoal black background.
- Massive bright white typography.
- Electric lime accent typography.
- A large custom animated 3D object in the center.
- Typography positioned behind and around the object.
- Minimal navigation.
- Subtle technical annotations.
- Animated scroll indicator.
- Carefully positioned calls to action.

Hero tagline — Find. Call. Close. Stack the three words on separate lines when space permits.

Use responsive typography through CSS clamp().

The main heading should occupy a significant portion of
the viewport and feel architectural.

The typography must interact visually with the hero object.

Avoid conventional layouts with text on the left and a
generic illustration on the right.

## 8. LANDING PAGE STRUCTURE

### SECTION 01 — NAVIGATION

- ORBYTE ECHO wordmark.
- Product.
- How it works.
- Features.
- Pricing.
- Documentation.
- Login.
- Get Started.

Implement a minimal sticky navigation bar.

Include animated navigation underlines and a refined
expanded navigation menu.

### SECTION 02 — HERO

- Oversized typography.
- Central animated hero object.
- Primary CTA.
- Interactive voice demo CTA.
- Scroll indicator.
- Technical index markings.

### SECTION 03 — PRODUCT INTRODUCTION

Introduce the platform through oversized animated typography.

Suggested copy:

"An AI sales assistant that finds opportunities,
speaks your language and books your meetings."

Reveal text progressively through scrolling.

### SECTION 04 — HOW IT WORKS

Create a pinned horizontal scrolling experience.

Five chapters:

01 — Discover
02 — Research
03 — Call
04 — Follow up
05 — Convert

Each chapter should contain:

- Massive chapter number.
- Large editorial heading.
- Concise description.
- Custom animated visual.
- Demonstration of the corresponding functionality.

Use vertical scrolling to progress horizontally through
the chapters.

Include a synchronized progress indicator.

Return naturally to vertical scrolling after the final chapter.

### SECTION 05 — INTERACTIVE AI VOICE DEMO

Create an immersive voice demonstration section.

Include:

- Large animated waveform.
- Play and pause controls.
- English language selection.
- Hindi language selection.
- Hinglish language selection.
- Animated conversation transcript.
- Speaking and listening indicators.
- Voice assistant visualization.

Use simulated or prerecorded demonstration content during
development.

Clearly label simulated conversations.

Do not initiate real telephone calls.

### SECTION 06 — PRODUCT SHOWCASE

Display an interactive demonstration of the actual dashboard.

Show:

- Lead discovery.
- AI assistant builder.
- Live call monitoring.
- CRM pipeline.
- Campaign management.
- Revenue analytics.
- Appointment scheduling.

Use scroll-driven interface transitions.

Avoid fake production statistics and misleading claims.

### SECTION 07 — FEATURES

Present features using varied editorial layouts.

Include:

- AI lead discovery.
- Business research.
- Multilingual voice calling.
- Intelligent negotiation.
- Automated follow-ups.
- CRM management.
- Workflow automation.
- Appointment scheduling.
- Analytics and reporting.

Use custom SVG animations and technical illustrations.

Do not repeat identical feature cards throughout the section.

### SECTION 08 — USE CASES

Create an interactive industry-based showcase.

Industries:

- Freelancers.
- Digital agencies.
- Real estate.
- Educational institutes.
- Local businesses.
- Startups.
- Service providers.

Use animated typography, changing visuals and contextual
product examples.

### SECTION 09 — PRICING

Display the approved plans:

Basic       — ₹399/month
Premium     — ₹599/month

Highlight Premium using Electric Lime.

Include:

- Feature comparison.
- Calling allowance.
- Usage-based credit information.
- Transparent additional expenses.
- Upgrade options.
- Subscription terms.

Create refined pricing interactions.

Avoid misleading unlimited usage claims.

### SECTION 10 — FAQ

Create an elegant animated accordion.

Include questions about:

- AI calling.
- Hinglish support.
- Credits.
- Additional expenses.
- Customer privacy.
- Subscription cancellation.
- Lead discovery.
- Business verification.
- Integrations.

### SECTION 11 — FINAL CTA

Create a full-screen closing section.

Suggested text:

YOUR NEXT
CLIENT
AWAITS.

Include a large animated CTA and the reassembled
central AI core.

Make the final section visually memorable.

## 9. FOOTER DESIGN

Create a large, editorial, highly animated footer.

Include an oversized ORBYTE ECHO wordmark spanning almost the
entire viewport width.

Add subtle text masking and scroll-driven letter reveals.

Required attribution — A product of ORBYTE Developer Infrastructure.

Footer navigation:

PRODUCT
- Features
- Pricing
- Integrations
- Dashboard

RESOURCES
- Documentation
- API Reference
- Help Center
- Changelog

COMPANY
- About
- Contact
- Privacy Policy
- Terms and Conditions
- Refund Policy

DEVELOPER

Use temporary placeholder details:

Developer Name: Your Name
Role: Founder & Full Stack Developer
Email: developer@example.com
GitHub: github.com/yourusername
LinkedIn: linkedin.com/in/yourusername
Portfolio: example.com
Location: India

Include:

- Designed & Developed by Your Name.
- Copyright year generated dynamically.
- Back-to-top animation.
- Animated social links.
- Local time display where appropriate.

Store all developer information inside a centralized
configuration file so I can replace it easily.

Clearly identify placeholder information in the source code.

## 11. DASHBOARD DESIGN

The authenticated dashboard must maintain the same
three-color brand identity.

Use a more restrained animation system inside operational
interfaces.

Dashboard design:

- Charcoal background.
- Bright white typography.
- Electric lime active states.
- Collapsible sidebar.
- Command palette.
- Interactive charts.
- Live call visualization.
- Animated data transitions.
- Professional CRM tables.
- Smooth drawer transitions.
- Contextual tooltips.
- Clear loading and empty states.

Avoid long cinematic transitions inside frequently used
dashboard workflows.

Prioritize productivity, readability and data density.

## 13. STRICT FRONTEND TESTING

After every frontend implementation:

1. Run TypeScript validation.
2. Run linting.
3. Run component tests.
4. Run production builds.
5. Run relevant Playwright tests.
6. Inspect browser console errors.
7. Verify every implemented interaction.
8. Verify animation cleanup.
9. Check unexpected layout shifts.
10. Check responsive layouts.
11. Check keyboard navigation.
12. Check reduced-motion behavior.
13. Check WebGL fallback behavior.
14. Check horizontal scrolling.
15. Verify brand color compliance.

Test representative viewport sizes:

- 320px
- 375px
- 768px
- 1024px
- 1366px
- 1440px
- 1920px
- 2560px

Capture screenshots at critical scroll positions.

Review the actual rendered interface.

Use independent visual QA subagents where beneficial.

Do not consider the frontend complete simply because
the production build succeeds.

## 14. IMPLEMENTATION ORDER

Respect the existing README.md development milestones
and approval workflow.

Within the approved frontend scope, follow this order:

F01 — Design tokens and typography.
F02 — Shared components and layout.
F03 — Navigation.
F04 — Hero typography and composition.
F05 — Central animated 3D object.
F06 — Initial entrance animation.
F07 — Scroll-driven storytelling.
F08 — Horizontal scrolling showcase.
F09 — Interactive AI voice demo.
F10 — Product and feature showcase.
F11 — Pricing and FAQ.
F12 — Final CTA and developer footer.
F13 — Authentication interfaces.
F14 — Dashboard foundation.
F15 — Dashboard feature interfaces.
F16 — Performance optimization.
F17 — Accessibility and visual QA.

Test every implementation independently.

Do not implement the entire frontend in one pass.
