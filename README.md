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

GitHub Pages export prepared on 2026-12-14 from the existing published website source.

## Experience update · 2026-12-14

The main story follows a purchase, a controlled price comparison, an enforcement comparison, a maximum-offer and maximum-enforcement scenario, an earlier stop-buying branch, two real-world evidence panels, and a final choice. The enforcement comparison reuses a valid earlier baseline. Free experiments and further evidence remain optional. Stopping earlier is part of the main story and compares two choices from the same saved state over 40 rounds. Saved comparison results can be reopened without rerunning and stay visible until the reader closes them or continues. Preview never changes wildlife; settings stay locked during a run. Model assumptions are distinguished from empirical sources.

Real user testing is pending. [Bilingual five-person test kit](https://wangzichun201183.github.io/the-last-trade/user-test.html) · [Blank anonymous results sheet](./user-test-results.csv). Automated checks do not substitute for participant feedback.

## 2026-12-14 及时停止购买

主线加入明确标注的早期分支：从第 25 轮投入后的同一存档开始，保留 30 个生命、1500 示意币、过去损失和繁殖进度。监管同为 500，分别模拟继续购买与停止新增购买，各 40 轮。默认规则下留下 18 与 36 个生命；停止购买后仍有一次旧资金支持的捕猎，之后新增 7 个生命，余额 300 不足以支付下一次捕猎。原灭绝时间线不被复活。动画与跳过使用相同规则。

现实证据页的可选假设检查由同一引擎计算：出价与监管均为 500，初始 40 个生命，120 轮，拦截上限分别为 85%、95%、100% 时留下 0、33、40 个生命。100% 仅是理想边界，所有参数未经现实数据拟合，不是现实预测。

测试任务与空白记录增加早期存档、旧资金、复活误解及假设敏感性检查。真实用户测试仍待开展，不声称已验证观众理解。


结尾补充：停止购买的对比现在支持主动回看、收起和 Escape 关闭，不重跑模拟。中央时间线标明第 25 轮共同起点、第 64 轮比较终点、各运行 40 轮；若此前已看到灭绝，也会标出那次归零的实际轮次。自动流程去掉不买拖放框，金币直接收回买家身边并消失。

