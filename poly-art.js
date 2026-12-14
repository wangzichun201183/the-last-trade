/* The user's drawings, articulated with SVG crops without changing the source art. */
(function () {
  'use strict';
  const INK='#333333';
  // User-drawn transparent sprites keep the existing SVG layout and interaction contract.
  // The nested viewport removes transparent export margins without resampling the artwork.
  const handSprites={"buyer":{"width":1297,"height":1213,"bounds":[73,42,1135,1059]},"life":{"width":1293,"height":1217,"bounds":[71,58,1224,1135]},"seller-happy":{"width":1293,"height":1217,"bounds":[195,150,1168,1049]},"seller-neutral":{"width":1320,"height":1192,"bounds":[65,64,1206,1150]},"coin":{"width":1263,"height":1245,"bounds":[50,138,1204,1096]}};
  let drawingSerial=0;
  const parts={
    life:{limbs:[['M0 530H218L280 710L310 820H0Z',265,640],['M1045 365H1293V770H926Z',976,620],[[250,912,350,305],464,912],[[600,912,400,305],705,912]],eyes:[[424,447,90,86],[708,428,89,87]],mouth:[430,575,352,202],texture:[555,350,115,180]},
    buyer:{limbs:[['M0 375H331V665H0Z',331,506],['M945 335H1297V640H945Z',945,512],[[300,825,300,388],478,825],[[650,830,400,383],771,830]],eyes:[[506,458,88,96],[679,456,90,100]],mouth:[464,569,354,157],texture:[600,295,80,140]},
    'seller-neutral':{limbs:[['M0 440H433L298 685H0Z',393,520],['M875 385H1320V620H978Z',930,530],[[250,835,350,357],485,835],[[700,835,370,357],805,835]],eyes:[[521,448,90,90],[670,446,90,89]],mouth:[435,615,428,87],texture:[607,345,65,85]},
    'seller-happy':{limbs:[['M0 485H449L348 705H0Z',426,555],['M823 398H1293V635H949Z',894,555],[[365,815,255,402],532,815],[[700,815,325,402],795,815]],eyes:[[535,473,80,83],[666,467,87,85]],mouth:[497,570,306,135],texture:[615,380,55,85]}
  };
  const source=id=>{const path='assets/user-drawn/'+id+'.png';return window.TradeAssets?.[path]||path;};
  const rect=([x,y,width,height])=>`<rect x="${x}" y="${y}" width="${width}" height="${height}"/>`;
  const shape=value=>Array.isArray(value)?rect(value):`<path d="${value}"/>`;
  function sprite(id){const a=handSprites[id];return `<image href="${source(id)}" width="${a.width}" height="${a.height}"/>`;}
  function articulatedImage(id){
    const a=handSprites[id],p=parts[id],[left,top,right,bottom]=a.bounds,key='hand-'+(++drawingSerial),image=`<use href="#${key}-source"/>`;
    const scale=Math.min(112/(right-left),122/(bottom-top)),x=(120-(right-left)*scale)/2-left*scale,y=126-bottom*scale;
    const face=[...p.eyes,p.mouth],names=['poly-arm-left','poly-arm-right','poly-leg-left','poly-leg-right'];
    // Every crop uses the same source coordinates, including resized delivery assets.
    // Face patches sample clean paper texture from this drawing, revealed only by a blink or expression.
    const patches=face.map(box=>`<svg x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" viewBox="${p.texture.join(' ')}" preserveAspectRatio="none" overflow="hidden">${image}</svg>`).join('');
    const clips=p.limbs.map((part,i)=>`<clipPath id="${key}-limb-${i}">${shape(part[0])}</clipPath>`).join('');
    const limbs=p.limbs.map((part,i)=>`<g class="${names[i]}" style="--joint-x:${part[1]}px;--joint-y:${part[2]}px"><g clip-path="url(#${key}-limb-${i})">${image}</g></g>`).join('');
    const eyeX=p.eyes.reduce((sum,box)=>sum+box[0]+box[2]/2,0)/2,eyeY=p.eyes.reduce((sum,box)=>sum+box[1]+box[3]/2,0)/2;
    const mouthX=p.mouth[0]+p.mouth[2]/2,mouthY=p.mouth[1]+p.mouth[3]/2;
    return `<svg class="hand-sprite" data-hand-kind="${id.startsWith('seller')?'seller':id}" x="${x}" y="${y}" width="${a.width*scale}" height="${a.height*scale}" viewBox="0 0 ${a.width} ${a.height}" overflow="visible"><defs>${sprite(id).replace('<image ','<image id="'+key+'-source" ')}${clips}<clipPath id="${key}-eyes">${p.eyes.map(rect).join('')}</clipPath><clipPath id="${key}-mouth">${rect(p.mouth)}</clipPath><mask id="${key}-body" maskUnits="userSpaceOnUse" x="0" y="0" width="${a.width}" height="${a.height}" style="mask-type:luminance"><rect width="${a.width}" height="${a.height}" fill="white"/><g fill="black">${p.limbs.map(part=>shape(part[0])).join('')}${face.map(rect).join('')}</g></mask></defs>${patches}<g class="poly-body" mask="url(#${key}-body)">${image}</g><g class="poly-limbs">${limbs}</g><g class="poly-eyes hand-eyes" style="--eye-x:${eyeX}px;--eye-y:${eyeY}px"><g clip-path="url(#${key}-eyes)">${image}</g></g><g class="hand-mouth-motion" style="--mouth-x:${mouthX}px;--mouth-y:${mouthY}px"><g clip-path="url(#${key}-mouth)">${image}</g></g></svg>`;
  }
  function handImage(id,width=120,height=130){
    const a=handSprites[id],[left,top,right,bottom]=a.bounds;
    const margin=id==='coin'?3:4,availableWidth=width-margin*2,availableHeight=height-margin*2;
    const scale=Math.min(availableWidth/(right-left),availableHeight/(bottom-top));
    const w=(right-left)*scale,h=(bottom-top)*scale,x=(width-w)/2,y=height-margin-h;
    return '<svg x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" viewBox="'+[left,top,right-left,bottom-top].join(' ')+'" overflow="hidden">'+sprite(id)+'</svg>';
  }

  const colors={life:'#78bd69',seller:'#f4cf52',buyer:'#6baad8'};
  const lifePath='M60 13 L104 46 L86 99 L33 99 L14 46 Z';
  function ribbon() {
    return '<g class="parcel-ribbon" fill="none" stroke="#fff4cf" stroke-width="8" stroke-linejoin="round"><path d="M60 17 L60 97 M23 65 L96 65"/><path d="M60 44 C33 45 40 25 52 31 L60 44 C87 45 81 25 69 31 Z" stroke-width="5"/></g>';
  }
  function limbs(kind,mood) {
    const arms=kind==='seller'
      ? (mood==='sad'?['M34 62 Q19 68 20 80','M88 62 Q102 68 101 80']:['M34 62 Q20 58 15 68','M88 62 Q105 64 110 53'])
      : (mood==='sad'?['M22 62 Q8 68 10 80','M99 62 Q112 68 110 80']:['M22 61 Q10 58 7 68','M99 60 Q111 62 113 53']);
    return '<g class="poly-arm-left"><path d="'+arms[0]+'" fill="none"/></g>'+
      '<g class="poly-arm-right"><path d="'+arms[1]+'" fill="none"/></g>'+
      '<g class="poly-leg-left"><path d="M43 97 L40 117 L32 119" fill="none"/></g>'+
      '<g class="poly-leg-right"><path d="M77 97 L80 117 L89 118" fill="none"/></g>';
  }
  function face(mood) {
    const mouth=mood==='sad'?'M51 83 Q60 73 69 83':mood==='neutral'?'M54 80 Q60 83 66 80':'M51 77 Q60 90 69 77';
    return '<g class="poly-cheeks" fill="#fff0d5" opacity=".4" stroke="none"><ellipse cx="36" cy="73" rx="5" ry="3"/><ellipse cx="84" cy="73" rx="5" ry="3"/></g>'+
      '<g class="poly-eyes" fill="'+INK+'" stroke="none"><circle cx="45" cy="62" r="3.2"/><circle cx="76" cy="62" r="3.2"/></g>'+
      '<path class="poly-mouth" d="'+mouth+'" fill="none" stroke-width="3.2"/>';
  }
  function drawing(kind,mood) {
    const fill=colors[kind];
    const outline=kind==='life'
      ? '<path d="'+lifePath+'"/>'
      : kind==='seller'
        ? '<path d="M60 13 L109 99 L14 99 Z"/>'
        : '<path d="M23 24 L98 21 L101 98 L25 101 Z"/>';
    return '<g stroke="'+INK+'" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'+
      '<g class="poly-limbs">'+limbs(kind,mood)+'</g>'+
      '<g class="poly-body" fill="'+fill+'">'+outline+
        '<path class="poly-highlight" d="'+(kind==='life'?'M28 45 L57 24':kind==='seller'?'M49 43 L58 27':'M35 35 L57 34')+'" fill="none" stroke="#fff" opacity=".32" stroke-width="5"/>'+face(mood)+
      '</g></g>';
  }
  function character(kind,mood='happy') {
    if(!['life','seller','buyer'].includes(kind))kind='life';
    const id=kind==='seller'?(mood==='happy'?'seller-happy':'seller-neutral'):kind;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130" width="120" height="130" aria-hidden="true" focusable="false" class="poly-character poly-kind-'+kind+' mood-'+mood+' user-drawn-character">'+articulatedImage(id)+'</svg>';
  }
  function token() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130" width="120" height="130" aria-hidden="true" focusable="false" class="poly-token"><path d="'+lifePath+'" fill="'+colors.life+'" stroke="'+INK+'" stroke-width="4" stroke-linejoin="round"/>'+ribbon()+'</svg>';
  }
  function coin() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" focusable="false" class="poly-coin">'+handImage('coin',48,48)+'</svg>';
  }
  function morph() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 130" width="120" height="130" aria-hidden="true" focusable="false" class="poly-morph"><g class="morph-handdrawing">'+articulatedImage('life')+'</g><g class="morph-ribbon">'+token().replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'')+'</g></svg>';
  }
  function net() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 96" width="100" height="96" aria-hidden="true" focusable="false" class="poly-net"><path d="M72 35 L94 10" fill="none" stroke="#596c72" stroke-width="5" stroke-linecap="round"/><g transform="rotate(-12 44 54)" fill="none" stroke="#7e9ca8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="44" cy="54" rx="36" ry="29" fill="#dbe9ed" fill-opacity=".13" stroke-width="3.5"/><g stroke-width="1.7" opacity=".88"><path d="M12 41 Q44 53 76 41 M8 55 Q44 68 80 55 M15 71 Q44 81 73 71"/><path d="M26 29 Q15 54 26 79 M44 25 Q36 54 44 83 M62 29 Q70 54 62 79"/></g></g><path d="M89 10 L94 14" fill="none" stroke="#9eb4bb" stroke-width="3" stroke-linecap="round"/></svg>';
  }
  function hero() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 220" width="820" height="220" aria-hidden="true" focusable="false" class="poly-hero">'+
      '<g class="hero-life" transform="translate(65 20) scale(1.35)">'+character('life','happy')+'</g>'+
      '<g class="hero-seller" transform="translate(330 20) scale(1.35)">'+character('seller','neutral')+'</g>'+
      '<g class="hero-buyer" transform="translate(590 20) scale(1.35)">'+character('buyer','happy')+'</g>'+
      '<g transform="translate(531 97) scale(.34)">'+token()+'</g></svg>';
  }
  window.PolyArt=Object.freeze({character,coin,token,morph,net,hero});
}());
