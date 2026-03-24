# Lacuna — Architecture Document

## Overview

Lacuna is a two-player online strategy game hosted as a static site on GitHub Pages, with Firebase Realtime Database handling state synchronization between players. The game is played inside a circle where players draw colored strands to enclose regions (Lacunae) and score points.

The aesthetic is **lightweight, minimal, modern, and sleek** — clean lines, generous whitespace, muted palette with sharp accent colors.

---

## Design Decisions

| # | Decision | Choice |
|---|----------|--------|
| 1 | **Interaction model** | Free-draw — player places a node, selects a target vertex, then clicks waypoints to draw a path. System rejects paths that cross existing strands. |
| 2 | **Player identity** | Optional display names — prompted when creating/joining. Firebase anonymous auth secures writes. No sign-in required. |
| 3 | **Tension bag** | Pre-shuffled at game creation — all 27 tokens ordered randomly and stored in Firebase. Consumed in pairs (draw 2, keep 1). When only 1 remains, it's a forced single draw. |
| 4 | **Game discovery** | Room code (4-char) displayed on screen + copyable shareable link (`#/g/{gameId}`). Both work to join. |
| 5 | **Mobile support** | First-class — `pointerdown`/`pointermove` events, `touch-action: none` on SVG, min 44px tap targets, responsive layout. |
| 6 | **Spectators** | Anyone with the game link can watch in real-time (read-only). Offered to join if player 2 slot is open. |
| 7 | **Build tooling** | Vite 5 + TypeScript — type safety, near-zero config, static output deployed via GitHub Actions. |
| 8 | **Strand rendering** | Player-drawn waypoints stored per strand, rendered with Chaikin corner-cutting smoothing (2 iterations). No auto-routing. |
| 9 | **Crossing prevention** | Polyline segment intersection test against all existing strands (stored waypoints) and strands drawn this turn. Self-intersection also checked. Rejected paths flash red. |

---

## Visual Design

### Palette
- **Background**: `#FAFAF8`
- **Board circle stroke**: `#2A2A2A`, width 0.06
- **Anchors**: `#2A2A2A`, radius 0.08
- **Player Black**: `#1A1A1A`, strand width 0.05
- **Player Red**: `#C0392B`, strand width 0.05
- **Nodes**: white fill, `#2A2A2A` stroke, radius 0.06
- **Sealed Lacuna fill**: player color at 12% opacity
- **Typography**: DM Sans

### Layout
```
┌─────────────────────────────────────┐
│  LACUNA              ○ Black: 3     │  ← HUD: logo, scores, turn indicator
│                      ● Red: 3      │
├─────────────────────────────────────┤
│                                     │
│            ┌─────────┐              │
│            │  Board   │              │
│            │  (SVG)   │              │
│            └─────────┘              │
│                                     │
├─────────────────────────────────────┤
│  Draw Tension: [2] [1]              │  ← Turn panel (changes per phase)
│  Undo waypoint / Reposition node    │
└─────────────────────────────────────┘
```

On mobile, the board fills the viewport width. All buttons have min-height 44px.

---

## Technical Architecture

### Stack
| Layer        | Technology                        |
|--------------|-----------------------------------|
| Hosting      | GitHub Pages (static)             |
| Build        | Vite 5 + TypeScript               |
| Rendering    | SVG (inline, manipulated via JS)  |
| State sync   | Firebase Realtime Database        |
| Auth         | Firebase Anonymous Auth           |
| Styling      | Single CSS file, CSS custom properties |

### SVG Board

Coordinate system: `viewBox="-4 -4 8 8"`, y-axis negated (math convention → SVG convention). Layers ordered back to front:

1. `g.strands` — rendered first (populates path cache for lacuna fills)
2. `g.sealed-regions` — lacuna fill polygons
3. `g.outer-circle` — the main circle stroke
4. `g.nodes` — game nodes (white fill, dark stroke)
5. `g.anchors` — 12 anchor dots with labels at radius 3.5
6. `g.interaction` — transparent hit targets, highlights, live drawing previews

### Strand Rendering

Each strand stores player-drawn `waypoints` (an array of `{x, y}` points from the node to the target vertex). At render time:

