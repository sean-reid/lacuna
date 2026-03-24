// ── Board interaction: click handling, free-draw strand paths ──

import type { BoardState, PlayerColor, Vertex } from '../game/state';
import {
  validateNodePlacement,
  getValidStrandTargets,
  validateStrand,
  validatePath,
} from '../game/rules';
import type { Face } from '../game/topology';
import { BOARD_RADIUS, segmentsIntersect } from '../board/geometry';
import {
  highlightVertices,
  clearHighlights,
  showNodePreview,
  hideNodePreview,
  clearStrandPreviews,
  drawLivePolyline,
  drawCompletedStrands,
} from './renderer';

export interface StrandPath {
  targetId: string;
  waypoints: Array<{ x: number; y: number }>; // from node to target, player-drawn
}

export interface MoveInProgress {
  nodeX: number;
  nodeY: number;
  face: Face;
  strandPaths: StrandPath[];
  k: number;
}

export type InteractionCallback = (move: MoveInProgress) => void;

// ── State ──

type Phase = 'idle' | 'placeNode' | 'selectTarget' | 'drawPath';

interface InteractionState {
  phase: Phase;
  originalK: number;
  k: number;
  nodeX: number;
  nodeY: number;
  face: Face | null;
  completedStrands: StrandPath[];   // strands already drawn this turn
  currentTarget: string | null;     // vertex being drawn to
  currentWaypoints: Array<{ x: number; y: number }>; // path being drawn
}

let state: InteractionState = {
  phase: 'idle',
  originalK: 0,
  k: 0,
  nodeX: 0,
  nodeY: 0,
  face: null,
  completedStrands: [],
  currentTarget: null,
  currentWaypoints: [],
};

let currentSvg: SVGSVGElement | null = null;
let currentBoard: BoardState | null = null;
let currentColor: PlayerColor = 'black';
let onMoveComplete: InteractionCallback | null = null;
let onStateChange: (() => void) | null = null;

/** Convert SVG client coordinates to board coordinates */
function svgToBoard(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const svgPt = pt.matrixTransform(ctm.inverse());
  return { x: svgPt.x, y: -svgPt.y };
}

// ── Public API ──

/** Start the node placement phase */
export function beginNodePlacement(
  svg: SVGSVGElement,
  board: BoardState,
  k: number,
  color: PlayerColor,
  onComplete: InteractionCallback,
  onChange?: () => void,
): void {
  currentSvg = svg;
  currentBoard = board;
  currentColor = color;
  onMoveComplete = onComplete;
  onStateChange = onChange ?? null;

  state = {
    phase: 'placeNode',
    originalK: k,
    k,
    nodeX: 0,
    nodeY: 0,
    face: null,
    completedStrands: [],
    currentTarget: null,
    currentWaypoints: [],
  };

  clearHighlights(svg);
  clearStrandPreviews(svg);
  hideNodePreview(svg);
}

/** Handle a click on the board SVG */
export function handleBoardClick(
  svg: SVGSVGElement,
  board: BoardState,
  clientX: number,
  clientY: number,
): void {
  const pos = svgToBoard(svg, clientX, clientY);
  currentBoard = board;

  switch (state.phase) {
    case 'placeNode':
      handleNodeClick(pos.x, pos.y, board);
      break;
    case 'selectTarget':
      handleTargetClick(pos.x, pos.y, board);
      break;
    case 'drawPath':
      handlePathClick(pos.x, pos.y, board);
      break;
  }
}

/** Handle mouse/touch move for preview */
export function handleBoardHover(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): void {
  const pos = svgToBoard(svg, clientX, clientY);

  if (state.phase === 'placeNode') {
    showNodePreview(svg, pos.x, pos.y);
  } else if (state.phase === 'drawPath' && state.currentWaypoints.length > 0) {
    // Show preview line from last waypoint to cursor
    drawLivePolyline(svg, state.currentWaypoints, currentColor, { x: pos.x, y: pos.y });
  }
}

/** Undo the last waypoint in the current path */
export function undoLastWaypoint(): void {
  if (state.phase !== 'drawPath' || !currentSvg) return;

  if (state.currentWaypoints.length > 1) {
    state.currentWaypoints.pop();
    drawLivePolyline(currentSvg, state.currentWaypoints, currentColor, null);
  }
  onStateChange?.();
}

