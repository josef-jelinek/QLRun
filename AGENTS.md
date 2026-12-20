# Repo Guidelines

## Project Structure & Module Organization

Keep the build-free application and its documentation at the repository root:

- `README.md` for the project overview and user documentation.
- `LICENSE` MIT terms for project-owned sources; ROM images in `roms/` are excluded.
- `index.html` the emulator page markup and inline styles.
- `favicon.ico` the browser tab icon.
- `main.js` the emulator session, display, sound, controls, and file loading.
- `boot.js` shader and default ROM fetch.
- `load.js` MDV or ZIP fetch for `index.html?url=`, and ZIP member extraction for drops.
- `io.js` HTTP GET and local file reads with `onDone(err, result)` callbacks.
- `machine.js` CPU ownership, Sinclair QL memory map, ZX8301/ZX8302,
  Microdrive, the SER1/SER2 transmitter and IPC receiver, QSound/QSound2, the
  QIMSI window, and frame run.
- `cpu.js` the MC68008 state and execution core.
- `disk.js` writable QLWA hard disk and QL5A/QL5B floppy images with their
  QDOS `WIN1_` and `FLP1_` host drivers.
- `ay.js` the AY-3-8910/YM2149 PSG used by the sound cards.
- `fm.js` the YM2203 FM synthesizer used by QSound2.
- `qimsi.js` the QIMSI ROM-port mouse registers and the PS/2 mouse behind them.
- `pe.js` the host pointer written into the QL Pointer Environment linkage.
- `keyboard.js` host keyboard to the IPC matrix/queue, and the overlay.
- `joystick.js` host gamepads read as the two joysticks' contacts, and their names.
- `zip.js` ZIP listing and single-entry extraction.
- `media.js` what a Microdrive, floppy, hard disk, ROM, ZIP, or junk file name looks like.
- `serial.js` Web Serial host ports for SER1/SER2, with callbacks around their
  Promises.
- `sound.js` Web Audio host, with `onDone`-style callbacks around `addModule`.
- `sound.worklet.js` the AudioWorklet mixer (classic script, not `type="module"`).
- `audioworklet.d.ts` check-only declarations for AudioWorklet globals.
- `webserial.d.ts` check-only declarations for the Web Serial API.
- `screen.js` the WebGL2 display module.
- `screen.vert.glsl` / `screen.frag.glsl` the display shaders, loaded over HTTP.
- `roms/` the system and QSound ROM images and QSound license notices, served
  from the repository root.
- `examples/` example Microdrive images playing music converted from VGM rips
  (see README.md); the music is excluded from the MIT grant.
- `server.go` an optional local static file server for `go run server.go`.
- `tsconfig.json` optional TypeScript check of the `.js` files (`noEmit` only).

Scripts are ES modules loaded with `<script type="module" src="main.js">`.
A local static file server is required; opening the HTML from `file://` is
not supported.

Use named `import` / `export` of function statements. Do not use default
exports or dynamic `import()`. Keep one module per concern; do not split tiny
helpers into their own files. `type="module"` scripts are deferred, so `main.js`
runs after the document is parsed. Use namespace imports `import * as name ...`.
And since namespace imports are expected, avoid naming exported symbols to
unnecessarily contain the module name.

The CPU and QL hardware follow `../qlxray`. The browser integration, display,
sound, and module layout follow `../tsrun`.

## Build, Test, and Development Commands

Do not use any external libraries for the web app itself. The web page is
build-free and is interpreted by a browser. Serve the repository root with any
static file server, for example `python3 -m http.server` or `go run server.go`,
then open `http://127.0.0.1:8000/`. Both commands take an optional port
(default 8000). `server.go` uses only the Go standard library and needs no
`go.mod`.

Tests can take any form as long as there are no external dependencies and
non-local network requests. Tests should not be disruptive to the project
sources and ideally should be performed in a headless browser locally.

TypeScript is optional and must not emit or publish compiled JavaScript. With
`tsc` on `PATH`, `tsc --noEmit` type-checks the `.js` files via JSDoc;
otherwise `npx --yes tsc --noEmit`. Do not add a build step or generated `.d.ts`.

## Coding Style & Naming Conventions

Since there are manual changes being made to the source files, keep comments if present unless they become irrelevant. Also keep structure and formatting of the existing code unless a change is needed or it is explicitly requested to address concrete inconsistencies.

For HTML, Javascript, and CSS, use spaces only, no tabs, and 4 spaces indentation.

Top levels of HTML are left un-indented to have style and script tags on the start of the line. Content of the style and script tags start the indentation from the start of the line.

