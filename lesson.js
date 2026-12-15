/* Optional deep dive. Both curves are sampled from the same model used by the story. */
(() => {
  'use strict';
  function install() {
    const zh = window.TradeI18n?.language === 'zh';
    const T = (en, cn) => zh ? cn : en;
    const trend = window.TradeRules.demandTrend();
    const x = n => 38 + n * 4.3, y = n => 184 - n * 4;
    const line = values => values.map((n, i) => x(trend.rounds[i]) + ',' + y(n)).join(' ');
    const caption = T('Buying continues or stops in round 25', '第 25 轮起，继续买还是停止买？');
    const labels = [T('Keep buying', '继续买'), T('Stop buying', '停止买')];
    const table = [trend.keep, trend.stop].map((row,i)=>'<tr><th scope="row">'+labels[i]+'</th>'+row.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('');
    const body = [
      T('I chose 40 animals so each one fits on screen. The habitat holds 40. A shared 0–500 scale makes the two sliders easy to compare. Both use fictional units.', '为了让每个生命在屏幕上都看得清，起点和环境容量设为 40。两条滑条都用 0 到 500，方便比较。数值是教学设定。'),
      T('Three buyers each offer 100 coins. The first reward costs 300, so the third payment attracts one poacher. A higher offer increases both the deposits and the reward. A blocked order is cancelled. Only a delivery earns a payment.', '三位买家各出 100。第一笔报酬需要 300，所以第三笔钱到账时才吸引到一位偷猎者。提高出价会增加投入和报酬。被拦下的订单会取消，只有交货才能领钱。'),
      T('The reward is 275 plus a quarter of the offer, rounded to a whole coin. After the first poacher, each extra 650 minus half the offer attracts another. The market has to cover every reward. At a price of 500, three deposits total 1,500 and attract three poachers.', '每份报酬为 275 加上出价的四分之一，取整。第一人来到后，资金每增加（650 减去出价的一半），再吸引一人。市场须付得起全部报酬。出价 500 时，三位买家共投入 1,500，吸引三位偷猎者。'),
      T('At full enforcement the model stops about 85% of attempts over time. I chose 85% to test a strong but imperfect barrier. The evidence page also compares 95% and 100%.', '监管拉满时，模型长期拦下约 85% 的尝试。我用 85% 模拟严格但有疏漏的监管。可在现实记录页查看其他假设。'),
      T('The gift comparison starts a new, empty market with the same surviving population for both gifts. One buyer offers 400 for the wildlife souvenir or puts nothing into this market for the card. There are no patrols or further deposits during the 12 rounds.', '结尾两种选择从相同的幸存数量和空市场开始。只有一位买家，买野生动物制品投入 400，买贺卡则没有钱进入这个市场。两边都观察 12 轮，没有巡护，也没有后续投入。'),
      T('With at least two survivors, births accumulate each round at 0.03 × population × (1 − population / 40). A whole unit adds one animal. Birth timing can change a short trial by one animal. A round has no real time scale.', '至少有两个幸存者才可能繁衍。每轮累积 0.03 × 种群数量 ×（1 − 种群数量 / 40），满 1 增加一个新生命。出生时点会让短期结果相差一个生命。轮次不对应现实中的年份。')
    ];
    const html = '<section class="rule-notes"><h3>'+caption+'</h3><p>'+T('Both settings start at 500. The same 30 animals and 1,500 coins are present when the two paths split. Only new payments change.', '出价和监管起初均为 500。分支起点相同，都有 30 个生命、1,500 枚金币。唯一的区别是之后是否有新钱进入。')+'</p>'+
      '<svg class="trend-ink" viewBox="0 0 620 222" aria-hidden="true"><g fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="M38 18V184H555" stroke="#566155" stroke-width="2"/><path d="M145.5 20V184" stroke="#959f93" stroke-dasharray="5 5" stroke-width="2"/><polyline stroke="#287347" stroke-width="5" points="'+line(trend.stop)+'"/><polyline stroke="#bc4334" stroke-width="5" stroke-dasharray="9 7" points="'+line(trend.keep)+'"/></g><g font-size="20" fill="#303830"><text x="4" y="30">40</text><text x="15" y="190">0</text><text x="38" y="211">0</text><text x="132" y="211">25</text><text x="531" y="211">120</text><text x="565" y="36" fill="#287347">'+trend.stop.at(-1)+'</text><text x="565" y="185" fill="#bc4334">'+trend.keep.at(-1)+'</text></g></svg>'+
      '<table><caption>'+T('Animals left by round','各轮结束时的野外生命')+'</caption><thead><tr><th>'+T('Round','轮次')+'</th>'+trend.rounds.map(n=>'<th scope="col">'+n+'</th>').join('')+'</tr></thead><tbody>'+table+'</tbody></table>'+
      '<h3>'+T('Rules of the simulation','模拟规则')+'</h3>'+body.map(v=>'<p>'+v+'</p>').join('')+'</section>';
    document.querySelectorAll('[data-rule-book]').forEach(el=>{el.innerHTML=html;});
  }
  window.TradeLesson = {install};
})();
