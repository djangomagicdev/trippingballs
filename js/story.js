/* Les murs respirent — le récit, la chronologie et les courbes d'intensité. */
(function () {
  'use strict';
  const TB = (window.TB = window.TB || {});
  const NB = '\u202f'; // espace fine insécable
  const NBSP = '\u00a0';

  /* Keyframe helper: arr[i] is the value at the start of chapter i (t = i). */
  TB.kf = function (arr, t) {
    const n = arr.length - 1;
    const i = Math.max(0, Math.min(n, Math.floor(t)));
    const j = Math.min(i + 1, n);
    let f = t - i;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    f = f * f * (3 - 2 * f);
    return arr[i] + (arr[j] - arr[i]) * f;
  };

  /*
   * Each chapter: scene (shader), dur (seconds when left alone), clock (trip minutes),
   * pos (text placement), voice (inner voice, 3 lines), log (clinical observer).
   * voice / log may be split per door: { p: psilocybe, l: LSD }.
   */
  const chapters = [
    {
      id: 'ingestion', title: 'Ingestion', scene: 'walls', dur: 24, clock: [0, 35], pos: 'c',
      voice: ['Rien ne se passe.', 'Tu attends.', 'Peut-être que ça ne marche pas sur toi.'],
      log: {
        p: 'T+00:00 — Ingestion. Pièce calme, lumière basse, musique douce. Aucun effet notable. Le sujet regarde ses mains.',
        l: 'T+00:00 — Un carré de papier sous la langue. Goût de rien. Aucun effet notable. Le sujet regarde ses mains.',
      },
    },
    {
      id: 'murs', title: 'Les murs respirent', scene: 'walls', dur: 36, clock: [35, 65], pos: 'l',
      voice: ['Attends.', 'Le mur…', 'le mur respire.'],
      log: 'T+00:35 — Bâillements, légère euphorie. Les motifs du papier peint ondulent au rythme de la respiration du sujet.',
    },
    {
      id: 'synesthesie', title: 'Synesthésie', scene: 'marble', dur: 40, clock: [65, 100], pos: 'r',
      voice: {
        p: ['Les couleurs ont un goût.', 'Le violet est sucré,', 'et j’entends le vert.'],
        l: ['Les couleurs ont un son.', 'Le rose est aigu,', 'le bleu sent la pluie.'],
      },
      log: 'T+01:05 — Saturation chromatique. Traînées lumineuses derrière chaque geste. Le sujet rit sans pouvoir expliquer pourquoi.',
    },
    {
      id: 'geometrie', title: 'Géométrie sacrée', scene: 'mandala', dur: 44, clock: [100, 140], pos: 'c',
      voice: ['Ferme les yeux.', 'Tout était déjà là,', 'derrière tes paupières.'],
      log: 'T+01:40 — Visions géométriques, yeux fermés. Symétries d’ordre six, puis huit, puis douze. Le sujet' + NBSP + ': «' + NB + 'c’est d’une logique parfaite' + NB + '».',
    },
    {
      id: 'tunnel', title: 'Le tunnel', scene: 'tunnel', dur: 40, clock: [140, 190], pos: 'l', glitch: true,
      voice: ['Ça fait combien de temps' + NB + '?', 'Une minute. Mille ans.', 'Les yeux ne te veulent aucun mal.'],
      log: 'T+02:20 — Perte de la notion du temps. Le sujet demande l’heure trois fois en deux minutes. Puis une quatrième.',
    },
    {
      id: 'pic', title: 'Le pic', scene: 'fractal', dur: 50, clock: [190, 250], pos: 'c',
      voice: ['Il n’y a pas de fond.', 'Il n’y a pas de bord.', 'Il n’y a plus de toi.'],
      log: 'T+03:10 — Pic des effets. Communication verbale impossible. Respiration ample, pouls régulier. Le sujet sourit.',
    },
    {
      id: 'dissolution', title: 'Dissolution', scene: 'light', dur: 36, clock: 'inf', pos: 'c', dissolve: true, glitchLog: true,
      voice: ['Tu n’es pas dans l’univers.', 'Tu es l’univers', 'qui se regarde, un instant.'],
      log: 'T+∞ — ',
    },
    {
      id: 'mycelium', title: 'Mycélium', scene: 'mycelium', dur: 50, clock: [280, 360], pos: 'r',
      voice: {
        p: ['Sous la forêt,', 'les champignons se parlent.', 'Tout est relié. Toi aussi.'],
        l: ['Chaque pensée est un fil.', 'Chaque fil mène à quelqu’un.', 'Tout est relié. Toi aussi.'],
      },
      log: 'T+04:40 — Retour progressif du langage. Le sujet parle de «' + NB + 'réseau' + NB + '», de «' + NB + 'racines' + NB + '», de sa grand-mère. Larmes. Sourire.',
    },
    {
      id: 'redescente', title: 'Redescente', scene: 'dawn', dur: 40, clock: [360, 480], pos: 'l',
      voice: ['Le monde revient,', 'un peu plus doux', 'qu’avant.'],
      log: 'T+06:00 — Les effets s’estompent. Fatigue douce, grande clarté. Le sujet réclame une orange et la trouve «' + NB + 'incroyable' + NB + '».',
    },
    {
      id: 'integration', title: 'Intégration', scene: 'dawn', dur: 40, clock: [480, 600], pos: 'c', hideAt: 0.5,
      voice: ['Tu rentres.', 'Mais une fenêtre', 'est restée ouverte.'],
      log: 'T+08:00 — Fin des observations. Le sujet dort. Rêves en couleur.',
    },
  ];

  TB.STORY = {
    roman: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'],
    chapters: chapters,

    /* Visual curves — value at the start of each chapter (t = 0 … 10). */
    kf: {
      //          I     II    III   IV    V     VI    VII   VIII  IX    X     end
      intensity: [0.00, 0.20, 0.45, 0.62, 0.78, 0.92, 1.00, 0.55, 0.32, 0.18, 0.12],
      feedback:  [0.00, 0.10, 0.55, 0.45, 0.45, 0.50, 0.30, 0.18, 0.22, 0.12, 0.10],
      chroma:    [0.00, 0.12, 0.40, 0.45, 0.55, 0.70, 0.30, 0.22, 0.16, 0.10, 0.08],
      warp:      [0.00, 0.40, 0.70, 0.55, 0.70, 0.90, 0.60, 0.40, 0.35, 0.20, 0.15],
      bloom:     [0.25, 0.30, 0.45, 0.55, 0.60, 0.70, 0.45, 0.85, 0.55, 0.45, 0.40],
      sat:       [0.80, 0.92, 1.10, 1.10, 1.05, 1.10, 0.90, 1.05, 1.00, 1.00, 1.00],
    },

    /* Sound curves — same indexing. */
    audio: {
      drone:    [0.34, 0.40, 0.44, 0.46, 0.48, 0.52, 0.44, 0.40, 0.34, 0.28, 0.25],
      droneCut: [200,  260,  420,  600,  700,  900,  700,  500,  380,  300,  260],
      breath:   [0.10, 0.32, 0.10, 0.06, 0.06, 0.08, 0.16, 0.06, 0.08, 0.06, 0.05],
      pad:      [0.00, 0.35, 0.80, 0.90, 0.85, 1.00, 1.10, 0.85, 0.75, 0.60, 0.50],
      padCut:   [500,  700,  1400, 2200, 2400, 3200, 4200, 2000, 1500, 1100, 900],
      binaural: [0.020, 0.025, 0.030, 0.030, 0.030, 0.035, 0.030, 0.025, 0.020, 0.020, 0.020],
      beat:     [7.0,  6.5,  6.0,  5.5,  5.0,  4.0,  3.5,  6.0,  8.0,  10.0, 10.0],
      bells:    [0.00, 0.05, 0.45, 0.65, 0.55, 0.90, 0.45, 0.50, 0.30, 0.12, 0.08],
      tick:     [0.55, 0.30, 0.00, 0.00, 0.40, 0.25, 0.00, 0.00, 0.00, 0.00, 0.00],
      reverb:   [0.60, 0.70, 0.80, 0.85, 0.85, 0.95, 1.10, 0.90, 0.80, 0.75, 0.70],
      chordDur: [16,   15,   12,   11,   11,   10,   16,   13,   15,   17,   18],
    },
  };
})();