All identifiers in HTML and CSS should use kebab-case and be converted as camelCase when used in Javascript as variables.

For CSS, use only a single font-face and the QL mode-4 palette: black, white, red, and green, plus grays. Secondary states such as disabled controls may dim or blend these colours, for example with `opacity`.

In HTML, CSS, and JS use double quotes instead of single quotes.

Keep styles in the `<style>` block; an inline `style` attribute is only for `display: none`.

Do not use or add accessibility features such as ARIA roles and attributes; accessibility needs a separate design.

For hexadecimal numbers, use upper case digits with `0x` prefix in JS (`#` in CSS). Page text may show QL addresses with the QL `$` prefix.

For Javascript:
- Use "camelCase" for symbols, variables, functions.
- Do not use "SCREAM_CASE" for constants. Use standard "camelCase" as for other constants.
- Use mandatory braces around command bodies like `if`, `for`, `while`, etc.
- Prefer `switch` over a chain of `if`-`else if` comparing the same variable to different constants.
- Indentation of `case` labels in switch command matches the switch column. If a block scope is needed because of conflicting variable names inside multiple case blocks, the opening brace follows `case <value>: {` and the closing brace is aligned with the `case` / `switch` column. Do not use block scope in the last `case` block (typically `default`).
- Use opening block brace for commands and functions not on the new line, but on the same line as command function.
- Keep all commands on their own lines.
- If a function has too many arguments, which need breaking up to multiple lines, all arguments need to be on their own line. In this case, closing parentheses should be on a separate line. Last parameter on its own line should have trailing `,`. Data tables, like the values of `Uint8Array.of()` or `Float32Array.of()`, may keep several values per line.
- Avoid ternary condition operators, use other expressions or `if` command and assignment instead.
- Use `let` and `const` instead of `var`
- Avoid arrow functions, use standard `function` keyword to define function commands and literals.
- Prefer function statements over function literals assigned to a constant.
- Do not use `class` syntax, use plain object and array literals, and plain functions. If a browser API requires a constructor subclass, create an instance by manually setting up the prototype chain, but avoiding using the prototype for functionality and avoiding `this` keyword altogether. The `AudioWorkletProcessor` in `sound.worklet.js` is subclassed this way.
- Avoid generator functions.
- Use arrays of records for objects of the same type. Use struct of arrays and
  typed arrays only in memory- or performance-demanding cases.
- Use explicit `for` / `for`-`of` loops rather than array higher order functions,
  iterators / generators. `Array.sort()` is the exception when an array needs
  to be ordered in place.
- Prefer `for` loops over `while` loops if there is only a single loop variable and it is not used outside the loop.
- Use `+=` and `-=` instead of `++` and `--`.
- Use `Math` functions for computing a minimum, maximum etc. To crop to a value range, use `Math.min(Math.max(value, min), max)` pattern.
- Use only boolean values in `if` and `while` conditions, avoid automatic conversion of `0`, `""`, `null`, `undefined`, etc. to `false`.
- Do not compare boolean-only values to `true` and `false`. Use `x` instead of `x === true` and `!x` instead of `x === false`.
- Always use only strict comparison operators `===` and `!==` instead of `==` and `!=`.
- Use event system / callbacks rather than promises / `async` / `await`. Three browser
  APIs are unavoidable boundaries: the Promise returned by `audioWorklet.addModule()`
  in `sound.js`, the `DecompressionStream` reader in `zip.js`, and the Web Serial
  port, its streams, and its signals in `serial.js`. Isolate each inside
  its own module and expose callbacks to the rest of the app. The Fullscreen
  and Pointer Lock requests in `main.js`, and `AudioContext` `close()` and
  `resume()` in `sound.js`, return Promises that are settled inline with no-op
  or fallback handlers.
- If an array or object literal is on a single line, do not insert a space after `[`/`{` and before `]`/`}`.
- If an array or object literal spans multiple lines, insert `,` after the last item.
- Use WebGL2 for any graphics rendering.
- For WebGL2 shaders, use standalone `*.vert.glsl`/`*.frag.glsl` files and load them using an HTTP request.
- For fixed attribute constants arrays like viewport quad definitions, include them directly in the shader instead creating extra static buffer/attribute.

For GLSL, use:
- "snake_case"
- opening braces on the same line as a function name
- "a_" prefix for attributes
- "v_" prefix for vertex out / fragment in
- "u_" for uniforms
- "o_" for output

Prefer flat straightforward code with reduced nesting. Do not create small fragmented helper functions unless the operation is very common and helps understanding the code.

Order functions with main entry points at the top and helpers at the bottom. If function A calls function B, A should appear before B in the source.