1. Waypoints are smoothed using **Chaikin's corner-cutting algorithm** (2 iterations) — this produces a smooth curve that never leaves the convex hull of the control points, preventing self-intersection.
2. Smoothed points are rendered as an SVG polyline (`M ... L ... L ...`).
3. For strands without stored waypoints (legacy or initial), a straight line between endpoints is used.

### Lacuna Fill Rendering

Each strand's rendered SVG path segments are cached (forward and reverse directions) in `strandPathCache`. When rendering a sealed lacuna:

1. Boundary strands are chained in order by matching endpoints.
2. The cached SVG segments are stitched together (reversed segments for strands traversed backwards).
3. The result is a closed `M ... L ... Z` path filled with the player color at 12% opacity.

This guarantees the fill boundary matches the visible strand curves pixel-perfectly.

---

## Data Model (Firebase)

### `/games/{gameId}`

```jsonc
{
  "meta": {
    "created": 1711200000000,
    "status": "playing",           // "waiting" | "playing" | "finished"
    "player1": { "uid": "...", "name": "Alice", "color": "black" },
    "player2": { "uid": "...", "name": "Bob", "color": "red" },
    "roomCode": "VXKM",
    "pieRuleAvailable": true
  },
  "bag": {
    "sequence": [2, 1, 3, 2, ...],  // pre-shuffled 27 tokens
    "drawIndex": 4                    // next pair starts here
  },
  "board": {
    "vertices": {
      "A1":  { "type": "anchor", "x": 0, "y": 3, "sockets": 2, "free": 1 },
      "N1":  { "type": "node", "x": 0.1, "y": 0.1, "sockets": 1, "free": 0,
               "createdTurn": 1 }
    },
    "strands": {
      "S1": { "from": "N1", "to": "A1", "color": "black", "turn": 1,
              "waypoints": [{"x":0.1,"y":0.1}, {"x":0.05,"y":1.5}, {"x":0,"y":3}] }
    }
  },
  "turn": {
    "number": 5,
    "activePlayer": "player1",
    "phase": "chooseTension",       // "chooseTension" | "chooseK" | "placeNode"
    "drawnTokens": [2, 1],
    "chosenTension": null,
    "chosenK": null,
    "placedNode": null,
    "drawnStrandTargets": []
  },
  "lacunae": {
    "L1": { "color": "red", "boundaryLength": 3, "turn": 4,
            "boundaryStrands": ["S3", "S5", "S6"] }
  },
  "scores": { "black": 3, "red": 3 },
  "history": [
    { "turn": 1, "player": "player1",
      "tension": { "drawn": [2, 1], "kept": 2 },
      "k": 2, "node": "N1", "strands": ["S1", "S2"], "sealed": [] }
  ]
}
```

### `/roomCodes/{code}`

Maps 4-character room codes to game IDs. First-write wins (security rule: `!data.exists()`).

---

## Game Flow

### Turn Loop

```
1. DRAW TENSION
   Read next 2 tokens from bag (or 1 if last token).
   Player picks one as tension value t.

2. CHOOSE k
   Player picks k (1 ≤ k ≤ t).

3. PLACE NODE
   Player clicks inside a live region.
   Validated: inside circle, not in sealed lacuna, not too close to vertex,
   face has ≥1 boundary vertex with free socket.

4. SELECT TARGET (repeated k times)
   Highlighted vertices: face boundary vertices with free sockets,
   filtered by geometric reachability (straight line from node to target
   doesn't cross any existing strand's waypoint path).
   Player clicks a highlighted vertex.

5. DRAW PATH
   Player clicks waypoints from node to target vertex.
   Live preview: solid line for confirmed waypoints, dashed line to cursor.
   Click the target vertex to finish.
   Path is validated: no segment crosses any existing strand or other
   strands drawn this turn. Self-intersection also rejected.
   Invalid paths flash red for 400ms.
   Completed strands rendered as solid previews (0.85 opacity).

6. RESOLVE
   After all k strands drawn:
   - New node + strands written to Firebase atomically
   - Socket counts updated
   - Topology recomputed: enumerateFaces checks for new lacunae
   - Already-sealed lacunae skipped (deduplicated by boundary strand set)
   - Scores updated
   - Game-over check: no legal k=1 move OR bag empty
   - Turn advances to opponent
```

