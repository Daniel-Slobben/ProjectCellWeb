# CellWeb

Web frontend for [World of Cells](https://world-of-cells.net) — an interactive HTML5 Canvas viewer for a shared, unbounded Conway's Game of Life world. It streams live blocks from `CellService` over STOMP/WebSockets, steps watched blocks locally in Web Workers, and scales from individual cells all the way out to wide sector overviews.

## Tech Stack

- **Angular 22** (standalone components, Signals)
- **TypeScript 6**
- **RxJS 7** & **`@stomp/rx-stomp`** (STOMP over raw WebSockets)
- **`zstddec`** (WebAssembly Zstandard decoder)
- **HTML5 2D Canvas**, **`OffscreenCanvas` / `ImageBitmap`**, and **Web Workers**
- **Playwright (`playwright-core`)** for the browser and worker benchmarks in [`bench/`](bench/README.md)

## Running Locally

**Prerequisites:** Node.js, npm, and a running `CellService` backend on `http://localhost:8080`.

```bash
npm install

# Start dev server on http://localhost:4200 (proxies /gen-api and /ws to :8080)
npm start

# Type-check and production build
npx tsc -p tsconfig.app.json --noEmit
npm run build
```

> The frontend has no unit test suite. Look to see if it works ;). Rendering, worker, and protocol performance are checked with the Playwright benchmark suite (`npm run bench`, `npm run bench:serve`, `npm run bench:gol` — see [`bench/README.md`](bench/README.md)).

---

## Architecture

To keep panning, zooming, and drawing smooth, the heavy work — networking, Zstd decompression, client-side Game of Life, and building bitmaps — runs in Web Workers. The main thread only handles UI state, camera movement, and drawing finished bitmaps onto the `<canvas>`.

```text
                       HTTP /gen-api (settings, viewport)
  ┌─────────────────────────────────────────────────────────────────────┐
  │ Main Thread (Angular)                                               │
  │  AppComponent ── SettingsComponent / DisplaySettings                │
  │  GridViewComponent (Canvas 2D + Viewport input)                     │
  │         │                                        ▲                  │
  │         │ visible blocks & display settings      │ ImageBitmaps     │
  │         ▼                                        │                  │
  │  BlockService (view updates, worker pool, tick pacing)              │
  └───────┬──────────────────────────────────────────▲──────────────────┘
          │                                          │
          ▼                                          │
  ┌─────────────────────────┐    split by block   ┌──┴─────────────────────────┐
  │ stomp.worker.ts         │ ──────────────────▶ │ decompress-block.worker.ts │
  │ RxStomp (/ws)           │                     │ Pool of 1..8 Web Workers   │
  │ Reads BlockFrame hdrs   │                     │ zstddec + local GoL step   │
  └─────────────────────────┘                     │ downsampling + bitmaps     │
                                                  └────────────────────────────┘
```

### 1. UI, Canvas & Camera (`src/app/`)

- **`AppComponent` & `SettingsComponent`**: Small overlay showing the current coordinates, a cell-scale ruler, and a Settings menu (`O` / `Esc`) backed by `DisplaySettings` in `localStorage` (10 light/dark themes, optional block borders, and smoothing).
- **`GridViewComponent`**: Draws the world on a full-screen HiDPI `<canvas>` (`devicePixelRatio`-scaled, snapping block edges to whole pixels to avoid faint lines between blocks). Its `requestAnimationFrame` loop skips redraws when nothing has moved or updated.
- **`Viewport`**: Manages the camera (`cellOffsetX`, `cellOffsetY`, `cellSize`) and all input — mouse drag/wheel zoom, touch pan and pinch-zoom, keyboard controls (`WASD`/Arrows, `+/-`), and stepping through visited views (`,` / `.` or on-screen arrows, asking `POST /gen-api/viewport` for a new spot past either end).
- **Tab visibility**: If the tab is hidden for more than 10 s on desktop (1 s on touch devices), the socket disconnects to avoid stale connections; coming back reconnects fresh (and jumps to a new viewport if away for more than 6 hours).

### 2. Network Worker (`stomp.worker.ts`)

- Keeps the `RxStomp` WebSocket connection (`/ws`, subscribed to `/user/queue/blocks`) off the main thread, with heartbeats (2 s in / 5 s out) and automatic reconnects (1 s doubling up to 8 s).
- Reads incoming binary `BlockFrame` headers (`block-frame.ts`), splits the blocks by worker so each block always goes to the same decode worker, and hands the buffers to `BlockService` without copying.
- Forwards `{"type":"NO_BLOCKS"}` messages when a fresh connection lands on an empty region, prompting `GridViewComponent` to jump somewhere active.

### 3. Coordination & Pacing (`block-service.ts`)

- **View updates**: Asks the server for the visible blocks plus a 1-block ring around the screen so small pans are already loaded, throttling `/client-update` messages to every 150 ms.
- **Worker pool**: Spawns 1 to 8 decode workers (`hardwareConcurrency - 1`) and waits for all workers to finish a batch so a tick appears on screen all at once.
- **Smooth playback**: Holds border updates in a 1-tick buffer and releases them at the server's tick rate (`tickMs`) so network hiccups don't make the animation stutter.

### 4. Decode, Simulation & Bitmap Workers (`decompress-block.worker.ts`)

Each worker manages its own slice of blocks and sector tiles:

- **Decompression**: Uses `zstddec` (WebAssembly) to unpack `FULL` blocks (`readStrips`), `BORDER` rings, and `SECTOR` density grids.
- **Local Game of Life**: When a block enters view, the server sends its `FULL` state once and only sends `BORDER` updates after that. Workers step the inside of each block locally (a 32-bit port of the backend's bit-parallel GoL that skips unchanged regions) and apply the incoming border to stay in sync. Early borders that arrive before a `FULL` block are queued and applied in order; if a block drifts too far behind, the worker asks the server to resend it.
- **Zoomed-out downsampling & bitmaps**: As you zoom out, workers average groups of cells (`poolFactor`) into shaded pixels so dense patterns stay readable instead of shimmering. Finished frames are turned into `ImageBitmap`s via `OffscreenCanvas` on Chrome/Firefox (kept on the GPU) and `createImageBitmap` on Safari, then transferred to the main thread.
- **Cell mode vs. Sector mode**: Zooming far out (past 1 px per sector or 350 blocks on screen) switches to `sectors: true`. Workers group sector data into **8×8-block tiles** so the canvas only draws a few dozen images instead of thousands. Tiles stay underneath cell bitmaps when zooming back in, giving instant context until the full cell blocks arrive.