/** Undo the current strand target — go back to target selection */
export function undoTargetSelection(): void {
  if (!currentSvg || !currentBoard) return;
  if (state.phase !== 'drawPath' && state.phase !== 'selectTarget') return;

  state.phase = 'selectTarget';
  state.currentTarget = null;
  state.currentWaypoints = [];
  clearStrandPreviews(currentSvg);

  if (state.face) {
    const already = state.completedStrands.map(s => s.targetId);
    const nodePos = { x: state.nodeX, y: state.nodeY };
    const validTargets = getValidStrandTargets(state.face, currentBoard, already, nodePos);
    clearHighlights(currentSvg);
    highlightVertices(currentSvg, validTargets, currentBoard);
  }

  onStateChange?.();
}

/** Undo the last completed strand — remove it and go back to target selection */
export function undoLastStrand(): void {
  if (!currentSvg || !currentBoard) return;

  if (state.completedStrands.length > 0) {
    state.completedStrands.pop();
    state.phase = 'selectTarget';
    state.currentTarget = null;
    state.currentWaypoints = [];
    clearStrandPreviews(currentSvg);

    // Redraw remaining completed strands
    drawCompletedStrands(currentSvg, state.completedStrands, currentColor);

    if (state.face) {
      const already = state.completedStrands.map(s => s.targetId);
      const nodePos = { x: state.nodeX, y: state.nodeY };
      const validTargets = getValidStrandTargets(state.face, currentBoard, already, nodePos);
      clearHighlights(currentSvg);
      highlightVertices(currentSvg, validTargets, currentBoard);
    }
  }

  onStateChange?.();
}

/** Undo node placement — go back to placeNode phase */
export function undoNodePlacement(): void {
  if (!currentSvg) return;

  state.phase = 'placeNode';
  state.k = state.originalK;
  state.nodeX = 0;
  state.nodeY = 0;
  state.face = null;
  state.completedStrands = [];
  state.currentTarget = null;
  state.currentWaypoints = [];

  clearHighlights(currentSvg);
  hideNodePreview(currentSvg);
  clearStrandPreviews(currentSvg);

  onStateChange?.();
}

/** Cancel the current interaction entirely */
export function cancelInteraction(): void {
  if (currentSvg) {
    clearHighlights(currentSvg);
    hideNodePreview(currentSvg);
    clearStrandPreviews(currentSvg);
  }
  state = {
    phase: 'idle', originalK: 0, k: 0,
    nodeX: 0, nodeY: 0, face: null,
    completedStrands: [], currentTarget: null, currentWaypoints: [],
  };
}

/** Get current interaction state for UI display */
export function getInteractionState(): {
  phase: string;
  strandsDrawn: number;
  strandsNeeded: number;
  waypointCount: number;
} {
  return {
    phase: state.phase,
    strandsDrawn: state.completedStrands.length,
    strandsNeeded: state.k,
    waypointCount: state.currentWaypoints.length,
  };
}

// ── Internal handlers ──

function handleNodeClick(x: number, y: number, board: BoardState): void {
  if (!currentSvg) return;

  const result = validateNodePlacement(x, y, board);
  if (!result.valid || !result.face) return;

  const nodePos = { x, y };
  const validTargets = getValidStrandTargets(result.face, board, [], nodePos);
  if (validTargets.length === 0) return;

  // Auto-reduce k if needed
  if (validTargets.length < state.k) {
    state.k = validTargets.length;
  }

  state.nodeX = x;
  state.nodeY = y;
  state.face = result.face;
  state.phase = 'selectTarget';
  state.completedStrands = [];

  showNodePreview(currentSvg, x, y);
  highlightVertices(currentSvg, validTargets, board);

  onStateChange?.();
}

function handleTargetClick(x: number, y: number, board: BoardState): void {
  if (!currentSvg || !state.face) return;

  // Find nearest valid target vertex
  const already = state.completedStrands.map(s => s.targetId);
  const nodePos = { x: state.nodeX, y: state.nodeY };
  const validTargets = getValidStrandTargets(state.face, board, already, nodePos);

  let nearest: string | null = null;
  let nearestDist = Infinity;
  for (const vid of validTargets) {
    const v = board.vertices[vid];
    if (!v) continue;
    const d = Math.hypot(v.x - x, v.y - y);
    if (d < nearestDist && d < 0.5) {
      nearestDist = d;
      nearest = vid;
    }
  }
  if (!nearest) return;

  // Validate the target
  const result = validateStrand(
    { x: state.nodeX, y: state.nodeY },
    nearest, state.face, board, already,
  );
  if (!result.valid) return;

  // Enter path drawing mode
  state.currentTarget = nearest;
  state.phase = 'drawPath';
  state.currentWaypoints = [{ x: state.nodeX, y: state.nodeY }]; // start at node

  clearHighlights(currentSvg);

  // Highlight just the target vertex
  highlightVertices(currentSvg, [nearest], board);

  onStateChange?.();
}