### Undo (within one turn, before commit)

All undo is local — nothing written to Firebase until the move is complete.

| Action | Effect |
|--------|--------|
| Undo waypoint | Removes last waypoint from current path |
| Pick different target | Returns to target selection, clears in-progress path |
| Undo last strand | Removes last completed strand, returns to target selection |
| Reposition node | Returns to node placement with original k |

### K Auto-reduction

If a placed node has fewer valid targets than k, k is automatically reduced to the number available (minimum 1). If valid targets run out mid-draw, the move auto-completes with however many strands were drawn.

### Pie Rule

After turn 1, player 2 is offered "Swap colors?" before their first move. If accepted, color assignments swap; all existing strands keep their colors. The turn then belongs to the original player 1 (now playing the other color).

### Game End

The game ends when either:
- The active player cannot make a legal k=1 move (no live region with a free-socket boundary vertex)
- The tension bag is empty (all 27 tokens consumed)

Highest score wins. Tied scores are a draw.

---

## Module Structure

```
src/
├── main.ts              (390 lines)  Entry point, hash router, Firebase subscription,
│                                      event wiring between interaction and UI
├── firebase.ts          (46 lines)   Firebase init, anonymous auth, DB reference
├── style.css                         All styles, CSS custom properties, responsive breakpoints
├── vite-env.d.ts                     Vite client type reference
│
├── game/
│   ├── state.ts         (136 lines)  Core types: GameState, BoardState, Vertex, Strand
│   │                                  (Strand includes optional waypoints field),
│   │                                  LacunaRegion, TurnState, PlayerInfo, helpers
│   ├── topology.ts      (380 lines)  Planar face enumeration via half-edge traversal.
│   │                                  Sorts edges clockwise at each vertex, walks face
│   │                                  chains, classifies faces (interior, exterior,
│   │                                  monochrome), identifies lacunae.
│   ├── rules.ts         (353 lines)  Node placement validation (isInsideCircle, not in
│   │                                  sealed lacuna, face detection via topology).
│   │                                  Strand target validation (on face boundary, free
│   │                                  socket, geometric reachability check).
│   │                                  Path validation (polyline intersection against all
│   │                                  existing strands + self-intersection).
│   │                                  applyMove: creates node + strands, detects new
│   │                                  lacunae (deduped against existing), returns sealed.
│   │                                  isGameOver check.
│   ├── bag.ts           (50 lines)   Shuffle, drawPair (handles single remaining token),
│   │                                  canDraw check
│   └── scoring.ts       (23 lines)   Sum of boundary lengths, winner determination
│
├── board/
│   ├── renderer.ts      (645 lines)  SVG creation, full board rendering (strands from
│   │                                  stored waypoints + Chaikin smoothing, lacuna fills
│   │                                  from cached path segments, anchors, nodes, outer
│   │                                  circle, interaction layer hit targets).
│   │                                  drawLivePolyline (solid confirmed + dashed cursor),
│   │                                  drawCompletedStrands, highlight rings.
│   ├── interaction.ts   (456 lines)  Multi-phase interaction state machine:
│   │                                  placeNode → selectTarget → drawPath → (repeat or
│   │                                  complete). Free-draw waypoint accumulation,
│   │                                  intersection validation on path finish, rejection
│   │                                  flash, undo at every level. SVG coordinate
│   │                                  conversion via getScreenCTM.
│   ├── geometry.ts      (372 lines)  Anchor positions on circle (radius 3, 12 evenly
│   │                                  spaced), angle computation, arc departure angles,
│   │                                  segment intersection test, point-in-polygon
│   │                                  (winding number), arc polyline sampling.
│   │                                  strandPathWithFace (single-bezier fallback).
│   └── animation.ts     (60 lines)   Strand draw animation (stroke-dashoffset), lacuna
│                                      seal (fade + pulse), score bump, token reveal
│
├── ui/
│   ├── lobby.ts         (130 lines)  Create/join screens with room code + share link,
│   │                                  waiting screen with spinner and copy button
│   ├── hud.ts           (55 lines)   Top bar: logo, scores, turn indicator,
│   │                                  spectating badge
│   ├── turnPanel.ts     (220 lines)  Phase-specific panels: tension token choice,
│   │                                  k selection, place node, select target (with
│   │                                  undo buttons), draw path (with undo waypoint /
│   │                                  undo target / reposition node), pie rule prompt
│   ├── rules.ts         (953 lines)  Interactive rulebook: 8 sections with SVG diagrams,
│   │                                  hover tooltips on anchors, animated strand demo,
│   │                                  clickable region identification, lacuna examples
│   │                                  with Chaikin-smoothed fills, scoring explanation,
│   │                                  reduced-k rule note
│   ├── spectator.ts     (51 lines)   Spectator detection, join-as-player-2 prompt
│   └── gameOver.ts      (58 lines)   Overlay with final scores and new game button
│
└── sync/
    ├── host.ts          (79 lines)   Game creation: generate ID + room code, shuffle bag,
    │                                  create anchors, write initial state + room code index
    ├── client.ts        (74 lines)   Room code lookup, join game (write player2 + set
    │                                  status playing), real-time subscription (onValue),
    │                                  one-time read
    ├── moves.ts         (175 lines)  Atomic writes: writeTensionChoice, writeKChoice,
    │                                  writeMove (applies move, writes vertices + strands
    │                                  with waypoints + socket updates + lacunae + scores +
    │                                  history, checks game-over including bag empty,
    │                                  advances turn), writePieSwap
    └── spectator.ts     (24 lines)   Read-only subscription wrapper
```

