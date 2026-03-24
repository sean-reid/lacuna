// ── SVG animations for strand drawing and lacuna sealing ──

/** Animate a strand path being drawn (stroke-dashoffset reveal) */
export function animateStrandDraw(path: SVGPathElement, durationMs = 300): Promise<void> {
  return new Promise(resolve => {
    const length = path.getTotalLength();
    path.style.strokeDasharray = `${length}`;
    path.style.strokeDashoffset = `${length}`;
    path.style.transition = 'none';

    // Force reflow
    path.getBoundingClientRect();

    path.style.transition = `stroke-dashoffset ${durationMs}ms cubic-bezier(0.25, 0.1, 0.25, 1)`;
    path.style.strokeDashoffset = '0';

    setTimeout(resolve, durationMs);
  });
}

/** Animate a lacuna seal (fade in fill + subtle pulse) */
export function animateLacunaSeal(element: SVGElement, durationMs = 500): Promise<void> {
  return new Promise(resolve => {
    element.style.opacity = '0';
    element.style.transition = 'none';

    // Force reflow
    element.getBoundingClientRect();

    element.style.transition = `opacity ${durationMs}ms ease-out`;
    element.style.opacity = '1';

    // Add a subtle scale pulse
    element.classList.add('lacuna-pulse');
    setTimeout(() => {
      element.classList.remove('lacuna-pulse');
      resolve();
    }, durationMs + 200);
  });
}

/** Animate score change (bump effect) */
export function animateScoreBump(element: HTMLElement): void {
  element.classList.remove('score-bump');
  // Force reflow
  element.getBoundingClientRect();
  element.classList.add('score-bump');
  setTimeout(() => element.classList.remove('score-bump'), 400);
}

/** Animate a token reveal (flip effect) */
export function animateTokenReveal(element: HTMLElement, durationMs = 250): Promise<void> {
  return new Promise(resolve => {
    element.classList.add('token-reveal');
    setTimeout(() => {
      element.classList.remove('token-reveal');
      resolve();
    }, durationMs);
  });
}
