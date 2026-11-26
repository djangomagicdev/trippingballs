# Les murs respirent

*une hallucination en dix mouvements*

**→ [djangomagicdev.github.io/trippingballs](https://djangomagicdev.github.io/trippingballs/)**

![Les murs respirent](assets/og.jpg)

Une œuvre audiovisuelle générative qui raconte un voyage psychédélique, de l’ingestion à l’intégration.
Tout est calculé en temps réel dans le navigateur — aucune image, aucune vidéo, aucun fichier son :
des shaders GLSL, une simulation de mycélium sur GPU et une bande-son synthétisée en Web Audio.

On choisit sa porte — **Psilocybe** (terre, lenteur, mycélium) ou **LSD-25** (lumière, géométrie, électricité) —
puis le temps se déroule tout seul. Deux voix accompagnent le voyage : un journal d’observation clinique
qui se tape à la machine, et une voix intérieure qui fond à l’écran.

## Les dix mouvements

| | Mouvement | Ce qui se passe à l’écran |
|---|---|---|
| I | Ingestion | Une chambre sombre, un papier peint 70s, une horloge qui fait tic-tac. Rien ne se passe. |
| II | Les murs respirent | Le motif gonfle sous le regard et respire au rythme du souffle de la bande-son. |
| III | Synesthésie | Marbrures fluides à triple déformation de domaine, irisations, traînées lumineuses. |
| IV | Géométrie sacrée | Un mandala log-polaire en éclosion infinie, ocelles de paon, fleur de vie. |
| V | Le tunnel | Un couloir sans fin tapissé d’yeux qui clignent et te suivent. L’horloge déraille. |
| VI | Le pic | Vol au cœur d’une fractale d’inversion sphérique (raymarching). |
| VII | Dissolution | Lumière blanche, interférences, le texte se disperse en poussière. T+∞. |
| VIII | Mycélium | Une simulation *physarum* de 131 000 agents sur GPU : tout est relié. |
| IX | Redescente | L’aube sur les collines, des spores dans la lumière. |
| X | Intégration | Le monde revient. Pas tout à fait le même. |

## Se laisser faire — ou pas

- **Défiler** (molette, glisser au doigt, flèches ↑ ↓) : voyager dans le temps
- **Cliquer / toucher** : faire des vagues — chaque clic joue une note
- **M** : couper le son · **F** : plein écran · **H** : masquer l’interface
- La chronologie à droite permet de sauter d’un mouvement à l’autre

Casque fortement recommandé (il y a un battement binaural et beaucoup de stéréo).

## Sous le capot

- **WebGL 2**, sans aucune dépendance ni étape de build : du HTML, du CSS et du JavaScript lisibles.
- Chaque scène est un fragment shader plein écran ; un passage de compositing assure les transitions
  « liquides » entre scènes, le retour vidéo (les *tracers*), l’aberration chromatique et les ondes au clic ;
  un dernier passage ajoute bloom, grain et vignettage.
- La résolution de rendu s’adapte toute seule à la puissance de la machine.
- Le mycélium est une simulation *physarum* (Jeff Jones, 2010) : agents dans une texture RGBA32F,
  dépôt par points additifs, diffusion et évaporation de la piste.
- Le son est entièrement synthétisé : drone, bruit rose « respirant » (son LFO fait aussi respirer les murs),
  battement binaural, nappes d’accords, cloches FM, horloge, gongs, réverbération à convolution générée.
- `prefers-reduced-motion` est respecté (mouvements et effets atténués).

```
index.html        la page
css/style.css     typographie, interface, animations
js/story.js       le récit, la chronologie, les courbes d’intensité
js/shaders.js     toutes les scènes GLSL + compositing
js/gl.js          petits utilitaires WebGL 2
js/physarum.js    la simulation de mycélium
js/audio.js       la bande-son générative
js/main.js        l’orchestration
```

Pour le lancer en local, n’importe quel serveur statique fait l’affaire (`python3 -m http.server`),
ou ouvrez simplement `index.html`. On peut aussi sauter directement à un instant du voyage :
`index.html?door=lsd&t=5.3` (`door` = `psi` ou `lsd`, `t` = mouvement, de 0 à 10).

## Avertissements

**Photosensibilité** — l’œuvre contient des effets visuels intenses et des motifs en mouvement ; elle est
déconseillée aux personnes photosensibles ou épileptiques. Les transitions sont lentes et rien ne clignote
volontairement, mais prudence.

**Fiction** — c’est une œuvre d’art. Aucune substance n’est nécessaire pour la vivre, ni recommandée, et
rien ici n’incite à consommer quoi que ce soit. Besoin d’en parler ? [Drogues Info Service](https://www.drogues-info-service.fr/),
0 800 23 13 13, gratuit et anonyme.

*Set & setting. Prends soin de toi, et des tiens.*