**Total**: ~4,700 lines of TypeScript + ~550 lines of CSS.

---

## Key Technical Details

### Topology Engine (`topology.ts`)

The board is a planar graph: 12 anchors on a circle (connected by 12 arc edges) plus interior nodes connected by strands. The face enumeration algorithm:

1. Builds half-edges for all arcs (departure angle = tangent to circle) and all strands (departure angle = atan2 to target).
2. At each vertex, sorts outgoing half-edges by departure angle **decreasing** (clockwise).
3. For half-edge u→v, the "next" half-edge is found at v: locate the reverse edge v→u in v's sorted list, take the next entry (wrapping).
4. Walks chains to enumerate all faces. Each half-edge belongs to exactly one face.
5. The exterior face (outside the circle) is identified by point-in-polygon test at (0, BOARD_RADIUS+1).
6. A face is a lacuna if: interior (no arc edges), monochrome (all strands same color), boundary length ≥ 3.

### Crossing Prevention

Strand crossing is prevented by the free-draw + validate approach:

1. Player draws a polyline path (series of clicked waypoints).
2. Before accepting, every segment of the new path is checked against every segment of every existing strand's stored waypoint path using the standard segment-segment intersection test.
3. The path is also checked against other strands drawn this turn (not yet in Firebase).
4. Self-intersection is checked (non-adjacent segments of the same path).
5. Additionally, target vertex highlighting filters out vertices where the straight line from the node crosses any existing strand — preventing the player from even selecting an unreachable target.

### Scoring

Score = sum of `boundaryLength` across all sealed lacunae for each player. `boundaryLength` = count of unique strand IDs on the lacuna boundary (not half-edges, to avoid double-counting). Already-sealed lacunae are tracked by their sorted strand-set key to prevent re-detection on subsequent turns.

### Firebase Atomicity

Each move writes atomically via `update()`: new vertex, new strands (with waypoints), socket decrements, sealed lacunae, updated scores, history entry, and turn advancement — all in a single multi-path update.

---

## Deployment

1. **Dev**: `npm run dev` — Vite dev server with HMR
2. **Build**: `npm run build` — TypeScript check + Vite build → `dist/`
3. **Deploy**: GitHub Actions on push to `main`:
   - Firebase config injected from GitHub Secrets as `VITE_*` env vars
   - `npm ci && npm run build`
   - Deploy `dist/` to GitHub Pages

### Required GitHub Actions Secrets

| Secret | Firebase config field |
|--------|----------------------|
| `FIREBASE_API_KEY` | `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `FIREBASE_DATABASE_URL` | `databaseURL` |
| `FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `FIREBASE_APP_ID` | `appId` |
