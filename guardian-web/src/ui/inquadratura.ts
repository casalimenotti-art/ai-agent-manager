// Inquadratura comune tra l'entrata (accensione3d) e il Centro (ThreeBrain): il nucleo deve restare grande uguale.
const TAN_MEZZO_FOV = Math.tan((42 / 2) * Math.PI / 180); // entrambe le camere hanno fov 42

/** Distanza della camera dell'entrata: in verticale si allontana perché la sfera entri intera. */
export const distanzaEntrata = (w: number, h: number) => (w / h < 1 ? 3.4 / Math.max(w / h, 0.55) * 0.85 : 3.4);

/** Raggio in px della sfera dell'entrata (raggio medio 0.99, camera alta 0.42) a fine volo in una finestra w×h. */
export const raggioEntrataPx = (w: number, h: number) =>
  (h / 2) * Math.tan(Math.asin(0.99 / Math.hypot(distanzaEntrata(w, h), 0.42))) / TAN_MEZZO_FOV;

/** Scala che dà a una sfera di raggio `r`, vista da `d` in un riquadro alto `hRiquadro`, un raggio di `px` sullo schermo. */
export const scalaPerRaggioPx = (px: number, hRiquadro: number, r: number, d: number) =>
  (d * Math.sin(Math.atan((px / (hRiquadro / 2)) * TAN_MEZZO_FOV))) / r;