Add a brief API description for each non-trivial function or symbol as long as
it does not just state what the name or code already does. Put the description
inside the same JSDoc block as its type information; do not put it in a separate
`//` comment. Add a blank JSDoc line (` *`) between the description and tags
such as `@typedef`, `@type`, `@param`, or `@returns`.

Exported functions, and internal functions with a non-trivial signature, use
JSDoc that TypeScript `checkJs` understands (`@typedef`, `@param`, `@returns`).
Keep `@typedef` records in the module that owns them.

## Testing Guidelines

Choose the best non-intrusive strategy for testing. Adjust the strategy as needed. Tests should not overlap and can be merged and made less granular if they do.

## Commit & Pull Request Guidelines

Do not commit `AGENTS.md`, `TODO.md`, `test/`, or `work/`, and do not mention them in `README.md`.
Use short, imperative commit subjects, for example `add parser tests` or `document boot workflow`.
Do not add agent attributions like `Authored by..`, `Developed with ...` etc.

## Local Display Verification

The ignored local display checks are `node test/test-screen.mjs` and
`node test/test-screen-browser.mjs`, run from the repository root. The browser
check requires `google-chrome` and the repository served at
`http://127.0.0.1:8123/`.

For visual persistence checks, use CDP `Page.captureScreenshot` with
`fromSurface: false`. Headless Chrome surface captures can return a cleared
WebGL drawing buffer even when view captures confirm the displayed image persists.
Restore a desktop viewport before checking guest pixels after narrow-layout
tests: at 320px width the controls can leave a one-pixel-high canvas.

## Local Machine Verification

`node test/test-boot.mjs` runs the ignored machine/ROM regressions, including
YM2203 BUSY timing, legacy/direct sound-card accesses, guest polling, reset
isolation, reset dropping unread keys, held keys repeating in SuperBASIC, audio-output equivalence, the MDV1 boot search ending on blank
and half-formatted cartridges, and Microdrive FORMAT/SAVE/LOAD and a
multi-block LBYTES under both `js.rom` and the bundled `minerva.rom`, plus
WIN1/FLP1 under Minerva's dual-screen mode and the bundled Toolkit II's file
commands (directories, RENAME, COPY) on WIN1/FLP1 under both ROMs. `node test/test-cpu.mjs`
checks NBCD, LINK/UNLK A7, MC68008 instruction clocks, and guest calls
running through interrupts. `node test/test-sound.mjs` checks
host/worklet buffer ownership and recycling. `node test/diag-mdv2.mjs` checks
an MDV2-only cartridge. `node test/test-qimsi.mjs` checks the QIMSI mouse
register protocol, CPU bus routing, and, with `work/lemmings.win`, the Lemmings
QIMSI path. `node test/test-pe.mjs` checks Pointer Environment detection,
the reset window, button timing, and the Lemmings and Maniac Mansion PE paths,
the latter also under Minerva's dual-screen mode. `node test/test-serial.mjs`
checks the baud clock, SER1/SER2 output and its timing, BAUD, the DTR/CTS handshake, INPUT,
a long burst, CLOSE, and resets under both ROMs, and `node
test/test-webserial.mjs` checks `serial.js` against a fake Web Serial. Run these from the repository root so `roms/` and
`work/` fixture paths resolve. The local Chrome check above also covers
QSound2 BUSY timing, card switching, and PAL/NTSC ROM reloads.

The ignored UI regressions require the DOM fixture to be preloaded:
- `node --import ./test/test-startup-env.mjs test/test-startup-media.mjs`
- Add `--late` after the startup test path to check delayed media loading.
- `node --import ./test/test-startup-env.mjs test/test-rom-slots-ui.mjs`
- `node --import ./test/test-startup-env.mjs test/test-controls-ui.mjs` checks
  the fullscreen and screen-only fallback controls and Microdrive card refreshes.
- `node --import ./test/test-startup-env.mjs test/test-serial-ui.mjs` checks
  the serial cards without Web Serial; add
  `--import ./test/test-serial-env.mjs` before the test path for a fake one.

`node test/test-serial-browser.mjs` runs SER1 end to end in Chrome over a
loopback fake port, with the repository served at `http://127.0.0.1:8123/`.

`node test/bench-screen.mjs` compares HEAD with the working tree in memory,
including CPU/register/RAM equivalence. The browser check also runs that
comparison in Chrome and verifies native guest raster effects through WebGL.
Run performance comparisons without other CPU-heavy checks running in parallel.
For video-aware test resets, use `machine.reset()` rather than resetting only
CPU state; direct guest-RAM mutations during execution need the bus pre-write
notification before changing memory.
