# jayveersinh-raj.github.io

A 3D story you scroll through. A winged seed follows a river from a kite-filled Gujarat morning to frozen Innopolis, through a canyon of a hundred alphabets, a forest of neural networks and up into the Milky Way, past a night sky of skills, then grows into a banyan where visitors can plant trees.

Built with [three.js](https://threejs.org) and [Vite](https://vite.dev). There are no image or model files: the whole world is generated in code, so the site is about 240 KB compressed.

## Run it

```bash
npm install
npm run dev
```

## Change the words

All the text is in [`index.html`](index.html), including the "Short version" panel. Projects are the `<article class="project">` blocks; there is one tree for each of the six, coloured by `TREE_COLORS` in [`src/world/forest.js`](src/world/forest.js).

Skills are the lists in `<section id="skills">`. Add or remove an `<li>` and its star, its label and the "Short version" follow. Each group can hold up to 24.

If you use Gujarati letters that are not on the page yet, the trimmed font in `src/fonts` needs regenerating, or they fall back to a system font.

## Where things are

| File | What it does |
| --- | --- |
| `src/main.js` | Turns scroll position into story time; form, buttons, planted trees |
| `src/world/index.js` | Camera path, render loop, automatic quality |
| `src/world/palette.js` | Sky, light and fog for each chapter |
| `src/world/path.js` | The river's course and the shape of the land |
| `src/world/lands.js` | Gujarat and Innopolis |
| `src/world/voices.js` | The PolyGuard gate and letters |
| `src/world/forest.js` | Project trees |
| `src/world/cosmos.js` | The sky river and the electron cloud |
| `src/world/stars.js` | The skill constellations |
| `src/world/home.js` | The banyan island and planting |

## Good to know

- **Speed.** The text shows first and the 3D loads after it. Sharpness is set by timing the visitor's own graphics chip.
- **No 3D?** Browsers without WebGL get a plain page with the same content. Add `?plain` to the address to see it.
- **Reduced motion.** If the visitor's system asks for less motion, the camera jumps between still views.

## Deploy

Pushing to `main` builds and publishes through GitHub Actions. This needs **Settings → Pages → Source → GitHub Actions** to be selected once.

The site before this one, an HTML5 UP template, is kept in the history under the tag `old-site`.

The font is [Anek Gujarati](https://github.com/EkType/Anek) by Ek Type, under the SIL Open Font License (`src/fonts/LICENSE.txt`).
