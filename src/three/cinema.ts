/** Global cinematic state shared by the 3D scene (mutable, not React state). */
export const cinema = {
  timeScale: 1,
  slowUntil: 0,
  slowScale: 0.22,
  shake: 0,
  flash: 0,
  lightning: 0,
};

export function slowMo(ms = 650, scale = 0.22) {
  cinema.slowUntil = performance.now() + ms;
  cinema.slowScale = scale;
  cinema.timeScale = scale;
}

export function shake(amount = 0.25) {
  cinema.shake = Math.max(cinema.shake, amount);
}

export function flash(amount = 1) {
  cinema.flash = Math.max(cinema.flash, amount);
}

/** Scaled, clamped frame delta for anything that should obey slow-motion. */
export const sdt = (delta: number) => Math.min(delta, 0.05) * cinema.timeScale;

/** Called once per frame by the scene. */
export function tickCinema(delta: number) {
  const d = Math.min(delta, 0.05);
  const now = performance.now();
  if (now < cinema.slowUntil) cinema.timeScale = cinema.slowScale;
  else cinema.timeScale += (1 - cinema.timeScale) * Math.min(1, d * 5);
  cinema.shake = Math.max(0, cinema.shake - d * 0.9);
  cinema.flash = Math.max(0, cinema.flash - d * 2.5);
  cinema.lightning = Math.max(0, cinema.lightning - d * 2.2);
}
