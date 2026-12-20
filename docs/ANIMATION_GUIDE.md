# Orbyte Echo animation guide

Follow the [frontend brief](FRONTEND_DESIGN.md) and [test gates](TESTING.md). Section numbers refer to the supplied design sequence.

## Proposed choreography

- First paint shows readable HTML and a static SVG core. Keep navigation and actions usable during the reveal. For normal motion, overlap wordmark and line drawing, “Find. Call. Close.” headline masks, ring assembly and control entrance over roughly 1.2 seconds. Never wait for WebGL to unlock content.
- Use one persistent core with independent ring pivots. Blend idle drift with bounded pointer tilt. Map scroll to reversible scene progress so rapid direction changes and deep links land in the correct pose. Crossfade the SVG only after the first successful frame.
- Carry the core into the introduction. During Discover, orbit nodes connect. Research exposes evidence labels. Call draws a waveform. Follow up aligns rings into calendar slots. Convert locks the confirmed demo slot. Update the chapter index with each panel and release the pin at the last one.
- Start demo audio only on user play. Synchronize waveform, speaker labels and transcript to playback time. Pause together and cancel prior playback on language change. Use short transitions between product views and industry examples. Keep pricing readable at rest. Expand FAQ answers with accessible disclosure controls.
- Reassemble the core behind the closing CTA. Reveal the footer letters once. For the dashboard keep focus, commands and table updates immediate.
- With reduced motion, render final text, static artwork and vertically stacked chapters without pinning or autoplay. Preserve keyboard access to every chapter. On context loss restore the SVG. On route exit revert GSAP contexts, remove listeners, stop audio and frame loops, cancel observers and dispose of owned GPU resources.

## 5. CENTRAL HERO OBJECT

Create an original interactive 3D AI voice core.

The object should represent artificial intelligence,
voice communication and automated sales.

Suggested visual composition:

- Floating mechanical spherical core.
- Multiple independently rotating orbital rings.
- Segmented geometric components.
- Electric lime audio waveform.
- Bright white wireframe details.
- Charcoal mechanical surfaces.
- Animated concentric circles.
- Small technical markings.
- Dynamic audio-reactive geometry.
- Precise mechanical movement.

The object must look custom-designed and memorable.

Avoid generic robot heads, humanoid robots, brain illustrations,
floating gradient blobs and stock AI imagery.

Use procedural geometry where appropriate.

Hero object interactions:

- Slow continuous idle rotation.
- Subtle floating movement.
- Pointer-based perspective adjustment.
- Independent ring rotations.
- Simulated voice activity.
- Controlled expansion and contraction.
- Scroll-driven transformations.
- Interactive hover responses.

Use only the approved brand colors for materials, lighting,
particles and shaders.

Provide a lightweight static SVG fallback.

## 6. INITIAL PAGE LOAD ANIMATION

Create a choreographed entrance sequence.

Suggested sequence:

1. Charcoal background appears.
2. ORBYTE ECHO wordmark reveals.
3. Thin electric lime lines extend across the viewport.
4. Hero typography reveals using staggered text masks.
5. Mechanical components assemble into the central object.
6. Navigation and CTA elements fade into position.
7. The hero object enters its idle animation.

Use GSAP timelines.

Keep the introduction short and intentional.

Do not create artificial loading delays.

Provide immediate access to content when reduced motion
is enabled.

## 7. SCROLL-DRIVEN STORYTELLING

The landing page should feel like a continuous interactive
storytelling experience.

Use GSAP ScrollTrigger for:

- Pinned sections.
- Scroll-scrubbed animations.
- Text reveals.
- Layered parallax.
- Object transformations.
- Sequential storytelling.
- Horizontal scrolling.
- Animated section transitions.
- Scroll progress indicators.
- SVG path drawing.
- Typography scaling.
- Controlled object disassembly and reassembly.

The central hero object should continue participating in
the visual story as the visitor scrolls.

Example progression:

Hero:
The AI core floats in the center.

Lead Discovery:
The core opens and reveals a network of business connections.

AI Research:
The components reorganize around business data.

Voice Calling:
The object transforms into an animated audio waveform.

Meeting Booking:
The components align into a calendar-inspired structure.

Final CTA:
The object reassembles into the original Orbyte Echo core.

Maintain continuity between sections.

Avoid excessive effects that distract from the content.

## 10. MICROINTERACTIONS

Implement refined microinteractions throughout the website.

Include:

- Magnetic CTA buttons.
- Animated button text.
- Cursor-aware hover effects.
- Navigation underline animations.
- Animated icons.
- Text scrambling for selected technical labels.
- Smooth page transitions.
- Interactive SVG elements.
- Animated number counters.
- Image and object reveals.
- Direction-aware hover effects.
- Scroll progress indicators.
- Animated menu transitions.

Custom cursor behavior is optional.

Never sacrifice usability for decorative interactions.

## 12. ANIMATION PERFORMANCE

Target smooth 60 FPS animation on capable hardware.

Implement:

- GSAP context cleanup.
- ScrollTrigger cleanup.
- Animation cancellation on unmount.
- Lazy loading of heavy 3D assets.
- Adaptive rendering quality.
- Optimized geometry.
- Controlled pixel ratios.
- Paused offscreen animations.
- Reduced rendering when the browser tab is hidden.
- GPU-friendly transforms.
- Responsive animation breakpoints.
- Static fallbacks for unsupported WebGL.
- prefers-reduced-motion support.

Avoid unnecessary React rerenders during animations.

Avoid scroll hijacking that prevents natural navigation.

Horizontal sections must support keyboard navigation,
touch interaction and accessible vertical fallbacks.
