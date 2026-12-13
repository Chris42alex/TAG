/**
 * How many real pixels to draw per arena unit, so the picture is sharp on this screen.
 * Between 1.5 (smooth edges) and 2.5 (more would cost phones too much).
 */
export const RENDER_SCALE = Math.min(
  2.5,
  Math.max(1.5, (window.devicePixelRatio * Math.max(window.screen.width, window.screen.height)) / 1280),
);

export const FONT = '"Arial Rounded MT Bold", Nunito, system-ui, sans-serif';
