// GENERATED from src/buddy by tools/buddy/build.mjs. Edit src/buddy, then run it again.
"use strict";(()=>{var ei=Object.defineProperty;var ti=(e,t,n)=>t in e?ei(e,t,{enumerable:!0,configurable:!0,writable:!0,value:n}):e[t]=n;var g=(e,t,n)=>ti(e,typeof t!="symbol"?t+"":t,n);var E=Math.PI/180,Y=(e,t,n)=>Math.min(n,Math.max(t,e)),je=(e,t,n)=>e+(t-e)*n;function J(e,t,n){let r=Y((n-e)/(t-e||1),0,1);return r*r*(3-2*r)}function I(e,t,n,r){return e<=0||e>=t?0:Math.min(J(0,n,e),J(0,r,t-e))}function Xe(e,t,n){let r=(e-t)/n;return r<=0||r>=1?0:r<.38?J(0,.38,r):J(0,.62,1-r)}var N=class{constructor(t=0){this.value=t;g(this,"velocity",0)}step(t,n,r){if(n<=0)return this.value;let o=this.value-t,a=this.velocity+r*o,s=Math.exp(-r*n);return this.value=t+(o+a*n)*s,this.velocity=(a-r*(o+a*n))*s,this.value}set(t){this.value=t,this.velocity=0}};function hr(e){let t=e>>>0;return()=>{t=t+1831565813>>>0;let n=t;return n=Math.imul(n^n>>>15,n|1),n^=n+Math.imul(n^n>>>7,n|61),((n^n>>>14)>>>0)/4294967296}}var jt=["ray","iris"],dr=["glass","matte","clay","chrome","hologram","line","cartoon","pencil","pixel"],mr=["lens","aurora","tide","dusk","rose","ember","gold","moss","mono","accent"],mn=["pill","round","wide","dot"],pn=["none","crop","bob","waves","pony","bun","long"],Ke=["head","face","neck","back","hand"],fn=["head","shoulders","waist","hips","torso","arms","legs","limbs","hands"],Bt=["look","ink","silver","snow","brown","red","orange","gold","green","blue","violet","pink"],pr={music:!1,guide:!1,focus:!1,party:!1,falling:null,air:null,day:null};var Lt=Object.freeze({leftEye:0,rightEye:0,smile:0,glow:.7,glowWidth:.45,shading:0,lens:.35,size:1}),gn={yaw:25*Math.PI/180,pitch:17*Math.PI/180,roll:3.5*Math.PI/180};function Ce(){return{yaw:0,pitch:0,roll:0,lift:0,lean:0,blinkL:0,blinkR:0,smile:0,squint:0,wide:0,glow:0,energy:0,iris:0,armL:0,foreL:0,armR:0,foreR:0,handL:0,handR:0,hop:0,sway:0,crouch:0,mouth:0,gustX:0,gustY:0,look:null,lookWeight:0}}function fr(e,t){return e.yaw+=t.yaw,e.pitch+=t.pitch,e.roll+=t.roll,e.lift+=t.lift,e.lean+=t.lean,e.blinkL=Math.max(e.blinkL,t.blinkL),e.blinkR=Math.max(e.blinkR,t.blinkR),e.smile=Math.max(e.smile,t.smile),e.squint=Math.max(e.squint,t.squint),e.wide+=t.wide,e.glow+=t.glow,e.energy+=t.energy,e.iris=Math.max(e.iris,t.iris),e.armL+=t.armL,e.foreL+=t.foreL,e.armR+=t.armR,e.foreR+=t.foreR,e.handL=Math.max(e.handL,t.handL),e.handR=Math.max(e.handR,t.handR),e.hop+=t.hop,e.sway+=t.sway,e.crouch=Math.max(e.crouch,t.crouch),e.mouth=Math.max(e.mouth,t.mouth),e.gustX+=t.gustX,e.gustY+=t.gustY,t.look&&t.lookWeight>=e.lookWeight&&(e.look=t.look,e.lookWeight=t.lookWeight),e}var ht={arm:.14,fore:2.5,front:1,grip:1},_t={arm:.34,fore:-1.9,front:1,grip:0},ke="none",ot="auto",yn=[{id:"cap",slot:"head",label:"Cap",line:"A plain cap."},{id:"beanie",slot:"head",label:"Beanie",line:"For cold mornings."},{id:"tophat",slot:"head",label:"Top hat",line:"For Showtime."},{id:"crown",slot:"head",label:"Crown",line:"For a very good day."},{id:"party",slot:"head",label:"Party hat",line:"For when something is done."},{id:"halo",slot:"head",label:"Halo",line:"A ring of light."},{id:"headphones",slot:"head",label:"Headphones",line:"For Lens Music.",many:!0},{id:"bow",slot:"head",label:"Bow",line:"A bow, a little to one side."},{id:"antenna",slot:"head",label:"Antenna",line:"For listening."},{id:"flower",slot:"head",label:"Flower",line:"One flower, by the ear."},{id:"wizard",slot:"head",label:"Wizard hat",line:"For Lens Magic."},{id:"cowboy",slot:"head",label:"Cowboy hat",line:"A wide brim, turned up at the sides.",own:"brown"},{id:"straw",slot:"head",label:"Straw hat",line:"For the sun.",own:"gold"},{id:"beret",slot:"head",label:"Beret",line:"For painting a backdrop."},{id:"chef",slot:"head",label:"Chef's hat",line:"For when something is cooking.",own:"snow"},{id:"hardhat",slot:"head",label:"Hard hat",line:"For building things. The lamp works.",own:"gold"},{id:"graduate",slot:"head",label:"Mortarboard",line:"For passing something.",own:"gold"},{id:"propeller",slot:"head",label:"Propeller cap",line:"It doesn't fly."},{id:"nightcap",slot:"head",label:"Nightcap",line:"For late nights."},{id:"santa",slot:"head",label:"Santa hat",line:"For December.",own:"red"},{id:"antlers",slot:"head",label:"Antlers",line:"For a walk in the snow.",many:!0},{id:"earmuffs",slot:"head",label:"Earmuffs",line:"Soft, and warm.",many:!0},{id:"headband",slot:"head",label:"Headband",line:"For a good run."},{id:"blossoms",slot:"head",label:"Flower crown",line:"Fresh every morning."},{id:"sprout",slot:"head",label:"Sprout",line:"Something is growing.",own:"green"},{id:"cat",slot:"head",label:"Cat ears",line:"They hear a tin from two rooms away.",many:!0},{id:"bunny",slot:"head",label:"Bunny ears",line:"One of them never stays up.",many:!0,own:"snow"},{id:"horns",slot:"head",label:"Horns",line:"Small ones. It stays polite.",many:!0,own:"red"},{id:"helmet",slot:"head",label:"Helmet",line:"For a long way up, where there is no air.",own:"snow"},{id:"cloud",slot:"head",label:"Cloud",line:"A small one of its own.",own:"snow"},{id:"glasses",slot:"face",label:"Glasses",line:"Round frames.",many:!0},{id:"shades",slot:"face",label:"Shades",line:"For light themes.",many:!0},{id:"monocle",slot:"face",label:"Monocle",line:"One lens. Fitting."},{id:"square",slot:"face",label:"Square glasses",line:"For the small print.",many:!0},{id:"hearts",slot:"face",label:"Heart glasses",line:"Everything looks kinder.",many:!0,own:"pink"},{id:"stars",slot:"face",label:"Star glasses",line:"For Showtime, front row.",many:!0,own:"gold"},{id:"visor",slot:"face",label:"Visor",line:"Dark glass, and one line of light."},{id:"goggles",slot:"face",label:"Goggles",line:"For snow, and for going fast.",many:!0},{id:"mask",slot:"face",label:"Party mask",line:"Nobody will know."},{id:"patch",slot:"face",label:"Eye patch",line:"For life at sea.",own:"ink"},{id:"nose",slot:"face",label:"Red nose",line:"It lights the way.",own:"red"},{id:"moustache",slot:"face",label:"Moustache",line:"Curled at both ends.",own:"ink"},{id:"whiskers",slot:"face",label:"Whiskers",line:"They go with the ears.",many:!0},{id:"plaster",slot:"face",label:"Plaster",line:"A small scrape. It's fine.",own:"snow"},{id:"scarf",slot:"neck",label:"Scarf",line:"Once round, one end hanging."},{id:"bowtie",slot:"neck",label:"Bow tie",line:"For dressing up."},{id:"tie",slot:"neck",label:"Tie",line:"For work."},{id:"pendant",slot:"neck",label:"Pendant",line:"A small lens with the cloud in it."},{id:"medal",slot:"neck",label:"Medal",line:"For getting to the end."},{id:"pearls",slot:"neck",label:"Pearls",line:"One row, all the same size.",many:!0},{id:"garland",slot:"neck",label:"Garland",line:"A ring of flowers, for warm places."},{id:"bell",slot:"neck",label:"Bell",line:"You always know where it is.",own:"red"},{id:"bandana",slot:"neck",label:"Bandana",line:"Folded, and tied at the back.",own:"red"},{id:"badge",slot:"neck",label:"Badge",line:"A star, pinned to the chest.",own:"gold"},{id:"lanyard",slot:"neck",label:"Lanyard",line:"For a day of talks."},{id:"camera",slot:"neck",label:"Camera",line:"For Snip.",own:"ink"},{id:"cape",slot:"back",label:"Cape",line:"It hangs to the shins."},{id:"backpack",slot:"back",label:"Backpack",line:"For Lens on the move."},{id:"wings",slot:"back",label:"Wings",line:"Small ones. They open and close.",many:!0},{id:"butterfly",slot:"back",label:"Butterfly wings",line:"Large ones, in the look's colours.",many:!0},{id:"guitar",slot:"back",label:"Guitar",line:"For Lens Music.",own:"orange"},{id:"jetpack",slot:"back",label:"Jetpack",line:"For quick errands."},{id:"satchel",slot:"back",label:"Satchel",line:"For carrying files about.",own:"brown"},{id:"tail",slot:"back",label:"Tail",line:"A fox's. It sways.",own:"orange"},{id:"shell",slot:"back",label:"Shell",line:"Home, wherever it is.",own:"green"},{id:"surfboard",slot:"back",label:"Surfboard",line:"For the first warm day."},{id:"skis",slot:"back",label:"Skis",line:"For the first snow.",many:!0},{id:"magnifier",slot:"hand",label:"Magnifier",line:"A lens of its own, for searching.",hold:{arm:.14,fore:2.5,front:1,grip:1}},{id:"mug",slot:"hand",label:"Mug",line:"For long work.",hold:{arm:.34,fore:-1.9,front:1,grip:0}},{id:"balloon",slot:"hand",label:"Balloon",line:"It drifts a little.",hold:{arm:.3,fore:.34,front:0,grip:1}},{id:"wand",slot:"hand",label:"Wand",line:"For Lens Magic.",hold:{arm:.15,fore:2.3,front:1,grip:1}},{id:"lantern",slot:"hand",label:"Lantern",line:"A little light for dark themes.",hold:{arm:.34,fore:.5,front:0,grip:1}},{id:"book",slot:"hand",label:"Book",line:"For the Guide.",hold:{arm:.22,fore:-.86,front:1,grip:0}},{id:"phone",slot:"hand",label:"Phone",line:"For Lens Mobile.",hold:{arm:.5,fore:2.5,front:1,grip:1}},{id:"microphone",slot:"hand",label:"Microphone",line:"For Voice.",hold:{arm:.95,fore:2.68,front:1,grip:1}},{id:"brush",slot:"hand",label:"Paintbrush",line:"For Backdrop Lab.",hold:ht},{id:"pencil",slot:"hand",label:"Pencil",line:"For notes.",own:"gold",hold:ht},{id:"controller",slot:"hand",label:"Controller",line:"For games.",hold:_t},{id:"popcorn",slot:"hand",label:"Popcorn",line:"For a film.",own:"red",hold:_t},{id:"trophy",slot:"hand",label:"Trophy",line:"First place.",own:"gold",hold:ht},{id:"flag",slot:"hand",label:"Flag",line:"It waves.",hold:{arm:.6,fore:2.2,front:0,grip:1}},{id:"flowers",slot:"hand",label:"Flowers",line:"Picked for you.",many:!0,hold:{arm:.3,fore:-2.14,front:1,grip:1}},{id:"teddy",slot:"hand",label:"Teddy",line:"A small bear with a bow.",own:"brown",hold:_t},{id:"icecream",slot:"hand",label:"Ice cream",line:"Two scoops.",own:"pink",hold:ht},{id:"coconut",slot:"hand",label:"Coconut",line:"With a straw and an umbrella.",hold:_t},{id:"umbrella",slot:"hand",label:"Umbrella",line:"For rain on the Top Bar.",hold:{arm:.2,fore:2.65,front:1,grip:1}},{id:"pumpkin",slot:"hand",label:"Pumpkin",line:"A bucket for sweets, lit inside.",own:"orange",hold:{arm:.34,fore:.5,front:0,grip:1}},{id:"gift",slot:"hand",label:"Present",line:"For whoever is nearest.",own:"red",hold:_t},{id:"cane",slot:"hand",label:"Candy cane",line:"Peppermint.",own:"red",hold:ht},{id:"globe",slot:"hand",label:"Snow globe",line:"One tree, always snowing.",own:"red",hold:_t},{id:"sparkler",slot:"hand",label:"Sparkler",line:"For the last night of the year.",hold:ht}];var gr={head:{label:"Follows Lens",line:"Headphones with music, a nightcap asleep, a party hat for good news. For the weather, a beanie or a straw hat."},face:{label:"Follows Lens",line:"For the weather: shades on a hot, clear day."},neck:{label:"Follows Lens",line:"For the weather: a scarf when it's cold out."},hand:{label:"Follows Lens",line:"A magnifier while Lens thinks, a wand while it works, a book with the Guide, a mug in a Focus session, an umbrella in rain."}},br=e=>e in gr?gr[e]:null,ct=(e,t,n={})=>({id:e,slot:"hand",label:t,line:"",hold:ht,...n}),yr=[1,2,3,4,5,6],ni=[ct("heads","Coin",{own:"gold",toss:!0}),ct("tails","Coin",{own:"gold",toss:!0}),...yr.flatMap(e=>[ct(`dice${e}`,"Die",{toss:!0}),...yr.filter(t=>t>=e).map(t=>ct(`dice${e}${t}`,"Dice",{many:!0,toss:!0}))]),ct("rock","Rock",{own:"silver"}),ct("paper","Paper"),ct("scissors","Scissors",{many:!0})],Xt=new Map(yn.map(e=>[e.id,e])),wr=new Map(ni.map(e=>[e.id,e]));function bn(e){return wr.get(e)??null}var kr=e=>Xt.has(e)||wr.has(e);function xr(e){return yn.filter(t=>t.slot===e)}function vr(e,t){return t===ke?!0:t===ot?br(e)!==null:Xt.get(t)?.slot===e}function Ot(){return{head:"look",face:"look",neck:"look",back:"look",hand:"look"}}var oi={ink:[.1,.11,.14],silver:[.6,.62,.67],snow:[.93,.94,.96],brown:[.55,.36,.23],red:[.86,.2,.22],orange:[.95,.5,.16],gold:[.93,.74,.22],green:[.22,.68,.42],blue:[.2,.46,.92],violet:[.52,.36,.9],pink:[.94,.42,.68]};function Sr(e,t,n){let r=e.wearColour[t];return r==="look"?n:oi[r]}function Mr(e,t,n){let r=e.wearColour[t],o=Xt.get(e.wear[t])?.own??"look",a=r==="look"||r===o?Xt.get(n)?.own??"look":r;return{...e,wear:{...e.wear,[t]:n},wearColour:{...e.wearColour,[t]:a}}}function ri(){return{head:ke,face:ke,neck:ke,back:ke,hand:ke}}function Pt(){return{...ri(),head:ot,face:ot,neck:ot,hand:ot}}var Ar={head:({asleep:e,around:t})=>e?"nightcap":t.party?"party":t.music?"headphones":t.day?"party":t.falling==="snow"||t.air==="cold"?"beanie":t.air==="hot"?"straw":ke,face:({asleep:e,around:t})=>!e&&t.air==="hot"?"shades":ke,neck:({around:e})=>e.falling==="snow"||e.air==="cold"?"scarf":ke,hand:({magic:e,asleep:t,around:n})=>t?ke:e==="thinking"?"magnifier":e==="acting"?"wand":n.guide?"book":n.focus?"mug":n.day?{birthday:"balloon",newyear:"sparkler"}[n.day]:n.falling==="rain"?"umbrella":ke},ai=Object.keys(Ar);function uo(e,t){let n={...e.wear};for(let o of ai)n[o]===ot&&(n[o]=Ar[o](t));let r=t.prop?bn(t.prop):null;return r?{...e,wear:{...n,hand:r.id},wearColour:{...e.wearColour,hand:r.own??"look"}}:{...e,wear:n}}function Rr(e){let t=Xt.get(e.wear.hand)??bn(e.wear.hand);return t&&t.slot==="hand"?t:null}var si=.12,Kt=.34;function ii(e){let t=Y(e/Kt,0,1)-1;return 1+2.4*t*t*t+1.4*t*t}var dt=class{constructor(t){this.id=t;g(this,"size",1);g(this,"t",Kt)}step(t,n,r=!1){let o=this.id;if(r)return this.id=t,this.size=1,this.t=Kt,o!==t;if(t!==o){if(this.size=kr(o)?Math.min(1,this.size)-n/si:0,this.size>0)return!1;this.id=t,this.t=0}else this.t<Kt&&(this.t+=n);return this.size=this.t<Kt?ii(this.t):1,o!==this.id}},wn=class{constructor(t,n){g(this,"size",{head:1,face:1,neck:1,back:1,hand:1});g(this,"places");g(this,"from");g(this,"version",-1);g(this,"want");g(this,"shown");this.from=t,this.shown=this.want=uo(t,n);let{head:r,face:o,neck:a,back:s,hand:u}=this.want.wear;this.places={head:new dt(r),face:new dt(o),neck:new dt(a),back:new dt(s),hand:new dt(u)}}step(t,n,r,o){let a=!1;(t!==this.from||n.version!==this.version)&&(this.want=uo(t,n),this.from=t,this.version=n.version,a=!0);for(let d of Ke)this.places[d].step(this.want.wear[d],r,o)&&(a=!0),this.size[d]=this.places[d].size;if(!a)return;let{head:s,face:u,neck:l,back:c,hand:h}=this.places;this.shown={...this.want,wear:{head:s.id,face:u.id,neck:l.id,back:c.id,hand:h.id}}}};function Tr({step:e,levels:t},n){let r=n/e;if(!(r>=0)||r>=t.length)return null;let o=Math.floor(r),a=r-o,s=t[o]*(1-a)+(t[o+1]??0)*a;return Math.min(1,Math.max(0,s/100))}var $e={ray:{neck:.073,slope:[.201,.302,.128],shoulder:[.25,.242],chest:[.338,.204,.174],waist:[.622,.193,.293],hips:[.805,.219,.118],upperArm:.345,foreArm:.274,armThick:[.063,.06,.039],hand:.205,hip:[.119,.896],thigh:.391,shin:.447,legThick:[.111,.074,.078,.049],stance:.159,foot:.203},iris:{neck:.064,slope:[.2,.274,.12],shoulder:[.226,.242],chest:[.335,.184,.172],waist:[.6,.158,.27],hips:[.805,.204,.118],upperArm:.338,foreArm:.268,armThick:[.052,.049,.033],hand:.186,hip:[.112,.896],thigh:.391,shin:.447,legThick:[.102,.064,.067,.042],stance:.138,foot:.182}},H={palm:[.223,.049,.302,.229],fingers:[[.476,-.01,.171],[.756,.052,.134],[.99,.262,.08]],thumb:[[.244,.232,.109],[.656,.383,.063]],grip:.4,fist:{fingers:[[.6,.03,.176],[.655,.15,.146]],thumb:[.5,.3,.092]}},ne={heel:[-.005,.498,.276],ball:[.32,.261],toes:[.542,.177],sole:1.01},ho=.2,Er=.18,Br=.55,Lr=.12,ze=.174,Ue=-.049,mt=.28,q={shoulderL:0,elbowL:1,wristL:2,shoulderR:3,elbowR:4,wristR:5,hipL:6,kneeL:7,ankleL:8,hipR:9,kneeR:10,ankleR:11,handL:12,handR:13,footL:14,footR:15},_r=16;function pt(){return{joints:new Float32Array(_r*2),torso:new Float32Array(12),shoulderX:0,drop:0,headX:0,headY:0,thumbs:[1,1],ground:[0,0,0,0]}}var li=.99995;function Or(e){let t=(e.thigh+e.shin)*li,n=e.stance-e.hip[0];return e.hip[1]+Math.sqrt(t*t-n*n)}function mo(e){return Or(e)+e.foot*ne.sole}var Jt=(e,t,n)=>Math.min(n,Math.max(t,e)),co=70*(Math.PI/180),ui=3.5;function ci(e,t=0){let n=Jt(t,0,1),r=Math.sin(co)*(1-n),o=Math.cos(co)+(1-Math.cos(co))*n,a=(Math.cos(e)*r-Math.sin(e)*o)/Math.hypot(r,o);return Jt(a*ui,-1,1)}function kn(e,t,n=pt()){let r=e.sway,o=e.bodyShift,a=e.breath,s=Jt(e.crouch,0,1),u=e.crouch*ho-e.hop,l=r+o;n.shoulderX=l,n.drop=u,n.headX=r,n.headY=u;let c=n.torso;c.set([r*.92+o,t.chest[0]+u-a*.003,t.chest[1]+a*.003,t.chest[2]+a*.004],0),c.set([r*.78+o*.6,t.waist[0]+u,t.waist[1],t.waist[2]],4);let h=r*.6+o*.3;c.set([h,t.hips[0]+u,t.hips[1],t.hips[2]],8);let d=n.joints,m=(x,w,k)=>{d[x*2]=w,d[x*2+1]=k},p=t.thigh*(1-Er*s),f=t.shin*(1-Er*s);for(let x of[-1,1]){let w=x<0,k=w?e.armL:e.armR,y=k+(w?e.foreL:e.foreR),b=Jt(w?e.handL:e.handR,0,1),v=t.upperArm*(1-Br*b),A=t.foreArm*(1-Lr*b),_=l+x*t.shoulder[0],P=t.shoulder[1]+u-a*.004,U=_+x*Math.sin(k)*v,T=P+Math.cos(k)*v,R=x*Math.sin(y),M=Math.cos(y),K=U+R*A,pe=T+M*A,re=t.hand*H.grip;m(w?q.shoulderL:q.shoulderR,_,P),m(w?q.elbowL:q.elbowR,U,T),m(w?q.wristL:q.wristR,K,pe),m(w?q.handL:q.handR,K+R*re,pe+M*re),n.thumbs[w?0:1]=ci(y,b);let ee=h+x*t.hip[0],he=t.hip[1]+u,Me=x*t.stance,Ae=Or(t)-e.hop,Ee=Me-ee,Be=Ae-he,S=Math.hypot(Ee,Be)||1e-6,G=Ee/S,Q=Be/S,ue=p+f,ae,fe;if(S>=ue)ae=ee+G*S*(p/ue),fe=he+Q*S*(p/ue);else{let $=(p*p-f*f+S*S)/(2*S),we=Math.sqrt(Math.max(p*p-$*$,0)),Le=Q,Ne=-G;Le*x<0&&(Le=-Le,Ne=-Ne),ae=ee+G*$+Le*we,fe=he+Q*$+Ne*we}m(w?q.hipL:q.hipR,ee,he),m(w?q.kneeL:q.kneeR,ae,fe),m(w?q.ankleL:q.ankleR,Me,Ae),m(w?q.footL:q.footR,Me+x*ne.toes[0]*t.foot,Ae+(ne.sole-ne.toes[1])*t.foot)}return n.ground[0]=0,n.ground[1]=mo(t),n.ground[2]=t.stance+(ne.toes[0]+ne.toes[1])*t.foot+.14,n.ground[3]=Jt(e.hop/mt,0,1),n}function Pr(e,t,n,r,o=0,a="out"){let s=e.upperArm*(1-Br*o),u=e.foreArm*(1-Lr*o)+e.hand*H.grip,l=(n-t*e.shoulder[0])*t,c=r-e.shoulder[1],h=Math.hypot(l,c);if(h>s+u||h<Math.abs(s-u))return null;let d=Math.atan2(l,c),m=Math.acos((s*s+h*h-u*u)/(2*s*h)),p=a==="in"?d+m:(d<0?d+Math.PI*2:d)-m,f=Math.atan2(l-Math.sin(p)*s,c-Math.cos(p)*s)-p;return{arm:p,fore:Math.atan2(Math.sin(f),Math.cos(f))}}var xe={chest:.82,waist:.88,hips:.8,slope:.92};function xn(e,t,n=new Float32Array(_r)){let r=t.joints,o=(a,s,u)=>{let l=Math.hypot(r[s*2]-r[a*2],r[s*2+1]-r[a*2+1]);return Math.sqrt(Math.max(u*u-l*l,0))};n.fill(0);for(let a of[!0,!1]){let s=a?q.shoulderL:q.shoulderR,u=a?q.elbowL:q.elbowR,l=a?q.wristL:q.wristR,c=a?q.handL:q.handR,h=o(s,u,e.upperArm),d=h+o(u,l,e.foreArm);n[u]=h,n[l]=d;let m=Math.hypot(r[l*2]-r[u*2],r[l*2+1]-r[u*2+1])||1e-6;n[c]=d+(d-h)/m*e.hand*H.grip;let p=a?q.hipL:q.hipR,f=a?q.kneeL:q.kneeR;n[f]=o(p,f,e.thigh)}return n}var ft=[{id:"blink",label:"Blink",group:"eyes",key:"B",seconds:.24},{id:"blinkTwice",label:"Blink twice",group:"eyes",key:"V",seconds:.62},{id:"winkLeft",label:"Wink left",group:"eyes",key:"Q",seconds:.95},{id:"winkRight",label:"Wink right",group:"eyes",key:"E",seconds:.95},{id:"squint",label:"Squint",group:"eyes",key:"X",seconds:1.8},{id:"surprised",label:"Surprised",group:"eyes",key:"O",seconds:1.5},{id:"smile",label:"Smile",group:"face",key:"S",seconds:2},{id:"laugh",label:"Laugh",group:"face",key:"F",seconds:2.2},{id:"think",label:"Think",group:"face",key:"K",seconds:3},{id:"listen",label:"Listen",group:"face",key:"L",seconds:3.2},{id:"yawn",label:"Yawn",group:"face",key:"Y",seconds:3.2},{id:"tilt",label:"Tilt",group:"head",key:"T",seconds:1.8},{id:"nod",label:"Nod",group:"head",key:"N",seconds:1.3},{id:"shake",label:"Shake",group:"head",key:"H",seconds:1.4},{id:"lookAround",label:"Look around",group:"head",key:"A",seconds:3.2},{id:"peek",label:"Peek",group:"head",key:"I",seconds:2.4},{id:"pat",label:"Head pat",group:"head",key:"8",seconds:3.2},{id:"hello",label:"Wave hello",group:"body",key:"G",seconds:2.4},{id:"point",label:"Point",group:"body",key:"P",seconds:2.2},{id:"shrug",label:"Shrug",group:"body",key:"U",seconds:1.8},{id:"cheer",label:"Cheer",group:"body",key:"C",seconds:2.2},{id:"clap",label:"Clap",group:"body",key:"M",seconds:2.4},{id:"dance",label:"Dance",group:"body",key:"D",seconds:4.4},{id:"bow",label:"Bow",group:"body",key:"W",seconds:2.4},{id:"salute",label:"Salute",group:"body",key:"6",seconds:1.9},{id:"jump",label:"Jump",group:"body",key:"J",seconds:1.5},{id:"stretch",label:"Stretch",group:"body",key:"R",seconds:3},{id:"doze",label:"Doze off",group:"rest",key:"7",seconds:4.6},{id:"sleep",label:"Sleep",group:"rest",key:"Z",seconds:1/0}];var hi=new Map(ft.map(e=>[e.id,e])),_l=new Map(ft.map(e=>[e.key,e]));function Mn(e){return hi.get(e)}var Ge=Math.PI*2,Je=(e,t,n,r)=>{let o=$e.ray;for(let a=1;a>.3;a-=.02){let s=Pr(o,1,o.shoulder[0]+(e-o.shoulder[0])*a,o.shoulder[1]+(t-o.shoulder[1])*a,n,r);if(s)return{...s,front:n}}return{arm:ze,fore:Ue,front:0}},Ir=Je(.07,.11,1,"in"),Dr=Je(.21,-.14,0,"out"),vn=Je(.2,.6,1,"in"),di=Je(.02,.39,1,"in"),mi=Je(.06,.06,1,"in"),pi=Je(.17,-.2,1,"out"),fi=Je(.05,.54,1,"in"),Cr=Je(.2,.34,1,"in"),Fr=Je(.03,.34,1,"in");function le(e,t,n,r){let o=(n.arm-ze)*r,a=(n.fore-Ue)*r,s=(n.front??0)*r;t==="L"?(e.armL+=o,e.foreL+=a,e.handL=Math.max(e.handL,s)):(e.armR+=o,e.foreR+=a,e.handR=Math.max(e.handR,s))}function Hr(e,t){let n=Ce(),r=Mn(e).seconds;if(t<=0||t>=r)return n;switch(e){case"blink":n.blinkL=n.blinkR=Xe(t,0,r);break;case"blinkTwice":n.blinkL=n.blinkR=Math.max(Xe(t,0,.22),Xe(t,.34,.26));break;case"winkLeft":case"winkRight":{let o=I(t,r,.14,.32),a=e==="winkLeft";a?(n.blinkL=o,n.blinkR=.18*o):(n.blinkR=o,n.blinkL=.18*o),n.roll=(a?6:-6)*E*o,n.smile=.3*o,n.lift=.008*o;break}case"squint":{let o=I(t,r,.22,.4);n.squint=.8*o,n.lean=.045*o,n.pitch=-3*E*o;break}case"surprised":{let o=I(t,r,.07,.6);n.wide=.3*o,n.pitch=7*E*o,n.lift=.03*o,n.lean=-.05*o,n.glow=.5*o,n.energy=.5*o;break}case"smile":{let o=I(t,r,.2,.45);n.smile=o,n.pitch=4*E*o,n.roll=3*E*Math.sin(2.6*t)*o,n.lift=.012*o,n.glow=.12*o;break}case"laugh":{let o=I(t,r,.18,.5),a=Math.sin(Ge*4.2*t);n.smile=o,n.squint=.35*o,n.pitch=(9+2*a)*E*o,n.lift=(.008+.009*a)*o,n.crouch=.1*(.5+.5*a)*o,n.mouth=(.55+.3*a)*o,n.roll=4*E*Math.sin(2.1*t)*o,n.glow=.2*o,n.energy=.4*o,le(n,"R",fi,I(t,r,.3,.5));break}case"yawn":{let o=I(t,r,.9,.9);n.mouth=I(t-.35,r-.9,.7,.6),n.squint=.75*o,n.blinkL=n.blinkR=.82*I(t-.5,r-1.1,.5,.6),n.pitch=10*E*o,n.lift=.014*o,n.roll=-4*E*o,n.glow=-.15*o,le(n,"R",mi,I(t-.25,r-.6,.6,.6));break}case"think":{let o=I(t,r,.3,.5);n.look={x:.5,y:.6},n.lookWeight=o,n.roll=-5*E*o,n.squint=.25*o,n.iris=o,n.energy=.7*o,n.glow=(.2+.2*Math.sin(5.5*t))*o,le(n,"R",Ir,I(t,r,.45,.5));break}case"listen":{let o=I(t,r,.25,.45);n.lean=.07*o,n.roll=-7*E*o,n.wide=.05*o,n.glow=(.15+.3*(.5+.5*Math.sin(4.6*t)))*o,le(n,"R",Dr,I(t,r,.4,.5));break}case"hello":{let o=I(t,r,.16,.5),a=I(t,r,.3,.45);le(n,"R",{arm:1.35,fore:1.5+.4*Math.sin(Ge*2.1*t)*I(t,r,.5,.5)},a),n.roll=-5*E*o,n.sway=-.012*o,n.smile=J(.1,.5,t)*o,n.lift=.02*o,n.wide=.08*o,n.glow=.25*o,n.energy=.4*o;break}case"point":{let o=I(t,r,.28,.45);le(n,"R",{arm:1.78,fore:.02},o),n.look={x:.9,y:.1},n.lookWeight=o,n.sway=.018*o,n.roll=-3*E*o;break}case"shrug":{let o=I(t,r,.2,.45);for(let a of["L","R"])le(n,a,{arm:.32,fore:1.2},o);n.lift=-.022*o,n.roll=7*E*o,n.squint=.2*o,n.pitch=3*E*o;break}case"cheer":{let o=I(t,r,.16,.5),a=Math.abs(Math.sin(Ge*1.1*t));for(let s of["L","R"])le(n,s,{arm:2.62,fore:.22+.12*a},o);n.hop=.07*a*I(t,r,.2,.7),n.smile=o,n.pitch=5*E*o,n.glow=.3*o,n.energy=.6*o;break}case"clap":{let o=I(t,r,.22,.4),a=Math.cos(Ge*2.3*t),s=.3+1.05*a,u={arm:je(Fr.arm,Cr.arm,s),fore:Y(je(Fr.fore,Cr.fore,s),-2.65,2.65),front:1};for(let l of["L","R"])le(n,l,u,o);n.smile=o,n.pitch=3*E*o,n.lift=-.008*a*o,n.roll=3*E*Math.sin(3*t)*o,n.glow=.2*o,n.energy=.4*o;break}case"dance":{let o=I(t,r,.35,.6),a=Ge*1.05*t,s=Math.sin(a);n.sway=.055*s*o,n.roll=-7*E*s*o,n.hop=.03*Math.abs(Math.cos(a))*o,n.crouch=.22*Math.abs(s)*o,le(n,"L",{arm:.85+.5*s,fore:1.2-.35*s},o),le(n,"R",{arm:.85-.5*s,fore:1.2+.35*s},o),n.smile=.8*o,n.energy=.7*o,n.glow=.15*o;break}case"bow":{let o=I(t,r,.5,.6);le(n,"R",di,I(t,r,.35,.5)),n.pitch=-27*E*o,n.lift=-.035*o,n.crouch=.14*o,n.lean=.09*o,n.blinkL=n.blinkR=.85*J(.3,.7,o);break}case"salute":{let o=I(t,r,.16,.4);le(n,"R",pi,I(t,r,.22,.35)),n.look={x:0,y:.12},n.lookWeight=.9*o,n.lift=.02*o,n.pitch=3*E*o;break}case"jump":{let o=I(t,.42,.2,.14),a=t>.36&&t<1.02?Math.sin(Math.PI*(t-.36)/.66):0,s=I(t-.98,.5,.08,.36);n.crouch=Math.max(.85*o,.6*s),n.hop=mt*a;let u=J(.25,.5,t)*(1-J(.95,1.3,t));for(let l of["L","R"])le(n,l,{arm:2.3,fore:.3},u);n.wide=.15*a,n.smile=.6*u,n.lift=.01*a;break}case"stretch":{let o=I(t,r,.7,.8);for(let a of["L","R"])le(n,a,{arm:2.78,fore:.12},o);n.pitch=9*E*o,n.hop=.025*o,n.sway=.03*Math.sin(Ge*t/r)*o,n.squint=.7*o,n.smile=.3*o;break}case"tilt":{let o=I(t,r,.28,.45);n.roll=15*E*o,n.yaw=-5*E*o,n.pitch=2*E*o,n.wide=.05*o;break}case"nod":{let o=I(t,r,.12,.35);n.pitch=-10*E*Math.sin(Ge*1.9*t)*o,n.blinkL=n.blinkR=.12*o;break}case"shake":{let o=I(t,r,.12,.4);n.yaw=14*E*Math.sin(Ge*2.1*t)*o,n.squint=.25*o;break}case"lookAround":{let o;t<.45?o=-J(0,.45,t):t<1.25?o=-1:t<1.8?o=-1+2*J(1.25,1.8,t):t<2.6?o=1:o=1-J(2.6,3.2,t),n.look={x:.85*o,y:.05},n.lookWeight=I(t,r,.15,.35),n.blinkL=n.blinkR=Xe(t,1.3,.22);break}case"peek":{let o=I(t,r,.35,.5);n.sway=.085*o,n.roll=17*E*o,n.yaw=-9*E*o,n.lean=.09*o,n.lift=-.01*o,n.crouch=.3*o,le(n,"L",{arm:.62,fore:.3},o),n.look={x:0,y:.08},n.lookWeight=.8*o,n.wide=.16*o,n.blinkL=n.blinkR=Xe(t,1.2,.24);break}case"pat":return An(Math.sin(Ge*.6*t),I(t,r,.35,.7));case"doze":{let o=I(t,3.4,1.7,.12),a=I(t-3.3,1.2,.08,.8);n.blinkL=n.blinkR=Math.max(J(0,.8,o),Xe(t,3.95,.2)),n.pitch=(-15*J(.35,1,o)+8*a)*E,n.roll=5*E*o,n.lift=-.016*o+.02*a,n.wide=.22*a,n.glow=-.3*o+.3*a,n.energy=-.25*o;break}case"sleep":break}return n}function An(e,t){let n=Ce();return n.look={x:.1*e,y:0},n.lookWeight=t,n.smile=t,n.roll=-13*E*e*t,n.pitch=-5*E*t,n.lift=.012*t,n.sway=.02*e*t,n.glow=.3*t,n.energy=.35*t,n}function Nr(e){let t=Ce(),n=J(0,1.3,e);return t.blinkL=t.blinkR=n,t.pitch=(-13+1.6*Math.sin(1.05*e))*E*n,t.roll=5*E*n,t.lift=-.018*n,t.glow=-.5*n,t.energy=-.45*n,t}var Sn={done:1.2,error:1};function po(e,t){let n=Ce();if(t<0)return n;switch(e){case"idle":break;case"thinking":{let r=J(0,.4,t);n.look={x:.45+.12*Math.sin(.6*t),y:.55},n.lookWeight=.85*r,n.roll=(-4+1.5*Math.sin(.9*t))*E*r,n.squint=.2*r,n.iris=r,n.energy=.8*r,n.glow=(.15+.15*Math.sin(4*t))*r,le(n,"R",Ir,J(.1,.7,t));break}case"acting":{let r=J(0,.4,t);n.look={x:.25*Math.sin(1.3*t),y:-.35},n.lookWeight=.8*r,n.lean=.04*r,n.pitch=-4*E*r,n.squint=.15*r,n.iris=.7*r,n.energy=1.1*r,n.glow=.1*r;let o=J(.1,.6,t);le(n,"L",{...vn,fore:vn.fore+.1*Math.sin(9*t)},o),le(n,"R",{...vn,fore:vn.fore+.1*Math.sin(9*t+2)},o);break}case"waiting":{let r=J(0,.35,t);n.look={x:0,y:.12},n.lookWeight=.9*r,n.wide=.12*r,n.lift=(.014+.006*Math.sin(2.2*t))*r,n.roll=4*E*Math.sin(.7*t)*r,n.glow=(.2+.25*(.5+.5*Math.sin(2.4*t)))*r;let o=t%3.2;n.blinkL=n.blinkR=Math.max(Xe(o,2.4,.2),Xe(o,2.7,.22)),le(n,"R",{arm:2.05,fore:.62+.06*Math.sin(2.2*t)},J(.05,.6,t));break}case"done":{let r=Sn.done,o=I(t,r,.12,.4);n.smile=o,n.pitch=-9*E*Math.sin(Math.PI*Math.min(1,t/.55))*o,n.glow=.3*o,n.energy=.6*o;for(let a of["L","R"])le(n,a,{arm:2.5,fore:.3},o);n.hop=t<r?.045*Math.sin(Math.PI*t/r):0;break}case"error":{let r=Sn.error,o=I(t,r,.1,.35);n.yaw=9*E*Math.sin(Ge*2.4*t)*o,n.squint=.45*o,n.pitch=-3*E*o,n.glow=-.2*o,n.energy=-.3*o;for(let a of["L","R"])le(n,a,{arm:.42,fore:1},o);break}}return n}function $r(e,t,n=1/0){let r=Ce();if(t<0)return r;if(e==="listening"){let o=J(0,.35,t);r.lean=.06*o,r.roll=-6*E*o,r.wide=.07*o,r.look={x:0,y:.06},r.lookWeight=.75*o,r.glow=(.18+.14*Math.sin(3.2*t))*o,le(r,"R",Dr,J(.05,.55,t))}else if(e==="speaking"){let o=J(0,.3,t),a=Number.isFinite(n)?Math.exp(-Math.max(0,n)*7):0;r.look={x:0,y:.05},r.lookWeight=.7*o,r.pitch=(-3.2*a+1.2*Math.sin(2.1*t))*E*o,r.roll=2.4*E*Math.sin(1.3*t)*o,r.lift=.006*a*o,r.smile=.22*o,r.glow=(.12+.28*a)*o,r.energy=.35*o,le(r,"R",{arm:.42+.08*Math.sin(1.7*t),fore:1.35+.22*Math.sin(2.9*t)+.12*a},o)}return r}function Ve(){return{head:0,shoulders:0,waist:0,hips:0,torso:0,arms:0,legs:0,limbs:0,hands:0}}var Tn={head:.18,shoulders:.16,waist:.2,hips:.16,torso:.12,arms:.14,legs:.15,limbs:.24,hands:.2};var En=[{id:"drawn",label:"As drawn",line:"The body this Buddy came with.",shape:Ve()},{id:"small",label:"Small",line:"A big head on a short body.",shape:{...Ve(),head:1,torso:-.7,legs:-1,arms:-.8,hands:.4,limbs:.3}},{id:"tall",label:"Tall",line:"Long legs, a smaller head.",shape:{...Ve(),head:-.6,legs:1,arms:.7,torso:.3}},{id:"sturdy",label:"Sturdy",line:"Wide shoulders, thick arms and legs.",shape:{...Ve(),shoulders:.9,waist:.7,hips:.5,limbs:1,hands:.5}},{id:"slim",label:"Slim",line:"Narrow all the way down.",shape:{...Ve(),shoulders:-.6,waist:-.9,hips:-.6,limbs:-.8}},{id:"round",label:"Round",line:"A soft middle and short legs.",shape:{...Ve(),waist:1,hips:.9,legs:-.5,limbs:.5,head:.3}}],gi=e=>typeof e=="number"&&Number.isFinite(e)?Math.min(1,Math.max(-1,Math.round(e*100)/100)):0;function Wr(e){let t=e&&typeof e=="object"?e:{},n=Ve();for(let r of fn)n[r]=gi(t[r]);return n}function zr(e){return fn.every(t=>e[t]===0)}function yi(e){return fn.map(t=>Math.round(e[t]*100)).join(".")}function Ct(e){return 1+e.head*Tn.head}function bi(e,t){if(zr(t))return e;let n=p=>1+t[p]*Tn[p],r=n("shoulders"),o=n("waist"),a=n("hips"),s=n("torso"),u=n("arms"),l=n("legs"),c=n("limbs"),h=n("hands"),d=e.shoulder[1],m=p=>d+(p-d)*s;return{neck:e.neck*(1+t.limbs*Tn.limbs*.5),slope:[e.slope[0],e.slope[1]*r,e.slope[2]],shoulder:[e.shoulder[0]*r,e.shoulder[1]],chest:[m(e.chest[0]),e.chest[1]*r,e.chest[2]*s],waist:[m(e.waist[0]),e.waist[1]*o,e.waist[2]*s],hips:[m(e.hips[0]),e.hips[1]*a,e.hips[2]],upperArm:e.upperArm*u,foreArm:e.foreArm*u,armThick:[e.armThick[0]*c,e.armThick[1]*c,e.armThick[2]*c],hand:e.hand*h,hip:[e.hip[0]*a,m(e.hip[1])],thigh:e.thigh*l,shin:e.shin*l,legThick:[e.legThick[0]*c,e.legThick[1]*c,e.legThick[2]*c,e.legThick[3]*c],stance:e.stance*(1+t.hips*Tn.hips*.6),foot:e.foot*h}}var Rn=new Map;function Bn(e,t){if(zr(t))return $e[e];let n=`${e}|${yi(t)}`,r=Rn.get(n);return r||(Rn.size>40&&Rn.clear(),r=bi($e[e],t),Rn.set(n,r)),r}var Ur=1.05,fo=.42,wi=.66;function Gr(e,t,n){let r=Math.min(1,Math.abs(t)/n);if(r<.004)return e;let o=1-(1-wi)*r*r*(3-2*r);return{...e,slope:[e.slope[0],e.slope[1]*o,e.slope[2]],shoulder:[e.shoulder[0]*o,e.shoulder[1]],chest:[e.chest[0],e.chest[1]*o,e.chest[2]],waist:[e.waist[0],e.waist[1]*(o+(1-o)*.35),e.waist[2]],hips:[e.hips[0],e.hips[1]*o,e.hips[2]],hip:[e.hip[0]*o,e.hip[1]],stance:e.stance*(o+(1-o)*.3)}}var Ln=1.6,Vr=.42;function Yr(e){return e.entering?"enter":e.connecting?"loading":e.talk==="thinking"?"searching":"idle"}var go={loading:{face:0,inner:1},idle:{face:1,inner:0},searching:{face:1,inner:0},enter:{face:1,inner:0}};function qr(e,t,n){let r=Ce();if(e==="loading"){let o=n?1:Math.min(1,t/.35);r.blinkL=r.blinkR=o,r.pitch=-2*E,r.glow=.2}else if(e==="searching"){if(n)return r.yaw=14*E,r.pitch=10*E,r.roll=-8*E,r.look={x:.7,y:.45},r.lookWeight=.85,r;let o=t*1.05;r.yaw=24*E*Math.sin(o),r.pitch=10*E+12*E*Math.sin(t*.77+1.2),r.roll=-26*E*Math.sin(o+.7),r.sway=.03*Math.sin(o+.4),r.look={x:Math.sin(o+.55)+.15*Math.sin(t*5.3),y:.35+.4*Math.sin(t*.77+1.6)+.1*Math.sin(t*4.1)},r.lookWeight=.9,r.wide=.06}return r}function jr(e){if(e<=0)return Vr;if(e>=Ln)return 1;let t=7.2,n=.55,r=t*Math.sqrt(1-n*n),o=Math.exp(-n*t*e);return 1-(1-Vr)*o*(Math.cos(r*e)+n*t/r*Math.sin(r*e))}var Xr=e=>e<=.12?0:.96*((Math.min(1,e)-.12)/.88)**.75;function Kr(e){return!(e>=0)||e>.5?.12:.12+.88*Math.sin(Math.min(1,e/.32)*Math.PI)**.8}var Qr=[["yaw",1.4],["pitch",1],["roll",1],["lean",.2],["sway",.1],["crouch",1],["hop",mt],["blinkL",1],["blinkR",1],["smile",1],["mouth",1],["wide",.5],["squint",1],["armL",3.6],["foreL",3.6],["armR",3.6],["foreR",3.6],["handL",1],["handR",1]],yo=Qr.length,bo=yo+2,ea=15,Ft=4,ta=8;var wo=ea*Ft,ki=wo*bo,Jr=.3;var xi=e=>(e-128)/127,Zr=new WeakMap;function vi(e){let t=Zr.get(e);if(t===void 0){try{let n=atob(e.frames);t=n.length===ki?Uint8Array.from(n,r=>r.charCodeAt(0)):null}catch{t=null}Zr.set(e,t)}return t}function na(e,t){let n=Ce(),r=vi(e);if(!r||t<=0||t>=Ft)return n;let o=Math.min(t*ea,wo-1),a=Math.floor(o),s=o-a,u=Math.min(a+1,wo-1),l=h=>xi(r[a*bo+h]*(1-s)+r[u*bo+h]*s),c=J(0,Jr,t)*J(0,Jr,Ft-t);return Qr.forEach(([h,d],m)=>{n[h]=l(m)*d*c}),{...n,look:{x:l(yo),y:l(yo+1)},lookWeight:c}}var ko={calm:{roam:1,pace:1,darts:[.7,2.6],dart:1,blink:1,lids:0,smile:0,wide:0,rock:1.1,quick:1,tempo:1,breath:4.4,whims:["tilt","lookAround","blinkTwice","stretch"],show:["tilt","lookAround","blinkTwice","smile","nod","hello","stretch","dance"]},curious:{roam:2.1,pace:1.6,darts:[.45,1.5],dart:1.35,blink:1.15,lids:0,smile:.06,wide:.1,rock:4.2,quick:1.2,tempo:1.05,breath:4,whims:["peek","tilt","lookAround","listen","think"],show:["peek","tilt","lookAround","listen","think","point","nod","hello"],petted:"winkLeft"},sleepy:{roam:.6,pace:.5,darts:[2.2,5],dart:.5,blink:.8,lids:.4,smile:0,wide:0,rock:2,quick:.6,tempo:.8,breath:5.8,whims:["yawn","doze","stretch","blinkTwice"],show:["yawn","doze","stretch","smile","hello"],petted:"sleep"},playful:{roam:1.4,pace:1.35,darts:[.5,1.8],dart:1.2,blink:.9,lids:0,smile:.32,wide:.03,rock:2.6,quick:1.35,tempo:1.12,breath:3.8,whims:["winkLeft","winkRight","peek","smile","laugh"],show:["dance","jump","clap","laugh","winkRight","peek","hello","cheer"],petted:"laugh"}};var Mi=2.2,Ai=.75,Ri=.1,_n={resting:{motion:.3,followsPointer:!1,blink:[4,9],whim:null},passive:{motion:.75,followsPointer:!0,blink:[2.4,6.2],whim:null},lively:{motion:1,followsPointer:!0,blink:[2.2,5.6],whim:[11,24]},showtime:{motion:1.2,followsPointer:!0,blink:[2,5],whim:[5,12]}};var Ti=.3,oa=[-2.1,3.1],ra=2.7,aa=.09,Ei=mt,sa=.35,Bi=25,Li=30*6e4,_i=.7,Oi=6,Pi=12,ia=.14,la=.8,Ci=.34,Fi=4,Ii={x:.16,y:.1,turn:.6},Di=2.2,Hi=1.25,Ni=.65,ua=e=>typeof e=="string"?Mn(e).seconds:Ft,$i=(e,t)=>typeof e=="string"?Hr(e,t):na(e,t),ca=(e,t)=>typeof e=="string"||typeof t=="string"?e===t:e.id===t.id,ha=e=>e==="blink"||e==="blinkTwice",Wi=e=>{let t=4*e*(1-e),n=1-J(0,.16,Math.min(e,1-e));return{...Ce(),armL:.2*t,foreL:-.8*n,smile:.3,wide:.05,look:{x:-.85,y:je(-.15,.95,t)},lookWeight:.95}},zi=()=>({yaw:0,pitch:0,roll:0,lift:0,lean:0,eyeX:0,eyeY:0,blinkL:0,blinkR:0,smile:0,squint:0,eyeScale:1,glow:Lt.glow,glowWidth:Lt.glowWidth,bodyShift:0,bodyTurn:0,breath:0,armL:ze,foreL:Ue,armR:ze,foreR:Ue,handL:0,handR:0,hop:0,sway:0,crouch:0,cloud:0,energy:.6,iris:0,presence:0,grow:1,face:1,inner:0,mouth:0,trailX:0,trailY:0,trailYaw:0,trailTurn:0,trailHandX:0,trailHandY:0,tossUp:0,tossTurn:0,time:0}),On=class{constructor(t={}){g(this,"rig",{...Lt});g(this,"turn",{x:0,y:0});g(this,"spin",0);g(this,"calm",!1);g(this,"hold",null);g(this,"temper","calm");g(this,"connecting",!1);g(this,"_level","passive");g(this,"_asleep",!1);g(this,"_magic","idle");g(this,"_attention","idle");g(this,"_talk","idle");g(this,"talkAt",0);g(this,"wordAt",-1/0);g(this,"loud",null);g(this,"_here",!1);g(this,"_pose",zi());g(this,"held",null);g(this,"heldAt",0);g(this,"_state","idle");g(this,"stateAt",0);g(this,"enterAt",-1/0);g(this,"time",0);g(this,"clips",[]);g(this,"target",null);g(this,"targetAt",0);g(this,"lastLook",{x:0,y:0});g(this,"asleepAt",0);g(this,"magicAt",0);g(this,"magicHeard",0);g(this,"heard",null);g(this,"copied",null);g(this,"copiesFace",!1);g(this,"asked",null);g(this,"petAt",-1/0);g(this,"petSince",0);g(this,"petSide",0);g(this,"dart",{x:0,y:0});g(this,"nextBlink",1.6);g(this,"nextDart",.9);g(this,"nextWhim",0);g(this,"_around",pr);g(this,"partyLeft",0);g(this,"partyAt",0);g(this,"breathing",0);g(this,"_prop","");g(this,"propAt",0);g(this,"landsAt",-1/0);g(this,"rand");g(this,"clock");g(this,"listeners",new Set);g(this,"_version",0);g(this,"s",{eyeX:new N,eyeY:new N,yaw:new N,pitch:new N,roll:new N,lift:new N,lean:new N,body:new N,smile:new N,squint:new N,eyeScale:new N(1),glow:new N(Lt.glow),energy:new N(.6),iris:new N,presence:new N,turnX:new N,turnY:new N,face:new N(1),inner:new N,mouth:new N,armL:new N(ze),foreL:new N(Ue),armR:new N(ze),foreR:new N(Ue),handL:new N,handR:new N,sway:new N,crouch:new N,lids:new N,pet:new N,looseX:new N,looseY:new N,looseYaw:new N,looseTurn:new N,looseHandX:new N,looseHandY:new N});g(this,"body",pt());g(this,"hung",!1);g(this,"subscribe",t=>(this.listeners.add(t),()=>this.listeners.delete(t)));this.rand=hr(t.seed??7749),this.clock=t.clock??(()=>Date.now()),this.nextWhim=this.between(8,14)}get pose(){return this._pose}get level(){return this._level}get asleep(){return this._asleep}get magic(){return this._magic}get attention(){return this._attention}get talk(){return this._talk}get around(){return this._around}get prop(){return this._prop}get state(){return this._state}get holding(){return this.held}get version(){return this._version}get resting(){let t=this._attention==="idle"&&this._talk==="idle"&&this._magic==="idle"&&!this._prop&&!this.petted,n=!this.heard&&!this.copied&&!this.asked&&!this.spin;return t&&n&&this._pose.presence>.999&&this.clips.every(r=>ha(r.move))}isPlaying(t){return this.clips.some(n=>ca(n.move,t)&&this.time>=n.start)}set level(t){if(t===this._level)return;this._level=t;let n=_n[t].whim;n&&(this.nextWhim=this.time+this.between(n[0],n[1])),this.changed()}perform(t,...n){if(t==="sleep"){this._asleep?this.wake():this.sleep();return}if(this._asleep){this.wake();return}this.clips=this.clips.filter(a=>!ca(a.move,t)&&(a.start<=this.time||a.move==="blinkTwice")),this.play(t);let r=0,o=t;for(let a of n)r+=ua(o)/this.tempoOf(o),this.play(o=a,r)}holdUp(t){let n=bn(t);if(!n&&!this._prop)return 0;n&&this._asleep&&this.wake(),this._prop=n?.id??"",this.propAt=this.time;let r=n?.toss&&!this.calm?ia+la:0;return this.landsAt=this.time+r,this.changed(),r*1e3}attend(t,n){if(!t){n===this._attention&&(this.target=null,this._attention="idle");return}if(n==="pointer"){if(!_n[this._level].followsPointer||this._attention==="pad"||this._asleep)return}else this._asleep&&this.wake();this.target={x:Y(t.x,-1.2,1.2),y:Y(t.y,-1.2,1.2)},this.targetAt=this.time,this._attention=n}setMagic(t){this.magicHeard=this.clock(),!(t===this._magic&&t!=="done"&&t!=="error")&&(this._magic=t,this.magicAt=this.time,t==="waiting"&&this._asleep&&this.wake(),this.changed())}notice(t){this.know(t)}know(t){let n={...this._around,...t};Object.keys(n).every(r=>n[r]===this._around[r])||(this._around=n,this.changed())}celebrate(t=!1){this.partyLeft=Bi,this.partyAt=this.clock(),this.know({party:!0}),!t&&_n[this._level].whim&&!this.calm&&!this._asleep&&this._talk==="idle"&&this.perform("cheer")}hear(t){this.heard=t}mirror(t,n=!1){t&&this._asleep&&this.wake(),this.copied=t,this.copiesFace=t!==null&&n}desk(t){this.asked=t}pet(t){this.petted||(this.petSince=this.time),this.petAt=this.time,this.petSide=Y(t,-1,1)}get petted(){return this.time-this.petAt<_i}nap(t){t!==this._asleep&&(t?this.sleep():this.wake())}setTalk(t){t!==this._talk&&(this._talk=t,this.talkAt=this.time,this.wordAt=-1/0,t!=="speaking"&&(this.loud=null),t!=="idle"&&this._asleep&&this.wake(),this.changed())}word(){this.wordAt=this.time}sound(t){this.loud={...t,at:this.time}}enter(){!this._here&&this._pose.presence<.5&&(this.enterAt=this.time),this._here=!0}replayEnter(){this.s.presence.set(0),this._pose.presence=0,this._here=!0,this.enterAt=this.time}show(t){this.held=t,this.heldAt=this.time,t==="enter"&&this.replayEnter(),this.changed()}leave(){this._here=!1}settle(){this._here=!0,this.s.presence.set(1),this._pose.presence=1,this.enterAt=-1/0}saying(t){let n=this.loud&&Tr(this.loud,(t-this.loud.at)*1e3);return n===null?Kr(t-this.wordAt):Xr(n)}step(t){let n=Y(Number.isFinite(t)?t:0,0,Ri);this.time+=n;let r=this.time,o=_n[this._level],a=ko[this.temper],s=this.calm?Math.min(o.motion,.3):o.motion;this._attention==="pointer"&&r-this.targetAt>Mi&&(this.target=null,this._attention="idle");let u=(this._magic==="done"||this._magic==="error")&&r-this.magicAt>=Sn[this._magic],l=(this._magic==="thinking"||this._magic==="acting")&&this.clock()-this.magicHeard>6e4;(u||l)&&(this._magic="idle",this.changed()),this._around.party&&(this._asleep||(this.partyLeft-=n),(this.partyLeft<=0||this.clock()-this.partyAt>Li)&&this.know({party:!1})),this._prop&&r-this.propAt>Pi&&this.holdUp("");let c=r<this.landsAt,h=c?Y((r-this.propAt-ia)/la,0,1):0;this.idleLife(r,o,a,s);let d=!this.calm&&r-this.enterAt<Ln;this.held==="enter"&&r-this.heldAt>=Ln&&(this.held="idle",this.changed());let m=this.held??Yr({connecting:this.connecting,talk:c?"idle":this._talk,magic:this._magic,entering:d});m!==this._state&&(this._state=m,this.stateAt=r,this.changed());let p=this.petted&&this._talk==="idle"&&(this._magic==="idle"||this._magic==="done");p&&!this._asleep&&r-this.petSince>Oi&&(this.petSince=r,a.petted==="sleep"?this.sleep():a.petted&&this.play(a.petted));let f=this.clips.some($=>!ha($.move)),x=this.clips.some($=>typeof $.move!="string"&&r>=$.start),w=this.s.pet.step(p?f?.25:1:0,n,p?6:2.4),k=$=>(r-$.start)*$.tempo;this.clips=this.clips.filter($=>k($)<ua($.move));let y=Ce(),b=$=>{Ui(y,$),fr(y,$)};if(this._asleep)b(Nr(r-this.asleepAt)),b(An(this.petSide,.5*w));else{let $=this._level==="resting"?0:1;this.heard&&b(xo(this.heard,s,$)),this.copied&&!x&&b(this.copied);let we=this._talk==="thinking"&&this._magic==="idle"&&!c,Le=m==="searching"&&we?0:$;b(xo(we?po("thinking",r-this.talkAt):po(this._magic,r-this.magicAt),1,Le)),(this._talk==="listening"||this._talk==="speaking")&&b(xo($r(this._talk,r-this.talkAt,r-this.wordAt),Math.max(s,.5),$)),b(qr(m,r-this.stateAt,this.calm)),this.asked&&b(this.asked),b(An(this.petSide,w)),c&&b(Wi(h))}for(let $ of this.clips)b($i($.move,k($)));let v=this.calm||this._asleep?{x:0,y:0}:this.wander(r*a.pace,s*a.roam),A=this.target??v;y.look&&(A={x:je(A.x,y.look.x,y.lookWeight),y:je(A.y,y.look.y,y.lookWeight)}),!this._asleep&&!this.copiesFace&&Math.hypot(A.x-this.lastLook.x,A.y-this.lastLook.y)>Ai&&this.play("blink"),this.lastLook=A;let _=this.target||y.lookWeight>.5?.3:1,P=Y(.9*A.x+this.dart.x*_,-1,1),U=Y(.9*A.y+this.dart.y*_,-1,1);this.breathing+=n*Math.PI*2/(this._asleep?5.6:a.breath);let T=Math.sin(this.breathing)*(this.calm?0:Math.max(s,.5)),R=this.s,M=this._pose,K=this.copiesFace?Di:this.copied?1:a.quick;M.eyeX=R.eyeX.step(P,n,17*je(1,K,.5)),M.eyeY=R.eyeY.step(U,n,17*je(1,K,.5)),this.spin&&(this.turn={x:this.turn.x+this.spin*n,y:this.turn.y});let pe=R.turnX.step(this.turn.x,n,14),re=R.turnY.step(Y(this.turn.y,-fo,fo),n,14);M.bodyTurn=pe,M.yaw=R.yaw.step(A.x*gn.yaw+y.yaw,n,6*K)+pe,M.pitch=R.pitch.step(A.y*gn.pitch+y.pitch,n,6*K)+re;let ee=this.calm||this._asleep||this.copiesFace?0:Math.sin(r*.47*a.pace)*a.rock*E*s;M.roll=R.roll.step(-A.x*gn.roll+y.roll+ee,n,5*K),M.lift=R.lift.step(y.lift+T*.0055,n,7*K),M.lean=R.lean.step(y.lean,n,5.5*K),M.bodyShift=R.body.step(A.x*.02+y.roll*.028,n,2.8*K)+Math.sin(pe)*.018;let he=this.target!==null||this._talk!=="idle"||this._magic==="waiting"||this.copied!==null,Me=R.lids.step(this._asleep?0:a.lids*(he?1-Ni:1),n,3.2);M.blinkL=Y(y.blinkL+this.rig.leftEye+Me,0,1),M.blinkR=Y(y.blinkR+this.rig.rightEye+Me,0,1);let Ae=this._asleep?0:1;M.smile=R.smile.step(Y(y.smile+this.rig.smile+a.smile*Ae,0,1),n,12),M.squint=R.squint.step(Y(y.squint,0,1),n,12),M.eyeScale=R.eyeScale.step(1+y.wide+a.wide*Ae,n,15),M.glow=R.glow.step(Y(this.rig.glow+y.glow,0,1.6),n,8),M.glowWidth=this.rig.glowWidth,M.energy=R.energy.step(Y(.6+y.energy,0,1.6),n,3),M.iris=R.iris.step(Y(y.iris,0,1),n,6),M.presence=Y(R.presence.step(this._here?1:0,n,this._here?5.5:8),0,1),M.grow=d?jr(r-this.enterAt):1;let Ee=this._asleep?go.idle:go[m],Be=m==="loading"&&r-this.stateAt<.3&&!this.calm?1:Ee.face;M.face=Y(R.face.step(Be,n,Be<M.face?4:6),0,1),M.inner=Y(R.inner.step(Ee.inner,n,2.6),0,1),M.mouth=Y(R.mouth.step(Math.max(y.mouth,this._talk==="speaking"?this.saying(r):0),n,28),0,1),M.breath=T;let S=this.hold,G=S?Ti:1,Q=this.calm||this._asleep?0:Math.min(s,1),ue=$=>Y($,oa[0],oa[1]),ae=$=>Y($,-ra,ra),fe=this.copiesFace?Hi:Math.max(.85,K);return M.armL=R.armL.step(ue((S?S.arm:ze)+y.armL*G+T*.012*Q),n,9*fe),M.foreL=R.foreL.step(ae((S?S.fore:Ue)+y.foreL*G),n,10*fe),M.armR=R.armR.step(ue(ze+y.armR+T*.012*Q),n,9*fe),M.foreR=R.foreR.step(ae(Ue+y.foreR),n,10*fe),M.handL=Y(R.handL.step(Math.max(y.handL*G,S?S.front:0),n,11),0,1),M.handR=Y(R.handR.step(y.handR,n,11),0,1),M.sway=R.sway.step(Y(y.sway+A.x*.012+Math.sin(r*.23)*.01*Q,-aa,aa),n,5),M.crouch=Y(R.crouch.step(Y(y.crouch,0,1),n,16),0,1),M.hop=Y(y.hop,0,Ei),this.calm||(M.cloud+=n*Y(.4+M.energy,.3,2)),this.trail(M,y.gustX,y.gustY,n),M.tossUp=Ci*4*h*(1-h),M.tossTurn=Math.PI*2*Fi*h,M.time=r,M}trail(t,n,r,o){let{s:a}=this,s=(d,m,p,f,x=0)=>{this.hung||d.set(m);let w=d.step(m-x*f,o,p)-m;return this.calm?0:f*Math.tanh(w/f)},{x:u,y:l,turn:c}=Ii;t.trailX=s(a.looseX,t.sway+.5*t.bodyShift,7,u,n),t.trailY=s(a.looseY,t.hop-ho*t.crouch,11,l,r),t.trailYaw=s(a.looseYaw,t.yaw,6.5,c),t.trailTurn=s(a.looseTurn,t.bodyTurn,5.5,c);let{joints:h}=kn(t,$e.ray,this.body);t.trailHandX=s(a.looseHandX,h[q.handL*2],6,u,n),t.trailHandY=s(a.looseHandY,-h[q.handL*2+1],9,l,r),this.hung=!0}play(t,n=0){this.clips.push({move:t,start:this.time+n,tempo:this.tempoOf(t)})}tempoOf(t){return typeof t=="string"?ko[this.temper].tempo:1}idleLife(t,n,r,o){if(this._asleep)return;if((this.copiesFace||this.clips.some(s=>typeof s.move!="string"))&&(this.nextBlink=Math.max(this.nextBlink,t+1)),t>=this.nextBlink){let s=this.rand();this.play(s<.12?"blinkTwice":this.calm||s>=.18?"blink":s<.15?"winkLeft":"winkRight"),this.nextBlink=t+this.between(n.blink[0],n.blink[1])*r.blink}if(t>=this.nextDart){let s=this.calm||this._level==="resting"?0:o*r.dart;this.dart={x:(this.rand()-.5)*.46*s,y:(this.rand()-.5)*.32*s},this.nextDart=t+this.between(r.darts[0],r.darts[1])}let a=this.calm?null:n.whim;if(a&&t>=this.nextWhim){if(this._attention==="idle"&&this._magic==="idle"&&this.clips.length===0&&!this.petted&&!this.copied){let u=this._level==="showtime"?r.show:r.whims;this.play(u[Math.floor(this.rand()*u.length)])}this.nextWhim=t+this.between(a[0],a[1])}}wander(t,n){if(this._level==="resting")return{x:0,y:0};let r=Math.sin(t*.29)*.6+Math.sin(t*.71+1.3)*.4,o=Math.sin(t*.21+.7)*.5+Math.sin(t*.57)*.3;return{x:r*.2*n,y:o*.2*n}}sleep(){this.clips=[],this._prop="",this.landsAt=-1/0,this.target=null,this._attention="idle",this._asleep=!0,this.asleepAt=this.time,this.changed()}wake(){this._asleep=!1,this.clips=[],this.play("surprised"),this.play("blinkTwice",.12),this.nextBlink=this.time+this.between(2,4),this.changed()}between(t,n){return t+this.rand()*(n-t)}changed(){this._version++;for(let t of this.listeners)t()}};function xo(e,t,n){return{...e,yaw:e.yaw*t,pitch:e.pitch*t,roll:e.roll*t,lift:e.lift*t,lean:e.lean*t,armL:e.armL*n,foreL:e.foreL*n,armR:e.armR*n,foreR:e.foreR*n,handL:e.handL*n,handR:e.handR*n,hop:e.hop*n,sway:e.sway*n,crouch:e.crouch*n}}function Ui(e,t){let n=1-J(0,sa,Math.abs(t.armL)+Math.abs(t.foreL)+t.handL),r=1-J(0,sa,Math.abs(t.armR)+Math.abs(t.foreR)+t.handR);e.armL*=n,e.foreL*=n,e.handL*=n,e.armR*=r,e.foreR*=r,e.handR*=r}var nu=ft.map(e=>e.id);function Nt(e,t,n){let r=t/100,o=n/100,a=r*Math.min(o,1-o),s=u=>{let l=(u+e/30)%12;return o-a*Math.max(-1,Math.min(l-3,9-l,1))};return[s(0),s(8),s(4)]}function pa(e){let t=e.trim(),n=/^color\(\s*srgb\s+(-?\d*\.?\d+(?:e-?\d+)?)\s+(-?\d*\.?\d+(?:e-?\d+)?)\s+(-?\d*\.?\d+(?:e-?\d+)?)/i.exec(t);if(n){let a=s=>Math.min(1,Math.max(0,Number(s)));return[a(n[1]),a(n[2]),a(n[3])]}let r=/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);if(r){let a=r[1].length===3?r[1].replace(/./g,"$&$&"):r[1];return[parseInt(a.slice(0,2),16)/255,parseInt(a.slice(2,4),16)/255,parseInt(a.slice(4,6),16)/255]}let o=/^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i.exec(t);return o?[Number(o[1])/255,Number(o[2])/255,Number(o[3])/255]:null}var L=(e,t,n)=>[e[0]+(t[0]-e[0])*n,e[1]+(t[1]-e[1])*n,e[2]+(t[2]-e[2])*n],D=e=>[e,e,e],rt=e=>.2126*e[0]+.7152*e[1]+.0722*e[2],In=e=>Math.max(e[0],e[1],e[2])-Math.min(e[0],e[1],e[2]),vo=[{hsl:[0,95,60],seat:[14,0],from:[-22,-18],to:[14,8],grow:[.9,1.2],loop:7},{hsl:[45,95,58],seat:[8,14],from:[20,-16],to:[-10,18],grow:[1.15,.88],loop:11},{hsl:[140,90,52],seat:[-8,14],from:[-14,22],to:[18,-12],grow:[.95,1.25],loop:13},{hsl:[195,95,58],seat:[-16,0],from:[22,18],to:[-20,-8],grow:[1.05,.85],loop:9},{hsl:[255,95,66],seat:[-8,-14],from:[0,-24],to:[-4,20],grow:[1.2,.9],loop:12},{hsl:[306,95,62],seat:[8,-14],from:[-6,6],to:[8,-10],grow:[.85,1.1],loop:8}],Cn=vo.map(e=>e.hsl),au=Cn.map(([e,t,n])=>Nt(e,t,n)),su=vo.map(e=>e.loop),Gi=12,Vi=17,Yi=.62*Math.SQRT1_2;function fa(e,t=Cn){let n=-Gi*Math.cos(Math.PI*e/Vi);return vo.map((r,o)=>{let[a,s,u]=t[o]??r.hsl,l=.5-.5*Math.cos(Math.PI*e/r.loop),c=r.from[0]+(r.to[0]-r.from[0])*l,h=r.from[1]+(r.to[1]-r.from[1])*l,d=r.grow[0]+(r.grow[1]-r.grow[0])*l;return{x:(r.seat[0]+c*.5)/50,y:(r.seat[1]+h*.5)/50,reach:Yi*d,colour:Nt((a+n+360)%360,s,u)}})}var Pn=[5/255,5/255,7/255],It=[232/255,233/255,238/255];function So(e){let t=Math.max(e[0],e[1],e[2]),n=Math.min(e[0],e[1],e[2]),r=(t+n)/2,o=t-n;if(o<1e-6)return[0,0,r*100];let a=o/(1-Math.abs(2*r-1));return[(t===e[0]?((e[1]-e[2])/o+6)%6:t===e[1]?(e[2]-e[0])/o+2:(e[0]-e[1])/o+4)*60,Math.min(100,a*100),r*100]}var Dt=(e,t,n)=>e.map(r=>[r,t,n]),da={aurora:[[158,88,54],[176,86,52],[132,80,54],[196,92,58],[268,90,68],[288,84,66]],tide:Dt([200,186,172,214,228,244],92,60),dusk:Dt([322,338,286,232,250,268],90,66),rose:Dt([346,10,24,300,322,334],92,70),ember:Dt([4,18,34,46,352,338],96,58),gold:Dt([36,44,52,28,40,48],96,60),moss:Dt([96,76,58,122,144,162],78,52),mono:[[0,0,78],[0,0,62],[0,0,70],[0,0,86],[0,0,94],[0,0,82]]},ga=.08,qi=e=>e.map(t=>So(pa(t)??D(.6))).reverse();function Fn(e,t=[.98,.98,.98],n=null){if(e==="own")return n?qi(n):Cn;if(e==="lens")return Cn;if(e!=="accent")return da[e];if(In(t)<ga)return da.mono;let[r,o,a]=So(t),s=Math.max(62,Math.min(96,o)),u=Math.max(50,Math.min(68,a));return[-22,-10,8,20,0,0].map((l,c)=>[(r+l+360)%360,s,u+(c===4?0:c===5?6:0)])}function ma(e,t=[.98,.98,.98],n=null){let r=Fn(e,t,n),o=a=>Nt(r[a][0],r[a][1],r[a][2]);return e==="accent"?[t,t,t,t]:[o(4),o(5),o(3),o(2)]}var ya=e=>e==="cartoon"||e==="pencil"||e==="pixel",ji=60,Xi={lens:1,aurora:1,tide:1,dusk:1,rose:2,ember:3,gold:3,moss:2,mono:0},C=[1,1,1],se=[0,0,0],Ht=[.09,.09,.11];function Ki(e,t,n){let r=rt(e);if(t&&(n==="cartoon"||n==="pixel"))return e;let o=n==="line"||n==="hologram";if(t){let s=o?.56:n==="matte"?Math.min(.9,.7+In(e)*1.2):.9;return r>s?L(e,se,1-s/r):e}let a=o?.42:.2;return r<a?L(e,C,(a-r)/(1-r)):e}function Ji(e,t,n){return rt(e)>.6?{eye:Ht,halo:se,haloStrength:0}:{eye:C,halo:t,haloStrength:n}}var Zi={ink:[.085,.08,.095],silver:[.62,.635,.67],snow:[.93,.935,.95],brown:[.33,.2,.125],red:[.62,.13,.12],orange:[.83,.41,.15],gold:[.9,.73,.4],green:[.25,.62,.4],blue:[.2,.42,.92],violet:[.47,.3,.86],pink:[.95,.46,.69]},Qi=.9;function Zt(e,t,n=D(.98)){let{material:r,palette:o,own:a=null,hairColour:s="look"}=e,u=o==="own"&&a!==null,l=u&&!t?Fn(o,n,a).map(([b,v,A])=>[b,v,Math.max(A,14)]):Fn(o,n,a),c=u?ma(o,n,a).map(b=>Ki(b,t,r)):ma(o,n,a),h=o==="mono"||o==="accent"&&In(n)<ga,d=h?t?D(.3):It:o==="accent"?n:c[1],m=[h?D(t?.34:.86):t?L(d,se,.08):L(d,C,.08),t?D(.66):It,D(t?.17:.11),h?C:L(d,C,.55)],p=h?[D(t?.96:.93),D(t?.46:.4),D(t?.56:.52)]:[[.95,.955,.97],[.6,.41,.26],[.3,.6,.34]],f={hues:l,stars:0,chrome:0,holo:0,line:0,cel:0,pencil:0,inked:!1,glint:0,squares:0,fps:0,plain:!1,gloss:0,shade:0,wear:m,natural:p,hair:s!=="look"?Zi[s]:h?D(t?.28:.5):L(c[0],se,t?.42:.38),hairCover:s!=="look"?Qi:t?.62:.56,floor:t?se:h?It:L(d,C,.25),floorStrength:t?.14:.2};if(r==="glass"){let b=u&&(rt(c[0])+rt(c[1]))/2>(t?.66:.86);return t?{...f,nebula:1,tint:[[.9,.905,.925],[.915,.92,.94],[.93,.935,.95],[.945,.95,.96]],rim:C,rimStrength:.7,...h||b?{eye:Ht,halo:se,haloStrength:0}:{eye:C,halo:[1,.98,.95],haloStrength:.9},edge:.26}:{...f,nebula:1,stars:1,tint:[Pn,Pn,Pn,Pn],rim:It,rimStrength:.85,...b?{eye:Ht,halo:se,haloStrength:0}:{eye:C,halo:[.9,.93,1],haloStrength:.62},edge:.05}}let x=o==="own"?.2:.7,w=[L(c[0],c[1],x),c[1],c[1],c[1]];if(r==="matte"||r==="clay"){let b=r==="clay",v=w,A;if(h)A=b?t?[D(.9),D(.94),D(.97),D(.99)]:[D(.8),D(.86),D(.9),D(.7)]:t?[D(.7),D(.77),D(.8),D(.72)]:[D(.3),D(.235),D(.175),D(.12)];else if(b)A=t?[L(v[0],C,.3),L(v[1],C,.4),L(v[2],C,.45),L(v[3],C,.4)]:[L(v[0],C,.06),L(v[1],C,.14),L(v[2],C,.16),L(v[3],se,.12)];else if(t)A=[L(v[0],C,.22),L(v[1],C,.28),L(v[2],C,.36),L(v[3],C,.36)];else{let U=rt(c[1])>.82,T=R=>U?L(R,se,.2):R;A=[T(L(v[0],se,.4)),T(L(v[1],se,.3)),T(L(v[2],C,.12)),T(L(v[3],se,.38))]}let _=A[1],P=rt(_)>.6;return{...f,nebula:0,tint:A,rim:h?t?C:It:t?C:L(d,C,.7),rimStrength:b?.3:h?.5:t?.25:.6,...Ji(_,h?[.92,.94,1]:L(d,C,.8),h?.55:t?.8:.7),edge:b?t?.12:.07:h?t?.16:.06:t?.24:.06,gloss:b?.55:0,shade:b?.8:0,wear:P&&h?[D(.3),D(.62),D(.16),C]:m}}if(r==="chrome"){let b=h?[D(.62),D(.97),D(.5),D(.1)]:[L(w[0],C,.2),L(w[1],C,.78),L(w[2],se,.3),L(w[3],se,.8)];return{...f,nebula:0,tint:b,chrome:1,gloss:.9,shade:.25,rim:C,rimStrength:.75,eye:Ht,halo:se,haloStrength:0,edge:t?.08:.05}}if(r==="hologram"){let b=t?L(d,se,h?0:.28):L(d,C,h?0:.12);return{...f,nebula:h?0:.45,holo:1,tint:[L(b,t?se:C,.2),b,b,L(b,t?C:se,.3)],rim:t?L(d,se,.2):L(d,C,.55),rimStrength:1,...t?{eye:Ht,halo:se,haloStrength:0}:{eye:C,halo:L(d,C,.4),haloStrength:.9},edge:.1}}if(ya(r)){let b=r==="pencil",v=b&&!t,A=([R,M,K])=>Nt(R,M*.86,K+3),_=o==="accent"||u?null:{body:A(l[5]),other:A(l[Xi[o==="own"?"lens":o]])},P=h?D(v?.72:b?.5:.95):L(_?.body??c[1],C,v?.16:b||u?0:.08),U=h?D(v?.9:b?.2:.07):v?L(P,C,.45):L(P,se,b?.5:t?.84:.7),T=h?D(v?.97:.26):_?.other??(u?c[2]:L(n,C,.72));return{...f,nebula:0,cel:1,pencil:b?1:0,inked:r!=="pixel",line:b?1.05:r==="cartoon"?1.4:0,squares:r==="pixel"?ji:0,fps:b?12:r==="pixel"?15:0,tint:[P,P,P,P],rim:U,rimStrength:0,...v||!b&&rt(P)<.34?{eye:C,glint:0}:{eye:b?L(U,se,.3):U,glint:b?0:1},halo:se,haloStrength:0,edge:.02,gloss:b?0:.8,shade:b?0:.85,wear:[T,D(v?.6:.78),D(v?.5:.2),h?C:L(T,C,.6)],hair:s!=="look"?f.hair:h?D(v?.6:.16):L(c[0],se,v||u?0:.4),hairCover:1}}let k=t?h?Ht:L(d,se,.3):h?It:L(d,C,.3),y=t?L(k,C,.8):L(k,se,.82);return{...f,nebula:0,line:1,tint:[y,y,y,y],rim:k,rimStrength:1,eye:t?k:C,halo:k,haloStrength:t?0:.75,edge:.05}}var Qt=[{id:"nebula",label:"Nebula",line:"The Lens cloud, in the shape of a body.",material:"glass",palette:"lens"},{id:"obsidian",label:"Obsidian",line:"Matte and monochrome. Only the eyes are lit.",material:"matte",palette:"mono"},{id:"accent",label:"Accent",line:"Your accent colour, from Settings.",material:"matte",palette:"accent"},{id:"aurora",label:"Aurora",line:"Northern lights in glass.",material:"glass",palette:"aurora"},{id:"tide",label:"Tide",line:"Deep water in glass.",material:"glass",palette:"tide"},{id:"ember",label:"Ember",line:"A slow fire in glass.",material:"glass",palette:"ember"},{id:"dusk",label:"Dusk",line:"The sky after sunset.",material:"glass",palette:"dusk"},{id:"blossom",label:"Blossom",line:"Petals in glass.",material:"glass",palette:"rose"},{id:"smoke",label:"Smoke",line:"Grey mist in glass.",material:"glass",palette:"mono"},{id:"chrome",label:"Chrome",line:"Polished silver.",material:"chrome",palette:"mono"},{id:"gilded",label:"Gilded",line:"Polished gold.",material:"chrome",palette:"gold"},{id:"rosegold",label:"Rose gold",line:"Polished, with a blush.",material:"chrome",palette:"rose"},{id:"porcelain",label:"Porcelain",line:"Soft white clay.",material:"clay",palette:"mono"},{id:"petal",label:"Petal",line:"Soft pink clay.",material:"clay",palette:"rose",eyes:"round"},{id:"fern",label:"Fern",line:"Soft green clay.",material:"clay",palette:"moss",eyes:"round"},{id:"honey",label:"Honey",line:"Soft golden clay.",material:"clay",palette:"gold",eyes:"round"},{id:"hologram",label:"Hologram",line:"A projection, in blue.",material:"hologram",palette:"tide"},{id:"ghost",label:"Ghost",line:"A projection, in white.",material:"hologram",palette:"mono"},{id:"blueprint",label:"Blueprint",line:"Drawn in one blue line.",material:"line",palette:"tide"},{id:"neon",label:"Neon",line:"Drawn in one pink line.",material:"line",palette:"dusk",eyes:"wide"},{id:"comic",label:"Comic",line:"Flat blue in a bold line.",material:"cartoon",palette:"tide",eyes:"round"},{id:"candy",label:"Candy",line:"A pink cartoon.",material:"cartoon",palette:"rose",eyes:"round"},{id:"sketch",label:"Sketch",line:"Pencil on paper, or chalk in the dark.",material:"pencil",palette:"mono"},{id:"crayon",label:"Crayon",line:"Coloured in by hand.",material:"pencil",palette:"gold",eyes:"round"},{id:"retro",label:"Retro",line:"Green squares, from an old game.",material:"pixel",palette:"moss"}],ba=e=>Qt.find(t=>t.id===e)??null;var Dn=class{constructor(){g(this,"from",null);g(this,"far",{x:0,y:0});g(this,"ends",[]);g(this,"last",-1/0);g(this,"on",!1)}move(t,n){if(n-this.last>.9&&(this.from=null,this.ends=[],this.on=!1),Math.hypot(t.x,t.y)>(this.on?1.3:1))return!1;this.last=n;let r=this.from??(this.from=this.far=t),{far:o}=this,a={x:o.x-r.x,y:o.y-r.y},s={x:t.x-o.x,y:t.y-o.y};return a.x*s.x+a.y*s.y<0&&Math.hypot(s.x,s.y)>=.3?(Math.hypot(a.x,a.y)>=.7&&(this.ends=[...this.ends.filter(u=>n-u<1.6),n]),this.on||(this.on=this.ends.length>=2),this.from=o,this.far=t):Math.hypot(t.x-r.x,t.y-r.y)>=Math.hypot(a.x,a.y)&&(this.far=t),this.on}};var Ie={ray:{skull:{centre:[0,.105,-.03],radii:[.352,.4,.425]},jaw:{centre:[0,-.17,.055],radii:[.276,.31,.3]},chin:{centre:[0,-.375,.14],radii:[.146,.118,.125]}},iris:{skull:{centre:[0,.105,-.03],radii:[.348,.4,.422]},jaw:{centre:[0,-.165,.055],radii:[.262,.305,.295]},chin:{centre:[0,-.368,.132],radii:[.126,.118,.118]}}},wa=.16,xa={pill:[.053,.07],round:[.061,.061],wide:[.075,.05],dot:[.037,.037]},Ye={count:3,from:-.36,step:.56,lean:-.22,fan:.5,length:.036,shorter:.005,thick:.0054},X={top:.5,bottom:-.5,origin:[0,-.02,0],pivot:[0,-.4,-.06],neck:[0,-.2,0],eyeY:-.068,eyeX:.136,eyeW:.053,eyeH:.07};function Mo(e,t){let n=(e[0]-t.centre[0])/t.radii[0],r=(e[1]-t.centre[1])/t.radii[1],o=(e[2]-t.centre[2])/t.radii[2];return(Math.hypot(n,r,o)-1)*Math.min(t.radii[0],t.radii[1],t.radii[2])}function ka(e,t,n){let r=Math.max(n-Math.abs(e-t),0)/n;return Math.min(e,t)-r*r*n*.25}function $t(e,t=Ie.ray){return ka(ka(Mo(e,t.skull),Mo(e,t.jaw),wa),Mo(e,t.chin),wa*.8)}var va=20;function e0(e,t,n=.9,r=.02){let o=X.origin,a=s=>[o[0]+e[0]*s,o[1]+e[1]*s,o[2]+e[2]*s];for(let s=n;s>0;s-=r)if(t(a(s))<0){let u=s,l=s+r;for(let c=0;c<va;c++){let h=(u+l)/2;t(a(h))<0?u=h:l=h}return(u+l)/2}return 0}function Sa(e,t,n,r=.02,o=.96){let a=X.origin,s=c=>[a[0]+e[0]*c,a[1]+e[1]*c,a[2]+e[2]*c];if(!(t(s(n))<0))return n;let u=n;for(;u+r<=o&&t(s(u+r))<0;)u+=r;let l=Math.min(o,u+r);if(t(s(l))<0)return l;for(let c=0;c<va;c++){let h=(u+l)/2;t(s(h))<0?u=h:l=h}return(u+l)/2}function Ze(e,t=Ie.ray){return e0(e,n=>$t(n,t),.7)||.01}function Ao(e,t){let r=t([e[0]+1e-4,e[1],e[2]])-t([e[0]-1e-4,e[1],e[2]]),o=t([e[0],e[1]+1e-4,e[2]])-t([e[0],e[1]-1e-4,e[2]]),a=t([e[0],e[1],e[2]+1e-4])-t([e[0],e[1],e[2]-1e-4]),s=Math.hypot(r,o,a)||1;return[r/s,o/s,a/s]}function t0(e,t=Ie.ray){return Ao(e,n=>$t(n,t))}function Hn(e,t,n,r){let o=Math.PI*e/n,a=Math.sin(o),s=Math.cos(o),u=Math.PI*2*t/r;return[a*Math.sin(u+Math.PI),s,a*Math.cos(u+Math.PI)]}function en(e,t,n){let r=t+1,o=[];for(let a=0;a<e;a++)for(let s=0;s<t;s++){let u=a*r+s,l=u+r,c=l+1,h=u+1;n&&!n(u,l,c,h)||o.push(u,l,h,h,l,c)}return new Uint16Array(o)}var Wt=64,zt=96;function Ma(e,t,n,r){let o=e.get(t);o||e.set(t,o=new Map);let a=o.get(n);return a===void 0&&o.set(n,a=r()),a}var n0=new WeakMap,o0=new WeakMap;function Ro(e=Ie.ray,t=Wt,n=zt){return Ma(n0,e,`${t}x${n}`,()=>{let r=new Float64Array((t+1)*(n+1)),o=0;for(let a=0;a<=t;a++)for(let s=0;s<=n;s++)r[o++]=Ze(Hn(a,s,t,n),e);return r})}function To(e=Wt,t=zt,n=Ie.ray){let r=t+1,o=(e+1)*r;if(o>65535)throw new Error("The head mesh has too many vertices for 16-bit indices.");return Ma(o0,n,`${e}x${t}`,()=>{let a=new Float32Array(o*3),s=new Float32Array(o*3),u=Ro(n,e,t),l=X.origin,c=0;for(let h=0;h<=e;h++)for(let d=0;d<=t;d++){let m=Hn(h,d,e,t),p=u[c],f=[l[0]+m[0]*p,l[1]+m[1]*p,l[2]+m[2]*p];a.set(f,c*3),s.set(t0(f,n),c*3),c++}return{positions:a,normals:s,indices:en(e,t)}})}var Ut={full:{zoom:.36,aim:.77},bust:{zoom:1,aim:.035},close:{zoom:2.05,aim:-.185}};function Aa(e){if(e.whole)return 1;let t=Math.min(1,Math.max(0,(Ut.bust.zoom-e.zoom)/(Ut.bust.zoom-Ut.full.zoom-.08)));return t*t*(3-2*t)}function tn(e,t,n,r=1,o=1){let a=Math.max(1,Math.min(t*.9,e*1.2)),s=1-Math.min(1,Math.max(0,r)),u=a*n.zoom*(1-.08*s)*(o>0?o:1),l=e/2-(n.side??0)*u,c=t/2-n.aim*u+s*.3*u;return{unit:u,x:l,y:c,headX:l,headY:c+-.2*u}}var r0=.03,a0=.03;function Ra(e,t,n,r,o=1){if(!(t>0))return e;let a=tn(n,r,e).unit,s=r/2/a,u=-(1+t)*.4*o-r0,l=Math.max(Math.min(e.aim,u+s),a0-s);return l===e.aim?e:{...e,aim:Math.min(e.aim,l)}}var hu=.5/.9;function Ta(e,t,n){let r=.55*e.unit;return{x:(t-e.headX)/r,y:-(n-e.headY)/r}}function Bo(e,t,n,r=1){return{x:(t-e.headX)/(.15*e.unit*r),y:(e.headY-n)/(.215*e.unit*r)}}function Ea(e,t,n,r=1){let o=Bo(e,t,n,r);return o.x*o.x+o.y*o.y<=1}var Eo=1.94;function Ba(e,t,n){if(e!=="full"||Math.abs(n-Eo)<.01)return t;let r=(Eo+.4)/(n+.4);return{zoom:t.zoom*Math.min(1,r),aim:t.aim+(n-Eo)/2}}var i={main:0,metal:1,dark:2,glow:3,darkGlass:4,clearGlass:5,deep:6,snow:7,wood:8,leaf:9,tint:10,shine:11,lined:12,cloud:13,cloudGlass:14,mist:15,halo:16},yt=(e,t)=>[e[0]+t[0],e[1]+t[1],e[2]+t[2]],at=(e,t)=>[e[0]-t[0],e[1]-t[1],e[2]-t[2]],Qe=(e,t)=>[e[0]*t,e[1]*t,e[2]*t],Lo=(e,t)=>e[0]*t[0]+e[1]*t[1]+e[2]*t[2],bt=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],Nn=e=>{let t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]},gt=(e,t)=>Math.hypot(e[0],e[1],e[2])>1e-9?Nn(e):t;function s0(e,t,n){let r=bt(t,n),o=Math.hypot(r[0],r[1],r[2]);if(o<1e-6)return e;let a=Lo(t,n),s=Qe(r,1/o);return yt(yt(Qe(e,a),Qe(bt(s,e),o)),Qe(s,Lo(s,e)*(1-a)))}function La(e,t){let[n,r,o]=e,a=Math.cos(t[0]),s=Math.sin(t[0]);[r,o]=[r*a-o*s,r*s+o*a];let u=Math.cos(t[1]),l=Math.sin(t[1]);[n,o]=[n*u+o*l,-n*l+o*u];let c=Math.cos(t[2]),h=Math.sin(t[2]);return[n,r]=[n*c-r*h,n*h+r*c],[n,r,o]}function ie(e,t,n=5){let r=[],o=[],a=s=>e[Math.min(e.length-1,Math.max(0,s))];for(let s=0;s<e.length-1;s++){let u=a(s-1),l=a(s),c=a(s+1),h=a(s+2);for(let d=0;d<n;d++){let m=d/n,p=m*m,f=p*m,x=(k,y,b,v)=>.5*(2*y+(b-k)*m+(2*k-5*y+4*b-v)*p+(3*y-k-3*b+v)*f);r.push([x(u[0],l[0],c[0],h[0]),x(u[1],l[1],c[1],h[1]),x(u[2],l[2],c[2],h[2])]);let w=m*m*(3-2*m);o.push(t[s]+(t[s+1]-t[s])*w)}}return r.push(e[e.length-1]),o.push(t[t.length-1]),{path:r,radii:o}}function F(e,t,n,r=5){let o=[],a=[[e-n,t-n,0],[n-e,t-n,1],[n-e,n-t,2],[e-n,n-t,3]];for(let[s,u,l]of a)for(let c=0;c<=r;c++){let h=Math.PI/2*(l+c/r);o.push([s+Math.cos(h)*n,u+Math.sin(h)*n])}return o}function De(e,t=.5,n=5){return Array.from({length:n*2},(r,o)=>{let a=Math.PI/2+Math.PI*o/n,s=o%2?e*t:e;return[Math.cos(a)*s,Math.sin(a)*s]})}function _a(e,t=32){return Array.from({length:t},(n,r)=>{let a=-Math.PI/2+Math.PI*2*(r+.5)/t+Math.PI/2+Math.PI,s=-16*Math.sin(a)**3,u=13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a);return[s/16*e,(u+2.5)/16*e]})}var wt=class{constructor(){g(this,"positions",[]);g(this,"normals",[]);g(this,"extra",[]);g(this,"thin",[]);g(this,"indices",[]);g(this,"stack",[])}place(t,n,r){return this.stack.push({at:t,rot:n}),r(),this.stack.pop(),this}ball(t,n,r,o={}){let a=o.rings??14,s=o.segments??20,u=o.from??0,l=o.to??1,c=this.count;for(let h=0;h<=a;h++){let d=Math.PI*(u+(l-u)*h/a),m=Math.sin(d),p=Math.cos(d);for(let f=0;f<=s;f++){let x=Math.PI*2*f/s,w=[m*Math.cos(x),p,m*Math.sin(x)];this.vertex([t[0]+w[0]*n[0],t[1]+w[1]*n[1],t[2]+w[2]*n[2]],Nn([w[0]/n[0],w[1]/n[1],w[2]/n[2]]),r)}}return this.grid(c,a,s),this}tube(t,n,r,o={}){let a=o.segments??10,s=t.length;if(s<2)return this;let u=o.closed===!0,l=typeof r=="number"?[r]:r,c=u?s:s-1,h=k=>l[Math.min(l.length-1,Math.floor(Math.min(k,c-1)*l.length/c))],d=k=>typeof n=="number"?n:n[Math.min(k,n.length-1)],m=(k,y)=>{let b=t[u?(k-1+s)%s:Math.max(0,k-1)],v=t[u?(k+1)%s:Math.min(s-1,k+1)];return gt(at(v,b),y)},p=m(0,[0,1,0]),f=Nn(bt(p,Math.abs(p[1])<.9?[0,1,0]:[1,0,0])),x=this.count,w=0;for(let k=0;k<=c;k++){let y=t[k%s],b=m(k%s,p);f=s0(f,p,b),p=b,f=gt(at(f,Qe(p,Lo(f,p))),f);let v=bt(p,f),A=h(Math.max(0,k-1)),_=h(k);for(let P of A===_?[_]:[A,_]){for(let U=0;U<=a;U++){let T=Math.PI*2*U/a,R=yt(Qe(f,Math.cos(T)),Qe(v,Math.sin(T)));this.vertex(yt(y,Qe(R,d(k%s))),R,P,d(k%s))}w++}}if(this.grid(x,w-1,a),!u)for(let k of[0,s-1]){let y=Qe(m(k,p),k===0?-1:1),b=this.count;this.vertex(t[k],y,h(k));let v=x+(k===0?0:w-1)*(a+1);for(let A=0;A<a;A++)this.indices.push(b,v+A,v+A+1)}return this}ring(t,n,r,o,a={}){let s=a.steps??28,u=[];for(let l=0;l<s;l++){let c=Math.PI*2*l/s;u.push([t[0]+Math.cos(c)*n[0],t[1],t[2]+Math.sin(c)*n[1]])}return this.tube(u,r,o,{segments:a.segments??8,closed:!0})}turned(t,n,r={}){let o=r.segments??28,a=r.squash??1,s=this.count,u=t.length;for(let l=0;l<u;l++){let c=t[Math.max(0,l-1)],h=t[Math.min(u-1,l+1)],d=Math.hypot(h[0]-c[0],h[1]-c[1])||1,m=(h[1]-c[1])/d,p=-(h[0]-c[0])/d;for(let f=0;f<=o;f++){let x=Math.PI*2*f/o,w=Math.cos(x),k=Math.sin(x);this.vertex([t[l][0]*w,t[l][1],t[l][0]*k*a],Nn([m*w,p,m*k/a]),n)}}return this.grid(s,u-1,o),this}slab(t,n,r,o={}){let a=t.length,s=n/2,u=o.round??Math.min(s,.012),l=t.map((d,m)=>{let p=t[(m+a-1)%a],f=t[(m+1)%a];return gt([f[1]-p[1],p[0]-f[0],0],[0,0,1])}),c=this.count,h=[[u,s,!0],[0,s-u*.8,!1],[0,u*.8-s,!1],[u,-s,!0]];for(let[d,m,p]of h)for(let f=0;f<=a;f++){let[x,w]=t[f%a],k=l[f%a];this.vertex([x-k[0]*d,w-k[1]*d,m],p?[0,0,Math.sign(m)||1]:k,r)}this.grid(c,h.length-1,a);for(let[d,m]of[[0,s],[3,-s]]){let p=this.count;this.vertex([0,0,m],[0,0,Math.sign(m)||1],r);for(let f=0;f<a;f++)this.indices.push(p,c+d*(a+1)+f,c+d*(a+1)+f+1)}return this}pane(t,n){return this.fan([0,0,0],t.map(([r,o])=>[r,o,0]),n)}fan(t,n,r){let o=n.length,a=this.count,s=[0,0,0],u=n.map((c,h)=>{let d=bt(at(c,t),at(n[(h+1)%o],t));return s=yt(s,d),gt(bt(at(n[(h+1)%o],n[(h+o-1)%o]),at(t,c)),[0,0,1])}),l=gt(s,[0,0,1]);this.vertex(t,l,r);for(let c=0;c<=o;c++)this.vertex(n[c%o],gt(yt(u[c%o],l),l),r);for(let c=0;c<o;c++)this.indices.push(a,a+1+c,a+2+c);return this}lens(t,n,r){let s=this.count;for(let u=0;u<=7;u++){let l=u/7*.985,c=Math.sqrt(1-l*l);for(let h=0;h<=30;h++){let d=Math.PI*2*h/30,m=Math.cos(d)*l,p=Math.sin(d)*l;this.vertex([m*t,p*t,c*n],[m,p,c],r)}}return this.grid(s,7,30),this}sheet(t,n,r,o){let a=this.count,s=.001;for(let u=0;u<=t;u++)for(let l=0;l<=n;l++){let c=u/t,h=l/n,d=at(r(Math.min(1,c+s),h),r(Math.max(0,c-s),h)),m=at(r(c,Math.min(1,h+s)),r(c,Math.max(0,h-s)));this.vertex(r(c,h),gt(bt(d,m),[0,1,0]),o)}return this.grid(a,t,n),this}zigzag(t,n,r,o,a,s){let u=this.count,l=a*2;for(let c=0;c<=l;c++){let h=Math.PI*2*c/l+Math.PI/2,d=[Math.cos(h),0,Math.sin(h)];this.vertex([d[0]*t,n,d[2]*t],d,s),this.vertex([d[0]*t,c%2===0?o:r,d[2]*t],d,s)}for(let c=0;c<l;c++){let h=u+c*2;this.indices.push(h,h+2,h+1,h+1,h+2,h+3)}return this}get count(){return this.positions.length/3}build(t=1){if(this.count>65535)throw new Error("A mesh has too many vertices for 16-bit indices.");return{positions:Float32Array.from(this.positions,n=>n*t),normals:new Float32Array(this.normals),extra:new Float32Array(this.extra),thin:new Float32Array(this.thin),indices:new Uint16Array(this.indices)}}vertex(t,n,r,o=0){for(let a=this.stack.length-1;a>=0;a--){let s=this.stack[a];t=yt(La(t,s.rot),s.at),n=La(n,s.rot)}this.positions.push(t[0],t[1],t[2]),this.normals.push(n[0],n[1],n[2]),this.extra.push(r),this.thin.push(o)}grid(t,n,r){let o=r+1;for(let a=0;a<n;a++)for(let s=0;s<r;s++){let u=t+a*o+s,l=u+o;this.indices.push(u,l,u+1,u+1,l,l+1)}}};var ve=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},$n=(e,t,n)=>{let r=Math.max(n-Math.abs(e-t),0)/n;return Math.min(e,t)-r*r*n*.25},Wn=(e,t,n)=>(Math.hypot((e[0]-t[0])/n[0],(e[1]-t[1])/n[1],(e[2]-t[2])/n[2])-1)*Math.min(n[0],n[1],n[2]),Co=.032;function Pa(e,t,n,r=Ze(e,t)){let o=X.origin,a=[o[0]+e[0]*r,o[1]+e[1]*r,o[2]+e[2]*r],s=ve(-Co,Co,n.grows(a));return{reach:s>0?r+(Sa(e,n.volume,r,.012)-r)*s:r,cover:s}}function i0(e,t,n=Wt,r=zt){let o=r+1,a=(n+1)*o,s=new Float32Array(a*3),u=new Float32Array(a*3),l=new Float32Array(a),c=X.origin,h=[],d=Ro(e,n,r),m=0;for(let x=0;x<=n;x++)for(let w=0;w<=r;w++){let k=Hn(x,w,n,r);h.push(k);let{reach:y,cover:b}=Pa(k,e,t,d[m]);s.set([c[0]+k[0]*y,c[1]+k[1]*y,c[2]+k[2]*y],m*3),l[m]=b,m++}let p=(x,w)=>{let k=(Math.min(n,Math.max(0,x))*o+(w%r+r)%r)*3;return[s[k],s[k+1],s[k+2]]};m=0;for(let x=0;x<=n;x++)for(let w=0;w<=r;w++){let k=h[m],y=k;if(x>0&&x<n){let b=p(x,w+1),v=p(x,w-1),A=p(x+1,w),_=p(x-1,w),P=[b[0]-v[0],b[1]-v[1],b[2]-v[2]],U=[A[0]-_[0],A[1]-_[1],A[2]-_[2]],T=[P[1]*U[2]-P[2]*U[1],P[2]*U[0]-P[0]*U[2],P[0]*U[1]-P[1]*U[0]],R=Math.hypot(T[0],T[1],T[2]);if(R>1e-9){let M=T[0]*k[0]+T[1]*k[1]+T[2]*k[2]<0?-1:1;y=[T[0]/R*M,T[1]/R*M,T[2]/R*M]}}u.set(y,m*3),m++}let f=en(n,r,(x,w,k,y)=>l[x]+l[w]+l[k]+l[y]>0);return{positions:s,normals:u,extra:l,indices:f}}function _o(e){let t=new wt;return e(t),t.build()}function Fo(e,t,n=!1){let r=(s,u)=>$t(s,t)-u,o=(s,u,l)=>s[1]-(l+(u-l)*ve(-.1,.3,s[2])),a=(s,u,l)=>{let c=u-l*1.5,h=s[1]>c?(Math.hypot(s[0]/l,(s[1]-c)/(u-c))-1)*l:Math.abs(s[0])-l;return Math.max(h,.02-s[2])};switch(e){case"none":return null;case"crop":return{volume:s=>r(s,.036),grows:s=>o(s,.275-.6*s[0]*s[0],-.3)};case"bob":return{volume:s=>$n(r(s,.042),Wn(s,[0,-.08,-.07],[.385,.42,.39]),.07),grows:s=>Math.min(s[1]+.38,a(s,.2,.25))};case"pony":return{volume:s=>r(s,.036),grows:s=>o(s,.29-.9*s[0]*s[0],-.2)};case"bun":return{volume:s=>r(s,.036),grows:s=>o(s,.29-.9*s[0]*s[0],-.24)};case"long":return{volume:s=>$n(r(s,.04),Wn(s,[0,-.18,-.09],[.368,.5,.37]),.07),grows:s=>Math.min(s[1]+.34,a(s,.27,.24))};case"waves":{let s=Z.part,u=l=>{let c=Z.face,h=.31,d=l[0]>s?c-s:c+s,m=l[1]>0?(Math.hypot((l[0]-s)/d,l[1]/h)-1)*Math.min(d,h):Math.abs(l[0])-c;return Math.max(m,.02-l[2])};return{volume:l=>{let c=$n(r(l,.044),Wn(l,[0,-.25,Z.axis],[.43,.62,.44]),.07),h=n?c:$n(c,Wn(l,[-.15,.35,.04],[.26,.225,.34]),.09),d=.02*Math.exp(-(((l[0]-s)/.035)**2))*ve(.22,.4,l[1])*ve(-.28,.02,l[2]);return Math.max(h+d,Z.ends-.14-l[1])},grows:l=>Math.min(l[1]-Z.ends,u(l))}}}}var et=Math.PI*2,Z={part:.09,face:.25,ends:-.24,axis:-.05,rise:.06,locks:16,wave:.44,swing:.045,length:-.98,foot:-1.12,seam:105*Math.PI/180,front:10*Math.PI/180},Oo=[-.34,-.12];function Io(e,t,n){let r=Math.sin(e),o=Math.cos(e),a=s=>[r*s,t,Z.axis+o*s];for(let s=.9;s>.04;s-=.02)if(n(a(s))<0){let u=s,l=s+.02;for(let c=0;c<18;c++){let h=(u+l)/2;n(a(h))<0?u=h:l=h}return(u+l)/2}return .3}function l0(e,t){let n=.2*Math.sin(et*t/.5+1),r=-.5*Math.sin(e)*ve(-.78,-1.06,t)**2,o=e/et*Z.locks+n+r,a=Math.floor(o);return{id:a,across:2*(o-a)-1}}function u0(e){return Z.length+.055*Math.sin(e*2.4+.7)}var c0=e=>(e%2+2)%2===0?1:-1;function Ca(e,t,n){let r=Math.sin(e),o=Math.cos(e),{id:a,across:s}=l0(e,t),u=Math.abs(s),l=ve(-.2,-.6,t),c=.003-.016*ve(Z.rise-.03,Z.rise+.02,t),h=(.13*ve(-.25,-.85,t)-.05*ve(-.9,-1.1,t))*(.5+.5*r*r),d=Z.swing*l*(1+.3*ve(-.7,-1,t))*Math.sin(et*t/Z.wave+1.1*e),m=-.022*l*u**4,p=u0(a)+.09*Math.max(o,0)**2,f=.045*c0(a)*ve(p+.2,p,t)*(1-u*u),x=n+c+h+d+m+f,w=[r*x,t,Z.axis+o*x];w[2]-=.2*ve(-.3,-.95,t)*Math.max(o,0);let k=t-(p+.055*u**2.6);k=Math.min(k,Z.rise-t);let y=b=>Math.min(1,Math.max(0,.5+b/(2*Co)));return{p:w,cover:y(o>0?Math.min(k,Math.abs(w[0])-Fa(t,r)):k),whole:y(k)}}function Fa(e,t){return Z.face+.096*ve(-.2,Z.rise,e)-.06*Math.exp(-(((e+.62)/.22)**2))+.03*ve(-.75,-1,e)+.012*ve(-.2,-.6,e)*Math.sin(et*e/Z.wave+(t<0?2:.5))}function Po(e,t,n,r,o){let a=Z.rise+.07,s=(r+1)*(n+1),u=new Float32Array(s*3),l=new Float32Array(s*3),c=new Float32Array(s),h=y=>e+(t-e)*y/n,d=y=>a+(Z.foot-a)*y/r,m=Z.ends-.08,p=Array.from({length:n+1},(y,b)=>Io(h(b),m,o)),f=new Float32Array(s*3),x=0;for(let y=0;y<=r;y++){let b=d(y);for(let v=0;v<=n;v++){let A=h(v),_=b>m?Io(A,b,o):p[v],{p:P,cover:U}=Ca(A,b,_);u.set(P,x*3),c[x]=U,b>Oo[0]&&f.set(Ao([Math.sin(A)*_,b,Z.axis+Math.cos(A)*_],o),x*3),x++}}let w=(y,b)=>{let v=(Math.min(r,Math.max(0,y))*(n+1)+Math.min(n,Math.max(0,b)))*3;return[u[v],u[v+1],u[v+2]]};x=0;for(let y=0;y<=r;y++){let b=ve(Oo[0],Oo[1],d(y));for(let v=0;v<=n;v++){let A=w(y,v+1),_=w(y,v-1),P=w(y+1,v),U=w(y-1,v),T=[A[0]-_[0],A[1]-_[1],A[2]-_[2]],R=[P[0]-U[0],P[1]-U[1],P[2]-U[2]],M=[T[1]*R[2]-T[2]*R[1],T[2]*R[0]-T[0]*R[2],T[0]*R[1]-T[1]*R[0]],K=Math.hypot(M[0],M[1],M[2]),pe=[Math.sin(h(v)),0,Math.cos(h(v))],re=pe;if(K>1e-9){let ee=M[0]*pe[0]+M[2]*pe[2]<0?-1:1;re=[M[0]/K*ee,M[1]/K*ee,M[2]/K*ee]}if(b>0){let ee=[re[0]+(f[x*3]-re[0])*b,re[1]+(f[x*3+1]-re[1])*b,re[2]+(f[x*3+2]-re[2])*b],he=Math.hypot(ee[0],ee[1],ee[2]);he>1e-9&&(re=[ee[0]/he,ee[1]/he,ee[2]/he])}l.set(re,x*3),x++}}let k=en(r,n,(y,b,v,A)=>c[y]+c[b]+c[v]+c[A]>0);return{positions:u,normals:l,extra:c,indices:k}}function Oa(e,t,n){let o=Z.rise+.07,a=(t+1)*5,s=new Float32Array(a*3),u=new Float32Array(a*3),l=new Float32Array(a),c=[-e*.96,0,.28],h=Z.ends-.08,d=0;for(let p=0;p<=t;p++){let f=o+(Z.foot-o)*p/t,x=v=>Ca(e>0?v:et-v,f,Io(e>0?v:et-v,Math.max(f,h),n)),w=Fa(f,e),k=Z.front,y=Math.PI/2;for(let v=0;v<16;v++){let A=(k+y)/2;Math.abs(x(A).p[0])<w?k=A:y=A}let b=x((k+y)/2);for(let v=0;v<=4;v++){let A=v/4;s.set([b.p[0],f,b.p[2]+(.02-b.p[2])*A],d*3),u.set(c,d*3),l[d]=b.whole,d++}}let m=en(t,4,(p,f,x,w)=>l[p]+l[f]+l[x]+l[w]>0);if(e>0)for(let p=0;p<m.length;p+=3)[m[p+1],m[p+2]]=[m[p+2],m[p+1]];return{positions:s,normals:u,extra:l,indices:m}}function h0(e){return{front:[Po(Z.front,Z.seam,36,58,e),Po(et-Z.seam,et-Z.front,36,58,e),Oa(1,58,e),Oa(-1,58,e)],back:[Po(Z.seam,et-Z.seam,56,58,e)]}}var Un=["bun","waves"],d0=["waves"],m0=new WeakMap,p0=new WeakMap,f0=new WeakMap,g0=new WeakMap;function zn(e,t,n,r){let o=e.get(t);o||e.set(t,o=new Map);let a=o.get(n);return a===void 0&&o.set(n,a=r()),a}function Do(e,t,n=!1){let r=n&&Un.includes(e);return zn(m0,t,`${e}:${r?"tucked":"out"}`,()=>y0(e,t,r))}function y0(e,t,n){let r=Fo(e,t,n);if(!r)return{front:[],back:[]};let o=zn(p0,t,n&&d0.includes(e)?`${e}:pressed`:e,()=>i0(t,r));switch(e){case"pony":{let a=_o(s=>{s.ball([.08,.36,-.37],[.095,.08,.08],1);let u=ie([[.06,.35,-.38],[.26,.43,-.42],[.45,.3,-.4],[.53,.04,-.36],[.52,-.24,-.32],[.46,-.44,-.3]],[.075,.11,.12,.105,.075,.02]);s.tube(u.path,u.radii,1,{segments:16})});return{front:[o],back:[a]}}case"bun":{if(n)return{front:[o],back:[]};let a=_o(s=>s.ball([0,.5,-.24],[.165,.15,.165],1,{rings:16,segments:24}));return{front:[o,a],back:[]}}case"long":{let a=_o(s=>s.ball([0,-.62,-.2],[.345,.56,.17],1,{rings:18,segments:26}));return{front:[o],back:[a]}}case"waves":{let a=zn(f0,t,e,()=>h0(Fo(e,t).volume));return{front:[o,...a.front],back:a.back}}default:return{front:[o],back:[]}}}function Gn(e,t,n=!1){let r=n&&Un.includes(e);return zn(g0,t,`${e}:${r?"tucked":"out"}`,()=>{let o=Fo(e,t,r),a=[0,1,0],s=Ze(a,t),u=c=>o?Pa(c,t,o).reach:Ze(c,t),l=X.origin[1]+u(a);for(let c of Do(e,t,r).front.slice(1))for(let h=1;h<c.positions.length;h+=3)l=Math.max(l,c.positions[h]);return{reach:u,crown:u(a)-s,top:l}})}var W=Math.PI*2,He=e=>{let t=Math.hypot(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]};function Ia(e,t,n,r){let o=X.origin,a=Gn(n,t,r),s=a.crown,{centre:u,radii:l}=t.skull,c=(h,d,m)=>{let p=He(h),f=d(p)+m;return[o[0]+p[0]*f,o[1]+p[1]*f,o[2]+p[2]*f]};return{b:e,f:t,cover:a,up:s,z:u[2],skin:(h,d=0)=>c(h,a.reach,d),bare:(h,d=0)=>c(h,m=>Ze(m,t),d),faceZ(h,d){let m=0,p=.7;for(let f=0;f<30;f++){let x=(m+p)/2;$t([h,d,x],t)<0?m=x:p=x}return m},dome(h,d,m){let p=h+s;e.ball(u,[l[0]+p,l[1]+p,l[2]+p],m,{rings:16,segments:36,to:d})},rim(h,d){let m=Math.PI*d,p=h+s;return{y:u[1]+Math.cos(m)*(l[1]+p),rx:Math.sin(m)*(l[0]+p),rz:Math.sin(m)*(l[2]+p)}}}}function nn(e,t,n,r){for(let o=0;o<5;o++){let a=W*o/5+.3;e.place([Math.cos(a)*t*.62,Math.sin(a)*t*.62,0],[0,0,a],()=>e.ball([0,0,0],[t*.56,t*.4,t*.18],n,{rings:6,segments:10}))}e.ball([0,0,t*.14],[t*.34,t*.34,t*.24],r,{rings:6,segments:10})}var de=$e.ray,Se=[-1,1],oe=(e,t,n)=>e+(t-e)*n,st=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)};function Re(e,t){let n=-t,r=1-(e/de.slope[1])**2-((n-de.slope[0])/de.slope[2])**2,o=r>0?Math.sqrt(r)*de.chest[1]*xe.chest*xe.slope:0,a=st(de.chest[0],de.waist[0],n),s=st(de.waist[0],de.hips[0],n),u=oe(oe(de.chest[1],de.waist[1],a),de.hips[1],s),l=oe(oe(de.chest[1]*xe.chest,de.waist[1]*xe.waist,a),de.hips[1]*xe.hips,s),c=1-(e/u)**2;return c>0&&(o=Math.max(o,l*Math.sqrt(c)*st(.14,.27,n))),o}var Wo=e=>-de.slope[0]+de.slope[2]*Math.sqrt(Math.max(1-(e/de.slope[1])**2,0));function Da(e,t,n,r={}){let o=r.lift??.008,a=Wo(t),s=[];for(let u=0;u<=6;u++){let l=Math.PI/2*(u/6);s.push([e*t*Math.sin(l),a+o+.016*Math.cos(l),-.112*Math.cos(l)])}for(let u=1;u<=18;u++){let l=u/18,c=Math.PI/2*l,h=r.round?t*Math.cos(c):t*(1-l),d=r.round?a+(n-a)*Math.sin(c):a+(n-a)*l;s.push([e*h,d,Re(h,d)+o])}return s}var kt=(e,t,n={})=>[...Da(-1,e,t,n).reverse(),...Da(1,e,t,n).slice(1)];function Ho(e,t){let n=e.map((o,a)=>a?Math.hypot(o[0]-e[a-1][0],o[1]-e[a-1][1],o[2]-e[a-1][2]):0),r=n.reduce((o,a)=>o+a,0)*Math.min(1,Math.max(0,t));for(let o=1;o<e.length;o++){if(r<=n[o]||o===e.length-1){let a=n[o]?Math.min(1,r/n[o]):0;return[oe(e[o-1][0],e[o][0],a),oe(e[o-1][1],e[o][1],a),oe(e[o-1][2],e[o][2],a)]}r-=n[o]}return e[0]}var $a=e=>He([e[0]*.8,Math.max(0,e[1]+.17)*5,e[2]]);function xt(e,t,n,r,o=0){let a=t.length-1;e.sheet(a,2,(s,u)=>{let l=s*a,c=Math.min(a-1,Math.floor(l)),h=l-c,d=y=>t[Math.min(a,Math.max(0,y))],m=[oe(d(c)[0],d(c+1)[0],h),oe(d(c)[1],d(c+1)[1],h),oe(d(c)[2],d(c+1)[2],h)],p=He([d(c+2)[0]-d(c-1)[0],d(c+2)[1]-d(c-1)[1],d(c+2)[2]-d(c-1)[2]]),f=$a(m),x=He([p[1]*f[2]-p[2]*f[1],p[2]*f[0]-p[0]*f[2],p[0]*f[1]-p[1]*f[0]]),w=(u-.5)*n,k=o+.004*Math.sin(Math.PI*u);return[m[0]+x[0]*w+f[0]*k,m[1]+x[1]*w+f[1]*k,m[2]+x[2]*w+f[2]*k]},r)}function Vn(e,t){for(let n of Se){let r=Array.from({length:19},(o,a)=>{let s=a/18,u=oe(.128,.176,s),l=oe(Wo(.128),-.5,s);return[n*u,l,Re(u,l)+.01]});xt(e,[[n*.124,r[0][1]-.03,-.11],[n*.126,r[0][1]+.012,-.05],...r],.042,t)}}function No(e,t,n,r=.036){let o=Wo(.13),a=s=>Array.from({length:23},(u,l)=>{let c=l/22,h=oe(.13,-.2,c),d=oe(o,-.7,c);return[t*h,d,s*(Re(Math.min(Math.abs(h),.195),d)+.01)]});xt(e,[...a(-1).slice(1).reverse(),[t*.13,o+.014,-.045],[t*.13,o+.014,.045],...a(1).slice(1)],r,n)}var $o=(e,t=30)=>Array.from({length:t},(n,r)=>[Math.cos(W*r/t)*e,Math.sin(W*r/t)*e]);function on(e){let t=e.map(([r,o])=>[o,r]),n=e.map(([r,o])=>[-o,r]);return[...t.slice().reverse(),...n.filter(([r])=>r<-1e-6)]}var b0=(e,t)=>n=>[oe(t,-t,n),e*Math.sin(Math.PI*Math.min(1,Math.max(0,n)))**.62],Wa={cape:{does:"swings",at:[0,-.1,0],far:.014,pace:.7},wings:{does:"folds",at:[0,0,0],far:.08,pace:1.3},balloon:{does:"swings",at:[0,0,0],far:.024,pace:.8},lantern:{does:"swings",at:[0,0,0],far:.05,pace:1.1},butterfly:{does:"folds",at:[0,0,0],far:.13,pace:1.6},tail:{does:"sweeps",at:[0,-.8,-.16],far:.2,pace:1.5},pumpkin:{does:"swings",at:[0,0,0],far:.05,pace:1.2},umbrella:{does:"swings",at:[0,0,0],far:.022,pace:.8},flag:{does:"sweeps",at:[0,0,0],far:.16,pace:1.7},camera:{does:"swings",at:[0,-.1,0],far:.018,pace:1.1},lanyard:{does:"swings",at:[0,-.1,0],far:.022,pace:1}},zo={scarf(e){e.place([0,-.066,0],[.12,0,.1],()=>e.ring([0,0,0],[.092,.094],.034,i.main,{steps:40,segments:12})),e.place([0,-.094,.004],[.2,0,-.12],()=>e.ring([0,0,0],[.102,.108],.036,i.main,{steps:40,segments:12}));let t=(n,r,o,a,s)=>{let l=(h,d)=>{let m=-.1-r*h,p=n+s*h+(d-.5)*o*(.82+.18*h);return[p,m,Re(p,m)+a+.008*Math.sin(Math.PI*d)+.004*Math.sin(d*13)]},c=[0,.7,.76,.83,.89,1];c.slice(1).forEach((h,d)=>e.sheet(d?2:10,8,(m,p)=>l(oe(c[d],h,m),p),d%2?i.glow:i.main));for(let h=0;h<9;h++){let d=l(1,(h+.5)/9);e.tube([d,[d[0],d[1]-.028,d[2]]],[.0042,.0026],i.main,{segments:5})}};t(-.03,.2,.078,.02,.012),t(-.066,.27,.084,.03,-.012),e.ball([-.056,-.112,.128],[.052,.042,.03],i.main,{rings:12,segments:18})},bowtie(e){e.ring([0,-.086,0],[.083,.083],.0085,i.deep,{steps:32,segments:8}),e.place([0,-.116,.126],[-.18,0,0],()=>{for(let t of Se)e.sheet(10,14,(n,r)=>{let o=(r-.5)*2,a=.014+.034*st(0,.75,n);return[t*(.012+.08*n),o*a*(1-.1*n*(1-o*o)),.017*Math.sin(Math.PI*Math.min(1,n*.9+.1))*(1-.7*o*o)+.006*Math.cos(o*5)*n]},i.main),e.sheet(6,8,(n,r)=>{let o=(r-.5)*2,a=.012+.03*st(0,.75,n);return[t*(.012+.076*n),o*a,-.012]},i.deep);e.slab(F(.018,.0205,.007),.034,i.dark,{round:.008})})},tie(e){xt(e,kt(.09,-.112,{lift:.004}),.026,i.main),e.place([0,-.118,.122],[-.3,0,0],()=>e.slab([[.033,.024],[-.033,.024],[-.022,-.026],[.022,-.026]],.032,i.deep,{round:.009}));let t=n=>n<.38?oe(.022,.054,n/.38):.054*(1-(n-.38)/.066);e.sheet(26,6,(n,r)=>{let o=.444*n,a=(r-.5)*2*t(o),s=-.13-o;return[a,s,Re(a,s)+.011+.006*(1-(2*r-1)**2)]},i.main);for(let n of[.13,.22,.31])e.sheet(2,6,(r,o)=>{let a=(o-.5)*2,s=n+.02*r+.022*a,u=a*t(s)*.985,l=-.13-s;return[u,l,Re(u,l)+.0125+.006*(1-a*a)]},i.deep)},pendant(e){e.tube(kt(.085,-.264,{lift:.006}),.0045,i.metal,{segments:6});let t=-.306,n=Re(0,t)+.028;e.place([0,t,n],[Math.PI/2,0,0],()=>e.ring([0,0,0],[.038,.038],.0072,i.metal,{steps:32,segments:8})),e.ball([0,t+.047,n],[.0075,.0085,.0075],i.metal,{rings:6,segments:10}),e.ball([0,t,n],[.035,.035,.035],i.cloud,{rings:16,segments:26})},medal(e){let t=kt(.108,-.222);xt(e,t,.044,i.main),xt(e,t,.015,i.snow,.003);let n=-.282;e.place([0,n,Re(0,n)+.022],[-.04,0,0],()=>{e.slab($o(.062,36),.02,i.metal,{round:.008}),e.slab(De(.036,.48),.03,i.glow,{round:.004})}),e.ball([0,n+.064,Re(0,n)+.018],[.014,.014,.012],i.metal,{rings:8,segments:12})},pearls(e){let t=kt(.112,-.2,{round:!0,lift:.016}),n=30;for(let r=0;r<n;r++)e.ball(Ho(t,(r+.5)/n),[.0162,.0162,.0162],i.snow,{rings:8,segments:12})},garland(e){let t=kt(.155,-.31,{round:!0,lift:.014}),n=20,r=[i.main,i.snow,i.glow];for(let o=0;o<n;o++){let a=Ho(t,(o+.5)/n),s=$a(a),u=[-Math.asin(s[1])*.8,Math.atan2(s[0],s[2]),0],l=.01+.0045*(o%3)+.0011*(o%4);e.place([a[0]+s[0]*l,a[1]+s[1]*l,a[2]+s[2]*l],u,()=>nn(e,o%2?.034:.041,r[o%3],o%3===2?i.main:i.metal));let c=Ho(t,(o+1)/n);e.place(c,[u[0],u[1],o%2?.8:-.8],()=>e.ball([0,0,0],[.011,.034,.006],i.leaf,{rings:6,segments:8}))}},bell(e){e.place([0,-.082,.004],[.14,0,0],()=>e.ring([0,0,0],[.094,.094],.0165,i.main,{steps:36,segments:10})),e.place([0,-.128,.112],[.12,0,0],()=>{e.ball([0,0,0],[.037,.037,.037],i.metal,{rings:14,segments:22}),e.ring([0,-.004,0],[.0375,.0375],.0042,i.metal,{steps:28,segments:6}),e.ball([0,-.019,.0315],[.0065,.0065,.004],i.dark,{rings:6,segments:10}),e.place([0,-.029,.0238],[.75,0,0],()=>e.slab(F(.0026,.011,.0022,2),.004,i.dark)),e.place([0,.04,-.004],[Math.PI/2,0,0],()=>e.ring([0,0,0],[.011,.011],.004,i.metal,{steps:14,segments:6}))})},bandana(e){e.place([0,-.08,0],[.1,0,0],()=>e.ring([0,0,0],[.1,.098],.021,i.main,{steps:36,segments:10}));let t=(n,r)=>{let o=r*.152*(1-n)**.9,a=-.088-.236*n-.022*r*r*(1-n);return[o,a,Re(o,a)+.018+.007*Math.cos(r*7)*(1-n)*n*3]};e.sheet(14,16,(n,r)=>t(n*.995,(r-.5)*2),i.main);for(let[n,r]of[[.2,-.66],[.2,-.22],[.2,.22],[.2,.66],[.45,-.42],[.45,.42],[.62,0]]){let o=t(n,r);e.place([o[0],o[1],o[2]+.002],[0,Math.asin(o[0]/.21)*.9,0],()=>e.ball([0,0,0],[.0095,.0095,.0025],i.snow,{rings:6,segments:12}))}e.ball([0,-.085,-.118],[.026,.02,.018],i.main,{rings:8,segments:12});for(let n of Se)e.place([n*.03,-.125,-.142],[.25,0,n*.5],()=>e.ball([0,0,0],[.017,.046,.006],i.main,{rings:8,segments:10}))},badge(e){e.place([-.098,-.298,Re(-.098,-.298)+.012],[-.06,-.42,0],()=>{e.slab(De(.054,.52),.016,i.shine,{round:.005});for(let r=0;r<5;r++){let o=Math.PI/2+W*r/5;e.ball([Math.cos(o)*.054,Math.sin(o)*.054,0],[.0095,.0095,.0095],i.shine,{rings:6,segments:10})}e.slab($o(.019,20),.022,i.dark,{round:.003})})},lanyard(e){let t=kt(.1,-.196);xt(e,t,.021,i.main);let n=-.302,r=Re(0,n)+.02;e.ball([0,-.206,r-.004],[.0125,.018,.009],i.metal,{rings:6,segments:10}),e.place([0,n,r],[-.03,0,.05],()=>{e.slab(F(.062,.084,.012),.01,i.snow,{round:.003}),e.place([0,.066,0],[0,0,0],()=>e.slab(F(.062,.017,.01),.013,i.main,{round:.002})),e.place([0,.006,0],[0,0,0],()=>e.slab(F(.03,.03,.006),.0125,i.dark,{round:.001})),e.ball([0,.013,.007],[.0105,.012,.003],i.glow,{rings:6,segments:12}),e.ball([0,-.013,.007],[.018,.0085,.003],i.glow,{rings:6,segments:12,to:.5});for(let[o,a]of[[-.042,.036],[-.058,.024]])e.place([0,o,0],[0,0,0],()=>e.slab(F(a,.0036,.0034,2),.0125,i.dark,{round:.001}))})},camera(e){xt(e,kt(.112,-.21),.024,i.dark);let t=-.278;e.place([0,t,Re(0,t)+.045],[.08,0,0],()=>{e.slab(F(.098,.056,.016),.066,i.main,{round:.01}),e.place([0,.046,0],[0,0,0],()=>e.slab(F(.0985,.017,.012),.068,i.metal,{round:.008})),e.place([0,.068,0],[0,0,0],()=>e.slab(F(.032,.015,.008),.054,i.metal,{round:.006})),e.ball([-.066,.068,0],[.014,.008,.014],i.dark,{rings:6,segments:12}),e.ball([.07,.036,.034],[.012,.0085,.004],i.glow,{rings:6,segments:12}),e.place([0,-.004,.03],[Math.PI/2,0,0],()=>{e.turned([[.045,0],[.045,.034],[.041,.038],[.036,.038],[.033,.028]],i.dark,{segments:28}),e.turned([[.046,.012],[.0465,.016],[.046,.02]],i.metal,{segments:28})}),e.ball([0,-.004,.058],[.0335,.0335,.01],i.darkGlass,{rings:10,segments:20}),e.ball([-.011,.008,.066],[.0065,.0065,.003],i.glow,{rings:6,segments:10})})}};function Ha(e,t,n,r,o,a,s){let u=(l,c,h=0)=>{let d=oe(r,o,c),m=a*l*Math.pow(Math.max(Math.sin(Math.PI*Math.min(1,Math.max(0,c))),1e-4),s);return[t*(n[0]+Math.cos(d)*m),n[1]+Math.sin(d)*m,n[2]-.22*m-.05*Math.sin(l*2.4)+h]};e.sheet(10,26,(l,c)=>u(l,c),i.main);for(let l of[.004,-.004]){e.sheet(6,20,(c,h)=>u(.26+.42*c,.16+.68*h,l),i.glow);for(let c of[.3,.5,.7]){let h=u(.86,c,l);e.ball(h,[.017,.017,.003],i.snow,{rings:6,segments:12})}}e.tube(Array.from({length:31},(l,c)=>u(1,c/30)),.009,i.dark,{segments:6})}var w0=Array.from({length:48},(e,t)=>{let n=W*t/48,r=Math.sin(n),o=Math.cos(n),a=(d,m)=>d*r+Math.sqrt(Math.max(m*m-(d*o)**2,0)),s=a(-.062,.142),u=a(.088,.112),l=.012,c=Math.max(l-Math.abs(s-u),0)/l,h=Math.max(s,u)+c*c*l*.25;return[o*h,r*h]}),Uo={cape(e){let t=de.slope[1]*1.03,n=de.chest[1]*xe.chest*xe.slope*1.12,r=.2,o=(u,l)=>-de.slope[0]+.014+de.slope[2]*Math.sqrt(Math.max(1-(u/t)**2-(l/n)**2,0)),a=(u,l)=>{let c=(.5-l)*2,h=c*2.28,d=c*1.32,m=[.104*Math.sin(h),Math.abs(h)>1.6?oe(-.104*Math.cos(h),.126,st(1.6,2.28,Math.abs(h))):-.104*Math.cos(h)],p=[t*Math.sin(d),-n*Math.cos(d)],f=Math.min(1,u/r),x=oe(m[0],p[0],f),w=oe(m[1],p[1],f),k=Math.min(o(x,w),-.074-.03*f)-.026*(c*c)**4*(1-f)**2;if(u<=r)return[x,k,w];let y=(u-r)/(1-r),b=y*y*(1.6-.6*y),v=oe(w,-.186-.1*b,st(0,.24,y));return[x+c*(.02*y+.24*b*y),oe(k,-1.55-.018*Math.cos(c*9),y),v+(.007+.024*y)*Math.sin(c*12.5)*st(.02,.4,y)]};e.sheet(46,92,a,i.lined),e.tube(Array.from({length:41},(u,l)=>a(0,l/40)),.011,i.main,{segments:8});let s=a(0,0);for(let u of Se)e.ball([u*Math.abs(s[0]),s[1],s[2]+.01],[.019,.019,.012],i.metal,{rings:8,segments:14});e.tube(Array.from({length:15},(u,l)=>{let c=(l/14-.5)*2,h=c*Math.abs(s[0]),d=s[1]-.05*(1-c*c);return[h,d,Re(h,d)+.012]}),.006,i.metal,{segments:6})},backpack(e){Vn(e,i.dark),e.place([0,-.415,-.268],[0,0,0],()=>{e.slab(F(.24,.35,.12,8),.2,i.main,{round:.06}),e.place([0,-.12,-.102],[0,0,0],()=>e.slab(F(.165,.15,.05,6),.075,i.deep,{round:.03})),e.place([0,-.045,-.13],[0,0,0],()=>e.slab(F(.17,.052,.035,5),.04,i.main,{round:.016})),e.ball([0,-.072,-.154],[.02,.02,.01],i.metal,{rings:8,segments:14});let t=ie([[-.16,.08,-.098],[-.13,.19,-.094],[0,.235,-.09],[.13,.19,-.094],[.16,.08,-.098]],[.008,.008,.008,.008,.008]);e.tube(t.path,t.radii,i.metal,{segments:6});let n=ie([[-.052,.342,0],[-.044,.386,0],[0,.4,0],[.044,.386,0],[.052,.342,0]],[.012,.012,.012,.012,.012]);e.tube(n.path,n.radii,i.dark,{segments:8}),e.place([.245,-.2,0],[0,0,0],()=>{e.turned([[.048,-.1],[.054,.02]],i.deep,{segments:20}),e.turned([[.04,-.08],[.04,.09],[.022,.112],[.022,.13],[0,.132]],i.metal,{segments:18})})})},wings(e){for(let t of Se){[[.78,.29,.07],[.44,.275,.066],[.1,.24,.06],[-.24,.19,.052],[-.58,.14,.044]].forEach(([r,o,a],s)=>{let u=Math.cos(r),l=Math.sin(r);e.place([t*(.1+u*o*.94),-.34+l*o*.94,-.2-s*.006-u*.02],[0,t*.16,t*r],()=>e.ball([0,0,0],[o,a,.017],i.main,{rings:14,segments:26}))});for(let[r,o]of[.62,.22,-.2].entries())for(let a of[.012,-.014])e.place([t*(.1+Math.cos(o)*.13),-.34+Math.sin(o)*.13,-.206+a-r*.004],[0,t*.16,t*o],()=>e.ball([0,0,0],[.13,.05,.013],i.glow,{rings:12,segments:22}))}},guitar(e){No(e,1,i.dark),e.place([-.05,-.5,-.262],[0,Math.PI,-.62],()=>{e.slab(w0,.075,i.main,{round:.012}),e.slab($o(.044,28),.079,i.dark,{round:.001}),e.place([0,-.112,.004],[0,0,0],()=>e.slab(F(.044,.009,.004),.085,i.dark,{round:.002})),e.place([0,.335,.024],[0,0,0],()=>e.slab(F(.02,.225,.006),.034,i.dark,{round:.006})),e.place([0,.6,.02],[0,0,0],()=>e.slab(F(.034,.056,.012),.026,i.main,{round:.006}));for(let t of[-.009,0,.009])e.tube([[t,-.112,.05],[t,.1,.046],[t,.56,.045]],.0016,i.metal,{segments:5});for(let t of Se)for(let n of[.572,.6,.628])e.ball([t*.042,n,.02],[.0125,.0085,.0085],i.metal,{rings:6,segments:8});for(let t of[.2,.28,.36,.44])e.ball([0,t,.041],[.005,.005,.0025],i.snow,{rings:5,segments:8})})},jetpack(e){Vn(e,i.dark),e.place([0,-.33,-.21],[0,0,0],()=>e.slab(F(.11,.17,.03),.06,i.dark));for(let t of Se)e.place([t*.158,-.3,-.262],[0,0,0],()=>{e.turned([[0,.318],[.03,.3],[.066,.252],[.088,.19],[.094,.13]],i.glow,{segments:28}),e.turned([[.094,.13],[.094,-.2],[.084,-.24],[.05,-.262]],i.main,{segments:28});for(let n of[.13,-.15])e.ring([0,n,0],[.095,.095],.0085,i.metal,{steps:28,segments:8});e.turned([[.046,-.255],[.052,-.285],[.076,-.33]],i.metal,{segments:24}),e.turned([[.062,-.32],[.056,-.38],[.03,-.45],[0,-.52]],i.glow,{segments:22}),e.place([t*.112,-.13,0],[0,0,0],()=>e.slab(t>0?[[-.03,.09],[-.03,-.09],[.05,-.12],[.055,-.06]]:[[.03,.09],[-.055,-.06],[-.05,-.12],[.03,-.09]],.02,i.dark))})},butterfly(e){for(let t of Se)Ha(e,t,[.03,-.3,-.19],-.24,1.44,.66,.42),Ha(e,t,[.03,-.36,-.19],-1.5,.02,.5,.5);e.place([0,-.33,-.205],[.08,0,0],()=>e.ball([0,0,0],[.03,.135,.03],i.dark,{rings:12,segments:16}))},shell(e){Vn(e,i.dark),e.place([0,-.45,-.135],[-Math.PI/2,0,0],()=>{e.ball([0,0,0],[.272,.2,.345],i.main,{rings:16,segments:44,to:.5}),e.turned([[0,0],[1,0]].map(([n,r])=>[n*.27,r]),i.wood,{segments:44,squash:.342/.27}),e.ring([0,.004,0],[.276,.35],.026,i.deep,{steps:52,segments:10});let t=(n,r,o)=>{let a=.2*Math.sqrt(Math.max(1-(n/.272)**2-(r/.345)**2,0)),s=He([n/.272**2,a/.2**2,r/.345**2]);e.place([n,a-.006,r],[Math.atan2(s[2],s[1]),0,-Math.asin(s[0])],()=>e.ball([0,0,0],[o,.022,o],i.deep,{rings:6,segments:6,to:.5}))};t(0,0,.088);for(let n=0;n<6;n++){let r=W*n/6+Math.PI/6;t(Math.cos(r)*.155,Math.sin(r)*.196,.076)}})},tail(e){let t=ie([[0,-.8,-.16],[.09,-.93,-.27],[.25,-.96,-.32],[.4,-.83,-.31],[.45,-.62,-.27],[.4,-.45,-.24]],[.03,.055,.088,.104,.082,.006],7),n=Math.round(t.path.length*.74);e.tube(t.path.slice(0,n+1),t.radii.slice(0,n+1),i.main,{segments:20}),e.tube(t.path.slice(n),t.radii.slice(n),i.snow,{segments:20})},surfboard(e){No(e,-1,i.dark);let t=b0(.2,.86);e.place([.02,-.46,-.262],[0,0,-.27],()=>{e.slab(on(Array.from({length:27},(n,r)=>t(r/26))),.044,i.snow,{round:.016}),e.slab(on([[.8,.006],[.7,.011],[-.7,.011],[-.8,.006]]),.048,i.main,{round:.001});for(let[n,r,o]of[[.27,.4,i.main],[.415,.45,i.deep],[.465,.485,i.glow]]){let a=Array.from({length:6},(u,l)=>t(oe(n,r,l/5))),s=(a[0][0]+a[5][0])/2;e.place([0,s,0],[0,0,0],()=>e.slab(on(a.map(([u,l])=>[u-s,l*.965])),.0465,o,{round:.001}))}for(let n of[-.055,.055])e.place([n,-.68,-.05],[0,Math.PI/2,0],()=>e.slab([[.03,.05],[-.045,-.04],[.03,-.045]],.012,i.dark))})},skis(e){Vn(e,i.dark);for(let t of Se)e.place([t*.02,-.5,-.24-t*.018],[0,0,t*.25],()=>{e.slab(on([[.88,.004],[.85,.026],[.79,.042],[.5,.037],[0,.033],[-.6,.038],[-.8,.036],[-.83,.028]]),.02,i.main,{round:.004}),e.place([0,.45,0],[0,0,0],()=>e.slab(F(.036,.09,.004),.0225,i.snow,{round:.001})),e.place([0,.62,0],[0,0,0],()=>e.slab(F(.037,.018,.004),.0225,i.glow,{round:.001})),e.place([0,-.1,-.014],[0,0,0],()=>e.slab(F(.034,.1,.012),.032,i.dark))}),e.place([t*.05,-.5,-.205],[0,0,t*.4],()=>{e.tube([[0,-.68,0],[0,.6,0]],.0085,i.metal,{segments:8}),e.tube([[0,.6,0],[0,.72,0]],[.018,.021],i.dark,{segments:10}),e.ring([0,-.62,0],[.04,.04],.006,i.dark,{steps:20,segments:6})})},satchel(e){No(e,-1,i.deep,.032);let t=.168,n=-.73;e.place([t,n,Re(.13,n)+.052],[0,.34,-.05],()=>{e.slab(F(.112,.086,.022),.07,i.main,{round:.012}),e.place([0,.028,.006],[0,0,0],()=>e.slab([[.117,.064],[-.117,.064],[-.117,0],[-.09,-.04],[.09,-.04],[.117,0]],.076,i.deep,{round:.009}));for(let r of Se)e.place([r*.054,-.006,.034],[0,0,0],()=>e.slab(F(.0105,.034,.004),.022,i.main,{round:.003})),e.place([r*.054,-.022,.047],[0,0,0],()=>e.slab(F(.0145,.0115,.004),.008,i.metal,{round:.002}))})}},Na=e=>Array.from({length:e},(t,n)=>{let r=1-2*(n+.5)/e,o=Math.sqrt(1-r*r),a=n*2.39996;return[Math.cos(a)*o,r,Math.sin(a)*o]}),k0={balloon:1,umbrella:1,flag:1,magnifier:1.15,wand:1.15,lantern:1.15,flowers:1.15},za=e=>k0[e]??1.3,Yn={magnifier(e){e.tube([[.01,-.09,0],[.004,-.02,0],[-.006,.09,0],[-.0105,.15,0]],[.0145,.0165,.0155,.012],i.main,{segments:14}),e.tube([[-.0105,.148,0],[-.013,.178,0]],[.0135,.0115],i.metal,{segments:14}),e.place([-.018,.268,0],[Math.PI/2,0,0],()=>e.ring([0,0,0],[.087,.087],.0125,i.metal,{steps:44,segments:10}));for(let t of[0,Math.PI])e.place([-.018,.268,0],[0,t,0],()=>e.lens(.082,.02,i.cloudGlass))},mug(e){e.turned([[0,.022],[.046,.022],[.054,.028],[.058,.04],[.058,.146],[.0555,.151],[.053,.146],[.052,.12]],i.main,{segments:34}),e.turned([[0,.132],[.053,.132]],i.wood,{segments:28});let t=ie([[-.055,.126,0],[-.09,.126,0],[-.104,.092,0],[-.088,.058,0],[-.055,.054,0]],[.0105,.0115,.0115,.0115,.0105]);e.tube(t.path,t.radii,i.main,{segments:10}),e.place([.01,.088,.0575],[Math.PI/2,0,0],()=>e.ring([0,0,0],[.021,.021],.0042,i.glow,{steps:26,segments:6}));for(let[n,r,o]of[[-.018,.1,1],[.019,.125,-1]]){let a=ie([[n,.158,0],[n+o*.013,.158+r*.3,.004],[n-o*.012,.158+r*.65,0],[n+o*.007,.158+r,0]],[.0035,.0078,.0068,.001],6);e.tube(a.path,a.radii,i.mist,{segments:8})}},balloon(e){let t=ie([[.004,-.09,0],[.002,.1,0],[-.022,.4,0],[-.048,.762,0]],[.0035,.0035,.0035,.0035],8);e.tube(t.path,t.radii,i.metal,{segments:6}),e.place([-.05,.93,0],[0,0,.04],()=>{e.turned([[.017,-.166],[.0085,-.15],[.02,-.138]],i.shine,{segments:16}),e.turned(Array.from({length:23},(n,r)=>{let o=Math.PI*(1-r/22),a=Math.cos(o);return[.122*Math.sin(o)*(1+.1*a),.146*a]}),i.shine,{segments:34})})},wand(e){let t=[-.3746,.9272,0],n=o=>[t[0]*o,t[1]*o,0];e.tube([n(-.1),n(.31)],[.0105,.0078],i.dark,{segments:12}),e.tube([n(-.104),n(-.07)],[.0125,.0118],i.metal,{segments:12});let r=n(.35);e.place(r,[0,.25,.2],()=>e.slab(De(.063,.48),.022,i.glow,{round:.007}));for(let[o,a,s]of[[.092,.05,.018],[-.09,.03,.014],[.05,-.085,.012]])e.place([r[0]+o,r[1]+a,.02],[0,0,s*30],()=>e.slab(De(s,.42),.006,i.glow,{round:.002}));e.ball(r,[.15,.15,.15],i.halo,{rings:16,segments:26})},lantern(e){e.place([0,-.092,0],[Math.PI/2,0,0],()=>e.ring([0,0,0],[.046,.046],.0058,i.metal,{steps:30,segments:8})),e.turned([[0,-.205+.105],[.012,-.205+.1],[.018,-.205+.084],[.05,-.205+.062],[.053,-.205+.052],[0,-.205+.05]],i.main,{segments:28}),e.turned([[0,-.205-.052],[.05,-.205-.052],[.053,-.205-.066],[.046,-.205-.076],[0,-.205-.076]],i.main,{segments:28});for(let n=0;n<4;n++){let r=W*(n+.5)/4;e.tube([[Math.cos(r)*.045,-.205-.056,Math.sin(r)*.045],[Math.cos(r)*.045,-.205+.056,Math.sin(r)*.045]],.0046,i.metal,{segments:6})}e.turned([[0,-.205-.042],[.0185,-.205-.026],[.02,-.205-.008],[.0095,-.205+.022],[0,-.205+.04]],i.glow,{segments:18}),e.turned([[.04,-.205-.05],[.04,-.205+.05]],i.clearGlass,{segments:26}),e.ball([0,-.205,0],[.2,.2,.2],i.halo,{rings:16,segments:28})},book(e){e.place([.012,.105,0],[0,.1,.03],()=>{for(let t of[-.02,.02])e.place([0,0,t],[0,0,0],()=>e.slab(F(.08,.106,.009),.008,i.main,{round:.003}));e.place([.003,0,0],[0,0,0],()=>e.slab(F(.074,.099,.003,2),.034,i.snow,{round:.001})),e.tube([[-.08,-.104,0],[-.08,.104,0]],.0235,i.main,{segments:14}),e.place([.006,.018,.0245],[Math.PI/2,0,0],()=>e.ring([0,0,0],[.027,.027],.0048,i.metal,{steps:30,segments:6})),e.place([.046,-.112,0],[0,0,0],()=>e.slab(F(.007,.022,.001,2),.004,i.glow,{round:.001}))})},phone(e){e.place([.004,.098,.012],[-.08,.1,.06],()=>{e.slab(F(.058,.112,.016),.018,i.dark,{round:.005}),e.place([0,0,.0035],[0,0,0],()=>e.slab(F(.05,.102,.012),.014,i.glow,{round:.001})),e.place([0,.034,.005],[0,0,0],()=>e.slab(F(.038,.044,.008),.014,i.main,{round:.001}));for(let t of[-.025,0,.025])e.ball([t,-.062,.012],[.0095,.0095,.002],i.main,{rings:6,segments:14});e.place([-.03,.08,-.008],[0,0,0],()=>e.slab(F(.018,.022,.007),.012,i.metal))})},brush(e){e.place([0,0,0],[0,0,.36],()=>{let t=ie([[0,-.14,0],[0,-.04,0],[0,.07,0],[0,.17,0]],[.0045,.0125,.0135,.0095],6);e.tube(t.path,t.radii,i.wood,{segments:12}),e.turned([[.011,.165],[.0185,.185],[.0205,.232]],i.metal,{segments:16}),e.turned([[.02,.23],[.03,.262],[.027,.3],[.012,.335],[0,.352]],i.main,{segments:18,squash:.75})})},microphone(e){e.place([0,0,0],[-.1,0,-.62],()=>{e.tube([[0,-.115,0],[0,-.1,0],[0,.07,0],[0,.092,0]],[.0145,.0165,.0215,.026],i.dark,{segments:16}),e.turned([[.0275,.088],[.0315,.093],[.0315,.103],[.0275,.108]],i.main,{segments:22}),e.ball([0,.132,0],[.041,.043,.041],i.metal,{rings:14,segments:22});for(let t of[-.55,.55])e.place([0,.132,0],[t,0,t],()=>e.ring([0,0,0],[.0415,.0415],.0026,i.dark,{steps:26,segments:5}));e.ball([0,.03,.0195],[.006,.012,.005],i.glow,{rings:6,segments:8})})},umbrella(e){e.place([0,0,0],[0,0,-.17],()=>{e.tube([[0,-.13,0],[0,.74,0]],.0085,i.metal,{segments:8});let t=ie([[0,-.03,0],[0,-.13,0],[.012,-.172,0],[.042,-.184,0],[.066,-.16,0],[.068,-.13,0]],[.0125,.0135,.0135,.0135,.0135,.011],6);e.tube(t.path,t.radii,i.dark,{segments:10});let n=.72,r=.42,o=.2,a=8;for(let s=0;s<a;s++){e.sheet(10,8,(l,c)=>{let h=W*(s+c)/a,d=Math.sin(Math.PI*c),m=r*Math.sin(Math.PI/2*l)*(1-.06*d*l);return[Math.cos(h)*m,n-o*(1-Math.cos(Math.PI/2*l))-.014*d*l,Math.sin(h)*m]},s%2?i.main:i.snow);let u=W*s/a;e.ball([Math.cos(u)*r,n-o,Math.sin(u)*r],[.011,.011,.011],i.metal,{rings:6,segments:8})}e.tube([[0,n-.005,0],[0,n+.05,0]],[.012,.004],i.metal,{segments:8})})},flag(e){e.tube([[0,-.15,0],[0,.62,0]],.0105,i.wood,{segments:10}),e.ball([0,.632,0],[.021,.021,.021],i.metal,{rings:8,segments:12});let t=(n,r,o=0)=>[-.006-.34*n,.6-.235*r-.03*n+.012*Math.sin(n*6),.034*Math.sin(n*7.2+r*.9)*Math.min(1,n*2.4)+o];e.sheet(24,6,(n,r)=>t(n,r),i.main);for(let n of[.0035,-.0035]){let r=De(.066,.46).map(([o,a])=>t(.5-o/.34,.5-a/.235,n));e.fan(t(.5,.5,n),r,i.snow)}},gift(e){e.place([.006,.098,0],[.12,.38,0],()=>{e.slab(F(.074,.062,.006,3),.148,i.main,{round:.005}),e.place([0,.058,0],[0,0,0],()=>e.slab(F(.081,.019,.005,3),.162,i.main,{round:.005})),e.slab(F(.0135,.0785,.003,2),.166,i.metal,{round:.001}),e.place([0,0,0],[0,Math.PI/2,0],()=>e.slab(F(.0135,.0785,.003,2),.166,i.metal,{round:.001}));for(let t of Se)e.place([t*.036,.1,.004],[.2,0,t*.5],()=>e.ball([0,0,0],[.037,.0215,.015],i.metal,{rings:8,segments:16}));e.ball([0,.091,.006],[.0145,.0145,.0145],i.metal,{rings:8,segments:12})})},sparkler(e){e.tube([[.012,-.1,0],[-.03,.17,.01]],.0052,i.metal,{segments:8}),e.place([-.036,.21,.012],[.2,0,.1],()=>{e.ball([0,0,0],[.019,.019,.019],i.glow,{rings:8,segments:12}),Na(26).forEach((t,n)=>{let o=[.1,.07,.125,.084][n%4];e.tube([[t[0]*.026,t[1]*.026,t[2]*.026],[t[0]*o,t[1]*o,t[2]*o]],[.0034,.0012],i.glow,{segments:5}),n%2===0&&e.ball([t[0]*(o+.012),t[1]*(o+.012),t[2]*(o+.012)],[.0062,.0062,.0062],n%4?i.glow:i.main,{rings:5,segments:7})})})},icecream(e){e.turned([[0,-.115],[.012,-.1],[.05,.058],[.052,.066]],i.wood,{segments:22});for(let t of[-.03,.02])e.ring([0,t,0],[.013+(t+.1)/.158*.0375,.013+(t+.1)/.158*.0375],.0024,i.deep,{steps:20,segments:5});e.ball([0,.1,0],[.06,.054,.06],i.main,{rings:14,segments:24});for(let t=0;t<9;t++){let n=W*t/9;e.ball([Math.cos(n)*.048,.071-.006*(t%2),Math.sin(n)*.048],[.0175,.015+.005*(t%3),.0175],i.main,{rings:7,segments:10})}e.ball([.004,.166,0],[.047,.043,.047],i.snow,{rings:12,segments:20}),e.ball([.01,.213,.004],[.0165,.0165,.0165],i.glow,{rings:8,segments:12}),e.tube([[.028,.17,.018],[.06,.262,.03]],.0085,i.wood,{segments:8})},flowers(e){e.place([0,0,0],[-.1,0,.14],()=>{e.turned([[.016,-.125],[.02,-.06],[.044,.02],[.082,.098]],i.snow,{segments:26}),e.ring([0,-.012,0],[.0345,.0345],.007,i.main,{steps:24,segments:8});let t=[[0,.158,.045,.05,i.main],[-.062,.126,.05,.044,i.glow],[.064,.13,.04,.046,i.glow],[-.036,.186,-.005,.044,i.snow],[.042,.19,-.01,.045,i.main],[.004,.106,.082,.04,i.snow],[0,.222,-.03,.04,i.glow]];for(let[n,r,o,a,s]of t)e.tube([[n*.2,.02,o*.2],[n*.8,r-.03,o*.7]],.0042,i.leaf,{segments:6}),e.place([n,r,o],[-.35+(.15-r)*1.5,n*6,0],()=>nn(e,a,s,s===i.glow?i.main:i.metal));for(let[n,r,o]of[[-.082,.17,.7],[.085,.176,-.7],[-.025,.24,.2],[.05,.242,-.3]])e.place([n,r,-.01],[-.2,0,o],()=>e.ball([0,0,0],[.0155,.046,.006],i.leaf,{rings:8,segments:10}))})},pumpkin(e){let n=Array.from({length:17},(l,c)=>{let h=Math.PI*(c/16);return[Math.cos(h)*.09,-.15999999999999998+Math.sin(h)*.168,0]});e.tube(n,.0068,i.dark,{segments:8});for(let l=0;l<10;l++){let c=W*(l+.5)/10;e.ball([Math.cos(c)*.055,-.21,Math.sin(c)*.055],[.058,.087,.058],i.main,{rings:12,segments:14})}e.tube([[0,-.21+.07,0],[.004,-.21+.098,0],[.018,-.21+.116,0]],[.018,.0125,.0115],i.leaf,{segments:8});let r=(l,c)=>[l,-.21+c,.108*Math.sqrt(Math.max(1-(l/.115)**2-(c/.098)**2,0))+.006],o=l=>{let c=[l.reduce((h,d)=>h+d[0],0)/l.length,l.reduce((h,d)=>h+d[1],0)/l.length];e.fan(r(...c),l.map(([h,d])=>r(h,d)),i.glow)};for(let l of Se)o(l>0?[[.054,.012],[.034,.045],[.016,.01]]:[[-.016,.01],[-.034,.045],[-.054,.012]]);o([[.0085,-.01],[0,.006],[-.0085,-.01]]);let a=[-.062,-.034,-.012,.012,.034,.062],s=l=>-.022-.014*(1-(l/.062)**2),u=l=>-.022-.046*(1-(l/.062)**2);for(let l=0;l<5;l++){let c=a[l],h=a[l+1],d=l===1?.011:l===3?-.011:0,m=x=>s(x)-(d>0?d:0),p=x=>u(x)+(d<0?-d:0),f=(c+h)/2;o([[h,p(h)],[h,m(h)],[f,m(f)],[c,m(c)],[c,p(c)],[f,p(f)]])}},globe(e){e.turned([[0,.026-.008],[.076,.026-.008],[.079,.026+.002],[.07,.026+.026],[.058,.026+.036]],i.main,{segments:32}),e.ring([0,.026+.034,0],[.0595,.0595],.0062,i.metal,{steps:32,segments:8});let n=.026+.108;e.ball([0,.026+.036,0],[.06,.026,.06],i.snow,{rings:8,segments:24,to:.5}),e.tube([[0,.026+.05,0],[0,.026+.075,0]],.0062,i.wood,{segments:8});for(let[r,o,a]of[[.068,.036,.042],[.09,.029,.038],[.111,.021,.034]])e.turned([[o,.026+r],[0,.026+r+a]],i.leaf,{segments:18});e.ball([0,.026+.149,0],[.007,.007,.007],i.glow,{rings:6,segments:8}),Na(16).forEach((r,o)=>{let a=.045+.022*(o*7%5)/5;r[1]>-.35&&e.ball([r[0]*a,n+r[1]*a,r[2]*a],[.0036,.0036,.0036],i.snow,{rings:5,segments:6})}),e.ball([0,n,0],[.084,.084,.084],i.clearGlass,{rings:20,segments:32,to:.86})},trophy(e){e.place([0,.05,0],[0,0,0],()=>{e.place([0,-.118,0],[0,0,0],()=>e.slab(F(.046,.019,.004,3),.092,i.dark,{round:.004})),e.turned([[.034,-.1],[.022,-.086],[.0125,-.06],[.0115,.02],[.02,.042],[.052,.07],[.071,.112],[.077,.162],[.081,.17],[.074,.17],[.066,.12],[0,.09]],i.shine,{segments:32});for(let t of Se){let n=ie([[t*.074,.15,0],[t*.115,.152,0],[t*.118,.11,0],[t*.086,.078,0],[t*.056,.074,0]],[.0078,.0085,.0085,.0078,.0065],5);e.tube(n.path,n.radii,i.shine,{segments:8})}e.place([0,.124,.069],[.2,0,0],()=>e.slab(De(.027,.48),.009,i.glow,{round:.002}))})},controller(e){e.place([.03,.086,.02],[-.32,.1,.06],()=>{e.slab(on([[.046,.05],[.045,.078],[.03,.096],[.004,.1],[-.02,.094],[-.03,.06]]),.046,i.main,{round:.014});for(let t of Se)e.place([t*.082,-.03,-.002],[0,0,t*.35],()=>e.ball([0,0,0],[.028,.056,.027],i.main,{rings:12,segments:18}));for(let[t,n]of[[-.038,-.012],[.032,-.012]])e.ball([t,n,.026],[.0165,.0165,.012],i.dark,{rings:8,segments:14});e.place([-.068,.02,.022],[0,0,0],()=>{e.slab(F(.0055,.0165,.002,2),.012,i.dark,{round:.001}),e.slab(F(.0165,.0055,.002,2),.012,i.dark,{round:.001})});for(let t=0;t<4;t++){let n=W*t/4;e.ball([.068+Math.cos(n)*.0145,.02+Math.sin(n)*.0145,.025],[.0062,.0062,.0045],i.glow,{rings:6,segments:10})}e.ball([0,.024,.024],[.0085,.0085,.003],i.glow,{rings:6,segments:12})})},teddy(e){e.place([.03,.062,.01],[-.06,.22,-.12],()=>{e.ball([0,0,0],[.066,.074,.058],i.main,{rings:14,segments:22}),e.ball([0,-.004,.026],[.044,.05,.036],i.snow,{rings:12,segments:18}),e.ball([0,.112,.004],[.062,.056,.055],i.main,{rings:14,segments:22}),e.ball([0,.1,.044],[.028,.021,.021],i.snow,{rings:8,segments:14}),e.ball([0,.108,.064],[.0095,.0068,.0055],i.dark,{rings:6,segments:10});for(let t of Se)e.ball([t*.047,.158,0],[.0225,.0225,.0135],i.main,{rings:8,segments:14}),e.ball([t*.047,.157,.0085],[.0125,.0125,.0075],i.snow,{rings:6,segments:10}),e.ball([t*.0225,.123,.05],[.0062,.0072,.005],i.dark,{rings:6,segments:8}),e.place([t*.066,.034,.022],[.5,0,t*.75],()=>e.ball([0,0,0],[.021,.039,.021],i.main,{rings:10,segments:14})),e.place([t*.043,-.062,.036],[1.1,0,t*.25],()=>e.ball([0,0,0],[.0255,.042,.0255],i.main,{rings:10,segments:14})),e.ball([t*.052,-.076,.077],[.0165,.0165,.008],i.snow,{rings:6,segments:12});for(let t of Se)e.place([t*.019,.064,.052],[0,0,t*.35],()=>e.ball([0,0,0],[.0185,.0115,.0075],i.glow,{rings:6,segments:10}));e.ball([0,.064,.056],[.0072,.0072,.0072],i.glow,{rings:6,segments:8})})},cane(e){let t=[];for(let a=0;a<=18;a++)t.push([.02,-.13+.33*a/18,0]);for(let a=1;a<=16;a++){let s=Math.PI*1.08*a/16;t.push([.02-.052+Math.cos(s)*.052,.2+Math.sin(s)*.052,0])}let n=t.length-1,r=11,o=(a,s)=>{let u=a*n,l=Math.min(n-1,Math.floor(u)),c=u-l,h=[oe(t[l][0],t[l+1][0],c),oe(t[l][1],t[l+1][1],c),0],d=He([t[Math.min(n,l+2)][0]-t[Math.max(0,l-1)][0],t[Math.min(n,l+2)][1]-t[Math.max(0,l-1)][1],0]),m=W*s+a*r,p=.0155*Math.min(1,12*Math.min(a,1-a)+.25);return[h[0]-d[1]*Math.cos(m)*p,h[1]+d[0]*Math.cos(m)*p,Math.sin(m)*p]};for(let a=0;a<4;a++)e.sheet(54,5,(s,u)=>o(s,(a+u)/4),a%2?i.snow:i.main)},popcorn(e){for(let o=0;o<14;o++)e.sheet(4,3,(a,s)=>{let u=W*(o+s)/14,l=oe(.052,.073,a);return[Math.cos(u)*l,oe(.012,.148,a),Math.sin(u)*l]},o%2?i.main:i.snow);e.turned([[0,.012],[.052,.012]],i.main,{segments:28}),e.ring([0,.148,0],[.0735,.0735],.0042,i.snow,{steps:30,segments:6});let r=[[0,.186,.012]];for(let o=0;o<6;o++)r.push([Math.cos(o*1.047+.3)*.034,.172+.007*(o%2),Math.sin(o*1.047+.3)*.034]);for(let o=0;o<11;o++)r.push([Math.cos(o*.571)*.06,.153+.006*(o%3),Math.sin(o*.571)*.06]);r.forEach(([o,a,s],u)=>{e.ball([o,a,s],[.0175,.016,.0175],i.snow,{rings:7,segments:9}),e.ball([o+.009*Math.cos(u*2),a+.008,s+.009*Math.sin(u*2)],[.0115,.0105,.0115],u%3?i.snow:i.glow,{rings:6,segments:8})}),e.ball([-.03,.222,.02],[.0135,.0125,.0135],i.snow,{rings:7,segments:9})},pencil(e){e.place([0,0,0],[0,0,.3],()=>{e.turned([[.021,-.13],[.021,.18]],i.main,{segments:6}),e.turned([[.0215,-.165],[.0225,-.15],[.0225,-.13]],i.metal,{segments:18}),e.turned([[0,-.196],[.017,-.192],[.0205,-.178],[.0205,-.163]],i.glow,{segments:18}),e.turned([[.021,.18],[.0075,.238]],i.wood,{segments:18}),e.turned([[.0076,.2375],[0,.262]],i.dark,{segments:12})})},coconut(e){e.ball([0,.072,0],[.081,.076,.081],i.wood,{rings:16,segments:30,from:.3});let n=.081*Math.sin(Math.PI*.3),r=.072+.076*Math.cos(Math.PI*.3);e.ring([0,r,0],[n-.004,n-.004],.0085,i.snow,{steps:32,segments:8}),e.turned([[0,r-.004],[n,r-.004]],i.glow,{segments:28}),e.tube([[.014,r-.02,.01],[.034,r+.09,.012],[.062,r+.112,.012]],.0066,i.main,{segments:8}),e.place([-.026,r+.02,.02],[.18,0,.42],()=>{e.tube([[0,-.04,0],[0,.092,0]],.0032,i.wood,{segments:6});for(let o=0;o<8;o++)e.sheet(3,3,(a,s)=>{let u=W*(o+s)/8,l=.064*a;return[Math.cos(u)*l,.092-.03*a*a,Math.sin(u)*l]},o%2?i.main:i.snow)})}};var ye=[0,-1,0],vt=[0,1,0],Ua={way:ye,from:.1,over:.95,give:1,heavy:.62},Ga={way:ye,from:.12,over:1.05,give:.9,heavy:.6},Va={bob:{front:{way:ye,from:.16,over:.42,give:.3,heavy:.25}},waves:{front:Ua,back:Ua},long:{front:Ga,back:Ga},pony:{back:{way:ye,from:-.3,over:.75,give:1.1,heavy:.7}}},Go={nightcap:{way:[1,0,0],from:.2,over:.34,give:.35,heavy:.4},santa:{way:[1,0,0],from:.2,over:.34,give:.35,heavy:.4},antenna:{way:vt,from:.5,over:.28,give:.4},sprout:{way:vt,from:.5,over:.26,give:.3},bunny:{way:vt,from:.42,over:.4,give:.3},wizard:{way:vt,from:.45,over:.45,give:.3},halo:{way:vt,from:.2,over:.45,give:.6},cloud:{way:vt,from:.2,over:.5,give:.8},scarf:{way:ye,from:.12,over:.28,give:.55},tie:{way:ye,from:.1,over:.46,give:.45},bandana:{way:ye,from:.12,over:.2,give:.2},pendant:{way:ye,from:.08,over:.26,give:.45},medal:{way:ye,from:.08,over:.26,give:.45},lanyard:{way:ye,from:.08,over:.3,give:.5},camera:{way:ye,from:.08,over:.26,give:.35},garland:{way:ye,from:.08,over:.27,give:.25},cape:{way:ye,from:.14,over:1.42,give:1.5},satchel:{way:ye,from:.2,over:.6,give:.35},tail:{way:[1,0,0],from:.05,over:.45,give:.8},balloon:{way:vt,from:.04,over:.85,give:1.6},lantern:{way:ye,from:.02,over:.42,give:.8},pumpkin:{way:ye,from:.02,over:.36,give:.7},flag:{way:[-1,0,0],from:.02,over:.32,give:.5}},qn={head:(e,t)=>({x:e.trailX*t,y:e.trailY*t,turn:e.trailYaw}),body:e=>({x:e.trailX,y:e.trailY,turn:e.trailTurn}),hand:e=>({x:e.trailHandX,y:e.trailHandY,turn:0})};function Gt(e,t,n,r=new Float32Array(8)){if(r.fill(0),!e)return r;let{way:o,from:a,over:s,give:u,heavy:l=0}=e,c=(m,p)=>[t[0]*m+t[1]*p,t[4]*m+t[5]*p,t[8]*m+t[9]*p],h=c(0,-1),d=c(n.x,n.y);for(let m=0;m<3;m++)r[m]=o[m]/s,r[4+m]=d[m]*u+(h[m]-ye[m])*s*l;return r[3]=-a/s,r[7]=n.turn*Math.min(1,u),r}function St(){let e=new Float32Array(16);return e[0]=e[5]=e[10]=e[15]=1,e}function x0(e,t){let n=new Float32Array(16);for(let r=0;r<4;r++)for(let o=0;o<4;o++)n[r*4+o]=e[o]*t[r*4]+e[4+o]*t[r*4+1]+e[8+o]*t[r*4+2]+e[12+o]*t[r*4+3];return n}function Mt(...e){return e.reduce((t,n)=>x0(t,n))}function We(e,t,n){let r=St();return r[12]=e,r[13]=t,r[14]=n,r}function jn(e,t=e,n=e){let r=St();return r[0]=e,r[5]=t,r[10]=n,r}function Vo(e){let t=St(),n=Math.cos(e),r=Math.sin(e);return t[5]=n,t[6]=r,t[9]=-r,t[10]=n,t}function Xn(e){let t=St(),n=Math.cos(e),r=Math.sin(e);return t[0]=n,t[2]=-r,t[8]=r,t[10]=n,t}function Yo(e){let t=St(),n=Math.cos(e),r=Math.sin(e);return t[0]=n,t[1]=r,t[4]=-r,t[5]=n,t}function Ya(e,t){let n=e[0]*t[0]+e[4]*t[1]+e[8]*t[2]+e[12],r=e[1]*t[0]+e[5]*t[1]+e[9]*t[2]+e[13],o=e[2]*t[0]+e[6]*t[1]+e[10]*t[2]+e[14],a=e[3]*t[0]+e[7]*t[1]+e[11]*t[2]+e[15];return[n/a,r/a,o/a,a]}var it=Math.PI/2,Xo=.15;function qa(e,t){if(e.place([0,0,.011],[it,0,0],()=>e.ring([0,0,0],[.074,.074],.0052,i.shine,{steps:44,segments:8})),t==="tails"){e.place([0,0,.012],[it,0,0],()=>e.ring([0,0,0],[.037,.037],.0078,i.dark,{steps:36,segments:8}));return}e.place([0,.002,.0105],[0,0,0],()=>e.slab(Array.from({length:36},(n,r)=>[Math.cos(W*r/36)*.043,Math.sin(W*r/36)*.05]),.009,i.dark,{round:.004}));for(let n of[-.0165,.0165])e.ball([n,.008,.0155],[.0068,.0145,.003],i.glow,{rings:8,segments:14})}function ja(e,t){e.place([0,.112,0],[0,.16,0],()=>{e.place([0,0,0],[it,0,0],()=>e.turned([[0,-.01],[.076,-.01],[.082,-.0065],[.082,.0065],[.076,.01],[0,.01]],i.shine,{segments:48})),qa(e,t),e.place([0,0,0],[Math.PI,0,0],()=>qa(e,t==="heads"?"tails":"heads"))})}var v0={1:[[0,0]],2:[[-1,1],[1,-1]],3:[[-1,1],[0,0],[1,-1]],4:[[-1,1],[1,1],[-1,-1],[1,-1]],5:[[-1,1],[1,1],[0,0],[-1,-1],[1,-1]],6:[[-1,1],[-1,0],[-1,-1],[1,1],[1,0],[1,-1]]},S0={1:[2,3],2:[6,3],3:[2,6],4:[2,1],5:[1,3],6:[5,3]};function qo(e,t,n){e.slab(F(n,n,n*.26,5),n*2,i.snow,{round:n*.2});let[r,o]=S0[t],a=[[t,[0,0,0]],[7-t,[0,Math.PI,0]],[r,[-it,0,0]],[7-r,[it,0,0]],[o,[0,it,0]],[7-o,[0,-it,0]]];for(let[s,u]of a)e.place([0,0,0],u,()=>{let l=n*(s===1?.24:.185);for(let[c,h]of v0[s])e.ball([c*n*.5,h*n*.5,n],[l,l,n*.045],i.dark,{rings:6,segments:14})})}function M0(e){let t=[[[.2,.1,1],.8],[[-.75,.25,.7],.86],[[.9,.35,.35],.92],[[.1,1,.3],.66],[[-.55,.85,-.1],.78],[[.6,-.5,.7],.85],[[-.4,-.6,.75],.82],[[0,-1,0],.66],[[-1,-.2,-.1],.96],[[1,-.35,-.3],.95],[[.55,.8,-.4],.8],[[.2,.1,-1],.85],[[-.6,0,-.8],.88],[[.7,-.1,-.75],.9]].map(([n,r])=>{let[o,a,s]=n,u=Math.hypot(o,a,s);return[[o/u,a/u,s/u],r]});e.place([0,.1,0],[0,0,.08],()=>e.sheet(34,52,(n,r)=>{let o=Math.PI*Math.min(.9995,Math.max(5e-4,n)),a=W*r,s=[Math.sin(o)*Math.sin(a),Math.cos(o),Math.sin(o)*Math.cos(a)],u=t.reduce((c,[h,d])=>c+Math.exp(-26*Math.min(4,d/Math.max(.05,s[0]*h[0]+s[1]*h[1]+s[2]*h[2]))),0),l=.098*Math.min(1.1,-Math.log(u)/26);return[s[0]*l,s[1]*l*.92,s[2]*l]},i.main))}function A0(e){let r=(o,a,s=0)=>[o*.158,a*.212,.03*(o+.1)**2-.05*Math.max(0,a-.18)**2*4+s];e.place([.012,.136,.012],[-.06,.14,-.1],()=>{e.sheet(10,8,(o,a)=>r(a-.5,.5-o),i.snow),[[.32,.06,.0056],[.16,.36,.0036],[.04,.36,.0036],[-.08,.36,.0036],[-.2,.36,.0036],[-.32,.1,.0036]].forEach(([o,a,s],u)=>e.tube(Array.from({length:6},(l,c)=>r(-.36+(a+.36)*c/5,o,.002)),s,u?i.dark:i.main,{segments:6}))})}function R0(e){let t=[[-.0135,-.1],[.0135,-.1],[.0145,-.03],[.009,.066],[.001,.1],[-.006,.09],[-.0125,-.02]];e.place([0,.14,.004],[0,.12,-.05],()=>{for(let n of[-1,1])e.place([0,0,n*.0052],[0,0,n*.27],()=>{e.place([0,.088,0],[0,n>0?0:Math.PI,0],()=>e.slab(t,.0085,i.metal,{round:.003})),e.tube([[0,-.004,0],[n*.002,-.05,0]],[.011,.0095],i.main,{segments:12}),e.place([n*.008,-.083,0],[it,0,0],()=>e.ring([0,0,0],[.026,.034],.0098,i.main,{steps:30,segments:10}))});e.ball([0,0,.011],[.0085,.0085,.004],i.dark,{rings:6,segments:14})})}var jo={};for(let e=1;e<=6;e++){jo[`dice${e}`]=t=>t.place([0,.1,.006],[.16,-.24,.05],()=>qo(t,e,.062));for(let t=e;t<=6;t++)jo[`dice${e}${t}`]=n=>{n.place([-.062,.091,0],[.16,-.2,.09],()=>qo(n,e,.05)),n.place([.062,.088,.016],[.16,-.3,-.07],()=>qo(n,t,.05))}}var Ko={heads:e=>ja(e,"heads"),tails:e=>ja(e,"tails"),...jo,rock:M0,paper:A0,scissors:R0},Xa=1.42;var Vt=[-1,1],Fe=X.eyeX+.006,be=X.eyeY-.004,T0=X.eyeY-.135,Kn=(e,t,n=28)=>Array.from({length:n},(r,o)=>[Math.cos(W*o/n)*e,Math.sin(W*o/n)*t]);function Ka({b:e,faceZ:t},{shape:n,wide:r,frame:o,thick:a,glass:s,eyes:u=Vt}){let l=t(X.eyeX,be)+.045;for(let c of u)e.tube(n.map(([h,d])=>[c*Fe+h*c,be+d,l-.03*Math.abs(h/r*.5+.5)]),a,o,{segments:8,closed:!0});return{z:l,glassOn(){for(let c of u)e.place([c*Fe,be,l-.012],[0,0,0],()=>e.pane(c>0?n:n.map(([h,d])=>[-h,d]).reverse(),s))}}}function rn(e,t,n=.02){let{b:r,bare:o}=e,{z:a,glassOn:s}=Ka(e,t),u=Fe-t.wide;r.tube([[-u,be+.03,a],[0,be+.05,a+.012],[u,be+.03,a]],.011,t.frame,{segments:8});for(let l of Vt){let c=o([l,.02,.02],.012);r.tube([[l*(Fe+t.wide),be+n,a-.03],[l*(Math.abs(c[0])+.004),be+.03,(a+c[2])/2],c],.0095,t.frame,{segments:8})}s()}function E0({b:e,bare:t},n,r,o,a,s,u=0){let l=(c,h)=>{let d=-o+2*o*c,m=1-u*(d/o)**2,p=(n+r)/2;return t([Math.sin(d),(p+(h-p)*m+.02)*2.1,Math.cos(d)],a)};return e.sheet(8,40,(c,h)=>{let d=l(h,n+(r-n)*c),m=1+.035*Math.sin(Math.PI*c);return[d[0]*m,d[1],d[2]*m]},s),[n,r].map(c=>Array.from({length:33},(h,d)=>l(d/32,c)))}var Jo={glasses:e=>rn(e,{shape:Kn(.104,.104),wide:.104,frame:i.dark,thick:.0115,glass:i.clearGlass}),shades:e=>rn(e,{shape:Kn(.112,.086),wide:.112,frame:i.dark,thick:.013,glass:i.darkGlass}),monocle(e){let{b:t,bare:n}=e,{z:r,glassOn:o}=Ka(e,{shape:Kn(.104,.104),wide:.104,frame:i.metal,thick:.0115,glass:i.clearGlass,eyes:[1]}),a=Fe+.104;t.tube([[a,be-.03,r-.03],[a+.05,be-.2,r-.08],[a+.02,be-.34,r-.12],n([.62,-.72,.3],.004)],.006,i.metal,{segments:6}),o()},square:e=>rn(e,{shape:F(.112,.082,.032),wide:.112,frame:i.main,thick:.015,glass:i.clearGlass}),hearts:e=>rn(e,{shape:_a(.124),wide:.124,frame:i.main,thick:.013,glass:i.tint}),stars:e=>rn(e,{shape:De(.142,.56),wide:.135,frame:i.main,thick:.0125,glass:i.tint},.044),visor(e){let[t,n]=E0(e,.012,-.15,1.24,.05,i.darkGlass,.5);e.b.tube(t,.012,i.metal,{segments:8}),e.b.tube(n,.009,i.metal,{segments:8});let r=Array.from({length:25},(o,a)=>{let s=-.72+1.44*a/24;return e.bare([Math.sin(s),(be+.02)*2.1,Math.cos(s)],.074)});e.b.tube(r,.008,i.glow,{segments:8});for(let o of Vt)e.b.ball(e.bare([o,-.11,.28],.048),[.03,.07,.06],i.main,{rings:10,segments:16})},goggles(e){let{b:t,skin:n}=e;t.sheet(3,40,(s,u)=>{let l=Math.PI/2+.95+(W-1.9)*u;return n([Math.cos(l),-.09-.13*s,Math.sin(l)],.012+.006*Math.sin(Math.PI*s))},i.dark);let r=e.faceZ(0,be),o=(s,u)=>F(.268+s,.118+s,.092+s,7).map(([l,c])=>[l,be+c+.016*Math.cos(l*5),r+u-1.35*l*l]);t.tube(o(0,.028),.03,i.main,{segments:12,closed:!0}),t.tube(o(-.02,.058),.0085,i.metal,{segments:8,closed:!0});let a=o(-.018,.05);t.fan([0,be,r+.085],a,i.darkGlass)},mask(e){let{b:t,faceZ:n}=e,r=(u,l,c=0)=>{let h=Math.abs(u);return[u,l,n(Math.min(h,.24),Math.min(Math.max(l,-.17),.05))+.032+c-.42*Math.max(0,h-.24)]},{path:o}=ie([[-Fe,.062,0],[-.03,.112,0],[.1,.128,0],[.222,.196,0],[.206,.07,0],[.15,-.052,0],[.05,-.12,0],[-.062,-.106,0],[-Fe,-.034,0]],Array.from({length:9},()=>0),7),a=Array.from({length:5},(u,l)=>[-Fe,-.034+.096*(l+1)/6,0]),s=[...o,...a,o[0]];for(let u of Vt){let l=c=>{let h=Math.atan2(c[1],c[0]);return[Math.cos(h)*.08,Math.sin(h)*.09]};t.sheet(6,s.length-1,(c,h)=>{let d=s.length-1,m=Math.min(d-1,Math.floor(h*d+1e-6)),p=h*d-m,f=[s[m][0]+(s[m+1][0]-s[m][0])*p,s[m][1]+(s[m+1][1]-s[m][1])*p,0],[x,w]=l(f);return r(u*(Fe+x+(f[0]-x)*c),X.eyeY+w+(f[1]-w)*c)},i.main),t.tube(Kn(.08,.09,26).map(([c,h])=>r(u*(Fe+c),X.eyeY+h,.004)),.009,i.metal,{segments:8,closed:!0}),t.tube(o.map(c=>r(u*(Fe+c[0]),X.eyeY+c[1],.002)),.0075,i.metal,{segments:8});for(let[c,h,d]of[[.158,.108,.023],[.196,.15,.0155]])t.ball(r(u*(Fe+c),X.eyeY+h,.008),[d,d,d*.7],i.glow,{rings:8,segments:12})}},patch(e){let{b:t,skin:n,faceZ:r}=e,o=Fe,a=r(X.eyeX,be);t.place([o,be+.002,a+.026],[0,.26,0],()=>t.ball([0,0,0],[.102,.108,.03],i.main,{rings:14,segments:26}));let s=Array.from({length:41},(u,l)=>{let c=-Math.PI+W*l/40;return n([Math.sin(c),.07-.36*Math.sin(c)+.06*Math.cos(c),Math.cos(c)],.012)});t.tube(s.slice(0,40),.0105,i.main,{segments:8,closed:!0})},nose({b:e,faceZ:t}){let n=X.eyeY-.044;e.ball([0,n,t(0,n)+.028],[.052,.049,.05],i.shine,{rings:14,segments:22})},moustache({b:e,faceZ:t}){let n=T0+.055,r=t(.05,n)+.01;for(let o of Vt){let a=ie([[o*.005,n+.002,r+.01],[o*.05,n-.003,r+.008],[o*.104,n-.012,r-.008],[o*.15,n-.004,r-.03],[o*.168,n+.022,r-.04]],[.016,.0255,.019,.0105,.0045],6);e.tube(a.path,a.radii,i.main,{segments:12})}},whiskers({b:e,faceZ:t}){let n=X.eyeY-.086,r=t(0,n);e.place([0,n,r+.008],[.2,0,0],()=>e.ball([0,0,0],[.03,.021,.018],i.glow,{rings:8,segments:14}));for(let o of Vt)for(let a of[.022,0,-.024]){let s=n-.022+a,u=.13,l=[o*u,s,t(u,s)+.006],c=[o*.345,s+a*3.2+.012,t(.22,s)-.05],h=[o*.24,(l[1]+c[1])/2+.014,(l[2]+c[2])/2+.03],d=ie([l,h,c],[.0088,.0074,.0034],5);e.tube(d.path,d.radii,i.main,{segments:6})}},plaster(e){let{b:t,faceZ:n}=e,r=-.182,o=X.eyeY-.132,a=.45,s=Math.cos(a),u=Math.sin(a),l=(h,d,m)=>{let p=r+h*s-d*u,f=o+h*u+d*s;return[p,f,n(p,f)+m]},c=(h,d,m,p,f)=>{let x=w=>d-m+Math.sqrt(Math.max(m*m-Math.max(0,Math.abs(w)-h+m)**2,0));t.sheet(22,8,(w,k)=>{let y=(2*w-1)*h,b=2*k-1;return l(y,b*x(y),p*(1-.5*b**4)*(1-.5*(2*w-1)**8))},f)};c(.088,.034,.033,.017,i.main),c(.03,.027,.006,.0225,i.glow)}};var Zo=["helmet"],lt=.25,B0=.13,tt=[-1,1];function Ja(e,t,n){let r=[];for(let o=0;o<=24;o++){let a=-1.42+2.84*o/24;r.push(e.skin([Math.sin(a),Math.cos(a),-.04],.03))}return e.b.tube(r,t,n,{segments:10}),(o,a)=>void e.b.place(e.skin([o,-.1,-.04],.03),[0,0,0],a)}function Za({b:e,up:t,z:n},r,o){let a=ie([[0,.34,0],[.025,.49,0],[.12,.6,.01],[.265,.62,.03],[.39,.52,.06],[.452,.36,.09]].map(s=>[s[0],s[1]+t,n+s[2]]),[.3,.228,.152,.104,.073,.05],8);e.tube(a.path,a.radii,r,{segments:24}),e.ball([.462,.3+t,n+.1],[.078,.078,.078],o)}var L0=[[.46,0],[0,.46],[-.46,0],[0,-.46]],an=["cap","beanie","tophat","santa","nightcap","wizard","cowboy","straw","beret","chef","hardhat","graduate","propeller"],Jn={cap(e){let{b:t,f:n,up:r,z:o}=e;e.dome(.026,.46,i.main);let a=e.rim(.026,.46);t.place([0,a.y+.006,o+a.rz*.74],[.2,0,0],()=>t.ball([0,0,.13],[a.rx*.74,.016,.2],i.main,{rings:8,segments:24})),t.ball([0,n.skull.centre[1]+n.skull.radii[1]+r+.03,o],[.035,.02,.035],i.metal,{rings:6,segments:12})},beanie(e){let{b:t,f:n,up:r,z:o}=e;e.dome(.034,.44,i.main);let a=e.rim(.034,.44);t.place([0,a.y+.02,o],[0,0,0],()=>t.ring([0,0,0],[a.rx+.004,a.rz+.004],.05,i.dark,{steps:40,segments:10})),t.ball([0,n.skull.centre[1]+n.skull.radii[1]+r+.09,o],[.085,.08,.085],i.glow)},tophat({b:e,up:t,z:n}){e.place([.02,.36+t,n],[-.06,0,-.1],()=>{e.turned([[.4,0],[.41,.012],[.27,.03],[.265,.03],[.262,.42],[.24,.435],[0,.435]],i.dark,{segments:36}),e.turned([[.268,.04],[.268,.115]],i.glow,{segments:36}),e.turned([[0,-.002],[.4,-.002]],i.dark,{segments:36})})},crown({b:e,f:t,cover:n,up:r,z:o}){let a=X.origin,s=m=>{let p=He([m-a[0],.43-a[1],o-a[2]]);return n.reach(p)-Ze(p,t)},u=s(-lt),l=s(lt),c=Math.abs(u-l)<.01,h=c?r:(u+l)/2,d=c?0:-Math.atan2(u-l,lt*2);e.place([0,.43+h,o],[-.1,0,d],()=>{e.zigzag(lt,0,.11,.25,7,i.metal),e.ring([0,.012,0],[lt+.002,lt+.002],.018,i.metal,{steps:36,segments:8});for(let m=0;m<7;m++){let p=W*m/7+Math.PI/2;e.ball([Math.cos(p)*lt,.256,Math.sin(p)*lt],[.026,.026,.026],i.glow,{rings:6,segments:10})}})},party({b:e,up:t,z:n}){e.place([.06,.39+t,n],[-.05,0,-.2],()=>{e.turned([[.19,0],[0,.44]],i.main,{segments:28}),e.turned([[.196,0],[.196,.03]],i.glow,{segments:28}),e.ball([0,.46,0],[.048,.048,.048],i.glow,{rings:8,segments:12})})},halo({b:e,cover:t,z:n}){e.place([0,Math.max(.69,t.top+B0),n],[.3,0,.06],()=>e.ring([0,0,0],[.24,.24],.021,i.glow,{steps:40,segments:10}))},headphones(e){let t=Ja(e,.024,i.dark);for(let n of tt)t(n,()=>{e.b.ball([0,0,0],[.062,.13,.11],i.main,{rings:12,segments:20}),e.b.ball([n*.045,0,0],[.03,.075,.064],i.glow,{rings:8,segments:16})})},bow({b:e,skin:t}){e.place(t([.5,.82,.22],.045),[-.2,.25,-.52],()=>{for(let n of tt)e.place([n*.105,0,0],[0,0,n*.18],()=>e.ball([0,0,0],[.11,.078,.042],i.main,{rings:10,segments:18}));e.ball([0,0,.012],[.04,.046,.042],i.dark,{rings:8,segments:12})})},antenna({b:e,skin:t}){let n=t([.08,1,-.06],-.01),r=[n[0]+.07,n[1]+.25,n[2]];e.tube([n,[n[0]+.012,n[1]+.1,n[2]],[n[0]+.04,n[1]+.19,n[2]],r],.011,i.metal,{segments:8}),e.ball(r,[.05,.05,.05],i.glow,{rings:10,segments:14})},flower({b:e,skin:t}){let n=He([-.66,.5,.56]);e.place(t(n,.05),[-Math.asin(n[1])*.8,Math.atan2(n[0],n[2]),0],()=>{for(let r=0;r<5;r++){let o=W*r/5+.3;e.place([Math.cos(o)*.07,Math.sin(o)*.07,0],[0,0,o],()=>e.ball([0,0,0],[.07,.046,.02],i.main,{rings:8,segments:14}))}e.ball([0,0,.016],[.04,.04,.028],i.glow,{rings:8,segments:12})})},santa(e){e.dome(.03,.4,i.main);let t=e.rim(.03,.4);e.b.ring([0,t.y,e.z],[t.rx+.012,t.rz+.012],.06,i.snow,{steps:44,segments:12}),Za(e,[i.main],i.snow)},nightcap(e){e.dome(.03,.4,i.main);let t=e.rim(.03,.4);e.b.ring([0,t.y,e.z],[t.rx+.004,t.rz+.004],.032,i.deep,{steps:44,segments:10}),Za(e,[i.main,i.snow,i.main,i.snow,i.main],i.snow)},wizard(e){let{b:t,up:n,z:r}=e;t.place([0,.29+n,r],[-.08,0,.05],()=>{t.turned([[.29,-.012],[.52,0],[.527,.012],[.42,.028],[.335,.05]],i.main,{segments:44,squash:1.08});let o=ie([[0,.02,0],[0,.16,0],[.01,.34,0],[.06,.5,0],[.19,.6,.01]],[.345,.262,.158,.082,.012]);t.tube(o.path,o.radii,i.main,{segments:32}),t.turned([[.353,.042],[.322,.108]],i.glow,{segments:40,squash:1.02});let a=[[-.42,.2,.058],[.5,.25,.042],[.02,.33,.034],[1.9,.22,.05],[3.2,.21,.056],[3.9,.32,.036],[-1.5,.29,.04]];for(let[s,u,l]of a){let c=.352-.585*u+.012;t.place([Math.sin(s)*c+u*.02,u,Math.cos(s)*c],[0,0,0],()=>t.place([0,0,0],[-.5,s,0],()=>t.slab(De(l,.5),.012,i.glow,{round:.003})))}})},cowboy(e){let{b:t,up:n,z:r}=e;e.dome(.012,.36,i.main),t.place([0,.27+n,r],[-.1,0,0],()=>{t.sheet(8,48,(o,a)=>{let s=Math.cos(W*a),u=Math.sin(W*a),l=.31+.22*o;return[s*l,.03+o*o*(.17*s*s-.06*u*u),u*l*1.02]},i.main),t.sheet(18,40,(o,a)=>{let s=Math.cos(W*a),u=Math.sin(W*a),l=Math.min(1,o/.6),c=Math.max(0,(o-.6)/.4),h=(.325-.085*l)*Math.cos(c*Math.PI/2),d=s*h,m=.075*Math.exp(-(d*d)/.0042)*Math.min(1,c*2.2);return[d,.03+.3*l+.035*Math.sin(c*Math.PI/2)-m,u*h*1.12]},i.main),t.turned([[.332,.035],[.319,.09]],i.deep,{segments:40,squash:1.12}),t.place([0,.066,.374],[-.2,0,0],()=>t.slab(De(.036),.012,i.metal))})},straw(e){let{b:t,up:n,z:r}=e;e.dome(.012,.36,i.main),t.place([0,.28+n,r],[-.1,0,.06],()=>{t.turned([[.55,-.02],[.556,-.008],[.42,.018],[.32,.03]],i.main,{segments:44,squash:1.04}),t.turned([[.32,.02],[.305,.18],[.275,.225],[.2,.245],[0,.25]],i.main,{segments:40,squash:1.1}),t.turned([[.327,.035],[.32,.105]],i.dark,{segments:40,squash:1.1})})},beret(e){let{b:t,up:n,z:r}=e;e.dome(.018,.385,i.main);let o=e.rim(.018,.385);t.ring([0,o.y,r],[o.rx+.002,o.rz+.002],.018,i.deep,{steps:40,segments:8}),t.place([-.055,.395+n,r-.02],[-.16,0,.24],()=>{t.ball([0,0,0],[.405,.142,.43],i.main,{rings:18,segments:40}),t.tube([[.02,.12,0],[.024,.155,0],[.036,.188,0]],[.016,.013,.01],i.main,{segments:8})})},chef({b:e,up:t,z:n}){e.place([0,.27+t,n],[-.05,0,.03],()=>{e.turned([[.325,0],[.33,.02],[.325,.18]],i.main,{segments:40,squash:1.16});for(let r=0;r<9;r++){let o=W*r/9+.2;e.ball([Math.cos(o)*.23,.26+.02*(r%2),Math.sin(o)*.26],[.155,.13,.155],i.main,{rings:10,segments:16})}e.ball([0,.34,0],[.26,.13,.28],i.main,{rings:12,segments:24})})},hardhat(e){let{b:t,f:n,up:r,z:o}=e,a=.045;e.dome(a,.43,i.main);let s=e.rim(a,.43);t.ring([0,s.y,o],[s.rx+.022,s.rz+.022],.02,i.main,{steps:44,segments:8}),t.place([0,s.y-.004,o+s.rz*.8],[.12,0,0],()=>t.ball([0,0,.09],[s.rx*.78,.018,.17],i.main,{rings:8,segments:24}));let{centre:u,radii:l}=n.skull,c=a+r;for(let h of[-.11,0,.11]){let d=Math.sqrt(1-(h/(l[0]+c))**2),m=Array.from({length:17},(p,f)=>{let x=-1.24+2.48*f/16;return[h,u[1]+Math.cos(x)*(l[1]+c)*d,u[2]+Math.sin(x)*(l[2]+c)*d]});t.tube(m,h?.022:.03,i.main,{segments:8})}t.place([0,s.y+.12,o+s.rz*.97],[-.35,0,0],()=>{t.place([0,0,0],[Math.PI/2,0,0],()=>t.turned([[.062,-.01],[.062,.03],[.05,.036]],i.dark,{segments:20})),t.ball([0,0,.026],[.05,.05,.022],i.glow,{rings:8,segments:16})})},graduate(e){let{b:t,up:n,z:r}=e;e.dome(.022,.39,i.dark);let o=.53+n;t.place([0,o,r],[-Math.PI/2+.2,0,.06],()=>t.slab(L0,.026,i.dark)),t.ball([0,o+.022,r+.004],[.032,.02,.032],i.main,{rings:6,segments:12}),t.tube(ie([[0,o+.03,r],[.14,o+.02,r+.12],[.25,o-.015,r+.215],[.275,o-.1,r+.24],[.275,o-.17,r+.24]],[.011,.011,.011,.011,.011],4).path,.011,i.main,{segments:8}),t.tube([[.275,o-.16,r+.24],[.275,o-.19,r+.24],[.275,o-.29,r+.24]],[.02,.026,.034],i.main,{segments:12})},propeller(e){let{b:t,f:n,up:r}=e,{centre:o,radii:a}=n.skull,s=.03+r,u=[i.main,i.glow,i.deep],l=e.rim(.03,.42);t.ring([0,l.y,e.z],[l.rx+.002,l.rz+.002],.016,i.main,{steps:44,segments:8}),t.place([0,l.y+.002,e.z+l.rz*.8],[.2,0,0],()=>t.ball([0,0,.09],[l.rx*.66,.015,.16],i.main,{rings:8,segments:24}));for(let h=0;h<6;h++)t.sheet(12,8,(d,m)=>{let p=Math.PI*.42*d,f=W*(h+m-.5)/6+Math.PI/2;return[o[0]+Math.sin(p)*Math.cos(f)*(a[0]+s),o[1]+Math.cos(p)*(a[1]+s),o[2]+Math.sin(p)*Math.sin(f)*(a[2]+s)]},u[h%3]);let c=o[1]+a[1]+s;t.tube([[0,c-.01,o[2]],[0,c+.09,o[2]]],.012,i.metal,{segments:8});for(let h of tt)t.place([h*.1,c+.085,o[2]],[h*.55,h*.35,0],()=>t.ball([0,0,0],[.105,.008,.038],i.main,{rings:6,segments:20}));t.ball([0,c+.09,o[2]],[.022,.022,.022],i.metal,{rings:6,segments:10})},antlers({b:e,skin:t}){for(let n of tt){let r=t([n*.42,.9,.04],-.02),o=(l,c,h)=>[r[0]+n*l,r[1]+c,r[2]+h],a=ie([o(0,0,0),o(.07,.13,-.01),o(.19,.22,0),o(.24,.37,.03)],[.034,.029,.025,.012]);e.tube(a.path,a.radii,i.wood,{segments:10});let s=ie([o(.06,.11,-.01),o(.045,.19,0),o(.06,.28,.02)],[.024,.02,.01]);e.tube(s.path,s.radii,i.wood,{segments:10});let u=ie([o(.17,.21,0),o(.27,.23,.01),o(.33,.29,.03)],[.022,.018,.01]);e.tube(u.path,u.radii,i.wood,{segments:10})}},cat({b:e,skin:t}){for(let n of tt)e.place(t([n*.5,.86,.16],-.05),[-.1,n*.16,-n*.3],()=>{e.turned([[.142,0],[.124,.085],[.072,.18],[.014,.258],[0,.262]],i.main,{segments:24,squash:.42}),e.place([0,.02,.032],[0,0,0],()=>e.turned([[.094,0],[.08,.07],[.042,.142],[0,.194]],i.glow,{segments:20,squash:.42}))})},bunny({b:e,skin:t}){for(let n of tt)e.place(t([n*.36,.93,0],-.05),[-.06,n*.12,n>0?-.34:.1],()=>{e.ball([0,.19,0],[.07,.21,.036],i.main,{rings:16,segments:18}),e.ball([0,.185,.018],[.04,.165,.026],i.glow,{rings:14,segments:16})})},sprout({b:e,skin:t}){let n=t([0,1,-.05],-.015),r=ie([n,[n[0]+.012,n[1]+.07,n[2]],[n[0],n[1]+.15,n[2]]],[.018,.014,.012]);e.tube(r.path,r.radii,i.main,{segments:8});for(let o of tt)e.place([n[0],n[1]+.145,n[2]],[.55,0,o*(o>0?.42:.6)],()=>{e.sheet(14,8,(a,s)=>{let u=(s-.5)*2,l=.066*Math.sin(Math.PI*a**.75)+.002;return[o*.17*a,.055*a*a+.022*Math.abs(u)*Math.sin(Math.PI*a),u*l]},i.main)})},earmuffs(e){let t=Ja(e,.017,i.metal);for(let n of tt)t(n,()=>{e.b.ball([n*.02,0,0],[.092,.15,.142],i.main,{rings:14,segments:24});for(let r=0;r<18;r++){let o=W*r/9+(r>8?.35:0),a=r>8?.055:.012,s=r>8?.084:.12;e.b.ball([n*a,Math.sin(o)*s,Math.cos(o)*s*.95],[.047,.047,.047],i.main,{rings:7,segments:10})}})},blossoms({b:e,skin:t}){let n=[i.main,i.snow,i.glow];for(let r=0;r<15;r++){let o=W*r/15,a=He([Math.sin(o),.72,Math.cos(o)]),s=[-Math.asin(a[1])*.75,Math.atan2(a[0],a[2]),0];e.place(t(a,.022),s,()=>nn(e,r%3===0?.088:.066,n[r%3],r%3===2?i.main:i.metal));let u=o+W/30,l=He([Math.sin(u),.7,Math.cos(u)]);e.place(t(l,.008),[-Math.asin(l[1])*.75,Math.atan2(l[0],l[2]),.7*(r%2?1:-1)],()=>e.ball([0,0,0],[.028,.062,.01],i.leaf,{rings:6,segments:10}))}},helmet({b:e,z:t}){e.ring([0,-.45,t],[.35,.35],.055,i.main,{steps:44,segments:12}),e.ring([0,-.37,t],[.41,.41],.02,i.metal,{steps:44,segments:8}),e.ball([.33,-.4,t+.26],[.03,.03,.03],i.glow,{rings:6,segments:10}),e.ball([0,.05,t],[.6,.6,.6],i.clearGlass,{rings:26,segments:44,to:.76})},horns({b:e,skin:t}){for(let n of tt){let r=t([n*.48,.84,.24],-.02),o=ie([r,[r[0]+n*.05,r[1]+.09,r[2]+.01],[r[0]+n*.045,r[1]+.18,r[2]+.03],[r[0]+n*.005,r[1]+.25,r[2]+.05]],[.055,.044,.026,.004]);e.tube(o.path,o.radii,i.main,{segments:14})}},cloud({b:e,cover:t,z:n}){let r=Math.max(.7,t.top+.15),o=[[0,0,0,.12],[-.14,-.03,.01,.092],[.14,-.025,0,.1],[.055,.062,-.02,.1],[-.065,.05,0,.09],[.24,-.055,0,.062],[-.235,-.06,0,.06]];for(let[a,s,u,l]of o)e.ball([a,r+s,n+u],[l,l*.86,l],i.main,{rings:12,segments:18})},headband({b:e,skin:t}){e.sheet(4,56,(n,r)=>{let o=W*r,a=Math.PI*(.37+.062*n-.012*Math.sin(o));return t([Math.sin(a)*Math.cos(o),Math.cos(a),Math.sin(a)*Math.sin(o)],.008+.014*Math.sin(Math.PI*n))},i.main)}};var ns=Object.keys(Jn),Xu=Object.keys(Jo),Ku={neck:Object.keys(zo),back:Object.keys(Uo),hand:Object.keys(Yn)},Qa=new WeakMap;function Qo(e,t,n="none"){let r=Jn[e]??Jo[e];if(!r)return null;let o=e in Jn?n:"none",a=Qa.get(t);a||Qa.set(t,a=new Map);let s=`${e}:${o}`,u=a.get(s);if(!u){let l=new wt;r(Ia(l,t,o,an.includes(e))),a.set(s,u=l.build())}return u}var es=new Map;function os(e){let t=zo[e]??Uo[e]??Yn[e]??Ko[e];if(!t)return null;let n=es.get(e);if(!n){let r=new wt;t(r),es.set(e,n=r.build(e in Yn?za(e):e in Ko?Xa:1))}return n}function rs(e,t){let n=$e.ray;if(t==="hand"){let o=1+(e.hand/n.hand-1)*.6;return[o,o,o]}let r=e.chest[1]/n.chest[1];return[r,1+(e.waist[0]/n.waist[0]-1)*.6,r]}var ts=new WeakMap;function as(e,t,n){let r=ts.get(e);r||ts.set(e,r=new Map);let o=`${t}:${n}`,a=r.get(o);if(a===void 0){a=Gn(t,e,an.includes(n)).top-X.top;let s=Qo(n,e,t);if(s)for(let u=1;u<s.positions.length;u+=3)a=Math.max(a,s.positions[u]-X.top);a=Math.max(0,a),r.set(o,a)}return a}var Yt=(e,t,n)=>e+(t-e)*n,sn={x:0,y:.07,rx:.64,ry:.92,reach:.8},Zn={x:0,y:.48,rx:.9,ry:1.5,reach:1.2},_0=.22,O0=.58,P0=7.5,C0=1.85,to=40,ln=e=>{let t=new Map;return n=>{let r=t.get(n);return r===void 0&&t.set(n,r=e(n)),r}},F0=ln(e=>To(Wt,zt,Ie[e])),cc=ln(e=>To(24,36,Ie[e])),I0=ln(e=>{let[t,n,r]=e.split(":");return Do(n,Ie[t],r==="tucked")}),D0=ln(e=>{let[t,n,r]=e.split(":");return Qo(n,Ie[t],r)}),H0=ln(e=>os(e)),Qn={head:e=>F0(e),hair:(e,t,n)=>I0(`${e}:${t}:${n?"tucked":"out"}`),onHead:(e,t,n)=>t==="none"?null:D0(`${e}:${t}:${ns.includes(t)?n:"none"}`),onBody:e=>e==="none"?null:H0(e)};function ss(e,t,n,r,o=pt(),a=new Float32Array(16)){let{pose:s,paint:u,frame:l,style:c,held:h}=e,d={...e.rig,size:e.rig.size*Ct(c.shape)},m=tn(t,n,l,s.presence,s.grow),p=Math.cos(s.bodyTurn),f=Bn(c.who,c.shape),x=r?f:Gr(f,s.bodyTurn,Ur),w=kn(s,x,o),k=Aa(l),y=.4*m.unit*d.size,b=Yt(P0,C0,d.lens),v=2*b*y/n,A=Math.max(.1,b-1.6),_=b+1.6,P=new Float32Array(16);P[0]=v*n/t,P[5]=v,P[10]=(_+A)/(A-_),P[11]=-1,P[14]=2*_*A/(A-_);let U=m.x+w.headX*m.unit,T=m.y+w.headY*m.unit-.5*y,R=We(U/t*2-1,1-T/n*2,0),[M,K,pe]=X.pivot,re=Mt(We(0,s.lift,s.lean-b),We(M,K,pe),Xn(s.yaw),Vo(-s.pitch),Yo(s.roll),We(-M,-K,-pe)),ee=Mt(R,P,re),he=Ya(ee,X.neck),Me=(te,Oe)=>{let Pe=e.sizes?.[te]??1;return Pe===1?Oe:Mt(Oe,jn(Pe,Pe,Pe))},Ae=te=>u.plain?u.wear[0]:Sr(c,te,u.wear[0]),Ee=qn.head(s,1/(.4*d.size)),Be=["head","face"].flatMap(te=>{let Oe=c.wear[te],Pe=Qn.onHead(c.who,Oe,c.hair);return Pe?[{mesh:Pe,main:Ae(te),see:Me(te,ee),turn:Me(te,re),away:b,part:[0,1],melt:0,bend:Gt(Go[Oe],re,Ee)}]:[]}),S=St();S[0]=2*m.unit/t,S[5]=2*m.unit/n,S[10]=-.25,S[12]=2*(m.x+w.shoulderX*m.unit)/t-1,S[13]=1-2*(m.y+w.drop*m.unit)/n;let G=Xn(s.bodyTurn),Q=w.joints[q.handL*2]-w.shoulderX,ue=w.drop-w.joints[q.handL*2+1],ae=r?xn(x,w,a)[q.handL]:0,fe=r?p*ae-Math.sin(s.bodyTurn)*Q:0,$=Math.sin(s.bodyTurn),we=1/f.slope[1]**2,Le=1/(f.chest[1]*xe.chest)**2,Ne=[$*p*(Le-we),$*$*we+p*p*Le],Rt=(te,Oe)=>{let Pe=Qn.onBody(Oe);if(!Pe)return null;let qe=[G];if(te==="hand"){let V=We(Q,ue,ae);r?qe.push(V):qe.unshift(V)}let O=Wa[Oe];if(O){let V=Math.sin(s.cloud*O.pace)*O.far,[z,ge,nt]=O.at;qe.push(We(z,ge,nt),O.does==="folds"?jn(1-Math.abs(O.far)+V,1,1):O.does==="swings"?Yo(V):Xn(V),We(-z,-ge,-nt))}qe.push(jn(...rs(f,te))),te==="hand"&&s.tossTurn&&qe.push(We(0,Xo+s.tossUp,0),Vo(-s.tossTurn),We(0,-Xo,0));let j=Me(te,Mt(...qe)),ce=Gt(Go[Oe],G,te==="hand"?qn.hand(s):qn.body(s));return{mesh:Pe,main:Ae(te),see:Mt(S,j),turn:Mt(We(0,0,-to),j),away:to,part:Ne,melt:1-k,bend:ce}},_e=Rt("back",c.wear.back),ut=Rt("neck",c.wear.neck),Tt=[ut,_e].filter(te=>te!==null);return{rig:d,l:m,facing:p,build:x,at:w,full:k,see:ee,turn:re,trailing:Ee,neckX:((he[0]*.5+.5)*t-m.x)/m.unit,neckY:((.5-he[1]*.5)*n-m.y)/m.unit,head:Qn.head(c.who),hair:Qn.hair(c.who,c.hair,an.includes(c.wear.head)&&Un.includes(c.hair)),onHead:Be,roundNeck:Zo.includes(c.wear.head)?Be.slice(0,1):[],back:_e,atNeck:ut,neckAndBack:Tt,behindBody:Tt.map(te=>te===ut?{...te,melt:te.melt*7}:te),inHand:h?Rt("hand",h.id):null,handSeen:fe,cloud:{blobs:fa(s.cloud,u.hues).map(te=>({...te,reach:te.reach*Yt(sn.reach,Zn.reach,k)})),x:sn.x+s.bodyShift*.5+s.sway*.6,y:Yt(sn.y,Zn.y,k),rx:Yt(sn.rx,Zn.rx,k),ry:Yt(sn.ry,Zn.ry,k),bright:.5+.58*s.energy,kept:Yt(_0,O0,k)}}}var is=(e,t)=>e.line>0?Math.max(.0095*t,1.7)*Math.max(e.line,1):0;var At=[.013,2.8],N0=5,ls=e=>Math.floor(e*N0),us=e=>{let t=Math.min(1,Math.max(0,e/.75));return t*t*(3-2*t)},cs=(e,t)=>e.squares>0?Math.max(2,Math.round(t/e.squares)):1,hs=.58,er=8;function ms(e){let t=e.getExtension("WEBGL_debug_renderer_info");return String(e.getParameter(t?t.UNMASKED_RENDERER_WEBGL:e.RENDERER)??"")}var ps=e=>/swiftshader|llvmpipe|basic render|software/i.test(e);function fs(e){let t=/^ANGLE \((.*)\)$/.exec(e.trim())?.[1]??e,[n,r]=t.split(", ");return(r??n).replace(/\s*\(0x[0-9a-f]+\)/gi,"").replace(/\s+(?:Direct3D|OpenGL|Vulkan).*$/i,"").replace(/\((?:R|TM)\)/gi,"").replace(/\s+/g," ").trim().slice(0,60)}var $0=6,W0=4,no=class{constructor(t){this.gl=t;g(this,"timer");g(this,"asked",[]);g(this,"turn",0);g(this,"timing",!1);this.timer=t.getExtension("EXT_disjoint_timer_query_webgl2")}begin(){let{gl:t,timer:n}=this;if(!n||this.asked.length>=W0||this.turn++%$0)return;let r=t.createQuery();r&&(t.beginQuery(n.TIME_ELAPSED_EXT,r),this.asked.push(r),this.timing=!0)}end(){!this.timing||!this.timer||(this.gl.endQuery(this.timer.TIME_ELAPSED_EXT),this.timing=!1)}answers(){let{gl:t,timer:n}=this,r=[];for(;n&&this.asked.length&&t.getQueryParameter(this.asked[0],t.QUERY_RESULT_AVAILABLE)===!0;){let o=this.asked.shift(),a=Number(t.getQueryParameter(o,t.QUERY_RESULT))/1e6;t.deleteQuery(o),t.getParameter(n.GPU_DISJOINT_EXT)===!0?this.forget():a>0&&r.push(a)}return r}forget(){for(let t of this.asked)this.gl.deleteQuery(t);this.asked=[]}},qt=[.5,.6,.7,.85,1],ds=1e3/60,z0=.88,U0=.62,G0=.5,gs=14,ys=e=>[...e].sort((t,n)=>t-n)[e.length>>2];function bs(e,t,n,r){let o=Math.min(Math.max(r,ds),2*ds),a=(l,c)=>c*(qt[l]/qt[e])**2,s=n===null?0:Math.min(t,n);if(s>o*z0){let l=e;for(;l>0&&a(l,s)>o*U0;)l--;return l}let u=e+1;return u<qt.length&&a(u,t)<o*G0?u:e}var B=e=>e.toFixed(4),me=e=>`vec2(${B(e[0])}, ${B(e[1])})`,V0=[-.5014,.6217,.6017],Y0=[-.2802,.3474,.8949],ws=e=>`vec3(${e.map(B).join(", ")})`,ks=`
uniform vec3 uOrb[6];     // the Lens cloud's blobs: middle x, y (lens radii, +y down), reach
uniform vec3 uOrbCol[6];

const vec3 LIGHT_FROM = ${ws(V0)};
const vec3 SHINE_FROM = ${ws(Y0)};
const vec3 LENS_BLACK = vec3(0.0196, 0.0196, 0.0275);

// The Lens cloud at a place in the lens (|u| < 1 is inside it): six soft blobs, screen-blended,
// exactly as src/styles/lens-cloud.css stacks them. "blend" is the same cloud as one colour (the
// blobs averaged by how strongly each is felt) and how much of the place it covers: light themes
// use that, because light added to light only goes white.
vec3 cloudAt(vec2 u, out vec4 blend) {
  vec3 acc = vec3(0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  float clear = 1.0;
  for (int i = 0; i < 6; i++) {
    vec2 d = (u - uOrb[i].xy) / uOrb[i].z;
    float r2 = dot(d, d);
    float w = exp(-r2 * 2.4);
    acc = 1.0 - (1.0 - acc) * (1.0 - uOrbCol[i] * (w * 0.82));
    // A wider, softer share for the averaged colour, so one hue hands over to the next slowly.
    float share = exp(-r2 * 0.95);
    sum += uOrbCol[i] * share;
    total += share;
    clear *= 1.0 - share * 0.9;
  }
  blend = vec4(sum / max(total, 0.0001), 1.0 - clear);
  return acc;
}
`,xs=`
// Light as a cartoon has it: all of it, or none.
float flatLight(float lambert) {
  return smoothstep(-0.02, 0.03, lambert);
}
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
// Strokes side by side along x, each with a weight of its own that comes and goes on its way along y.
float strokes(vec2 p, float beat) {
  float own = hash(vec2(floor(p.x), beat));
  return smoothstep(0.5, 0.12, abs(fract(p.x) - 0.5)) * (0.62 + 0.38 * sin(p.y * 0.55 + own * 40.0));
}
// Something in pencil, or in chalk on a dark desktop: its colour, thin all over, under slanted
// strokes, with others across them in the shade (a pencil) or where the light lands (chalk). "wide"
// is how far apart they are. It is drawn again a few times a second.
vec3 pencil(vec3 col, vec2 q, float wide, float lit, float t, bool light) {
  float beat = floor(t * 5.0);
  vec2 p = (q + 0.004 * sin(q.yx * 29.0 + beat * vec2(2.4, 1.7))) / wide;
  float much = 0.36 + 0.5 * strokes(vec2(p.x * 0.5 + p.y, p.x - p.y * 0.5), beat);
  much += (light ? 1.0 - lit : 0.6 * lit) * (0.12 + 0.5 * strokes(vec2(p.y * 0.4 - p.x, p.y + p.x * 0.4), beat + 7.0));
  return mix(vec3(light ? 0.985 : 0.09), col, min(much, 1.0));
}
`,vs=`
precision highp float;
${ks}
${xs}

uniform vec2 uRes;        // canvas size, px
uniform vec4 uBlock;      // block origin x, y (px from the top left), one block unit in px; how much of it is in pencil (0\u20261)
uniform vec3 uTint[4];    // the body's own colour: crown, face, throat, and from the hips down
uniform vec4 uNebMap;     // the lens the cloud is seen through: middle x, y and radii, block units
uniform vec4 uNebula;     // how much of the cloud shows, how bright it is, how much of its colour dark glass keeps far from it; light in two flat steps (0\u20261)
uniform vec4 uRim;        // colour, strength
uniform vec4 uFeel;       // light theme (0 or 1), edge softness, stars, shading
uniform vec4 uMat;        // what it is made of: chrome, hologram, line, gloss (each 0\u20261; over 1 the line goes round a solid figure)
uniform float uPresence;  // 0 arriving and out of focus \u2026 1 in place
uniform float uCloud;     // seconds of billow
uniform float uSharp;     // 1 in big squares (byHand.ts): nothing about it is soft
uniform float uCut;       // 1: draw nothing, only clear what is behind (see-through looks). 2: only the shadow a hand in front throws. 3: only the line round hair

vec2 blockAt(vec2 frag) {
  return (vec2(frag.x, uRes.y - frag.y) - uBlock.xy) / uBlock.z;
}

vec3 screen(vec3 a, vec3 b) {
  return 1.0 - (1.0 - a) * (1.0 - clamp(b, 0.0, 1.0));
}

// The strongest channel, without the crease a plain max() leaves where two channels cross.
float peak(vec3 c) {
  vec3 c2 = c * c;
  return sqrt(sqrt(dot(c2, c2)));
}

// A few small stars that sit still and breathe, like the sparkles in the orb.
float starsAt(vec2 q) {
  const float CELL = 0.085;
  vec2 g = q / CELL;
  vec2 cell = floor(g);
  float h = hash(cell);
  if (h > 0.4) return 0.0;
  vec2 at = (vec2(hash(cell + 7.1), hash(cell + 13.7)) - 0.5) * 0.7;
  float r = length(fract(g) - 0.5 - at) * CELL;
  float size = mix(0.0022, 0.0046, hash(cell + 3.3));
  float breathe = 0.62 + 0.38 * sin(uCloud * (0.35 + h * 2.2) + h * 40.0);
  return breathe * exp(-(r * r) / (size * size));
}

// How wide the line round a look is there: a couple of pixels at any size, and wider round a solid
// figure (uMat.z is over 1, and says how much wider). A pencil's is uneven.
float lineWide(vec2 q) {
  float beat = floor(uCloud * 5.0);
  return max(0.0095, 1.7 / uBlock.z) * max(uMat.z, 1.0) * (1.0 + 0.5 * uBlock.w * sin(q.x * 27.0 + beat * 3.1) * sin(q.y * 33.0 - beat * 1.3));
}
// How much of it is outside the outline: half of it round a solid figure, or a finger would be all line.
float lineOut(vec2 q) {
  return uMat.z > 1.0 ? 0.5 * lineWide(q) : 0.0;
}

vec3 tintAt(float y) {
  vec3 c = mix(uTint[0], uTint[1], smoothstep(-0.42, -0.2, y));
  c = mix(c, uTint[2], smoothstep(-0.2, 0.03, y));
  return mix(c, uTint[3], smoothstep(0.03, 1.7, y));
}

// q        where on the canvas, block units
// facing   0 on the outline \u2026 1 facing the viewer
// n        the surface normal as the viewer sees it (+x right, +y up, +z towards the viewer)
// isHead   1 for the head, 0 for the body
// inside   how far in from the outline this is, block units
// through  comes back as how much of the shape the material keeps: 1 solid \u2026 0 clear
// Returns straight colour and the shape's own alpha.
vec4 paint(vec2 q, float facing, vec3 n, float isHead, float inside, out float through) {
  bool light = uFeel.x > 0.5;
  // The head has its own colours, from the crown down to the chin. The body's run from the throat
  // down, so a hand held up beside the head stays the colour of the arm it belongs to.
  vec3 col = tintAt(isHead > 0.5 ? q.y : max(q.y, 0.03));
  float inner = smoothstep(0.0, 0.62, facing);

  // The dark band inside the outline is the lens's own shading. Under the chin it would read as a
  // hard jaw line across the neck, so it is eased there.
  inner = mix(inner, 1.0, 0.55 * smoothstep(0.1, -0.7, n.y) * step(0.5, isHead));

  if (uNebula.x > 0.0) {
    // Glass bends what is inside it more near its edge.
    vec2 nq = q - vec2(n.x, -n.y) * (0.05 * (1.0 - facing));
    vec4 blend;
    vec2 u = (nq - uNebMap.xy) / uNebMap.zw;
    vec3 neb = cloudAt(u, blend) * uNebula.y;
    // The lens is as big as the figure standing still. This is how far past its edge a place is:
    // 0 inside it, 1 for a hand held up or an arm held out, which would leave the cloud behind.
    float beyond = smoothstep(0.8, 1.25, length(u));
    if (light) {
      // Frosted glass: the cloud tints the white, it never darkens it.
      // Far from the cloud the glass keeps some of the nearest colour: more when the whole figure
      // shows, and the most past the lens's edge, so a hand held up is not white on white.
      vec3 hue = clamp(blend.rgb / max(peak(blend.rgb), 0.001), 0.0, 1.0);
      float kept = mix(max(0.3, uNebula.z), 0.85, beyond);
      col = mix(col, hue, clamp(max(blend.a, kept) * uNebula.y, 0.0, 1.0) * 0.92 * uNebula.x);
    } else {
      // Dark glass: the cloud floats inside and dims towards the skin, as it does in the orb.
      float well = mix(0.14, 1.0, inner);
      // Where every hue overlaps, light on light washes out to grey. Leaning on the averaged colour
      // there keeps the middle of the cloud a colour.
      vec3 glow = mix(neb, blend.rgb * peak(neb), 0.45) * well;
      glow = max(mix(vec3(dot(glow, vec3(0.299, 0.587, 0.114))), glow, 1.3), 0.0);
      // Far from the cloud the glass keeps some of the nearest colour: a little close in, where a
      // dark edge frames the face, and more when the whole figure shows, so an arm or a leg is never
      // lost against a dark stage. Past the lens's edge it keeps the most: the nearest of the cloud
      // goes with a hand held up.
      glow = max(glow, blend.rgb * (mix(uNebula.z, max(uNebula.z, 0.8), beyond) * well));
      glow += vec3(starsAt(q) * uFeel.z * well * 0.85);
      col = screen(col, glow * uNebula.x);
    }
  }

  if (uMat.x > 0.0) {
    // Polished metal, as a studio would light it: a bright sky above, a dark band below the
    // horizon, and a little light bounced back up from the floor. The horizon is tipped towards
    // the light, so a limb standing upright still has a bright side and a dark one, and every
    // edge between them is soft: a hard one draws shapes on the body that are not there.
    // The bands are broad, so a gentle turn of the surface (a knee, a hip, the chest) is a gentle
    // change of light, never a stripe.
    float up = n.y - 0.26 * n.x + 0.14;
    vec3 sky = mix(uTint[1], uTint[0], smoothstep(0.0, 1.0, up));
    vec3 ground = mix(uTint[2], uTint[3], smoothstep(-0.1, -1.0, up));
    vec3 mirror = mix(ground, sky, smoothstep(-0.95, 0.7, up));
    mirror = mix(mirror, uTint[1] * 0.82, 0.3 * smoothstep(-0.6, -0.98, up));
    col = mix(col, mirror, uMat.x);
  }

  // Soft light from the upper left. Flat is the Lens way; clay and chrome ask for some.
  float lambert = clamp(dot(n, LIGHT_FROM), -0.4, 1.0), shine = pow(max(dot(n, SHINE_FROM), 0.0), 26.0);
  if (uNebula.w > 0.0) {
    lambert = flatLight(lambert);
    if (uBlock.w > 0.0) col = pencil(col, q, max(${B(At[0])}, ${B(At[1])} / uBlock.z), lambert, uCloud, light);
    // As bright as it is where the light lands.
    lambert *= 0.77;
    shine = smoothstep(0.5, 0.56, shine) * isHead;
  }
  col *= mix(1.0, 0.6 + 0.52 * lambert, uFeel.w);
  col += vec3(shine * uMat.w * (light ? 0.3 : 0.5));

  // The rim: the edge catches the light, most on the side the light comes from.
  float edge = pow(1.0 - facing, 3.0);
  float side = dot(normalize(n.xy + vec2(0.00001)), normalize(LIGHT_FROM.xy));
  float lit = 0.36 + 0.64 * smoothstep(-0.4, 0.9, side);
  col = mix(col, uRim.rgb, clamp(edge * lit * uRim.a, 0.0, 1.0));

  through = 1.0;
  if (uMat.y > 0.0) {
    // A projection: scan lines, a brighter band that travels down it, and a body you can see past.
    float period = max(0.03, 5.0 / uBlock.z);
    float scan = 0.5 + 0.5 * sin(6.2832 * (q.y / period - uCloud * 0.5));
    float band = clamp(1.0 - abs(fract(q.y * 0.42 - uCloud * 0.08) - 0.5) * 14.0, 0.0, 1.0);
    col = mix(col, col * (0.74 + 0.4 * scan) + uRim.rgb * (0.3 * band), uMat.y);
    through = mix(1.0, clamp(0.3 + 0.7 * pow(1.0 - facing, 1.6) + 0.1 * scan + 0.2 * band, 0.0, 1.0), uMat.y);
  }
  if (uMat.z > 0.0) {
    // Only the outline, over the faintest fill. Over 1 the fill is solid.
    float drawn = min(uMat.z, 1.0), bold = step(1.001, uMat.z), w = lineWide(q);
    float stroke = 1.0 - smoothstep(w, w + max(0.004, 1.3 / uBlock.z), inside);
    col = mix(col, uRim.rgb, stroke * drawn);
    through = mix(through, max(stroke, mix(0.085, 1.0, bold)), drawn);
  }

  // Out of focus while it arrives.
  float soft = uFeel.y + (1.0 - uPresence) * 0.55;
  float alpha = smoothstep(0.0, soft, facing) * smoothstep(0.0, 0.75, uPresence);
  return vec4(col, alpha);
}
`,un=`#version 300 es
// One triangle that covers the canvas.
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`,tr=`#version 300 es
${vs}
uniform vec4 uBody;       // where the neck leaves the head (x, y), the middle of the shoulders (x), how far the upper body has dropped
uniform vec4 uFrame;      // the slope to the shoulders: middle y, radii; how much of the whole figure shows (0 bust \u2026 1 full)
uniform vec4 uTorso[3];   // chest, waist, hips: middle x, y, half width, half height
uniform vec2 uJ[16];      // the joints (render/body.ts)
uniform vec4 uArm;        // an arm's radius at the shoulder, the elbow and the wrist; a hand's length
uniform vec4 uLeg;        // a leg's radius at the hip, the knee, the calf and the ankle
uniform vec4 uEnds;       // half the neck's width, a foot's length; how far the left hand is closed round what it holds (0\u20261), and whether it holds anything (0 or 1)
uniform vec4 uHands;      // left hand in front (0\u20261), right hand in front; which edge each thumb is on (\u22121\u20261), left then right
uniform vec4 uFloor;      // the pool under the feet: colour, strength
uniform vec4 uGround;     // its middle x, y and half width; how high the feet are (0\u20261)
// Always 1 (renderer.ts). Loops count to it, so the compiler can't see how many times they run and
// keeps them as loops. Unrolled, every sample of the figure was a whole copy of it, and Windows'
// shader compiler took a minute and a half over this shader, with the window frozen meanwhile.
uniform int uOne;
// How much of this figure shows (0\u20261): 1, except while the flat figure and the round body hand
// over to each other a little way off the front (renderer.ts ROUND_FROM \u2026 ROUND_TO).
uniform float uOpacity;
out vec4 outColour;

// <flat>
float sdRound(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
// </flat>

// The smaller of two distances, with the crease between them rounded off over k.
float melt(float a, float b, float k) {
  // Cubic, so the bend is smooth to the second order: a mirror finish shows no line where it starts.
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k * (1.0 / 6.0);
}

// <flat>
// How far p is from the line a to b, and how far along it the nearest point is (0 at a \u2026 1 at b).
float along(vec2 p, vec2 a, vec2 b, out float t) {
  vec2 ab = b - a;
  t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return length(p - a - ab * t);
}

// A limb: a line from a to b that is ra thick at a and rb thick at b.
float seg(vec2 p, vec2 a, vec2 b, float ra, float rb) {
  float t;
  float d = along(p, a, b, t);
  return d - mix(ra, rb, t);
}

// An oval. Close to a true distance near its edge, which is where it matters.
float ell(vec2 p, vec2 c, vec2 r) {
  vec2 q = p - c;
  float k0 = length(q / r);
  float k1 = length(q / (r * r));
  return k0 < 0.0001 ? -min(r.x, r.y) : k0 * (k0 - 1.0) / k1;
}

// A hand (0 is the left of the screen): a mitten, drawn in its own space, where x runs along the
// forearm from the wrist and y across it towards the thumb, both in hand lengths (render/body.ts
// HAND). uHands.z and .w say which edge the thumb is on: as one passes through 0 that hand turns
// over, and for a moment it is a plain paddle with its thumb behind it.
float handAt(vec2 q, int i) {
  int k = i * 3;
  vec2 w = uJ[k + 2];
  vec2 u = w - uJ[k + 1];
  u /= max(length(u), 0.000001);
  float side = i == 0 ? -1.0 : 1.0;
  vec2 lean = vec2(1.0, i == 0 ? uHands.z : uHands.w);
  vec2 p = vec2(dot(q - w, u), dot(q - w, vec2(-u.y, u.x)) * side) / uArm.w;
  float d = ell(p, ${me(H.palm)} * lean, ${me(H.palm.slice(2))});
  // Only the left hand holds things. Closed round one, its fingers fold in and its thumb lies over them.
  float g = i == 0 ? uEnds.z : 0.0;
  vec2 f0 = ${me(H.fingers[0])} * lean;
  vec2 f1 = mix(${me(H.fingers[1])}, ${me(H.fist.fingers[0])}, g) * lean;
  vec2 f2 = mix(${me(H.fingers[2])}, ${me(H.fist.fingers[1])}, g) * lean;
  float r1 = mix(${B(H.fingers[1][2])}, ${B(H.fist.fingers[0][2])}, g), r2 = mix(${B(H.fingers[2][2])}, ${B(H.fist.fingers[1][2])}, g);
  float fingers = min(seg(p, f0, f1, ${B(H.fingers[0][2])}, r1), seg(p, f1, f2, r1, r2));
  d = melt(d, fingers, 0.09);
  // The thumb joins with less of a web, so the gap between it and the fingers stays a gap.
  vec2 tip = mix(${me(H.thumb[1])}, ${me(H.fist.thumb)}, g) * lean;
  d = melt(d, seg(p, ${me(H.thumb[0])} * lean, tip, ${B(H.thumb[0][2])}, mix(${B(H.thumb[1][2])}, ${B(H.fist.thumb[2])}, g)), mix(0.03, 0.08, g));
  return d * uArm.w;
}
// The forearm and hand of one arm: it keeps its width below the elbow, then thins to the wrist.
// With hand true, only the hand.
float lowerAt(vec2 q, int i, bool hand) {
  float h = handAt(q, i);
  if (hand) return h;
  int k = i * 3;
  float t;
  float d = along(q, uJ[k + 1], uJ[k + 2], t) - mix(uArm.y, uArm.z, smoothstep(0.2, 1.0, t));
  return melt(d, h, 0.012);
}
float foreAt(vec2 q, int i) {
  return lowerAt(q, i, false);
}
float upperAt(vec2 q, int i) {
  int k = i * 3;
  return seg(q, uJ[k], uJ[k + 1], uArm.x, uArm.y);
}
float legAt(vec2 q, int i) {
  int k = 6 + i * 3;
  float t;
  // The thigh thins towards the knee, slowly at first.
  float d = along(q, uJ[k], uJ[k + 1], t) - mix(uLeg.x, uLeg.y, t * (0.6 + 0.4 * t));
  // The shin keeps its width below the knee, swells a little at the calf, then thins to the ankle.
  float shin = along(q, uJ[k + 1], uJ[k + 2], t);
  float calf = (uLeg.z - uLeg.y) * smoothstep(0.1, 0.4, t) * (1.0 - smoothstep(0.4, 0.8, t));
  d = min(d, shin - mix(uLeg.y, uLeg.w, smoothstep(0.35, 1.0, t)) - calf);
  // The foot, in foot lengths from the ankle: x out to the side, y down (render/body.ts FOOT). The
  // heel carries on from the shin; the front of the foot turns out, lies flat, and melts into both.
  float len = uEnds.y;
  vec2 p = (q - uJ[k + 2]) * vec2(i == 0 ? -1.0 : 1.0, 1.0) / len;
  d = min(d, seg(p, vec2(0.0), ${me(ne.heel)}, uLeg.w / len, ${B(ne.heel[2])}) * len);
  float front = seg(p, vec2(${B(ne.ball[0])}, ${B(ne.sole-ne.ball[1])}), vec2(${B(ne.toes[0])}, ${B(ne.sole-ne.toes[1])}), ${B(ne.ball[1])}, ${B(ne.toes[1])}) * len;
  return melt(d, front, 0.06);
}

// How softly an arm joins the body where the light is concerned (0 is the left of the screen). An
// arm that hangs lies against the chest above the armpit, and two outlines that close together
// would be shaded as a seam between them. So near the shoulder, on the armpit's side of the arm, the
// two are lit as one mass; further down the arm they are two again.
float joinAt(vec2 q, int i) {
  int k = i * 3;
  vec2 from = q - uJ[k];
  vec2 u = uJ[k + 1] - uJ[k];
  u /= max(length(u), 0.000001);
  float pit = dot(from, vec2(-u.y, u.x)) * (i == 0 ? -1.0 : 1.0);
  float near = 1.0 - smoothstep(0.1, 0.24, length(from));
  return mix(0.02, 0.11, near * smoothstep(-0.015, 0.03, pit));
}

// How much an upper arm hangs: 1 straight down along the side, 0 out to the side or raised.
float hangs(int i) {
  vec2 u = uJ[i * 3 + 1] - uJ[i * 3];
  return smoothstep(0.55, 0.85, u.y / max(length(u), 0.000001));
}

// The figure: neck, shoulders, torso, arms and legs, melted into one. x is negative inside its
// outline. y is the same measure as the light sees it (see joinAt), never nearer the edge than x.
vec3 figureArmsAt(vec2 q) {
  vec2 s = vec2(q.x - uBody.z, q.y - uBody.w);
  // The neck is short. It leans from under the jaw to the middle of the shoulders, and widens a
  // little on the way.
  float down = smoothstep(uBody.y, uBody.w + 0.1, q.y);
  float nx = mix(uBody.x, uBody.z, down);
  float wide = uEnds.x + 0.02 * smoothstep(0.0, 0.1, s.y);
  float neck = sdRound(vec2(q.x - nx, s.y - 0.03), vec2(wide, 0.13), 0.05);
  // The slope from the neck out to the shoulders.
  vec2 t = (s - vec2(0.0, uFrame.x)) / uFrame.yz;
  float d = melt(neck, (length(t) - 1.0) * uFrame.z, 0.07);
  // The chest is a rounded slab, the waist an oval, and the hips a bar with round ends. Its flat
  // underside is the top of the notch the legs part at.
  d = melt(d, sdRound(q - uTorso[0].xy, uTorso[0].zw, uTorso[0].z * 0.55), 0.06);
  d = melt(d, ell(q, uTorso[1].xy, uTorso[1].zw), 0.1);
  d = melt(d, sdRound(q - uTorso[2].xy, uTorso[2].zw, min(uTorso[2].z, uTorso[2].w)), 0.08);
  // An arm joins the shoulder with hardly a web, so it leaves a clean gap beside the body. The legs
  // stay apart from each other, and in the middle they join the hips with hardly a crease, so the
  // notch between them keeps its corners.
  // The two sides in a loop, so each limb is compiled once (see uOne).
  float u[2], f[2];
  float legs = 1e5;
  for (int i = 0; i < 2 * uOne; i++) {
    u[i] = upperAt(q, i);
    f[i] = foreAt(q, i);
    legs = min(legs, legAt(q, i));
  }
  float u0 = u[0], u1 = u[1], f0 = f[0], f1 = f[1];
  // A forearm that has come in front crosses the slit between the arm and the chest, and what was
  // left of the slit above it showed as a speck. So a narrow slit closes as the hand comes forward;
  // a wide one, with the elbow well out, stays open. Close in, where the figure melts away below
  // the shoulders, the top of each slit would show as a dark spike in what is left: it closes too.
  // That wide join is only for an arm that hangs: raised (a wave, a cheer) it would fill the armpit
  // with a web, so there the arm leaves the shoulder with its own round cap.
  float bust = 1.0 - uFrame.w;
  vec2 hang = vec2(hangs(0), hangs(1));
  float edge = melt(melt(d, u0, mix(mix(0.02, 0.07, uHands.x), 0.16, bust * hang.x)), u1, mix(mix(0.02, 0.07, uHands.y), 0.16, bust * hang.y));
  edge = melt(melt(edge, f0, 0.02), f1, 0.02);
  float lit = melt(melt(d, min(u0, f0), joinAt(q, 0)), min(u1, f1), joinAt(q, 1));
  // Out at the sides the hips run into the thighs with no dent.
  float flank = mix(0.008, 0.06, smoothstep(0.04, 0.14, abs(q.x - uTorso[2].x)));
  // And how far the nearest arm is, upper or lower, either side.
  return vec3(melt(edge, legs, flank), melt(lit, legs, flank), min(min(u0, f0), min(u1, f1)));
}
vec2 figureAt(vec2 q) {
  return figureArmsAt(q).xy;
}

// The slope of a distance at q, from samples e either side of it: +x, -x, +y, -y. Each is walked
// in a loop (see uOne), so a part is compiled once for all four samples.
vec2 nearby(int k, float e) {
  return k == 0 ? vec2(e, 0.0) : k == 1 ? vec2(-e, 0.0) : k == 2 ? vec2(0.0, e) : vec2(0.0, -e);
}
// Two slopes in one walk: over a step of e (.xy), then, for chrome only, over w (.zw; see main).
vec4 figureSlopes(vec2 q, float e, float w) {
  vec4 g = vec4(0.0);
  int n = uMat.x > 0.0 ? 8 : 4;
  for (int k = 0; k < n * uOne; k++) {
    float step_ = k < 4 ? e : w;
    vec2 o = nearby(k - k / 4 * 4, step_);
    vec2 v = o / step_ * figureAt(q + o).y;
    if (k < 4) g.xy += v;
    else g.zw += v;
  }
  return g;
}
vec4 lowerSlopes(vec2 q, int i, bool hand, float e, float w) {
  vec4 g = vec4(0.0);
  int n = uMat.x > 0.0 ? 8 : 4;
  for (int k = 0; k < n * uOne; k++) {
    float step_ = k < 4 ? e : w;
    vec2 o = nearby(k - k / 4 * 4, step_);
    vec2 v = o / step_ * lowerAt(q + o, i, hand);
    if (k < 4) g.xy += v;
    else g.zw += v;
  }
  return g;
}
// </flat>

// Close in, the figure melts away below the shoulders, sooner at the sides, so what is left is a
// bust and not a pair of arms cut short. From further back it does not: the whole of it shows.
float goneAt(vec2 q) {
  float x = q.x - uBody.z, gone = smoothstep(0.22, 0.45, q.y - uBody.w + 0.9 * x * x);
  return mix(gone, step(0.4, gone), uSharp) * (1.0 - uFrame.w);
}

float cover(float d) {
  return clamp(0.5 - d * uBlock.z * (1.0 + 9.0 * uSharp), 0.0, 1.0);
}

// The pool under the feet, at a place measured in its own half widths: soft, or flat with an edge.
float poolAt(vec2 g) {
  float pool = exp(-dot(g, g) * 1.5);
  return mix(pool, smoothstep(0.36, 0.42, pool), uNebula.w) * uFloor.a * uFrame.w * (1.0 - 0.45 * uGround.w);
}

// One thing laid over what is there so far. Colours are straight; "acc" is premultiplied.
vec4 over(vec4 acc, vec3 col, float a) {
  return vec4(col * a, a) + acc * (1.0 - a);
}

// <flat>
// A soft part of the figure laid over what is there: it clears what is behind it first, so a
// see-through look never shows one part of itself through another.
// "d" is its outline and "lit" how far in the light takes a place to be (the same, for most parts).
// "rounded" is 1 for most of it and falls to 0 along the middle of a thin part (see main).
vec4 soft(vec4 acc, vec2 q, float d, float lit, vec2 slope, float fade, float rounded) {
  vec2 out2 = normalize(slope + vec2(0.000001));
  // A soft slab: it turns away from the viewer only close to its outline. A mirror needs more of a
  // curve to show anything, so chrome turns sooner.
  // A cartoon's shade is a wide band down one side of it.
  float deep = max(uMat.x, uNebula.w), turn = clamp(-lit / mix(0.042, 0.1, deep), 0.0, 1.0);
  // A mirror shows every crease, so chrome eases into its flat middle; the others keep the crisper turn.
  float facing = mix(sqrt(turn), sin(1.5708 * turn), uMat.x), depth = 0.0;
  float lean = sqrt(max(1.0 - facing * facing, 0.0)) * rounded;
  // Gentler than a true bevel, so soft light never draws a hard ledge along the shoulders.
  float tilt = mix(0.55, 0.8, deep);
  vec3 n = normalize(vec3(out2.x * lean * tilt, -out2.y * lean * tilt, facing + 0.3 * (1.0 - uNebula.w)));
  if (uMat.z > 0.0) {
    // A line goes by the outline alone, and is as wide as on the body that is turned (ROUND_PARTS).
    float w = lineWide(q);
    d -= lineOut(q);
    depth = w + (1.0 - clamp((w + d) * uBlock.z, 0.0, 1.0)) * max(0.004, 1.3 / uBlock.z);
    facing = 1.0;
  }
  float through;
  vec4 c = paint(q, facing, n, 0.0, depth, through);
  float shape = c.a * cover(d) * fade;
  if (uCut > 0.5) return vec4(0.0, 0.0, 0.0, max(acc.a, shape));
  return acc * (1.0 - shape) + vec4(c.rgb, 1.0) * (shape * through);
}
// </flat>

void main() {
  vec2 q = blockAt(gl_FragCoord.xy);
  float fade = 1.0 - goneAt(q);
  float here = smoothstep(0.0, 0.75, uPresence);
  // Measured over a wide step, so the slope is smooth where the parts melt together.
  const float E = 0.018;
  // A mirror shows a crease down the middle of a thin limb, where its two sides meet before either
  // has turned to face the viewer. Measured over a step wider than a limb, the slope fades to
  // nothing along that middle, so chrome turns through facing the viewer the way a round arm does.
  // Only chrome pays for the extra measuring.
  const float W = 0.06;
  vec4 acc = vec4(0.0);

#if FRONT == 0
  {
    vec3 at = figureArmsAt(q);
    float d = at.x;
    // The top of the neck is behind the jaw. It fades out there, so it never shows through a head
    // that is still arriving or has a soft outline. A hand held up beside the head is behind
    // nothing: where an arm is the nearest part of the figure, nothing fades.
    float arms = at.z;
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, q.y), 1.0 - smoothstep(0.0, 0.03, arms - d));
    if (uCut < 0.5) {
      if (uFloor.a > 0.0 && uFrame.w > 0.01) {
        // The pool of light (or shadow) under the feet. It tightens as the feet leave the ground.
        vec2 g = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
        acc = over(acc, uFloor.rgb, poolAt(g) * here);
      }
    }
    if (d < 2.0 / uBlock.z + lineOut(q)) {
      vec4 slopes = figureSlopes(q, E, W);
      vec2 slope = slopes.xy;
      float rounded = 1.0;
      if (uMat.x > 0.0) {
        vec2 wide = slopes.zw;
        rounded = mix(1.0, clamp(length(wide) / (2.0 * W), 0.0, 1.0), uMat.x);
      }
      acc = soft(acc, q, d, at.y, slope, fade * tucked, rounded);
    }
  }
#else
  {
    if (uCut > 1.5) {
      // The soft shadow a hand in front throws on what is behind it, down and away from the light.
      vec2 qs = q - vec2(0.012, 0.017);
      float shade = 0.0;
      // The left forearm, the left hand when it holds something, then the right forearm: each that
      // has come forward. One loop, so the arm is compiled once for all three (see uOne).
      for (int j = 0; j < 3 * uOne; j++) {
        int i = j == 2 ? 1 : 0;
        bool hand = j == 1;
        float w = hand ? uEnds.w : i == 0 ? uHands.x : uHands.y;
        if (w > 0.004) shade = max(shade, w * exp(-max(lowerAt(qs, i, hand), 0.0) / 0.03));
      }
      outColour = vec4(0.0, 0.0, 0.0, 0.34 * shade * fade * here * uOpacity);
      return;
    }
    // In front of the head, and of what the left hand holds. Each arm in turn: the hand on its own
    // while it holds something and the arm is not yet forward (only the left hand holds things),
    // then the forearm with its hand once it has come forward.
    // One loop and one soft(), so the arm and its light are compiled once for all of them.
    for (int j = 0; j < 4 * uOne; j++) {
      int i = j / 2;
      bool hand = j % 2 == 0;
      float w = i == 0 ? uHands.x : uHands.y;
      if (hand ? !(i == 0 && uEnds.w > 0.5 && w < 0.996) : !(w > 0.004)) continue;
      float d = lowerAt(q, i, hand);
      if (d < 2.0 / uBlock.z + lineOut(q)) {
        vec4 slopes = lowerSlopes(q, i, hand, E, W);
        vec2 slope = slopes.xy;
        float rounded = 1.0;
        if (uMat.x > 0.0) {
          vec2 wide = slopes.zw;
          rounded = mix(1.0, clamp(length(wide) / (2.0 * W), 0.0, 1.0), uMat.x);
        }
        acc = soft(acc, q, d, d, slope, hand ? fade : fade * w, rounded);
      }
    }
  }
#endif
  outColour = acc * uOpacity;
}
`;function nr(e){return tr.replace(`#version 300 es
`,`#version 300 es
#define FRONT ${e?1:0}
`)}var q0=`
uniform float uJz[16];    // how far each joint is towards the viewer (render/body.ts jointDepths)
uniform vec4 uSpin;       // the cosine and sine of the turn, the x it turns about, 1 to draw only the hands that have come in front
uniform vec4 uDepth;      // half the depth of the chest, the waist, the hips and the slope to the shoulders
float thinner = 0.0;      // how much of a line round it is inside its outline (0 where it has none)

vec3 jointAt(int k) {
  return vec3(uJ[k], uJz[k]);
}
// From the viewer's space to the body's, and back: a turn about the upright axis.
vec3 toBody(vec3 v) {
  return vec3(uSpin.x * v.x - uSpin.y * v.z, v.y, uSpin.y * v.x + uSpin.x * v.z);
}
vec3 toView(vec3 v) {
  return vec3(uSpin.x * v.x + uSpin.y * v.z, v.y, uSpin.x * v.z - uSpin.y * v.x);
}
// A limb: from a to b, ra thick at a and rb thick at b.
float limb(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return length(p - a - ab * t) - mix(ra, rb, t);
}
// An oval in three dimensions, close to a true distance near its surface.
float egg(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 < 0.0001 ? -min(r.x, min(r.y, r.z)) : k0 * (k0 - 1.0) / k1;
}
// The trunk as one surface: at every height an oval as wide and as deep as the chest, the waist and
// the hips are where each is, easing from one to the next, with rounded ends. Built from parts (a
// slab, an egg, a slab) its slope jumped where they met, and a shiny look showed every join as a
// band across the body.
float trunk(vec3 p) {
  vec4 c = uTorso[0], w = uTorso[1], h = uTorso[2];
  float top = c.y - c.w, bottom = h.y + h.w;
  float y = clamp(p.y, top, bottom);
  float a = smoothstep(c.y, w.y, y), b = smoothstep(w.y, h.y, y);
  vec3 row = mix(mix(vec3(c.x, c.z, uDepth.x), vec3(w.x, w.z, uDepth.y), a), vec3(h.x, h.z, uDepth.z), b);
  vec2 r = row.yz;
  float side = (length(vec2(p.x - row.x, p.z) / r) - 1.0) * min(r.x, r.y);
  float ends = max(top - p.y, p.y - bottom);
  // A smooth maximum, so the ends are rounded, not cut.
  float k = 0.14;
  float m = max(k - abs(side - ends), 0.0) / k;
  return max(side, ends) + m * m * k * 0.25;
}
// A limb whose thickness eases from ra at a to rb at b, flat at both ends, so where two limbs meet
// at a joint with the same thickness the surface carries on with no crease. A plain cone per part
// changed its slope at every joint, and a shiny look showed each as a ring.
float taper(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  return length(p - a - ab * t) - mix(ra, rb, t * t * (3.0 - 2.0 * t));
}
// The same, through a third thickness rm at the share mid of the way: a calf.
float swell(vec3 p, vec3 a, vec3 b, float ra, float rm, float rb, float mid) {
  vec3 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
  float u = t < mid ? t / mid : (t - mid) / (1.0 - mid);
  u = u * u * (3.0 - 2.0 * u);
  return length(p - a - ab * t) - (t < mid ? mix(ra, rm, u) : mix(rm, rb, u));
}

// A hand, as handAt draws it, given a little thickness: the palm, the fingers and the thumb lie in a
// plane through the forearm.
float roundHand(vec3 p, int i) {
  int k = i * 3;
  vec3 w = jointAt(k + 2);
  vec3 u = w - jointAt(k + 1);
  u /= max(length(u), 0.000001);
  vec3 v = vec3(-u.y, u.x, 0.0);
  v /= max(length(v), 0.000001);
  vec3 o = cross(u, v);
  float side = i == 0 ? -1.0 : 1.0;
  float lean = i == 0 ? uHands.z : uHands.w;
  // Thinner front to back than across: a mitten, not a ball.
  vec3 h = vec3(dot(p - w, u), dot(p - w, v) * side, dot(p - w, o) * 2.2) / uArm.w;
  float g = i == 0 ? uEnds.z : 0.0;
  vec3 l = vec3(1.0, lean, 1.0);
  float d = egg(h - vec3(${me(H.palm)}, 0.0) * l, vec3(${me(H.palm.slice(2))}, 0.229));
  vec3 f0 = vec3(${me(H.fingers[0])}, 0.0) * l;
  vec3 f1 = vec3(mix(${me(H.fingers[1])}, ${me(H.fist.fingers[0])}, g), 0.0) * l;
  vec3 f2 = vec3(mix(${me(H.fingers[2])}, ${me(H.fist.fingers[1])}, g), 0.0) * l;
  float r1 = mix(${B(H.fingers[1][2])}, ${B(H.fist.fingers[0][2])}, g), r2 = mix(${B(H.fingers[2][2])}, ${B(H.fist.fingers[1][2])}, g);
  d = melt(d, min(limb(h, f0, f1, ${B(H.fingers[0][2])}, r1), limb(h, f1, f2, r1, r2)), 0.09);
  vec3 tip = vec3(mix(${me(H.thumb[1])}, ${me(H.fist.thumb)}, g), 0.0) * l;
  d = melt(d, limb(h, vec3(${me(H.thumb[0])}, 0.0) * l, tip, ${B(H.thumb[0][2])}, mix(${B(H.thumb[1][2])}, ${B(H.fist.thumb[2])}, g)), mix(0.03, 0.08, g));
  // Squashed front to back, so a step this long can't pass through it. What a line takes of it stays whole.
  return (d * uArm.w + thinner) * 0.45 - thinner;
}

// The whole figure as a solid: how far p is from its surface (.x), from its nearest arm (.y) and by
// roundHand's short measure from its nearest hand (.z). Or only the forearms and hands that have come
// in front of the body.
vec3 roundAt(vec3 p, float lit, bool hands) {
  float d = 1e5;
  if (!hands) {
    // The neck, from under the jaw to the middle of the shoulders, then the slope out to them. Its
    // top is where the head's own neck is, as the viewer sees it (uBody.xy), turned into the body's
    // space, so the head sits on it however both have turned.
    float seen = uBody.x - uSpin.z;
    vec3 top = vec3(uSpin.z + uSpin.x * seen, uBody.y, uSpin.y * seen);
    float neck = limb(p, top, vec3(uBody.z, uBody.w + 0.12, 0.0), uEnds.x, uEnds.x + 0.02);
    d = melt(neck, egg(p - vec3(uBody.z, uBody.w + uFrame.x, 0.0), vec3(uFrame.y, uFrame.z, uDepth.w)), 0.07);
    d = melt(d, trunk(p), 0.09);
  }
  float arms = 1e5, legs = 1e5, fores = 1e5, palms = 1e5;
  // The two sides in a loop, so each limb is compiled once (see uOne).
  for (int i = 0; i < 2 * uOne; i++) {
    int k = i * 3;
    float side = i == 0 ? -1.0 : 1.0;
    float forward = i == 0 ? uHands.x : uHands.y;
    // An arm that has come forward, and the hand that holds something, go over what is drawn already.
    if (!hands || forward > 0.004 || (i == 0 && uEnds.w > 0.5)) {
      vec3 sh = jointAt(k), el = jointAt(k + 1), wr = jointAt(k + 2);
      float palm = roundHand(p, i), a = melt(taper(p, el, wr, hands ? uArm.y : uArm.y * 0.85, uArm.z), palm, 0.04);
      palms = min(palms, palm);
      if (!hands) {
        // The upper arm leaves the shoulder in one round cap: melted in more at the shoulder, and
        // less on the way to the elbow, so there is no crease round the cap and no web in the pit.
        float upper = taper(p, sh, el, uArm.x, uArm.y * 0.85);
        // For the light (lit = 1) the two are one mass further down: an arm against the chest is
        // not shaded as a ring round the shoulder seen from the side, as on the flat figure.
        float cap = 1.0 - smoothstep(0.05, mix(0.18, 0.3, lit), length(p - sh));
        d = melt(d, upper, mix(0.03, mix(0.075, 0.13, lit), cap));
        fores = min(fores, a);
        // The elbow is one smooth turn, not two tubes meeting.
        a = melt(a, upper, uArm.y * 0.6);
      }
      arms = min(arms, a);
    }
    if (!hands) {
      int m = 6 + i * 3;
      vec3 hip = jointAt(m), knee = jointAt(m + 1), ankle = jointAt(m + 2);
      // The thigh, then the shin with its calf, eased into each other at the knee.
      // The knee is one smooth turn: the two melt over a wide reach, and each is a little narrower
      // at the knee by what the melt adds there, so there is no ring and no bulge.
      float kr = uLeg.y * 0.85;
      float leg = melt(taper(p, hip, knee, uLeg.x, kr), swell(p, knee, ankle, kr, uLeg.z, uLeg.w, 0.4), uLeg.y * 0.6);
      // The foot points forward and turns out, as the flat figure's does to the side.
      float len = uEnds.y;
      vec3 out_ = normalize(vec3(side * 0.7, 0.0, 0.72)) * len;
      vec3 down = vec3(0.0, len, 0.0);
      float heel = limb(p, ankle, ankle + out_ * ${B(ne.heel[0])} + down * ${B(ne.heel[1])}, uLeg.w, ${B(ne.heel[2])} * len);
      vec3 ball = ankle + out_ * ${B(ne.ball[0])} + down * ${B(ne.sole-ne.ball[1])};
      vec3 toes = ankle + out_ * ${B(ne.toes[0])} + down * ${B(ne.sole-ne.toes[1])};
      leg = melt(leg, melt(heel, limb(p, ball, toes, ${B(ne.ball[1])} * len, ${B(ne.toes[1])} * len), 0.06 * len), uLeg.w * 0.8);
      legs = min(legs, leg);
    }
  }
  if (hands) return vec3(arms, arms, palms);
  // Forearms melt into the body a little more than on the flat figure: seen from the side, an arm
  // lies along the chest, and a hard crease there read as a seam.
  d = melt(d, fores, 0.035);
  d = melt(d, legs, 0.07);
  return vec3(d, arms, palms);
}

void main() {
  vec2 q = blockAt(gl_FragCoord.xy);
  float fade = 1.0 - goneAt(q);
  float here = smoothstep(0.0, 0.75, uPresence);
  bool hands = uSpin.w > 0.5;
  float px = 1.0 / uBlock.z;

  // The ray: from in front of the figure, straight in.
  const float FROM = 1.7;
  vec3 ro = toBody(vec3(q.x - uSpin.z, q.y, FROM));
  ro.x += uSpin.z;
  vec3 rd = toBody(vec3(0.0, 0.0, -1.0));
  float t = 0.0, near = 1e5, nearT = 0.0, beside = 1e5, besideT = 0.0;
  bool hit = false;
  // A look with a line is thinner by what is inside of it, and the line then goes round that. How far off a ray
  // passes is how far its pixel is from the outline, so the line is as wide on a finger as on the
  // chest: the way a surface faces can't tell that, because a thin limb turns away in less room.
  // The nearest it came to a part it then went past, on its way to what is behind, is kept too: an
  // arm in front of the chest has a line round it.
  bool lined = uMat.z > 0.0;
  // Beside a hand that is measured in full (see roundHand), or its line would be twice as wide.
  float line = lined ? lineWide(q) : 0.0, last = 1e5, lastT = 0.0, past = 1e5, pastT = 0.0, off = 1e5, lastOff = 0.0, pastOff = 1e5;
  thinner = line - lineOut(q);
  for (int k = 0; k < 72 * uOne; k++) {
    vec3 f = roundAt(ro + rd * t, 0.0, hands) + thinner;
    float d = f.x, full = lined ? d / mix(0.45, 1.0, smoothstep(0.0, 0.012, f.z - d)) : d;
    if (lined && d > last && last < past) {
      past = last;
      pastT = lastT;
      pastOff = lastOff;
    }
    last = d;
    lastT = t;
    lastOff = full;
    if (d < near) {
      near = d;
      nearT = t;
      off = full;
    }
    if (f.y < beside) {
      beside = f.y;
      besideT = t;
    }
    if (d < 0.2 * px) {
      hit = true;
      break;
    }
    t += max(d, 0.4 * px);
    if (t > 2.0 * FROM) break;
  }

  near = off;
  past = pastOff;
  // How fast that distance grows from pixel to pixel. Where it is slow the line's outer edge would be a blur.
  float grows = clamp(length(vec2(dFdx(near), dFdy(near))) / px, 0.2, 1.0);

  vec4 acc = vec4(0.0);
  if (!hands && uCut < 0.5 && uFloor.a > 0.0 && uFrame.w > 0.01) {
    vec2 gq = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
    acc = over(acc, uFloor.rgb, poolAt(gq) * here);
  }
  if (hit || near < line + 1.5 * px) {
    float at = hit ? t : nearT;
    vec3 p = ro + rd * at;
    // The surface's slope, from four samples round it, then the point itself and three places behind
    // it, all in one loop: each place the figure is written out is a whole copy of it for the shader
    // compiler, so it is written out twice in all (here and the march), not eight times.
    vec3 g = vec3(0.0);
    vec3 two = vec3(0.0);
    float behind = 1.0;
    // A look that is only light or only a line is told by its edges: only what is close behind counts.
    float solid = 1.0 - max(uMat.y, min(uMat.z, 1.0));
    for (int k = 0; k < 8 * uOne; k++) {
      vec3 e = vec3(k == 0 || k == 3 ? 1.0 : -1.0, k == 0 || k == 2 ? -1.0 : 1.0, k == 0 || k == 1 ? -1.0 : 1.0);
      vec3 at_ = k < 4 ? p + e * 0.006 : k == 4 ? p : p + rd * (0.09 + 0.17 * solid * float(k - 5));
      vec3 f = roundAt(at_, k < 4 ? 1.0 : 0.0, hands && (k < 5 || solid < 0.5));
      if (k < 4) g += e * f.x;
      else if (k == 4) two = f;
      else behind = min(behind, f.x);
    }
    vec3 v = toView(normalize(g + vec3(0.0, 0.0, 0.000001)));
    // paint() takes +y up, as the viewer sees it.
    vec3 nv = vec3(v.x, -v.y, v.z);
    // A soft slab, like the flat figure: it turns away from the viewer close to its outline.
    float facing = clamp(nv.z * 1.3, 0.0, 1.0);
    // At the outline a thin limb turns away within less than a pixel: the light and the dark there
    // are taken as the pixel sees them, all at once, or they break up into dots.
    facing = min(sqrt(facing * facing + 10.0 * px * solid), 1.0);
    // Where there is more of the body behind (an arm against the chest seen from the side, two hands
    // that clap well in front of it), this is an edge inside the figure, not its outline: it stays
    // solid, and only a little darker, instead of fading to show the stage through as a ring.
    float inside = hit ? 1.0 - smoothstep(-0.01, 0.01, behind) : 0.0;
    facing = max(facing, 0.75 * inside);
    // The top of the neck is behind the jaw: it fades there, unless an arm is the nearest part.
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, p.y), 1.0 - smoothstep(0.0, 0.03, two.y - two.x));
    if (hands) tucked = 1.0;
    float depth = 0.0;
    if (lined) {
      // 1 on the line, round the figure or round a part in front of another, and 0 on what it goes round.
      float by = hit ? past : near;
      float on = clamp(by / px, 0.0, 1.0) * (hit ? clamp((line - by) / px + 0.5, 0.0, 1.0) * smoothstep(0.02, 0.09, at - pastT) : 1.0);
      depth = line + (1.0 - on) * max(0.004, 1.3 * px);
      facing = 1.0;
    }
    float through;
    vec4 c = paint(q, facing, nv, 0.0, depth, through);
    // An arm in front of the body has the body's own colour, place for place. A soft shadow on what
    // is behind it shows where it is: a deeper colour first, and only a little darker.
    float shadow = hands || lined ? 0.0 : smoothstep(0.08, 0.0, beside) * smoothstep(0.04, 0.2, at - besideT) * smoothstep(0.02, 0.14, two.y);
    // In flat colour it is flat as well.
    shadow = mix(shadow, 1.5 * step(0.5, shadow), uNebula.w);
    c.rgb = pow(c.rgb, vec3(1.0 + 0.6 * shadow)) * (1.0 - 0.12 * shadow);
    float shape = mix(c.a, smoothstep(0.0, 0.75, uPresence), inside) * (hit ? 1.0 : lined ? cover((near - line) / grows) : cover(near)) * fade * tucked;
    // As soft() lays a part of the flat figure down: what is behind it goes first, so a see-through
    // look shows the page through the figure and never one part of the figure through another.
    if (uCut > 0.5) acc = vec4(0.0, 0.0, 0.0, shape);
    else acc = acc * (1.0 - shape) + vec4(c.rgb, 1.0) * (shape * through);
  }
  outColour = acc * uOpacity;
}
`;function Ss(){return tr.slice(0,tr.indexOf("void main() {")).replace(/\/\/ <flat>[^]*?\/\/ <\/flat>\n/g,"")+q0}var Ms=`
uniform vec4 uHang;    // how loose a place is: so much for each of its x, y and z, from w on
uniform vec4 uTrail;   // where the loose end goes (x, y, z), and how far round (radians)
float looseAt(vec3 p) {
  float l = clamp(dot(uHang.xyz, p) + uHang.w, 0.0, 1.3);
  return 1.25 * l * l / (l + 0.25);
}
vec3 roundBy(vec3 p, float a) {
  float c = cos(a), s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
}
`,As=`
uniform vec4 uInk;     // how far to the side (x and y, in halves of the canvas; 0 for the thing itself), how uneven the line is, and which one this is
vec4 inkAt(vec4 at) {
  float a = float(gl_InstanceID) * 0.785398;
  return at + vec4(vec2(cos(a), sin(a)) * uInk.xy * (gl_InstanceID < 8 ? 1.0 : 0.5) * (1.0 - uInk.z * (0.5 + 0.5 * sin(a * 5.0 + uInk.w * 2.4))) * at.w, 0.0, 0.0);
}
`,Rs=`#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aCover;   // hair only: 1 where there is hair, 0 where the skin shows
uniform mat4 uSee;    // head space to the canvas
uniform mat4 uTurn;   // head space to the viewer's space
${Ms}
${As}
out vec3 vHead;
out vec3 vNormal;
out vec3 vSeen;
out float vCover;
void main() {
  vHead = aPlace;
  vCover = aCover;
  float loose = looseAt(aPlace);
  vec4 at = vec4(roundBy(aPlace, uTrail.w * loose) + uTrail.xyz * loose, 1.0);
  vec4 seen = uTurn * at;
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * roundBy(aNormal, uTrail.w * loose);
  gl_Position = inkAt(uSee * at);
}
`,Ts=`#version 300 es
${vs}
uniform vec4 uEyeShape;   // half the gap between the eyes, their height on the face, half width, half height
uniform vec4 uEye;        // where they look (x, y), their size, how much of the cloud shows in them
uniform vec4 uLids;       // left shut, right shut, smile, squint ("left" is the left of the screen)
uniform vec4 uEyeCol;     // colour, brightness
uniform vec4 uHalo;       // colour, strength
uniform vec4 uHair;       // hair: colour, how much of it covers the body's own
uniform vec4 uPart;       // 1 for hair (0 for the head), lashes (0 or 1), the head's radius in block units, a mouth (0 or 1)
uniform float uHaloReach; // head units
uniform vec4 uFace;       // how much of the face shows, how open the mouth is, how much of a small light its eyes have, the light inside the head (src/buddy/states.ts)

in vec3 vHead;
in vec3 vNormal;
in vec3 vSeen;
in float vCover;
out vec4 outColour;

float sdRound(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

// An arch, open below: happy eyes. sc is the sine and cosine of half its sweep.
float sdArch(vec2 p, vec2 sc, float radius, float thick) {
  p.x = abs(p.x);
  return (sc.y * p.x > sc.x * p.y ? length(p - sc * radius) : abs(length(p) - radius)) - thick;
}

float sdLine(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
}

// One eye. p is measured from its middle, in head units. Negative inside.
float eyeAt(vec2 p, float shut) {
  float w = uEyeShape.z * uEye.z;
  float h = uEyeShape.w * uEye.z;
  // A lid closing turns the upright pill into a lying one: shorter, and a little wider.
  float hh = mix(h, 0.0078, shut);
  float ww = w * (1.0 + 0.34 * shut);
  float pill = sdRound(p, vec2(ww, hh), min(ww, hh));
  // Squint: both lids come in flat.
  float lids = max(p.y - mix(h * 1.5, h * 0.02, uLids.w), -p.y - mix(h * 1.5, h * 0.5, uLids.w));
  pill = max(pill, lids);
  float radius = w * 1.32;
  float arch = sdArch(p + vec2(0.0, radius * 0.6), vec2(0.8829, 0.4695), radius, h * 0.2);
  return mix(pill, arch, uLids.z * (1.0 - shut));
}

// Three lashes on top of an eye, fanned towards its outer corner. "outer" is +1 when that corner
// is towards +x. They stand on the eye's top edge as it is now: the pill's, a lid's when it squints
// or shuts, or the arch's when it smiles.
float lashAt(vec2 p, float outer, float shut) {
  float w0 = uEyeShape.z * uEye.z, h0 = uEyeShape.w * uEye.z;
  float w = w0 * (1.0 + 0.34 * shut);
  float h = mix(h0, 0.0078, shut);
  float r = min(w, h);
  float lid = mix(h0 * 1.5, h0 * 0.02, uLids.w);
  float smile = uLids.z * (1.0 - shut);
  float radius = w0 * 1.32;
  vec2 o = vec2(p.x * outer, p.y);
  float d = 1.0;
  for (int i = 0; i < ${Ye.count}; i++) {
    float fi = float(i);
    // Where it stands: a third of the way in from the middle, over the middle of the outer half, and near the corner.
    float x = w * (${B(Ye.from)} + ${B(Ye.step)} * fi);
    float ex = max(abs(x) - (w - r), 0.0);
    float top = min(h - r + sqrt(max(r * r - ex * ex, 0.0)), lid);
    float arch = sqrt(max(radius * radius - x * x, 0.0)) - radius * 0.6 + h0 * 0.2;
    float y = mix(top, arch, smile);
    // Which way it leans, from straight up: the first a little inwards, the last well out.
    float lean = ${B(Ye.lean)} + ${B(Ye.fan)} * fi;
    float len = ${B(Ye.length)} - ${B(Ye.shorter)} * abs(fi - ${B((Ye.count-1)/2)});
    d = min(d, sdLine(o, vec2(x, y - 0.006), vec2(x + sin(lean) * len, y + cos(lean) * len)));
  }
  return d - ${B(Ye.thick)};
}

// The mouth: a small, thin smile under the eyes, open by "open" (0\u20261) as it speaks. Its corners
// lift further with the smile. p is measured from its middle, in head units, +y up. Negative inside.
float mouthAt(vec2 p, float smile, float open) {
  float hw = 0.05 * (1.0 + 0.12 * smile);
  float k = 4.0 + 7.0 * smile;
  float xc = clamp(p.x, -hw, hw);
  float top = k * xc * xc;
  float bottom = top - open * 0.034 * (1.0 - xc * xc / (hw * hw));
  float dy = max(p.y - top, bottom - p.y);
  float dx = abs(p.x) - hw;
  return length(max(vec2(dx, dy), 0.0)) + min(max(dx, dy), 0.0) - 0.0052;
}

// Light moving inside glass: a few slow, warped ripples whose bright folds drift and curl. p is on
// the face, in head units. Still when the billow is (reduced motion).
float innerLightAt(vec2 p, float t) {
  // It drifts and folds; like the cloud, it never turns as a whole.
  vec2 q = p * 13.0 + vec2(sin(t * 0.23), cos(t * 0.19)) * 1.2;
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    q += 0.6 * vec2(sin(q.y * 1.3 + t * (0.5 + 0.2 * fi) + fi * 1.7), cos(q.x * 1.2 - t * (0.45 + 0.15 * fi) + fi * 2.3));
    c += pow(0.5 + 0.5 * sin(q.x + 0.6 * q.y + t * 0.3), 5.0);
  }
  return c / 3.0;
}

void main() {
  vec3 n = normalize(vNormal);
  // Hair is drawn from both sides, so its normal is turned to whichever side is being looked at.
  if (uPart.x > 0.5 && dot(n, vSeen) > 0.0) n = -n;
  float facing = clamp(dot(n, normalize(-vSeen)), 0.0, 1.0);
  vec2 q = blockAt(gl_FragCoord.xy);
  // How far in from the outline, for a ball this size seen from the front.
  float inside = uPart.z * (1.0 - sqrt(max(1.0 - facing * facing, 0.0)));
  float through;
  vec4 c = paint(q, facing, n, 1.0, inside, through);
  vec3 col = c.rgb;
  float a = c.a;

  if (uPart.x > 0.5) {
    // Hair: the same glass or clay as the body, with its own colour laid over. It ends where the
    // mesh says it does, drawn as a soft line however coarse the mesh is.
    float soften = fwidth(vCover) * (1.0 - 0.9 * uSharp) + 0.0001;
    float there = smoothstep(0.5 - soften, 0.5 + soften, vCover);
    if (there < 0.004) discard;
    vec3 hair = uHair.rgb * (0.84 + 0.34 * clamp(dot(n, LIGHT_FROM), -0.2, 1.0));
    // A colour of its own has lighter streaks through it, thin at the crown and clearer in the lengths.
    float at = atan(vHead.x, vHead.z + 0.05);
    float strand = sin(at * 15.0 + 0.9 * sin(vHead.y * 6.0)) + sin(at * 37.0 - vHead.y * 3.0);
    hair = mix(hair, hair * 1.12 + 0.1, smoothstep(0.35, 1.7, strand) * smoothstep(0.5, -0.2, vHead.y) * smoothstep(0.7, 0.9, uHair.a));
    if (uNebula.w > 0.0) {
      // Drawn by hand: light in two flat steps, as on the body.
      float lit = flatLight(dot(n, LIGHT_FROM));
      hair = uBlock.w > 0.0 ? pencil(uHair.rgb, q, max(${B(At[0])}, ${B(At[1])} / uBlock.z), lit, uCloud, uFeel.x > 0.5) : uHair.rgb * (0.66 + 0.34 * lit);
    }
    col = mix(col, hair, uHair.a);
    a *= there;
    if (uCut > 0.5) {
      // Only that it is there: what clears what is behind it, or (over 2) the line round it, which is
      // drawn many times over itself.
      a = uCut > 2.0 ? pow(a, 12.0) : a;
      outColour = vec4(uRim.rgb * a, a);
      return;
    }
    outColour = vec4(col, 1.0) * (a * through);
    return;
  }
  if (uCut > 0.5) {
    outColour = vec4(0.0, 0.0, 0.0, a);
    return;
  }

  // While it loads, light drifts inside the head, brightest in the middle of the face.
  if (uFace.w > 0.001) {
    vec2 mid = vHead.xy - vec2(0.0, -0.07);
    float near = exp(-dot(mid, mid) / 0.045) * 0.85 + 0.15;
    float glow = innerLightAt(vHead.xy, uCloud) * near * uFace.w * (0.35 + 0.65 * facing);
    vec3 light = mix(uEyeCol.rgb, vec3(1.0), 0.35);
    col = uFeel.x > 0.5 ? mix(col, light, clamp(glow, 0.0, 1.0) * 0.8) : screen(col, light * glow * 1.6);
    through = max(through, min(glow, 0.8));
  }

  // The eyes sit on the front of the face and ride over it as they look around.
  vec2 gaze = uEye.xy * vec2(0.024, 0.019);
  vec2 pl = vHead.xy - vec2(-uEyeShape.x, uEyeShape.y) - gaze;
  vec2 pr = vHead.xy - vec2(uEyeShape.x, uEyeShape.y) - gaze;
  float dl = eyeAt(pl, uLids.x);
  float dr = eyeAt(pr, uLids.y);
  // In big squares lashes would be specks.
  if (uPart.y > 0.5 && uSharp < 0.5) {
    dl = min(dl, lashAt(pl, -1.0, uLids.x));
    dr = min(dr, lashAt(pr, 1.0, uLids.y));
  }
  float d = min(dl, dr);
  // How wide a big square is on the face, and nothing where the look has none.
  float square = uSharp * fwidth(vHead.x);
  vec2 pe = dl < dr ? pl : pr;
  // The mouth rides with the eyes, a little less far. Off, it is far enough away to change nothing.
  float dm = uPart.w > 0.5 ? mouthAt(vHead.xy - vec2(0.0, uEyeShape.y - 0.135) - gaze * 0.8, uLids.z, uFace.y) : 1e4;
  float front = smoothstep(0.0, 0.14, vHead.z) * uFace.x;
  float blur = (1.0 - uPresence) * 0.03;
  float aa = fwidth(d) * mix(0.75, 0.05, uSharp) + 0.00002 + blur;
  float core = (1.0 - smoothstep(-aa, aa, d)) * front;

  float halo = exp(-max(min(d, dm), 0.0) / (uHaloReach + blur)) * uHalo.a * front;
  if (uFeel.x > 0.5) col = mix(col, uHalo.rgb, clamp(halo, 0.0, 1.0) * 0.9);
  else col = screen(col, uHalo.rgb * halo);

  vec3 eye = uEyeCol.rgb;
  if (uEye.w > 0.001) {
    // Lens is thinking: each eye becomes a small lens. A look with the cloud in it shows the cloud
    // there; the others stay in their own colours and show a plain ring.
    vec2 u = vec2(pe.x, -pe.y) / (vec2(uEyeShape.z, uEyeShape.w) * uEye.z);
    vec4 blend;
    vec3 lens = mix(col, screen(LENS_BLACK, cloudAt(u * 0.62, blend) * 1.5), uNebula.x);
    float ring = smoothstep(-0.0105, -0.0055, d);
    lens = mix(lens, uEyeCol.rgb, ring);
    eye = mix(eye, lens, uEye.w);
  }
  // Eyes in ink have a small light in them, towards where the light comes from.
  float w = uEyeShape.z * uEye.z;
  eye = mix(eye, vec3(1.0), uFace.z * (1.0 - smoothstep(-aa, aa, length(pe - vec2(-0.28, 0.42) * vec2(w, uEyeShape.w * uEye.z)) - max(0.3 * w, 0.56 * square))));
  col = mix(col, eye, core * uEyeCol.a);
  // The mouth, in the same light as the eyes.
  float am = fwidth(dm) * mix(0.75, 0.05, uSharp) + 0.00002 + blur;
  // A line thinner than a square is as wide as one.
  dm -= 0.42 * square;
  float mouth = (1.0 - smoothstep(-am, am, dm)) * front;
  col = mix(col, uEyeCol.rgb, mouth * uEyeCol.a);
  core = max(core, mouth);
  // A see-through head keeps its eyes, and the light around them.
  through = max(through, max(core * uEyeCol.a, min(halo * 0.8, 0.8)));

  outColour = vec4(col, 1.0) * (a * through);
}
`,Es=`#version 300 es
precision highp float;
uniform sampler2D uPic;
uniform vec4 uSquare;  // how wide a square is and how high the canvas is, in px; how many squares high the picture is; how far the Buddy has arrived
uniform vec3 uLine;
out vec4 outColour;
vec4 at(ivec2 p) {
  return texelFetch(uPic, clamp(p, ivec2(0), textureSize(uPic, 0) - 1), 0);
}
bool solid(ivec2 p) {
  return at(p).a > mix(fract(dot(vec2(p.x, int(uSquare.z) - 1 - p.y), vec2(0.7548777, 0.5698403))), 0.5, uSquare.w);
}
void main() {
  // Squares are counted from the top left, as on the processor.
  ivec2 p = ivec2(gl_FragCoord.x, uSquare.y - gl_FragCoord.y) / int(uSquare.x);
  p.y = int(uSquare.z) - 1 - p.y;
  vec4 c = at(p);
  if (solid(p)) outColour = vec4(c.rgb / max(c.a, 0.001), 1.0);
  else if (solid(p + ivec2(1, 0)) || solid(p - ivec2(1, 0)) || solid(p + ivec2(0, 1)) || solid(p - ivec2(0, 1))) outColour = vec4(uLine, 1.0);
  else outColour = c * floor(c.a * ${B(er)} + 0.5) / (${B(er)} * max(c.a, 0.001));
}
`,Bs=`#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aSlot;   // what this part is made of (mesh.ts SLOT)
layout(location = 3) in float aThin;   // how thick the string or the wire is that this is on, 0 for anything else
uniform mat4 uSee;
uniform mat4 uTurn;
uniform float uCloud;
uniform vec4 uWire;    // how many px wide a string is at least, half of it (0: as it is); px to one unit of the mesh; two px of the canvas, across and down
${Ms}
${As}
out vec3 vNormal;
out vec3 vSeen;
out float vSlot;
void main() {
  vSlot = aSlot;
  float loose = looseAt(aPlace);
  vec4 at = vec4(roundBy(aPlace, uTrail.w * loose) + uTrail.xyz * loose, 1.0);
  // Steam winds as it rises.
  if (int(aSlot + 0.5) == ${i.mist}) at.x += 0.007 * sin(aPlace.y * 46.0 - uCloud * 1.9 + aPlace.x * 60.0);
  vec4 seen = uTurn * at;
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * roundBy(aNormal, uTrail.w * loose);
  gl_Position = inkAt(uSee * at);
  if (aThin > 0.0) gl_Position.xy += normalize(vNormal).xy * max(uWire.x - aThin * uWire.y, 0.0) * uWire.zw * gl_Position.w;
}
`,Ls=`#version 300 es
precision highp float;
${ks}
${xs}
uniform vec3 uWearCol[7];  // main, metal, dark, glow, snow, wood, leaf
uniform vec4 uRim;         // the look's rim colour, and how strongly the dark parts catch it
uniform vec4 uPiece;       // which half to draw: how much x and z count for a place to be in it (0 and 0: all of it), and how far off its middle is; how soon it melts away with the body close in (0 never, 1 as the body does)
uniform vec4 uLine;        // looks drawn by hand: the line's colour, and what this is (0 not one of them, 1 the line round a thing, 2 the thing in flat colour, 3 in pencil)
uniform vec2 uUnit;        // one block unit in px; 1 in big squares, where nothing is soft
uniform float uPresence;
uniform float uCloud;
in vec3 vNormal;
in vec3 vSeen;
in float vSlot;
out vec4 outColour;

void main() {
  // A thing that goes round the body or the head is drawn in two halves, one before it and one after.
  if (uPiece.x * vSeen.x + uPiece.y * (vSeen.z + uPiece.z) < 0.0) discard;
  int slot = int(vSlot + 0.5);
  vec3 n = normalize(vNormal);
  // Thin things (a brim, a crown) are seen from both sides: light whichever side is being looked at.
  bool within = dot(n, vSeen) > 0.0;
  if (within) n = -n;
  // Only the near side of a ball of cloud, steam or light: the far side would show through it twice.
  if (within && slot >= ${i.cloud}) discard;
  // What is seen through, or is only light, has no line round it.
  bool clear = slot == ${i.darkGlass} || slot == ${i.clearGlass} || slot == ${i.tint} || slot >= ${i.cloudGlass};
  if (uLine.a == 1.0 && clear) discard;
  float facing = clamp(dot(n, normalize(-vSeen)), 0.0, 1.0);
  float lambert = clamp(dot(n, LIGHT_FROM), -0.3, 1.0);
  float shine = pow(max(dot(n, SHINE_FROM), 0.0), 30.0);
  float edge = pow(1.0 - facing, 2.5), lit = flatLight(lambert);
  if (uLine.a > 0.0) {
    lambert = lit * 0.95;
    shine = smoothstep(0.5, 0.56, shine);
    edge = clear ? edge : 0.0;
  }
  vec3 col;
  float a = 1.0;
  if (slot == ${i.metal}) {
    // Metal: brighter towards its edge, with a highlight.
    col = uWearCol[1] * (0.6 + 0.4 * lambert) + vec3(0.3 * edge + 0.55 * shine);
  } else if (slot == ${i.glow}) {
    // The parts that glow are not lit by anything.
    col = uWearCol[3] * (0.92 + 0.08 * sin(uCloud * 2.0));
  } else if (slot == ${i.darkGlass}) {
    // Dark glass: the eyes still show through it, dimly.
    col = uWearCol[2] * 0.5 + vec3(0.4 * shine) + uRim.rgb * (0.35 * edge * uRim.a);
    a = 0.8;
  } else if (slot == ${i.clearGlass}) {
    // Clear glass: only a sheen, and an edge. On a pale desktop that edge is grey, or a ball of it would be lost.
    col = mix(mix(vec3(0.4, 0.42, 0.48), vec3(1.0), uRim.a), vec3(1.0), shine);
    a = 0.07 + 0.5 * shine + mix(0.42, 0.12, uRim.a) * edge;
  } else if (slot == ${i.tint}) {
    // Glass of the thing's own colour.
    col = uWearCol[0] * 0.8 + vec3(0.5 * shine);
    a = 0.46 + 0.3 * shine + 0.2 * edge;
  } else if (slot == ${i.shine}) {
    // The thing's own colour, polished.
    col = uWearCol[0] * (0.66 + 0.4 * lambert) + uWearCol[0] * (0.25 * edge) + vec3(0.1 * edge + 0.62 * shine);
  } else if (slot == ${i.dark}) {
    // The dark parts catch the rim light, so a black hat still has an outline on a black desktop.
    col = uWearCol[2] * (0.7 + 0.4 * lambert) + uRim.rgb * (0.55 * edge * uRim.a) + vec3(0.12 * shine);
  } else if (slot == ${i.cloud} || slot == ${i.cloudGlass}) {
    // A lens of its own, with the same cloud in it as the Buddy has. The way a ball faces is where
    // on its disc a place is.
    vec4 blend;
    vec3 cloud = cloudAt(vec2(n.x, -n.y) * 0.72, blend);
    if (slot == ${i.cloud}) col = 1.0 - (1.0 - LENS_BLACK) * (1.0 - clamp(cloud * 1.25, 0.0, 1.0)) + vec3(0.6 * shine);
    else {
      col = mix(uWearCol[3], cloud, 0.55) + vec3(0.6 * shine);
      a = 0.4 + 0.5 * shine;
    }
  } else if (slot == ${i.mist}) {
    col = uWearCol[3];
    a = 0.4 * facing * facing;
  } else if (slot == ${i.halo}) {
    // Light in the air: brightest in the middle, nothing at its edge, and hardly there in daylight.
    col = uWearCol[3];
    a = pow(facing, 5.0) * (0.3 + 0.06 * sin(uCloud * 1.9)) * mix(0.4, 1.0, uRim.a);
  } else {
    // Cloth: soft light from the upper left, a little of its own colour at the edge where it turns
    // away, and the faintest sheen, so a hat reads as a round thing and not a flat patch. It is the
    // main colour, a deeper shade of it, or snow, wood or leaf.
    vec3 cloth = slot == ${i.main} || (slot == ${i.lined} && !within) ? uWearCol[0] : slot == ${i.deep} || slot == ${i.lined} ? uWearCol[0] * 0.6 : uWearCol[slot - ${i.snow-4}];
    col = cloth * (0.6 + 0.42 * lambert) + cloth * (0.3 * edge) + vec3(0.07 * shine + 0.05 * edge);
  }
  if (uLine.a == 3.0 && !clear) col = pencil(col, gl_FragCoord.xy * vec2(1.0, -1.0) / uUnit.x, max(${B(At[0])}, ${B(At[1])} / uUnit.x), lit, uCloud, uRim.a < 0.5);
  // Close in, what is on the body melts away with it below the shoulders (goneAt, above).
  float gone = smoothstep(0.22, 0.45, 0.9 * vSeen.x * vSeen.x - vSeen.y);
  a *= smoothstep(0.0, 0.75, uPresence) * max(1.0 - uPiece.w * mix(gone, step(0.4, gone), uUnit.y), 0.0);
  if (uLine.a == 1.0) {
    // Drawn many times over itself, and gone before the thing itself is, or the line would show
    // through what is left of it.
    col = uLine.rgb;
    a = pow(a, 12.0);
  }
  outColour = vec4(col * a, a);
}
`;var Te=class extends Error{},Os=["uRes","uBlock","uTint","uOrb","uOrbCol","uNebMap","uNebula","uRim","uFeel","uMat","uPresence","uCloud","uSharp","uCut"],or=[...Os,"uBody","uFrame","uTorso","uJ","uArm","uLeg","uEnds","uHands","uFloor","uGround","uOne","uOpacity"],j0=[...or,"uJz","uSpin","uDepth"],X0=300,K0=[...Os,"uSee","uTurn","uEyeShape","uEye","uLids","uEyeCol","uHalo","uHair","uPart","uHaloReach","uFace","uHang","uTrail","uInk"],J0=["uSee","uTurn","uHang","uTrail","uInk","uWire","uOrb","uOrbCol","uWearCol","uRim","uPiece","uLine","uUnit","uPresence","uCloud"],Z0=["uPic","uSquare","uLine"],Q0=(e,t,n)=>e+(t-e)*n;var oo=class{constructor(t,n,{keep:r=!1,round:o=!0,real:a=!1}={}){this.canvas=t;this.onTrouble=n;g(this,"mostFps",1/0);g(this,"byProcessor",!1);g(this,"card");g(this,"readyMs",0);g(this,"roundMs",0);g(this,"handedAt",0);g(this,"roundAt",0);g(this,"clock");g(this,"timed",[]);g(this,"took",null);g(this,"before",null);g(this,"sharpness",qt.length-1);g(this,"everyMs",0);g(this,"gl");g(this,"body",null);g(this,"front",null);g(this,"head",null);g(this,"wear",null);g(this,"round",null);g(this,"roundLinking",null);g(this,"roundFailed",!1);g(this,"roundSince",0);g(this,"flatSeen",!1);g(this,"depths",new Float32Array(16));g(this,"bodyShape",null);g(this,"shapeFor",new Map);g(this,"buffers",[]);g(this,"shapes",[]);g(this,"squares",null);g(this,"lost",!1);g(this,"linking",null);g(this,"parallel");g(this,"tint",new Float32Array(12));g(this,"orb",new Float32Array(18));g(this,"orbCol",new Float32Array(18));g(this,"wearCol",new Float32Array(21));g(this,"joints",pt());g(this,"onLost",t=>{t.preventDefault(),this.lost=!0});g(this,"onRestored",()=>{this.forget(),this.clock?.forget(),this.lost=!1;try{this.build()}catch(t){this.lost=!0,this.onTrouble?.(t instanceof Te?t:new Te(String(t)))}});let s=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!0,depth:!0,stencil:!1,powerPreference:"low-power",preserveDrawingBuffer:r});if(!s)throw new Te("WebGL 2 is not available here.");this.gl=s;let u=ms(s);if(a&&ps(u))throw new Te("There is no graphics card here.");this.card=fs(u),this.clock=r||!a?null:new no(s),this.roundFailed=!o,this.parallel=s.getExtension("KHR_parallel_shader_compile"),t.addEventListener("webglcontextlost",this.onLost),t.addEventListener("webglcontextrestored",this.onRestored),this.build()}get ready(){return this.linking&&!this.lost&&this.settle(),!this.lost&&this.body!==null&&this.front!==null&&this.head!==null&&this.wear!==null}layout(t){return tn(this.gl.drawingBufferWidth,this.gl.drawingBufferHeight,t.frame,t.pose.presence,t.pose.grow)}get tookMs(){return this.took}get sharp(){return qt[this.sharpness]}draw(t){let n=this.gl,r=n.drawingBufferWidth,o=n.drawingBufferHeight;!this.ready||r<2||o<2||(this.clock?.begin(),this.paint(t,r,o),this.clock?.end(),this.pace())}pace(){let{clock:t,timed:n}=this;if(!t||(n.push(...t.answers()),n.length<gs))return;let r=ys(n),o=bs(this.sharpness,r,this.before,this.everyMs),a=o===this.sharpness;n.length=0,this.took=r,this.before=a?r:null,this.sharpness=o,a||t.forget()}paint(t,n,r){let o=this.gl,a=cs(t.paint,this.layout(t).unit);if(a<2){this.picture(t,n,r);return}let s=Math.max(2,Math.ceil(n/a)),u=Math.max(2,Math.ceil(r/a)),l=this.small(s,u);o.bindFramebuffer(o.FRAMEBUFFER,l.frame),this.picture(t,s,u),o.bindFramebuffer(o.FRAMEBUFFER,null),o.viewport(0,0,n,r),o.disable(o.BLEND),o.disable(o.DEPTH_TEST),o.disable(o.CULL_FACE);let{program:c,at:h}=l.program,[d,m,p]=t.paint.rim;o.useProgram(c),o.activeTexture(o.TEXTURE0),o.bindTexture(o.TEXTURE_2D,l.picture),o.uniform1i(h.uPic,0),o.uniform4f(h.uSquare,a,r,u,us(t.pose.presence)),o.uniform3f(h.uLine,d,m,p),o.bindVertexArray(this.bodyShape),o.drawArrays(o.TRIANGLES,0,3),o.bindVertexArray(null),o.bindTexture(o.TEXTURE_2D,null)}small(t,n){let r=this.gl;if(!this.squares){let a=r.createFramebuffer(),s=r.createTexture(),u=r.createRenderbuffer();if(!a||!s||!u)throw new Te("The graphics driver would not make room for the Buddy.");this.squares={program:this.finish(this.start(un,Es),Z0),frame:a,picture:s,depth:u,w:0,h:0}}let o=this.squares;return o.w===t&&o.h===n||(o.w=t,o.h=n,r.bindTexture(r.TEXTURE_2D,o.picture),r.texImage2D(r.TEXTURE_2D,0,r.RGBA8,t,n,0,r.RGBA,r.UNSIGNED_BYTE,null),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.NEAREST),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MAG_FILTER,r.NEAREST),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_S,r.CLAMP_TO_EDGE),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_WRAP_T,r.CLAMP_TO_EDGE),r.bindTexture(r.TEXTURE_2D,null),r.bindRenderbuffer(r.RENDERBUFFER,o.depth),r.renderbufferStorage(r.RENDERBUFFER,r.DEPTH_COMPONENT24,t,n),r.bindFramebuffer(r.FRAMEBUFFER,o.frame),r.framebufferTexture2D(r.FRAMEBUFFER,r.COLOR_ATTACHMENT0,r.TEXTURE_2D,o.picture,0),r.framebufferRenderbuffer(r.FRAMEBUFFER,r.DEPTH_ATTACHMENT,r.RENDERBUFFER,o.depth),r.bindFramebuffer(r.FRAMEBUFFER,null)),o}picture(t,n,r){let o=this.gl;if(!this.body||!this.front||!this.head||!this.wear)return;let{pose:a,paint:s,style:u,held:l}=t,c=this.roundBody(),{rig:h,l:d,facing:m,build:p,at:f,full:x,see:w,turn:k,trailing:y,neckX:b,neckY:v,head:A,hair:_,onHead:P,roundNeck:U,back:T,neckAndBack:R,behindBody:M,inHand:K,handSeen:pe,cloud:re}=ss(t,n,r,c!==null,this.joints,this.depths);this.billow(re);let ee=s.holo>0||s.line>0&&s.line<=1,he=is(s,d.unit),Me=2*he/n,Ae=2*he/r,Ee=ls(a.cloud);o.viewport(0,0,n,r),o.disable(o.SCISSOR_TEST),o.clearColor(0,0,0,0),o.clearDepth(1),o.depthMask(!0),o.clear(o.COLOR_BUFFER_BIT|o.DEPTH_BUFFER_BIT),o.enable(o.BLEND),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA),o.depthFunc(o.LEQUAL),o.frontFace(o.CCW),o.cullFace(o.BACK);let Be=()=>{let O=this.head.at;o.useProgram(this.head.program),this.common(O,t,d,n,r,re),o.uniformMatrix4fv(O.uSee,!1,w),o.uniformMatrix4fv(O.uTurn,!1,k);let j=xa[u.eyes];o.uniform4f(O.uEyeShape,X.eyeX,X.eyeY,j[0],j[1]),o.uniform4f(O.uEye,a.eyeX,a.eyeY,a.eyeScale,a.iris),o.uniform4f(O.uLids,a.blinkL,a.blinkR,a.smile,a.squint);let ce=Math.min(1,Math.max(0,a.glow/.45));o.uniform4f(O.uEyeCol,s.eye[0],s.eye[1],s.eye[2],Q0(.5,1,ce)),o.uniform4f(O.uHalo,s.halo[0],s.halo[1],s.halo[2],s.haloStrength*a.glow),o.uniform4f(O.uHair,s.hair[0],s.hair[1],s.hair[2],s.hairCover),o.uniform1f(O.uHaloReach,.006+a.glowWidth*.05),o.uniform4f(O.uFace,a.face,a.mouth,s.glint,a.inner),o.uniform4f(O.uInk,0,0,0,0)},S=(O,j,ce="outside",V)=>{let z=this.head.at,ge=Gt(V,k,y);o.uniform4fv(z.uHang,ge,0,4),o.uniform4fv(z.uTrail,ge,4,4),o.uniform4f(z.uPart,j?1:0,u.lashes?1:0,.16*h.size,u.mouth?1:0),o.enable(o.CULL_FACE),o.cullFace(ce==="inside"?o.FRONT:o.BACK);for(let nt of O){let Et=this.shape(nt);o.bindVertexArray(Et.vao),ee&&(o.uniform1f(z.uCut,1),o.blendFunc(o.ZERO,o.ONE_MINUS_SRC_ALPHA),o.drawElements(o.TRIANGLES,Et.count,o.UNSIGNED_SHORT,0),o.uniform1f(z.uCut,0),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA)),o.drawElements(o.TRIANGLES,Et.count,o.UNSIGNED_SHORT,0)}o.cullFace(o.BACK)},G=(O,j)=>{let ce=this.head.at,V=Gt(j,k,y);o.uniform4fv(ce.uHang,V,0,4),o.uniform4fv(ce.uTrail,V,4,4),o.uniform4f(ce.uPart,1,0,.16*h.size,0),o.uniform4f(ce.uInk,Me,Ae,s.pencil,Ee),o.uniform1f(ce.uCut,3),o.disable(o.CULL_FACE),o.depthMask(!1);for(let z of O){let ge=this.shape(z);o.bindVertexArray(ge.vao),o.drawElementsInstanced(o.TRIANGLES,ge.count,o.UNSIGNED_SHORT,0,12)}o.depthMask(!0),o.uniform1f(ce.uCut,0),o.uniform4f(ce.uInk,0,0,0,0)},Q=Va[u.hair],ue=()=>{_.back.length&&(o.enable(o.DEPTH_TEST),Be(),s.inked&&G(_.back,Q?.back),S(_.back,!0,"inside",Q?.back),S(_.back,!0,"outside",Q?.back))},ae=Math.max(0,Math.floor(d.x-1.25*d.unit)),fe=Math.min(n,Math.ceil(d.x+1.25*d.unit)),$=Math.max(0,Math.floor(d.y-1.05*d.unit)),we=Math.min(r,Math.ceil(d.y+(f.ground[1]+.18)*d.unit)),Le=fe>ae&&we>$,Ne=Le&&(l!==null||a.handL>.004||a.handR>.004)&&(!c||m>.15),Rt=this.wear,_e=(O,j,ce)=>{if(!O.length)return;ce&&o.clear(o.DEPTH_BUFFER_BIT),o.enable(o.DEPTH_TEST),o.disable(o.CULL_FACE);let V=Rt.at;o.useProgram(Rt.program),s.wear.forEach((z,ge)=>this.wearCol.set(z,ge*3)),s.natural.forEach((z,ge)=>this.wearCol.set(z,12+ge*3)),o.uniform4f(V.uRim,s.rim[0],s.rim[1],s.rim[2],t.light?.15:1),o.uniform1f(V.uPresence,a.presence),o.uniform1f(V.uCloud,a.cloud),o.uniform2f(V.uUnit,d.unit,s.squares>0?1:0),o.uniform3fv(V.uOrb,this.orb),o.uniform3fv(V.uOrbCol,this.orbCol);for(let z of O){o.uniformMatrix4fv(V.uSee,!1,z.see),o.uniformMatrix4fv(V.uTurn,!1,z.turn),o.uniform4f(V.uPiece,j*z.part[0],j*z.part[1],z.away,z.melt),o.uniform4fv(V.uHang,z.bend,0,4),o.uniform4fv(V.uTrail,z.bend,4,4),this.wearCol.set(z.main,0),o.uniform3fv(V.uWearCol,this.wearCol);let ge=z.see;o.uniform4f(V.uWire,s.squares>0?hs:0,Math.hypot(ge[0],ge[4],ge[8])*.5*n/ge[15],2/n,2/r);let nt=this.shape(z.mesh);o.bindVertexArray(nt.vao);let[Et,ur,cr]=s.rim;if(s.inked){let Qs=1.5*he*Math.hypot(...z.part)/(Math.max(z.part[1],.001)*d.unit*(z.away===to?1:.4*h.size));o.uniform4f(V.uPiece,j*z.part[0],j*z.part[1],z.away-j*Qs,z.melt),o.uniform4f(V.uInk,Me,Ae,s.pencil,Ee),o.uniform4f(V.uLine,Et,ur,cr,1),o.depthMask(!1),o.drawElementsInstanced(o.TRIANGLES,nt.count,o.UNSIGNED_SHORT,0,12),o.depthMask(!0),o.uniform4f(V.uPiece,j*z.part[0],j*z.part[1],z.away,z.melt)}o.uniform4f(V.uInk,0,0,0,0),o.uniform4f(V.uLine,Et,ur,cr,s.pencil>0?3:s.cel>0?2:0),o.drawElements(o.TRIANGLES,nt.count,o.UNSIGNED_SHORT,0)}ce&&o.clear(o.DEPTH_BUFFER_BIT)},ut=m>=0;K&&!Ne&&pe<0&&_e([K],0,!0),_e(M,-1,!0),ut?(_e(U,-1,!0),ue()):_e(P,-1,!0),o.disable(o.DEPTH_TEST),o.disable(o.CULL_FACE);let Tt=O=>{let j=O.at;o.useProgram(O.program),this.common(j,t,d,n,r,re),o.uniform4f(j.uBody,b,v,f.shoulderX,f.drop),o.uniform4f(j.uFrame,p.slope[0],p.slope[1],p.slope[2],x),o.uniform4fv(j.uTorso,f.torso),o.uniform2fv(j.uJ,f.joints),o.uniform4f(j.uArm,p.armThick[0],p.armThick[1],p.armThick[2],p.hand),o.uniform4f(j.uLeg,p.legThick[0],p.legThick[1],p.legThick[2],p.legThick[3]),o.uniform4f(j.uEnds,p.neck,p.foot,l?.hold?.grip??0,l?1:0),o.uniform4f(j.uHands,a.handL,a.handR,f.thumbs[0],f.thumbs[1]),o.uniform4f(j.uFloor,s.floor[0],s.floor[1],s.floor[2],s.floorStrength),o.uniform4f(j.uGround,f.ground[0],f.ground[1],f.ground[2],f.ground[3]),o.uniform1f(j.uOpacity,1)},te=(O,j)=>{Tt(O);let ce=O.at;o.uniform4f(ce.uBody,b,v,f.shoulderX,f.drop),o.uniform1fv(ce.uJz,xn(p,f,this.depths)),o.uniform4f(ce.uSpin,m,Math.sin(a.bodyTurn),f.shoulderX,j?1:0),o.uniform4f(ce.uDepth,p.chest[1]*xe.chest,p.waist[1]*xe.waist,p.hips[1]*xe.hips,p.chest[1]*xe.chest*xe.slope)},Oe=0;if(c){let O=performance.now();this.roundSince||(this.roundSince=O),Oe=this.flatSeen?Math.min(1,(O-this.roundSince)/X0):1}else Le&&(this.flatSeen=!0);let Pe=(O,j)=>{let ce=O&&c?c:this.body;O&&c?te(c,!1):Tt(this.body);let V=ce.at;o.uniform1f(V.uOpacity,j),o.bindVertexArray(this.bodyShape),ee&&_.back.length&&(o.uniform1f(V.uCut,1),o.blendFunc(o.ZERO,o.ONE_MINUS_SRC_ALPHA),o.drawArrays(o.TRIANGLES,0,3),o.uniform1f(V.uCut,0),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA)),o.drawArrays(o.TRIANGLES,0,3)};Le&&(o.enable(o.SCISSOR_TEST),o.scissor(ae,r-we,fe-ae,we-$),Oe<1&&Pe(!1,Math.min(1,2*(1-Oe))),c&&Pe(!0,Math.min(1,2*Oe)),o.disable(o.SCISSOR_TEST)),ut?_e(R,1,!0):(_e(R.filter(O=>O!==T),1,!0),ue()),o.enable(o.DEPTH_TEST),Be(),_.front.length&&S(_.front,!0,"inside",Q?.front),S([A],!1),_.front.length&&s.inked&&(G(_.front,Q?.front),S(_.front,!0,"inside",Q?.front)),_.front.length&&S(_.front,!0,"outside",Q?.front),ut?(_e(P.filter(O=>!U.includes(O)),0,!1),_e(U,1,!1)):(_e(P,1,!1),T&&_e([T],1,!0));let qe=Le&&K!==null&&(Ne||pe>=0);if(qe&&_e([K],0,!0),c&&(Ne||qe))o.disable(o.DEPTH_TEST),o.disable(o.CULL_FACE),o.enable(o.SCISSOR_TEST),o.scissor(ae,r-we,fe-ae,we-$),te(c,!0),Ne||o.uniform4f(c.at.uHands,a.handL,0,f.thumbs[0],f.thumbs[1]),o.bindVertexArray(this.bodyShape),ee&&(o.uniform1f(c.at.uCut,1),o.blendFunc(o.ZERO,o.ONE_MINUS_SRC_ALPHA),o.drawArrays(o.TRIANGLES,0,3),o.uniform1f(c.at.uCut,0),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA)),o.drawArrays(o.TRIANGLES,0,3),o.disable(o.SCISSOR_TEST);else if(Ne){o.disable(o.DEPTH_TEST),o.disable(o.CULL_FACE),o.enable(o.SCISSOR_TEST),o.scissor(ae,r-we,fe-ae,we-$),Tt(this.front);let O=this.front.at;o.bindVertexArray(this.bodyShape),s.cel||(o.uniform1f(O.uCut,2),o.blendFuncSeparate(o.ZERO,o.ONE_MINUS_SRC_ALPHA,o.ZERO,o.ONE),o.drawArrays(o.TRIANGLES,0,3),o.uniform1f(O.uCut,0),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA)),ee&&(o.uniform1f(O.uCut,1),o.blendFunc(o.ZERO,o.ONE_MINUS_SRC_ALPHA),o.drawArrays(o.TRIANGLES,0,3),o.uniform1f(O.uCut,0),o.blendFunc(o.ONE,o.ONE_MINUS_SRC_ALPHA)),o.drawArrays(o.TRIANGLES,0,3),o.disable(o.SCISSOR_TEST)}o.bindVertexArray(null)}dispose(){this.canvas.removeEventListener("webglcontextlost",this.onLost),this.canvas.removeEventListener("webglcontextrestored",this.onRestored),this.release()}billow(t){t.blobs.forEach((n,r)=>{this.orb[r*3]=n.x,this.orb[r*3+1]=n.y,this.orb[r*3+2]=n.reach,this.orbCol.set(n.colour,r*3)})}common(t,n,r,o,a,s){let u=this.gl,{pose:l,rig:c,paint:h,light:d}=n;u.uniform2f(t.uRes,o,a),u.uniform4f(t.uBlock,r.x,r.y,r.unit,h.pencil),h.tint.forEach((m,p)=>this.tint.set(m,p*3)),u.uniform3fv(t.uTint,this.tint),u.uniform3fv(t.uOrb,this.orb),u.uniform3fv(t.uOrbCol,this.orbCol),u.uniform4f(t.uNebMap,s.x,s.y,s.rx,s.ry),u.uniform4f(t.uNebula,h.nebula,s.bright,s.kept,h.cel),u.uniform4f(t.uRim,h.rim[0],h.rim[1],h.rim[2],h.rimStrength),u.uniform4f(t.uFeel,d?1:0,h.edge,h.stars,Math.min(1,c.shading+h.shade)),u.uniform4f(t.uMat,h.chrome,h.holo,h.line,h.gloss),u.uniform1f(t.uPresence,l.presence),u.uniform1f(t.uCloud,l.cloud),u.uniform1f(t.uSharp,h.squares>0?1:0),u.uniform1f(t.uCut,0)}shape(t){let n=this.shapeFor.get(t);if(n)return n;let r=this.gl,o=r.createVertexArray();if(!o)throw new Te("The graphics driver would not make room for the Buddy.");this.shapes.push(o),r.bindVertexArray(o);let a=(u,l)=>{let c=r.createBuffer();if(!c)throw new Te("The graphics driver would not make room for the Buddy.");this.buffers.push(c),r.bindBuffer(u,c),r.bufferData(u,l,r.STATIC_DRAW)};a(r.ARRAY_BUFFER,t.positions),r.enableVertexAttribArray(0),r.vertexAttribPointer(0,3,r.FLOAT,!1,0,0),a(r.ARRAY_BUFFER,t.normals),r.enableVertexAttribArray(1),r.vertexAttribPointer(1,3,r.FLOAT,!1,0,0),t.extra?(a(r.ARRAY_BUFFER,t.extra),r.enableVertexAttribArray(2),r.vertexAttribPointer(2,1,r.FLOAT,!1,0,0)):r.disableVertexAttribArray(2),t.thin&&(a(r.ARRAY_BUFFER,t.thin),r.enableVertexAttribArray(3),r.vertexAttribPointer(3,1,r.FLOAT,!1,0,0)),a(r.ELEMENT_ARRAY_BUFFER,t.indices),r.bindVertexArray(null);let s={vao:o,count:t.indices.length};return this.shapeFor.set(t,s),s}build(){let t=this.gl;this.handedAt=performance.now(),this.linking={body:this.start(un,nr(!1)),front:this.start(un,nr(!0)),head:this.start(Rs,Ts),wear:this.start(Bs,Ls)},this.bodyShape=t.createVertexArray(),t.vertexAttrib1f(2,1),t.vertexAttrib1f(3,0),this.parallel||this.settle()}settle(){let t=this.linking;if(!t)return;let n=r=>!this.parallel||this.gl.getProgramParameter(r.program,this.parallel.COMPLETION_STATUS_KHR)===!0;if(!(!n(t.body)||!n(t.front)||!n(t.head)||!n(t.wear))){this.linking=null;try{this.body=this.finish(t.body,or),this.front=this.finish(t.front,or),this.head=this.finish(t.head,K0),this.wear=this.finish(t.wear,J0)}catch(r){if(this.release(),this.lost=!0,!(r instanceof Te))throw r;this.onTrouble?.(r);return}if(performance.mark?.("lens-buddy:shaders-ready"),this.roundAt=performance.now(),this.readyMs=this.roundAt-this.handedAt,!this.roundFailed)try{this.roundLinking=this.start(un,Ss())}catch{this.roundFailed=!0}for(let r of[this.body,this.front])this.gl.useProgram(r.program),this.gl.uniform1i(r.at.uOne,1)}}roundBody(){if(this.round||this.roundFailed||this.lost)return this.round;let t=this.roundLinking;if(!t||this.parallel&&this.gl.getProgramParameter(t.program,this.parallel.COMPLETION_STATUS_KHR)!==!0)return null;this.roundLinking=null;try{this.round=this.finish(t,j0)}catch{return this.roundFailed=!0,null}return performance.mark?.("lens-buddy:round-ready"),this.roundMs=performance.now()-this.roundAt,this.gl.useProgram(this.round.program),this.gl.uniform1i(this.round.at.uOne,1),this.round}get turnsRound(){return this.roundBody()!==null}start(t,n){let r=this.gl,o=(l,c)=>{let h=r.createShader(l);if(!h)throw new Te("The graphics driver would not make a shader.");return r.shaderSource(h,c),r.compileShader(h),h},a=r.createProgram();if(!a)throw new Te("The graphics driver would not make a program.");let s=o(r.VERTEX_SHADER,t),u=o(r.FRAGMENT_SHADER,n);return r.attachShader(a,s),r.attachShader(a,u),r.linkProgram(a),{program:a,vs:s,fs:u}}finish({program:t,vs:n,fs:r},o){let a=this.gl;if(!a.getProgramParameter(t,a.LINK_STATUS)&&!a.isContextLost()){let u=[n,r].map(c=>a.getShaderParameter(c,a.COMPILE_STATUS)?"":a.getShaderInfoLog(c)??"").join(" ").trim(),l=a.getProgramInfoLog(t)??"";throw a.deleteShader(n),a.deleteShader(r),a.deleteProgram(t),new Te(u?`A shader did not compile. ${u}`:`The shaders did not link. ${l.trim()}`)}a.deleteShader(n),a.deleteShader(r);let s={};for(let u of o)s[u]=a.getUniformLocation(t,u);return{program:t,at:s}}forget(){this.body=this.front=this.head=this.wear=this.round=null,this.linking=this.roundLinking=null,this.bodyShape=null,this.squares=null,this.shapeFor.clear(),this.buffers=[],this.shapes=[]}release(){let t=this.gl;for(let n of[this.body,this.front,this.head,this.wear,this.round])n&&t.deleteProgram(n.program);if(this.linking)for(let n of Object.values(this.linking))t.deleteProgram(n.program);this.roundLinking&&t.deleteProgram(this.roundLinking.program);for(let n of this.buffers)t.deleteBuffer(n);for(let n of this.shapes)t.deleteVertexArray(n);this.bodyShape&&t.deleteVertexArray(this.bodyShape),this.squares&&(t.deleteProgram(this.squares.program.program),t.deleteFramebuffer(this.squares.frame),t.deleteTexture(this.squares.picture),t.deleteRenderbuffer(this.squares.depth)),this.forget()}};var el=[.49,.55,1],Ps=["smile","blinkTwice","tilt","nod"],tl=2200,nl=520,Cs=300;function Fs(e,t){let n=new On;n.level=t.level??"lively";let r=t.style,o=t.shot??"bust",a=t.light??!1,s=t.accent??el,u=document.createElement("canvas");u.setAttribute("aria-hidden","true"),u.className="lens-buddy-canvas",e.appendChild(u);let l=()=>{},c;try{c=new oo(u,l,{round:t.turnable===!0})}catch(S){if(!(S instanceof Te))throw S;return u.remove(),{ok:!1,engine:n,setStyle:l,setShot:l,setLook:l,perform:l,setTalk:l,setMagic:l,setPaused:l,destroy:l}}let h=typeof matchMedia=="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;n.calm=h,h?n.settle():n.enter();let d=()=>{let S=e.getBoundingClientRect(),G=Math.min(window.devicePixelRatio||1,t.maxDpr??2),Q=Math.max(2,Math.round(S.width*G)),ue=Math.max(2,Math.round(S.height*G));u.width!==Q&&(u.width=Q),u.height!==ue&&(u.height=ue)};d();let m=typeof ResizeObserver=="function"?new ResizeObserver(d):null;m?.observe(e);let p=new wn(r,n),f=Ut[o],x=Zt(r,a,s),w=0,k=0,y=0,b=!0,v=!1,A=()=>{let S=n.rig.size*Ct(r.shape),G=t.frame&&o===(t.shot??"bust")?t.frame:Ba(o,Ut[o],mo(Bn(r.who,r.shape)));return Ra(G,as(Ie[r.who],r.hair,p.shown.wear.head),u.width,u.height,S)},_=S=>{if(!b)return;if(w=requestAnimationFrame(_),!c.ready){k=0;return}let G=k?(S-k)/1e3:0;if(t.maxFps&&k&&G<1/t.maxFps-.003)return;let Q=Math.min(.25,G);k=S,p.step(r,n,Q,n.calm);let ue=Rr(p.shown);n.hold=ue?.hold??null;let ae=n.step(Q);f=A(),c.draw({pose:ae,rig:n.rig,style:p.shown,paint:x,light:a,frame:f,held:ue,sizes:p.size})},P=()=>{document.hidden||v?(cancelAnimationFrame(w),w=0):w||(k=0,w=requestAnimationFrame(_))};document.addEventListener("visibilitychange",P),P();let U=S=>{let G=u.getBoundingClientRect();return{x:(S.clientX-G.left)/Math.max(1,G.width)*u.width,y:(S.clientY-G.top)/Math.max(1,G.height)*u.height}},T=null,R=0,M=0,K=0,pe=0,re=!1,ee=()=>{window.clearTimeout(R),R=window.setTimeout(()=>{let S=Math.PI*2;n.turn={x:Math.round(n.turn.x/S)*S,y:0}},tl)},he=S=>{window.clearTimeout(R),T={x:S.clientX,y:S.clientY,turn:n.turn.x,moved:!1},re=!1,window.clearTimeout(M),M=window.setTimeout(()=>{T&&!T.moved&&(re=!0,n.perform("hello"))},nl)},Me=new Dn,Ae=S=>{let G=U(S),Q=c.layout({frame:f,pose:n.pose}),ue=Bo(Q,G.x,G.y,n.rig.size*Ct(r.shape));if(Me.move(ue,S.timeStamp/1e3)){n.pet(ue.x),T&&(n.turn={x:T.turn,y:0},T={...T,x:S.clientX,y:S.clientY,moved:!0});return}if(T&&S.buttons){let ae=S.clientX-T.x;if(!T.moved&&Math.hypot(ae,S.clientY-T.y)>=8&&window.clearTimeout(M),!t.turnable||!T.moved&&Math.abs(ae)<4)return;T.moved=!0;let fe=Math.max(120,u.getBoundingClientRect().width);n.turn={x:T.turn+ae/fe*Math.PI*2,y:0};return}t.follow!==!1&&n.attend(Ta(Q,G.x,G.y),"pointer")},Ee=S=>{let G=T;if(T=null,window.clearTimeout(M),G?.moved){ee();return}if(re||!G)return;let Q=performance.now();if(t.shots&&t.shots.length>1&&Q-K<Cs){window.clearTimeout(pe),K=0,o=t.shots[(t.shots.indexOf(o)+1)%t.shots.length];return}K=Q;let ue=U(S),ae=()=>{let fe=n.rig.size*Ct(r.shape);Ea(c.layout({frame:f,pose:n.pose}),ue.x,ue.y,fe)?n.perform(Ps[y++%Ps.length]):n.perform("blink")};t.shots&&t.shots.length>1?pe=window.setTimeout(ae,Cs):ae()},Be=()=>n.attend(null,"pointer");return e.addEventListener("pointerdown",he),e.addEventListener("pointermove",Ae),e.addEventListener("pointerup",Ee),e.addEventListener("pointerleave",Be),{ok:!0,engine:n,setStyle:S=>{r=S,x=Zt(r,a,s)},setShot:S=>{o=S},setLook:(S,G)=>{a=S,s=G??s,x=Zt(r,a,s)},perform:S=>n.perform(S),setTalk:S=>n.setTalk(S),setMagic:S=>n.setMagic(S),setPaused:S=>{v=S,P()},destroy:()=>{b=!1,cancelAnimationFrame(w),window.clearTimeout(R),window.clearTimeout(M),window.clearTimeout(pe),document.removeEventListener("visibilitychange",P),e.removeEventListener("pointerdown",he),e.removeEventListener("pointermove",Ae),e.removeEventListener("pointerup",Ee),e.removeEventListener("pointerleave",Be),m?.disconnect(),c.dispose(),u.remove()}}}var rr=[{id:"holidays",label:"Holidays",line:"A Santa hat, a bell and a present.",when:[[12,1],[12,26]],also:["holiday","christmas","santa","festive","xmas"],wear:{head:"santa",neck:"bell",hand:"gift"}},{id:"newyear",label:"New Year",line:"A party hat, star glasses and a sparkler.",when:[[12,27],[1,3]],also:["new year's","new years","new year's eve"],wear:{head:"party",face:"stars",neck:"bowtie",hand:"sparkler"},colour:{head:"gold",neck:"ink"}},{id:"winter",label:"Winter",line:"Earmuffs, a scarf, skis and something hot.",when:"winter",also:["snow","ski","skiing","cold","warm","wintry"],wear:{head:"earmuffs",neck:"scarf",back:"skis",hand:"mug"}},{id:"sweetheart",label:"Sweetheart",line:"Heart glasses and flowers.",when:[[2,7],[2,14]],also:["valentine","valentines","valentine's","romantic","date"],wear:{face:"hearts",neck:"bowtie",hand:"flowers"},colour:{neck:"red"}},{id:"spring",label:"Spring",line:"A flower crown, butterfly wings and a bunch of flowers.",when:"spring",also:["springtime","flower","flowers","butterfly"],wear:{head:"blossoms",back:"butterfly",hand:"flowers"}},{id:"graduation",label:"Graduation",line:"A mortarboard, a medal and a trophy.",when:[[5,10],[7,10]],also:["graduate","graduating","school"],wear:{head:"graduate",neck:"medal",hand:"trophy"}},{id:"summer",label:"Summer",line:"Everything for the beach.",when:"summer",also:["beach","surf","surfing","seaside","sunny","sun","hot","summery"],wear:{head:"straw",face:"shades",neck:"garland",back:"surfboard",hand:"coconut"}},{id:"autumn",label:"Autumn",line:"Warm colours, and an umbrella in case.",when:"autumn",also:["fall","rain","rainy","rainy day"],wear:{head:"beret",neck:"scarf",back:"satchel",hand:"umbrella"},colour:{head:"brown",neck:"orange",hand:"red"}},{id:"spooky",label:"Spooky",line:"A pointed hat, a dark cape and a pumpkin.",when:[[10,1],[10,31]],also:["halloween","scary","witch"],wear:{head:"wizard",back:"cape",hand:"pumpkin"},colour:{head:"ink",back:"ink"}},{id:"showtime",label:"Showtime",line:"A top hat, a cape and a microphone.",also:["show","stage","show time","magician","fancy","smart"],wear:{head:"tophat",neck:"bowtie",back:"cape",hand:"microphone"},colour:{neck:"red"}},{id:"office",label:"Office",line:"For a day of meetings.",also:["work","business","meeting","working"],wear:{face:"square",neck:"tie",back:"satchel",hand:"mug"}},{id:"party",label:"Party",line:"A party hat, a garland and a balloon.",also:["birthday","silly","funny"],wear:{head:"party",neck:"garland",hand:"balloon"}},{id:"bedtime",label:"Bedtime",line:"A nightcap and a teddy.",also:["night","bed","sleep","sleeping","pyjamas","night time","cosy","cozy","comfy"],wear:{head:"nightcap",hand:"teddy"}},{id:"explorer",label:"Explorer",line:"For finding things.",also:["adventure","adventurer","hiking","cowboy","western"],wear:{head:"cowboy",neck:"bandana",back:"backpack",hand:"magnifier"},colour:{back:"brown"}},{id:"band",label:"Band",line:"Headphones, a guitar and a microphone.",also:["music","musician","rock star","rockstar","concert","singer"],wear:{head:"headphones",face:"shades",back:"guitar",hand:"microphone"}},{id:"painter",label:"Painter",line:"A beret, a brush and a moustache.",also:["artist","painting","art"],wear:{head:"beret",face:"moustache",hand:"brush"}},{id:"astronaut",label:"Astronaut",line:"A helmet, a jetpack and a flag to leave there.",also:["space","spaceman","rocket","moon"],wear:{head:"helmet",back:"jetpack",hand:"flag"}},{id:"hero",label:"Hero",line:"A mask, a cape and a star.",also:["superhero","super hero"],wear:{face:"mask",neck:"badge",back:"cape"},colour:{face:"ink",back:"red"}},{id:"wizard",label:"Wizard",line:"A pointed hat, a pendant, a cape and a wand.",also:["magic","sorcerer"],wear:{head:"wizard",neck:"pendant",back:"cape",hand:"wand"}},{id:"builder",label:"Builder",line:"A hard hat, a pass and a pencil.",also:["building","construction","engineer"],wear:{head:"hardhat",neck:"lanyard",hand:"pencil"}},{id:"cat",label:"Cat",line:"Ears, whiskers, a bell and a tail.",also:["kitty","kitten"],wear:{head:"cat",face:"whiskers",neck:"bell",back:"tail"},colour:{head:"orange"}},{id:"player",label:"Player",line:"A headset, a visor and a controller.",also:["gamer","gaming","game","games"],wear:{head:"headphones",face:"visor",hand:"controller"}},{id:"cook",label:"Cook",line:"A chef's hat, a red bandana and two scoops.",also:["chef","cooking","kitchen","baker"],wear:{head:"chef",neck:"bandana",hand:"icecream"}},{id:"champion",label:"Champion",line:"A headband, a medal and first place.",also:["winner","sport","sports","athlete","running"],wear:{head:"headband",neck:"medal",hand:"trophy"}},{id:"tourist",label:"Tourist",line:"A cap, shades, a camera and a phone.",also:["holidaymaker","sightseeing","travel","traveller","vacation"],wear:{head:"cap",face:"shades",neck:"camera",back:"backpack",hand:"phone"}},{id:"royal",label:"Royal",line:"A crown, pearls and a red cape.",also:["king","queen","prince","princess","royalty"],wear:{head:"crown",neck:"pearls",back:"cape"},colour:{head:"gold",back:"red"}}],Gc=new Map(rr.map(e=>[e.id,e]));function Is(e,t){let n={...e,wear:{...Pt(),face:ke,neck:ke},wearColour:Ot()};for(let r of Ke){let o=t.wear[r];o&&(n=Mr(n,r,o))}return{...n,wearColour:{...n.wearColour,...t.colour}}}var rl=6,al=/^#[0-9a-f]{6}$/i;function Ds(e){return!Array.isArray(e)||e.length!==rl?null:e.every(t=>typeof t=="string"&&al.test(t))?e.map(t=>t.toLowerCase()):null}var sl=e=>`#${e.map(t=>Math.round(Math.min(1,Math.max(0,t))*255).toString(16).padStart(2,"0")).join("")}`,il=([e,t,n])=>sl(Nt((e%360+360)%360,Math.min(100,Math.max(0,t)),Math.min(100,Math.max(0,n))));function ll(e,t){let n=r=>(r[0]-e[0]+360)%360;return[e,...[...t].sort((r,o)=>n(r)-n(o))].map(il)}function Hs(e=Math.random){let t=e()*360,n=Math.floor(e()*4),r=[[0,14,30,48,66,-16],[0,16,-14,180,196,164],[0,12,120,134,240,226],[0,60,120,180,240,300]][n],[o,a]=[[92,60],[84,50],[82,72]][Math.floor(e()*3)],s=(l,c)=>l+(e()*2-1)*c,u=r.map(l=>[t+l,Math.min(97,s(o,5)),s(a,5)]);return ll(u[0],u.slice(1).map(([l,c,h])=>[(l+360)%360,c,h]))}var ro="Buddy",ar={ray:{name:"Broad",line:"Square shoulders, a steady stance."},iris:{name:"Slender",line:"Narrower shoulders, more of a waist, finer arms and legs."}},Ns={ray:{who:"ray",material:"glass",palette:"lens",own:null,eyes:"pill",lashes:!1,mouth:!0,hair:"none",hairColour:"look",wear:Pt(),wearColour:Ot(),shape:Ve()},iris:{who:"iris",material:"glass",palette:"lens",own:null,eyes:"pill",lashes:!0,mouth:!0,hair:"waves",hairColour:"look",wear:Pt(),wearColour:Ot(),shape:Ve()}};function cn(e){let t=Ns[e];return{...t,wear:{...t.wear},wearColour:{...t.wearColour},shape:{...t.shape}}}function ao(e,t){return{...e,material:t.material,palette:t.palette,eyes:t.eyes??e.eyes}}function hn(e,t="ray"){let n=e&&typeof e=="object"?e:{},r=(m,p,f)=>m.includes(p)?p:f,o=r(jt,n.who,t),a=Ns[o],s=n.wear&&typeof n.wear=="object"?n.wear:{},u=Pt();for(let m of Ke){let p=s[m];typeof p=="string"&&vr(m,p)&&(u[m]=p)}let l=n.wearColour&&typeof n.wearColour=="object"?n.wearColour:{},c=Ot();for(let m of Ke)c[m]=r(Bt,l[m],"look");let h=typeof n.look=="string"?ba(n.look):null,d=Ds(n.own);return{who:o,material:r(dr,n.material,h?.material??a.material),palette:n.palette==="own"&&d?"own":r(mr,n.palette,h?.palette??a.palette),own:d,eyes:r(mn,n.eyes,h?.eyes??a.eyes),lashes:typeof n.lashes=="boolean"?n.lashes:a.lashes,mouth:typeof n.mouth=="boolean"?n.mouth:a.mouth,hair:r(pn,n.hair,a.hair),hairColour:r(Bt,n.hairColour,"look"),wear:u,wearColour:c,shape:Wr(n.shape)}}var $s="((?:\\d{1,2}(?:st|nd|rd|th)?)|(?:(?:twenty|thirty)[ -])?[a-z]+)",Ws="(?:,? (?:in )?(?:19|20)\\d{2})?",th=new RegExp(`^(?:the )?${$s}(?: of)? ([a-z]{3,9})\\.?${Ws}$`,"i"),nh=new RegExp(`^([a-z]{3,9})\\.? (?:the )?${$s}${Ws}$`,"i");var ul=20;var ch=`I'm keeping ${ul} things, which is all I can hold. Tell me one to forget first.`;var cl=20;function zs(e){return(typeof e=="string"?e.replace(/\s+/g," ").trim().slice(0,cl).trim():"")||ro}var Us="lensbuddy:",Vs=4e3;function Gs(e){if(typeof e!="string"||e.length>Vs)return null;let t;try{t=JSON.parse(e)}catch{return null}if(!t||typeof t!="object"||Array.isArray(t))return null;let n=t;if(n.lensBuddy!==1||!n.style||typeof n.style!="object")return null;let r=hn(n.style);return{name:zs(n.name),style:r}}var hl=e=>{try{let t=atob(e.replace(/-/g,"+").replace(/_/g,"/"));return new TextDecoder().decode(Uint8Array.from(t,n=>n.charCodeAt(0)))}catch{return null}};function Ys(e){let t=typeof e=="string"?e.trim():"";if(!t||t.length>Vs*2)return null;if(!t.startsWith(Us))return Gs(t);let n=hl(t.slice(Us.length));return n?Gs(n):null}function qs(e=Math.random){let t=o=>o[Math.min(o.length-1,Math.floor(e()*o.length))],n=t(jt),r=ao(cn(n),t(Qt));if(e()<.3&&Object.assign(r,{palette:"own",own:Hs(e)}),r.eyes=t(mn),r.hair=t(pn),r.hairColour=e()<.5?"look":t(Bt),r.lashes=e()<.4,r.shape={...t(En).shape},e()<.5)return Is(r,t(rr));for(let o of Ke)e()<.5||(r.wear[o]=t(xr(o)).id,r.wearColour[o]=e()<.5?"look":t(Bt));return r}var dl=[{id:"mark",label:"Lens mark",line:"The Lens orb at the top."},{id:"search",label:"Search",line:"The search box."},{id:"used",label:"Most used",line:"The sites you visit most, and your bookmarks."},{id:"closed",label:"Recently closed",line:"A quick way back to what you just closed."},{id:"clock",label:"Clock",line:"The time, the date and a greeting."},{id:"note",label:"Note",line:"A sticky note, kept on this PC."},{id:"widgets",label:"Dashboard widgets",line:"The same widgets as your Dashboard."}];var zh=dl.map(e=>e.id);var js="(?:(?:out |over |up )?(?:on|onto|to) (?:my|the) desktop)",ld=new RegExp(`^(?:come (?:on )?(?:out|over|here|back)(?: here| now)?|(?:come|go|get|stand|sit|live|stay|walk|hop|jump) ${js}|come out ${js})$`);var Ks="(?:(?:my|the) )?(?:screen )?(?:recordings?|screenshots?|videos?)",ud=new RegExp(`^(?:show(?: yourself| up)?|be|appear|stay) in ${Ks}$`),cd=new RegExp(`^(?:(?:hide|stay|keep)(?: yourself)? (?:from|out of)|(?:dont|don't|do not) (?:show(?: up)?|be|appear) in) ${Ks}$`);var lo="(?:go (?:and )?|come )?",sr=`${lo}(?:peek|peep|pop up|lean)(?: out| up| in)?`,ml=`${lo}(?:hide|duck|crouch|get|stand|sit|wait|be|go)(?: yourself)?(?: down| out)?`,ir="(?: of (?:my|the) screen)?",hd=new RegExp(`^(?:${sr} (?:over|(?:from )?(?:behind|under|above)|from) (?:my|the) (?:dock|bottom${ir})|${ml} (?:behind|under) (?:my|the) dock)$`),dd=new RegExp(`^(?:${sr}|${lo}(?:hide|duck)(?: yourself)?|come in) (?:(?:from |in from |at |to |on |behind |(?:a)?round )?(?:my|the) )(left|right)(?:[- ]hand)?(?: (?:side|edge|corner))?${ir}$`),md=new RegExp(`^(?:${sr}|${lo}(?:hide|duck)(?: yourself)?) (?:from|behind|(?:a)?round) (?:the|a|an) (?:side|edge|corner)${ir}$`);var Js="(?:this|our|the) (?:whole )?(?:talk|chat|conversation)",pd=new RegExp(`^copy (?:(your|that|the|the last) (?:answer|reply)|(what you (?:just )?said)|${Js}|everything we(?:'ve)? said)(?: to (?:my|the) clipboard)?$`),fd=new RegExp(`^(?:save|keep|download|export) ${Js}(?: (?:as (?:text|a file|a text file)|to a file))?$`);var so="(?:make|create|record|film|take|save|export)(?: me)? (?:a|another) (?:(?:short|little|quick) )?",io="(?:of|with) (?:you|yourself)",dn="(?:of|with) (?:you all|all of you|you lot|yourselves|everyone|everybody|(?:you and )?(?:all )?(?:your (?:friends|buddies)|(?:my|the) (?:other )?buddies|the others)|the (?:whole )?(?:group|gang|family))",gd=new RegExp(`^${so}(?:(group) clip|clip(?: (${dn})| (${io}))?)(?: (.+))?$`),yd=new RegExp(`^(?:${so}(?:(group )?(?:video|movie|film|gif|animation)) (?:(${dn})|${io})|(?:film|record) (?:(yourselves|all of you)|yourself))(?: (.+))?$`),Xs="(?:picture|photo|photograph|pic|portrait|snapshot|selfie)",bd=new RegExp(`^(?:(?:${so})?(group) ${Xs}(?: (?:${dn}|${io}))?|${so}(?:selfie(?: (${dn}))?|${Xs} (?:(${dn})|${io})))(?: (.+))?$`);var Zs={none:"None",crop:"Crop",bob:"Bob",waves:"Waves",pony:"Ponytail",bun:"Bun",long:"Long"};var zd={title:"Your moves",copy:"Copy me",teach:"Teach it a move",line:"It does what you do with your head, face and arms. The camera's picture stays on this PC and isn't kept.",full:`It knows ${ta} moves of yours, and no more fit. Take one away to teach it another.`,chip:"Camera on",chipLabel:"Camera on. Press to turn it off.",starting:"Opening the camera.",looking:"Looking for you. Sit where the camera can see your face.",waits:"Looking for you. The count starts once the camera can see you.",copying:"Copying you. Press Esc to stop.",ready:"Get ready",show:"Show it now",name:"What do you call it?",watch:"Watch it again",keep:"Keep it",again:"Do it over",drop:"Don't keep it",taken:"It has a move by that name already. Pick another name.",replaces:"This takes the place of the one you gave that name before.",kept:e=>`Kept. Press ${e} in Moves, or say "do ${e.toLowerCase()}".`};var lr={toRig:e=>e/100,fromRig:e=>Math.round(e*100)},Ud=[{key:"size",label:"Head size",line:"Small to large",min:80,max:120,...lr},{key:"lens",label:"Lens",line:"Flat to wide",min:0,max:100,...lr},{key:"shading",label:"Shading",line:"Flat to soft",min:0,max:100,...lr}];var pl={mount:Fs,styleFor:cn,readStyle:hn,withLook:ao,rollStyle:qs,readBuddyCode:Ys,LOOKS:Qt,MOVES:ft,WEAR:yn,SHAPE_PRESETS:En,BODY_COPY:ar,HAIR_COPY:Zs,BUDDY_NAME:ro};globalThis.LensBuddy=pl;})();
