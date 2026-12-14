/* The same wrapped green polygon is seen as a gift before its origin is traced. */
(() => {
 const A=window.PolyArt;
 const inside=svg=>svg.replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'');
 window.GiftStory={
  cover:()=>`<svg viewBox="0 0 820 285" aria-hidden="true" class="gift-cover-art">
   <path d="M100 252Q263 245 407 251T724 249" fill="none" stroke="#d8dcd3" stroke-width="2" stroke-linecap="round"/>
   <g transform="translate(111 91) scale(1.2)"><g class="gift-buyer">${inside(A.character('buyer'))}</g></g>
   <g transform="translate(246 141) scale(.78)"><g class="gift-choice-coin">${inside(A.coin())}</g></g>
   <path d="M289 115Q335 65 414 75" fill="none" stroke="#b7bdb4" stroke-width="2.2" stroke-dasharray="3 9" stroke-linecap="round"/>
   <g class="gift-display"><path d="M445 30Q535 26 650 32L653 239Q555 243 443 239Z" fill="#fff" stroke="#333" stroke-width="3.3" stroke-linejoin="round"/>
    <path d="M449 34Q552 30 640 35M450 234Q553 238 645 234" fill="none" stroke="#333" stroke-opacity=".18" stroke-width="1.4"/>
    <g transform="translate(474 49) scale(1.23)"><g class="gift-on-display">${inside(A.token())}</g></g>
    <path d="M484 219Q543 214 608 217" stroke="#b7bdb4" stroke-width="2.5" fill="none" stroke-linecap="round"/>
   </g>
   <g class="gift-spark" fill="none" stroke="#d4ae3f" stroke-width="3" stroke-linecap="round"><path d="M683 72L691 66M688 91L700 92M670 53L670 43"/></g>
  </svg>`,
  market:()=>`<svg viewBox="0 0 150 130" aria-hidden="true"><g transform="translate(50 10) scale(.75)">${inside(A.coin())}</g><path d="M18 62Q75 49 132 63L120 109Q76 119 29 108Z" fill="#fff6d9" stroke="#333" stroke-width="4" stroke-linejoin="round"/><path d="M20 63Q75 83 131 64M39 92Q73 99 111 92" fill="none" stroke="#333" stroke-width="3" stroke-linecap="round"/></svg>`
 };
})();
