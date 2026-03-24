# Lacuna

A two-player online strategy game of planar construction and enclosure. Draw colored strands inside a circle to create enclosed regions (Lacunae) and outscore your opponent.

Two players, 30-60 minutes. Hosted as a static site on GitHub Pages with Firebase for real-time multiplayer.

## Rules

[Read the full rulebook (PDF)](lacuna-rulebook.pdf)

The game includes an interactive tutorial — click **How to Play** from the main menu.

## How to Play (quick summary)

1. Each turn: draw tension (pick 1 of 2 tokens), choose how many strands to draw (1 to tension value)
2. Place a node inside a region, then draw paths to boundary vertices by clicking waypoints
3. Paths that cross existing strands are rejected — draw around them
4. Seal enclosed regions (Lacunae) whose boundary is all your color to score points
5. Game ends when no legal moves remain or the token bag is empty

## Setup

### Firebase

Create a Firebase project with:
- **Realtime Database** enabled
- **Anonymous Authentication** enabled

Then add your config as a `.env` file for local dev:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_DATABASE_URL=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

For GitHub Pages deployment, add the same values as **repository secrets** (Settings > Secrets > Actions) without the `VITE_` prefix:

| Secret | Value |
|--------|-------|
| `FIREBASE_API_KEY` | Your `apiKey` |
| `FIREBASE_AUTH_DOMAIN` | Your `authDomain` |
| `FIREBASE_DATABASE_URL` | Your `databaseURL` |
| `FIREBASE_PROJECT_ID` | Your `projectId` |
| `FIREBASE_STORAGE_BUCKET` | Your `storageBucket` |
| `FIREBASE_MESSAGING_SENDER_ID` | Your `messagingSenderId` |
| `FIREBASE_APP_ID` | Your `appId` |

### Development

```
npm install
npm run dev
```

### Build

```
npm run build
```

Output goes to `dist/`.

## Deployment

Push to `main` to trigger the GitHub Actions workflow, which builds and deploys to GitHub Pages.

## Architecture

See [docs/architecture.md](docs/architecture.md) for the full technical architecture, module structure, data model, and game flow.

## Stack

- **Vite 5 + TypeScript** — build tooling
- **SVG** — board rendering (inline, manipulated via JS)
- **Firebase Realtime Database** — game state sync
- **Firebase Anonymous Auth** — player identity
- **GitHub Pages** — hosting
- **Chaikin smoothing** — strand curve rendering
- **Planar face enumeration** — topology engine for region/lacuna detection
