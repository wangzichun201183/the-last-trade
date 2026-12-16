# The Last Trade · 最后一笔交易

**SDG 15 — Life on Land**

A hand-drawn, bilingual interactive story about how consumer demand fuels wildlife poaching. Follow money into a market, compare price and enforcement, and discover how buying decisions affect wildlife survival.

## Play

- [English](https://wangzichun201183.github.io/the-last-trade/)
- [简体中文](https://wangzichun201183.github.io/the-last-trade/zh.html)

## GitHub Pages

Publish this repository from **Settings → Pages → Deploy from a branch → main → / (root)**. All website files belong at the repository root, not inside an additional folder. GitHub will show the public website URL after deployment completes.

This is a static HTML/CSS/JavaScript project. No package installation, build service, API key, or backend is required. Asset and language links work under a GitHub Pages project subdirectory.

## Run locally

With Node.js installed, run `node server.cjs`, then visit http://127.0.0.1:4173/ or http://127.0.0.1:4173/zh.html.

## Source guide

- `index.html` / `zh.html`: English and Chinese entry points.
- `drag-app.js`: story flow, sliders and comparisons.
- `trade-model.js`: market, enforcement and reproduction rules.
- `poly-scene.js` / `free-life.js`: movement and capture animation.
- `poly-art.js` / `assets/`: layered hand-drawn characters.
- `i18n-zh.js`: Chinese translations; dynamic copy is bilingual in the JavaScript files.
- `fonts/`: local handwriting fonts and their license notices.

After editing static translations, run `node scripts/build-chinese.cjs`. To create self-contained offline editions, run `node export-offline.cjs`.

## Model and evidence

This is an educational model, not a forecast of real species extinction. Prices are illustrative; the maximum 85% interception rate is a model assumption. Comparisons begin with the same population and duration. Reducing demand complements enforcement, habitat protection and community-led conservation. Real-world evidence, limitations and source links appear at the end of the story.

## Credits

Interaction inspiration: Nicky Case's [The Evolution of Trust](https://ncase.me/trust/) and Vi Hart and Nicky Case's [Parable of the Polygons](https://ncase.me/polygons/). This project is not affiliated with those authors.

Fonts are subsets of LXGW WenKai under the SIL Open Font License 1.1; see `fonts/OFL.txt` and `fonts/NOTICE.txt`. Artwork is retained from the supplied project materials. No additional license for project code or artwork is granted by this README.

## CodeFest edition · 16 December 2026

The story addresses SDG target 15.7. Three buyers add 100 coins each to a common market before the first poacher arrives. The price and enforcement comparisons each cover six rounds. The separate stress test starts with 40 animals.

The stop-buying experiment saves the state immediately after the round 25 deposits. Both paths begin with 30 animals and 1,500 coins. At the end of round 64, 18 remain with continued demand and 36 with no further deposits. The optional chart in lesson.js follows the same paths through round 120. See trade-model.js for the arithmetic and the assumptions.

[Try both gifts](https://wangzichun201183.github.io/the-last-trade/#choice). Each trial resets the market, keeps the same starting population and runs for 12 rounds. Choosing the wildlife souvenir introduces a single offer of 400. Choosing the card adds nothing to the wildlife market. This is a separate short experiment, not another year in the main story.

The site runs locally in the browser. ChatGPT and Codex assisted with development. Neither a live AI service nor a user account is required to play. Real visitor outcomes have not been measured.

## Reproduce the presentation

Run these commands from the repository root with Node.js. No package installation is needed.

```sh
node tests/model.cjs
node tests/moving-target-capture-qa.cjs
```

The first script checks the market, the two comparisons, the saved state, and both gift choices for all 41 possible starting populations. The second uses a simulated clock and a small DOM fixture to check the net against a moving target at widths of 360 and 900 pixels. These checks cannot tell us what visitors understand.

### How a decision reaches the screen

```text
index.html or zh.html
  -> drag-app.js        reads the controls and selects the experiment
     -> trade-model.js  computes deposits, recruits, interceptions and births
     -> poly-scene.js   animates the chase and delivery
     -> lesson.js       compares two futures from one saved market
     -> ending-choice.js  lets the reader try both gifts
```

| Teaching choice | Why it matters |
| --- | --- |
| 40 animals | The initial population also sets habitat capacity. |
| 3 buyers | Each deposits the offered amount. With an offer of 100, the reward is 300. One payment alone cannot recruit a poacher. |
| 500 enforcement | This is the top of the slider. The default model intercepts 85% of attempts at that setting. Fractional progress carries over between attempts. |
| 3% birth rate parameter | The reproduction rule lets surviving populations grow slowly, subject to habitat capacity. A round has no fixed duration in years. |

Changing the interception ceiling from 85% to 95% to 100% leaves 0, 33 and 40 animals respectively after 120 rounds at the highest price and enforcement. These are illustrative outcomes. An extinction date or a real patrol success rate cannot be inferred from them.

### Decisions and AI assistance

The student chose the gift, shapes, shared pool and fair comparison, spotted the missed catch and requested a fix. ChatGPT helped develop the story and wording. Codex helped implement and test it. The earlier net aimed at a stale position. The revised animation tracks the moving animal, and the regression test checks the visible hoop before the count changes.
