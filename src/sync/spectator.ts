// ── Spectator: read-only game subscription ──

import { subscribeToGame } from './client';
import type { GameState } from '../game/state';
import type { Unsubscribe } from 'firebase/database';

export interface SpectatorCallbacks {
  onStateUpdate: (state: GameState) => void;
  onGameNotFound: () => void;
}

/** Subscribe as a spectator (read-only) */
export function spectateGame(
  gameId: string,
  callbacks: SpectatorCallbacks,
): Unsubscribe {
  return subscribeToGame(gameId, state => {
    if (!state) {
      callbacks.onGameNotFound();
    } else {
      callbacks.onStateUpdate(state);
    }
  });
}