function handlePathClick(x: number, y: number, board: BoardState): void {
  if (!currentSvg || !state.currentTarget || !state.face) return;

  const target = board.vertices[state.currentTarget];
  if (!target) return;

  // Check if click is near the target vertex — finish the path
  const distToTarget = Math.hypot(x - target.x, y - target.y);
  if (distToTarget < 0.4) {
    finishPath(board);
    return;
  }

  // Check the point is inside the circle
  if (x * x + y * y >= BOARD_RADIUS * BOARD_RADIUS) return;

  // Add waypoint
  state.currentWaypoints.push({ x, y });

  // Draw the current path
  drawLivePolyline(currentSvg, state.currentWaypoints, currentColor, null);

  onStateChange?.();
}

function finishPath(board: BoardState): void {
  if (!currentSvg || !state.currentTarget) return;

  const target = board.vertices[state.currentTarget];
  if (!target) return;

  // Complete the path to the target
  const fullPath = [...state.currentWaypoints, { x: target.x, y: target.y }];

  // Validate: no crossings with existing strands
  const result = validatePath(fullPath, board);
  // Check crossings against existing board strands
  if (!result.valid) {
    rejectPath(fullPath);
    return;
  }

  // Check crossings against other strands drawn this turn
  for (const sp of state.completedStrands) {
    for (let i = 0; i < fullPath.length - 1; i++) {
      for (let j = 0; j < sp.waypoints.length - 1; j++) {
        if (segmentsIntersect(fullPath[i], fullPath[i + 1], sp.waypoints[j], sp.waypoints[j + 1])) {
          rejectPath(fullPath);
          return;
        }
      }
    }
  }

  // Accept the strand
  state.completedStrands.push({
    targetId: state.currentTarget,
    waypoints: fullPath,
  });

  state.currentTarget = null;
  state.currentWaypoints = [];

  // Clear the in-progress path (dashed + solid live polyline)
  const layer = currentSvg.querySelector('g.interaction');
  if (layer) layer.querySelectorAll('.live-polyline').forEach(p => p.remove());

  // Redraw all completed strands so they stay visible
  drawCompletedStrands(currentSvg, state.completedStrands, currentColor);

  // Check if we've drawn enough strands
  if (state.completedStrands.length >= state.k) {
    completeMove();
  } else {
    // Go back to target selection for next strand
    state.phase = 'selectTarget';
    const already = state.completedStrands.map(s => s.targetId);
    const nodePos = { x: state.nodeX, y: state.nodeY };
    const validTargets = state.face
      ? getValidStrandTargets(state.face, board, already, nodePos)
      : [];

    if (validTargets.length === 0 && state.completedStrands.length >= 1) {
      state.k = state.completedStrands.length;
      completeMove();
    } else {
      clearHighlights(currentSvg);
      highlightVertices(currentSvg, validTargets, board);
      onStateChange?.();
    }
  }
}

/** Flash the path red, then restore the in-progress path + completed strands */
function rejectPath(fullPath: Array<{ x: number; y: number }>): void {
  if (!currentSvg) return;
  drawLivePolyline(currentSvg, fullPath, '#ff0000' as any, null);
  setTimeout(() => {
    if (currentSvg) {
      drawCompletedStrands(currentSvg, state.completedStrands, currentColor);
      drawLivePolyline(currentSvg, state.currentWaypoints, currentColor, null);
    }
  }, 400);
  onStateChange?.();
}

function completeMove(): void {
  if (!currentSvg || !state.face) return;

  const move: MoveInProgress = {
    nodeX: state.nodeX,
    nodeY: state.nodeY,
    face: state.face,
    strandPaths: [...state.completedStrands],
    k: state.k,
  };

  state.phase = 'idle';
  clearHighlights(currentSvg);
  hideNodePreview(currentSvg);
  clearStrandPreviews(currentSvg);

  onMoveComplete?.(move);
}

