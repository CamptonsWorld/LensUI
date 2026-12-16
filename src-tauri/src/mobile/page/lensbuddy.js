// GENERATED from src/buddy by tools/buddy/build.mjs. Edit src/buddy, then run it again.
"use strict";(()=>{var cr=Object.defineProperty;var ur=(o,t,e)=>t in o?cr(o,t,{enumerable:!0,configurable:!0,writable:!0,value:e}):o[t]=e;var x=(o,t,e)=>ur(o,typeof t!="symbol"?t+"":t,e);var qe={ray:{neck:.068,slope:[.201,.278,.128],shoulder:[.229,.242],chest:[.338,.178,.174],waist:[.6,.14,.293],hips:[.805,.172,.118],upperArm:.345,foreArm:.274,armThick:[.048,.037,.03],hand:.186,hip:[.097,.896],thigh:.391,shin:.447,legThick:[.084,.052,.058,.04],stance:.159,foot:.203},iris:{neck:.06,slope:[.2,.254,.12],shoulder:[.21,.242],chest:[.335,.162,.172],waist:[.59,.122,.27],hips:[.805,.164,.118],upperArm:.338,foreArm:.268,armThick:[.041,.032,.026],hand:.172,hip:[.092,.896],thigh:.391,shin:.447,legThick:[.078,.047,.052,.036],stance:.132,foot:.172}},B={palm:[.223,.049,.302,.229],fingers:[[.476,-.01,.171],[.756,.052,.134],[.99,.262,.08]],thumb:[[.244,.232,.109],[.656,.383,.063]],grip:.4,fist:{fingers:[[.6,.03,.176],[.655,.15,.146]],thumb:[.5,.3,.092]}},z={heel:[-.005,.498,.276],ball:[.32,.261],toes:[.542,.177],sole:1.01},dr=.2,To=.18,Oo=.55,Fo=.12,de=.174,me=-.049,Ue=.28,I={shoulderL:0,elbowL:1,wristL:2,shoulderR:3,elbowR:4,wristR:5,hipL:6,kneeL:7,ankleL:8,hipR:9,kneeR:10,ankleR:11,handL:12,handR:13,footL:14,footR:15},Co=16;function $t(){return{joints:new Float32Array(Co*2),torso:new Float32Array(12),shoulderX:0,drop:0,headX:0,headY:0,thumbs:[1,1],ground:[0,0,0,0]}}var mr=.99995;function Po(o){let t=(o.thigh+o.shin)*mr,e=o.stance-o.hip[0];return o.hip[1]+Math.sqrt(t*t-e*e)}function Yt(o){return Po(o)+o.foot*z.sole}var Ge=(o,t,e)=>Math.min(e,Math.max(t,o)),Ut=70*(Math.PI/180),fr=3.5;function pr(o,t=0){let e=Ge(t,0,1),n=Math.sin(Ut)*(1-e),r=Math.cos(Ut)+(1-Math.cos(Ut))*e,a=(Math.cos(o)*n-Math.sin(o)*r)/Math.hypot(n,r);return Ge(a*fr,-1,1)}function Wo(o,t,e=$t()){let n=o.sway,r=o.bodyShift,a=o.breath,s=Ge(o.crouch,0,1),i=o.crouch*dr-o.hop,l=n+r;e.shoulderX=l,e.drop=i,e.headX=n,e.headY=i;let d=e.torso;d.set([n*.92+r,t.chest[0]+i-a*.003,t.chest[1]+a*.003,t.chest[2]+a*.004],0),d.set([n*.78+r*.6,t.waist[0]+i,t.waist[1],t.waist[2]],4);let h=n*.6+r*.3;d.set([h,t.hips[0]+i,t.hips[1],t.hips[2]],8);let p=e.joints,b=(u,m,w)=>{p[u*2]=m,p[u*2+1]=w},c=t.thigh*(1-To*s),f=t.shin*(1-To*s);for(let u of[-1,1]){let m=u<0,w=m?o.armL:o.armR,g=w+(m?o.foreL:o.foreR),y=Ge(m?o.handL:o.handR,0,1),v=t.upperArm*(1-Oo*y),M=t.foreArm*(1-Fo*y),T=l+u*t.shoulder[0],P=t.shoulder[1]+i-a*.004,F=T+u*Math.sin(w)*v,O=P+Math.cos(w)*v,U=u*Math.sin(g),$=Math.cos(g),oe=F+U*M,re=O+$*M,_=t.hand*B.grip;b(m?I.shoulderL:I.shoulderR,T,P),b(m?I.elbowL:I.elbowR,F,O),b(m?I.wristL:I.wristR,oe,re),b(m?I.handL:I.handR,oe+U*_,re+$*_),e.thumbs[m?0:1]=pr(g,y);let Y=h+u*t.hip[0],ne=t.hip[1]+i,ge=u*t.stance,ye=Po(t)-o.hop,S=ge-Y,C=ye-ne,j=Math.hypot(S,C)||1e-6,te=S/j,be=C/j,le=c+f,Te,Oe;if(j>=le)Te=Y+te*j*(c/le),Oe=ne+be*j*(c/le);else{let Re=(c*c-f*f+j*j)/(2*j),ue=Math.sqrt(Math.max(c*c-Re*Re,0)),we=be,Se=-te;we*u<0&&(we=-we,Se=-Se),Te=Y+te*Re+we*ue,Oe=ne+be*Re+Se*ue}b(m?I.hipL:I.hipR,Y,ne),b(m?I.kneeL:I.kneeR,Te,Oe),b(m?I.ankleL:I.ankleR,ge,ye),b(m?I.footL:I.footR,ge+u*z.toes[0]*t.foot,ye+(z.sole-z.toes[1])*t.foot)}return e.ground[0]=0,e.ground[1]=Yt(t),e.ground[2]=t.stance+(z.toes[0]+z.toes[1])*t.foot+.14,e.ground[3]=Ge(o.hop/Ue,0,1),e}function Ho(o,t,e,n,r=0,a="out"){let s=o.upperArm*(1-Oo*r),i=o.foreArm*(1-Fo*r)+o.hand*B.grip,l=(e-t*o.shoulder[0])*t,d=n-o.shoulder[1],h=Math.hypot(l,d);if(h>s+i||h<Math.abs(s-i))return null;let p=Math.atan2(l,d),b=Math.acos((s*s+h*h-i*i)/(2*s*h)),c=a==="in"?p+b:(p<0?p+Math.PI*2:p)-b,f=Math.atan2(l-Math.sin(c)*s,d-Math.cos(c)*s)-c;return{arm:c,fore:Math.atan2(Math.sin(f),Math.cos(f))}}var Fe={chest:.82,waist:.88,hips:.8,slope:.92};function No(o,t,e=new Float32Array(Co)){let n=t.joints,r=(a,s,i)=>{let l=Math.hypot(n[s*2]-n[a*2],n[s*2+1]-n[a*2+1]);return Math.sqrt(Math.max(i*i-l*l,0))};e.fill(0);for(let a of[!0,!1]){let s=a?I.shoulderL:I.shoulderR,i=a?I.elbowL:I.elbowR,l=a?I.wristL:I.wristR,d=a?I.handL:I.handR,h=r(s,i,o.upperArm),p=h+r(i,l,o.foreArm);e[i]=h,e[l]=p;let b=Math.hypot(n[l*2]-n[i*2],n[l*2+1]-n[i*2+1])||1e-6;e[d]=p+(p-h)/b*o.hand*B.grip;let c=a?I.hipL:I.hipR,f=a?I.kneeL:I.kneeR;e[f]=r(c,f,o.thigh)}return e}var k=Math.PI/180,V=(o,t,e)=>Math.min(e,Math.max(t,o)),jt=(o,t,e)=>o+(t-o)*e;function X(o,t,e){let n=V((e-o)/(t-o||1),0,1);return n*n*(3-2*n)}function G(o,t,e,n){return o<=0||o>=t?0:Math.min(X(0,e,o),X(0,n,t-o))}function Ee(o,t,e){let n=(o-t)/e;return n<=0||n>=1?0:n<.38?X(0,.38,n):X(0,.62,1-n)}var W=class{constructor(t=0){this.value=t;x(this,"velocity",0)}step(t,e,n){if(e<=0)return this.value;let r=this.value-t,a=this.velocity+n*r,s=Math.exp(-n*e);return this.value=t+(r+a*e)*s,this.velocity=(a-n*(r+a*e))*s,this.value}set(t){this.value=t,this.velocity=0}};function Do(o){let t=o>>>0;return()=>{t=t+1831565813>>>0;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}var $e=["ray","iris"],at=["glass","matte","clay","chrome","hologram","line"],Io=["lens","aurora","tide","dusk","rose","ember","gold","moss","mono","accent"],st=["pill","round","wide","dot"],it=["none","crop","bob","waves","pony","bun","long"],Ye=["head","face","neck","back","hand"],lt=["head","shoulders","waist","hips","torso","arms","legs","limbs","hands"],ht=["look","ink","snow","red","orange","gold","green","blue","violet","pink"];var Ce=Object.freeze({leftEye:0,rightEye:0,smile:0,glow:.7,glowWidth:.45,shading:0,lens:.35,size:1});function ve(){return{yaw:0,pitch:0,roll:0,lift:0,lean:0,blinkL:0,blinkR:0,smile:0,squint:0,wide:0,glow:0,energy:0,iris:0,armL:0,foreL:0,armR:0,foreR:0,handL:0,handR:0,hop:0,sway:0,crouch:0,look:null,lookWeight:0}}function zo(o,t){return o.yaw+=t.yaw,o.pitch+=t.pitch,o.roll+=t.roll,o.lift+=t.lift,o.lean+=t.lean,o.blinkL=Math.max(o.blinkL,t.blinkL),o.blinkR=Math.max(o.blinkR,t.blinkR),o.smile=Math.max(o.smile,t.smile),o.squint=Math.max(o.squint,t.squint),o.wide+=t.wide,o.glow+=t.glow,o.energy+=t.energy,o.iris=Math.max(o.iris,t.iris),o.armL+=t.armL,o.foreL+=t.foreL,o.armR+=t.armR,o.foreR+=t.foreR,o.handL=Math.max(o.handL,t.handL),o.handR=Math.max(o.handR,t.handR),o.hop+=t.hop,o.sway+=t.sway,o.crouch=Math.max(o.crouch,t.crouch),t.look&&t.lookWeight>=o.lookWeight&&(o.look=t.look,o.lookWeight=t.lookWeight),o}var Pe=[{id:"blink",label:"Blink",group:"eyes",key:"B",seconds:.24},{id:"blinkTwice",label:"Blink twice",group:"eyes",key:"V",seconds:.62},{id:"winkLeft",label:"Wink left",group:"eyes",key:"Q",seconds:.95},{id:"winkRight",label:"Wink right",group:"eyes",key:"E",seconds:.95},{id:"squint",label:"Squint",group:"eyes",key:"X",seconds:1.8},{id:"surprised",label:"Surprised",group:"eyes",key:"O",seconds:1.5},{id:"smile",label:"Smile",group:"face",key:"S",seconds:2},{id:"think",label:"Think",group:"face",key:"K",seconds:3},{id:"listen",label:"Listen",group:"face",key:"L",seconds:3.2},{id:"tilt",label:"Tilt",group:"head",key:"T",seconds:1.8},{id:"nod",label:"Nod",group:"head",key:"N",seconds:1.3},{id:"shake",label:"Shake",group:"head",key:"H",seconds:1.4},{id:"lookAround",label:"Look around",group:"head",key:"A",seconds:3.2},{id:"hello",label:"Wave hello",group:"body",key:"G",seconds:2.4},{id:"point",label:"Point",group:"body",key:"P",seconds:2.2},{id:"shrug",label:"Shrug",group:"body",key:"U",seconds:1.8},{id:"cheer",label:"Cheer",group:"body",key:"C",seconds:2.2},{id:"dance",label:"Dance",group:"body",key:"D",seconds:4.4},{id:"bow",label:"Bow",group:"body",key:"W",seconds:2.4},{id:"jump",label:"Jump",group:"body",key:"J",seconds:1.5},{id:"stretch",label:"Stretch",group:"body",key:"R",seconds:3},{id:"sleep",label:"Sleep",group:"rest",key:"Z",seconds:1/0}];var gr=new Map(Pe.map(o=>[o.id,o])),Oa=new Map(Pe.map(o=>[o.key,o]));function Xt(o){return gr.get(o)}var Le=Math.PI*2,dt=(o,t,e,n)=>{let r=qe.ray;for(let a=1;a>.3;a-=.02){let s=Ho(r,1,r.shoulder[0]+(o-r.shoulder[0])*a,r.shoulder[1]+(t-r.shoulder[1])*a,e,n);if(s)return{...s,front:e}}return{arm:de,fore:me,front:0}},Vo=dt(.07,.11,1,"in"),Go=dt(.21,-.14,0,"out"),ct=dt(.2,.6,1,"in"),yr=dt(.02,.39,1,"in");function ee(o,t,e,n){let r=(e.arm-de)*n,a=(e.fore-me)*n,s=(e.front??0)*n;t==="L"?(o.armL+=r,o.foreL+=a,o.handL=Math.max(o.handL,s)):(o.armR+=r,o.foreR+=a,o.handR=Math.max(o.handR,s))}function qo(o,t){let e=ve(),n=Xt(o).seconds;if(t<=0||t>=n)return e;switch(o){case"blink":e.blinkL=e.blinkR=Ee(t,0,n);break;case"blinkTwice":e.blinkL=e.blinkR=Math.max(Ee(t,0,.22),Ee(t,.34,.26));break;case"winkLeft":case"winkRight":{let r=G(t,n,.14,.32),a=o==="winkLeft";a?(e.blinkL=r,e.blinkR=.18*r):(e.blinkR=r,e.blinkL=.18*r),e.roll=(a?6:-6)*k*r,e.smile=.3*r,e.lift=.008*r;break}case"squint":{let r=G(t,n,.22,.4);e.squint=.8*r,e.lean=.045*r,e.pitch=-3*k*r;break}case"surprised":{let r=G(t,n,.07,.6);e.wide=.3*r,e.pitch=7*k*r,e.lift=.03*r,e.lean=-.05*r,e.glow=.5*r,e.energy=.5*r;break}case"smile":{let r=G(t,n,.2,.45);e.smile=r,e.pitch=4*k*r,e.roll=3*k*Math.sin(2.6*t)*r,e.lift=.012*r,e.glow=.12*r;break}case"think":{let r=G(t,n,.3,.5);e.look={x:.5,y:.6},e.lookWeight=r,e.roll=-5*k*r,e.squint=.25*r,e.iris=r,e.energy=.7*r,e.glow=(.2+.2*Math.sin(5.5*t))*r,ee(e,"R",Vo,G(t,n,.45,.5));break}case"listen":{let r=G(t,n,.25,.45);e.lean=.07*r,e.roll=-7*k*r,e.wide=.05*r,e.glow=(.15+.3*(.5+.5*Math.sin(4.6*t)))*r,ee(e,"R",Go,G(t,n,.4,.5));break}case"hello":{let r=G(t,n,.16,.5),a=G(t,n,.3,.45);ee(e,"R",{arm:1.35,fore:1.5+.4*Math.sin(Le*2.1*t)*G(t,n,.5,.5)},a),e.roll=-5*k*r,e.sway=-.012*r,e.smile=X(.1,.5,t)*r,e.lift=.02*r,e.wide=.08*r,e.glow=.25*r,e.energy=.4*r;break}case"point":{let r=G(t,n,.28,.45);ee(e,"R",{arm:1.78,fore:.02},r),e.look={x:.9,y:.1},e.lookWeight=r,e.sway=.018*r,e.roll=-3*k*r;break}case"shrug":{let r=G(t,n,.2,.45);for(let a of["L","R"])ee(e,a,{arm:.32,fore:1.2},r);e.lift=-.022*r,e.roll=7*k*r,e.squint=.2*r,e.pitch=3*k*r;break}case"cheer":{let r=G(t,n,.16,.5),a=Math.abs(Math.sin(Le*1.1*t));for(let s of["L","R"])ee(e,s,{arm:2.62,fore:.22+.12*a},r);e.hop=.07*a*G(t,n,.2,.7),e.smile=r,e.pitch=5*k*r,e.glow=.3*r,e.energy=.6*r;break}case"dance":{let r=G(t,n,.35,.6),a=Le*1.05*t,s=Math.sin(a);e.sway=.055*s*r,e.roll=-7*k*s*r,e.hop=.03*Math.abs(Math.cos(a))*r,e.crouch=.22*Math.abs(s)*r,ee(e,"L",{arm:.85+.5*s,fore:1.2-.35*s},r),ee(e,"R",{arm:.85-.5*s,fore:1.2+.35*s},r),e.smile=.8*r,e.energy=.7*r,e.glow=.15*r;break}case"bow":{let r=G(t,n,.5,.6);ee(e,"R",yr,G(t,n,.35,.5)),e.pitch=-27*k*r,e.lift=-.035*r,e.crouch=.14*r,e.lean=.09*r,e.blinkL=e.blinkR=.85*X(.3,.7,r);break}case"jump":{let r=G(t,.42,.2,.14),a=t>.36&&t<1.02?Math.sin(Math.PI*(t-.36)/.66):0,s=G(t-.98,.5,.08,.36);e.crouch=Math.max(.85*r,.6*s),e.hop=Ue*a;let i=X(.25,.5,t)*(1-X(.95,1.3,t));for(let l of["L","R"])ee(e,l,{arm:2.3,fore:.3},i);e.wide=.15*a,e.smile=.6*i,e.lift=.01*a;break}case"stretch":{let r=G(t,n,.7,.8);for(let a of["L","R"])ee(e,a,{arm:2.78,fore:.12},r);e.pitch=9*k*r,e.hop=.025*r,e.sway=.03*Math.sin(Le*t/n)*r,e.squint=.7*r,e.smile=.3*r;break}case"tilt":{let r=G(t,n,.28,.45);e.roll=15*k*r,e.yaw=-5*k*r,e.pitch=2*k*r,e.wide=.05*r;break}case"nod":{let r=G(t,n,.12,.35);e.pitch=-10*k*Math.sin(Le*1.9*t)*r,e.blinkL=e.blinkR=.12*r;break}case"shake":{let r=G(t,n,.12,.4);e.yaw=14*k*Math.sin(Le*2.1*t)*r,e.squint=.25*r;break}case"lookAround":{let r;t<.45?r=-X(0,.45,t):t<1.25?r=-1:t<1.8?r=-1+2*X(1.25,1.8,t):t<2.6?r=1:r=1-X(2.6,3.2,t),e.look={x:.85*r,y:.05},e.lookWeight=G(t,n,.15,.35),e.blinkL=e.blinkR=Ee(t,1.3,.22);break}case"sleep":break}return e}function Uo(o){let t=ve(),e=X(0,1.3,o);return t.blinkL=t.blinkR=e,t.pitch=(-13+1.6*Math.sin(1.05*o))*k*e,t.roll=5*k*e,t.lift=-.018*e,t.glow=-.5*e,t.energy=-.45*e,t}var ut={done:1.2,error:1};function Kt(o,t){let e=ve();if(t<0)return e;switch(o){case"idle":break;case"thinking":{let n=X(0,.4,t);e.look={x:.45+.12*Math.sin(.6*t),y:.55},e.lookWeight=.85*n,e.roll=(-4+1.5*Math.sin(.9*t))*k*n,e.squint=.2*n,e.iris=n,e.energy=.8*n,e.glow=(.15+.15*Math.sin(4*t))*n,ee(e,"R",Vo,X(.1,.7,t));break}case"acting":{let n=X(0,.4,t);e.look={x:.25*Math.sin(1.3*t),y:-.35},e.lookWeight=.8*n,e.lean=.04*n,e.pitch=-4*k*n,e.squint=.15*n,e.iris=.7*n,e.energy=1.1*n,e.glow=.1*n;let r=X(.1,.6,t);ee(e,"L",{...ct,fore:ct.fore+.1*Math.sin(9*t)},r),ee(e,"R",{...ct,fore:ct.fore+.1*Math.sin(9*t+2)},r);break}case"waiting":{let n=X(0,.35,t);e.look={x:0,y:.12},e.lookWeight=.9*n,e.wide=.12*n,e.lift=(.014+.006*Math.sin(2.2*t))*n,e.roll=4*k*Math.sin(.7*t)*n,e.glow=(.2+.25*(.5+.5*Math.sin(2.4*t)))*n;let r=t%3.2;e.blinkL=e.blinkR=Math.max(Ee(r,2.4,.2),Ee(r,2.7,.22)),ee(e,"R",{arm:2.05,fore:.62+.06*Math.sin(2.2*t)},X(.05,.6,t));break}case"done":{let n=ut.done,r=G(t,n,.12,.4);e.smile=r,e.pitch=-9*k*Math.sin(Math.PI*Math.min(1,t/.55))*r,e.glow=.3*r,e.energy=.6*r;for(let a of["L","R"])ee(e,a,{arm:2.5,fore:.3},r);e.hop=t<n?.045*Math.sin(Math.PI*t/n):0;break}case"error":{let n=ut.error,r=G(t,n,.1,.35);e.yaw=9*k*Math.sin(Le*2.4*t)*r,e.squint=.45*r,e.pitch=-3*k*r,e.glow=-.2*r,e.energy=-.3*r;for(let a of["L","R"])ee(e,a,{arm:.42,fore:1},r);break}}return e}function $o(o,t,e=1/0){let n=ve();if(t<0)return n;if(o==="listening"){let r=X(0,.35,t);n.lean=.06*r,n.roll=-6*k*r,n.wide=.07*r,n.look={x:0,y:.06},n.lookWeight=.75*r,n.glow=(.18+.14*Math.sin(3.2*t))*r,ee(n,"R",Go,X(.05,.55,t))}else if(o==="speaking"){let r=X(0,.3,t),a=Number.isFinite(e)?Math.exp(-Math.max(0,e)*7):0;n.look={x:0,y:.05},n.lookWeight=.7*r,n.pitch=(-3.2*a+1.2*Math.sin(2.1*t))*k*r,n.roll=2.4*k*Math.sin(1.3*t)*r,n.lift=.006*a*r,n.smile=.22*r,n.glow=(.12+.28*a)*r,n.energy=.35*r,ee(n,"R",{arm:.42+.08*Math.sin(1.7*t),fore:1.35+.22*Math.sin(2.9*t)+.12*a},r)}return n}function fe(){return{head:0,shoulders:0,waist:0,hips:0,torso:0,arms:0,legs:0,limbs:0,hands:0}}var ft={head:.18,shoulders:.16,waist:.2,hips:.16,torso:.12,arms:.14,legs:.15,limbs:.24,hands:.2};var pt=[{id:"drawn",label:"As drawn",line:"The body this Buddy came with.",shape:fe()},{id:"small",label:"Small",line:"A big head on a short body.",shape:{...fe(),head:1,torso:-.7,legs:-1,arms:-.8,hands:.4,limbs:.3}},{id:"tall",label:"Tall",line:"Long legs, a smaller head.",shape:{...fe(),head:-.6,legs:1,arms:.7,torso:.3}},{id:"sturdy",label:"Sturdy",line:"Wide shoulders, thick arms and legs.",shape:{...fe(),shoulders:.9,waist:.7,hips:.5,limbs:1,hands:.5}},{id:"slim",label:"Slim",line:"Narrow all the way down.",shape:{...fe(),shoulders:-.6,waist:-.9,hips:-.6,limbs:-.8}},{id:"round",label:"Round",line:"A soft middle and short legs.",shape:{...fe(),waist:1,hips:.9,legs:-.5,limbs:.5,head:.3}}],br=o=>typeof o=="number"&&Number.isFinite(o)?Math.min(1,Math.max(-1,Math.round(o*100)/100)):0;function Yo(o){let t=o&&typeof o=="object"?o:{},e=fe();for(let n of lt)e[n]=br(t[n]);return e}function jo(o){return lt.every(t=>o[t]===0)}function wr(o){return lt.map(t=>Math.round(o[t]*100)).join(".")}function je(o){return 1+o.head*ft.head}function vr(o,t){if(jo(t))return o;let e=c=>1+t[c]*ft[c],n=e("shoulders"),r=e("waist"),a=e("hips"),s=e("torso"),i=e("arms"),l=e("legs"),d=e("limbs"),h=e("hands"),p=o.shoulder[1],b=c=>p+(c-p)*s;return{neck:o.neck*(1+t.limbs*ft.limbs*.5),slope:[o.slope[0],o.slope[1]*n,o.slope[2]],shoulder:[o.shoulder[0]*n,o.shoulder[1]],chest:[b(o.chest[0]),o.chest[1]*n,o.chest[2]*s],waist:[b(o.waist[0]),o.waist[1]*r,o.waist[2]*s],hips:[b(o.hips[0]),o.hips[1]*a,o.hips[2]],upperArm:o.upperArm*i,foreArm:o.foreArm*i,armThick:[o.armThick[0]*d,o.armThick[1]*d,o.armThick[2]*d],hand:o.hand*h,hip:[o.hip[0]*a,b(o.hip[1])],thigh:o.thigh*l,shin:o.shin*l,legThick:[o.legThick[0]*d,o.legThick[1]*d,o.legThick[2]*d,o.legThick[3]*d],stance:o.stance*(1+t.hips*ft.hips*.6),foot:o.foot*h}}var mt=new Map;function gt(o,t){if(jo(t))return qe[o];let e=`${o}|${wr(t)}`,n=mt.get(e);return n||(mt.size>40&&mt.clear(),n=vr(qe[o],t),mt.set(e,n)),n}var Xo=1.05,Jt=.42,xr=.66;function Ko(o,t,e){let n=Math.min(1,Math.abs(t)/e);if(n<.004)return o;let r=1-(1-xr)*n*n*(3-2*n);return{...o,slope:[o.slope[0],o.slope[1]*r,o.slope[2]],shoulder:[o.shoulder[0]*r,o.shoulder[1]],chest:[o.chest[0],o.chest[1]*r,o.chest[2]],waist:[o.waist[0],o.waist[1]*(r+(1-r)*.35),o.waist[2]],hips:[o.hips[0],o.hips[1]*r,o.hips[2]],hip:[o.hip[0]*r,o.hip[1]],stance:o.stance*(r+(1-r)*.3)}}var yt=1.6,Jo=.42;function Zo(o){return o.entering?"enter":o.connecting?"loading":o.talk==="thinking"?"searching":"idle"}var Zt={loading:{face:0,inner:1},idle:{face:1,inner:0},searching:{face:1,inner:0},enter:{face:1,inner:0}};function Qo(o,t,e){let n=ve();if(o==="loading"){let r=e?1:Math.min(1,t/.35);n.blinkL=n.blinkR=r,n.pitch=-2*k,n.glow=.2}else if(o==="searching"){if(e)return n.yaw=14*k,n.pitch=10*k,n.roll=-8*k,n.look={x:.7,y:.45},n.lookWeight=.85,n;let r=t*1.05;n.yaw=24*k*Math.sin(r),n.pitch=10*k+12*k*Math.sin(t*.77+1.2),n.roll=-26*k*Math.sin(r+.7),n.sway=.03*Math.sin(r+.4),n.look={x:Math.sin(r+.55)+.15*Math.sin(t*5.3),y:.35+.4*Math.sin(t*.77+1.6)+.1*Math.sin(t*4.1)},n.lookWeight=.9,n.wide=.06}return n}function en(o){if(o<=0)return Jo;if(o>=yt)return 1;let t=7.2,e=.55,n=t*Math.sqrt(1-e*e),r=Math.exp(-e*t*o);return 1-(1-Jo)*r*(Math.cos(n*o)+e*t/n*Math.sin(n*o))}function tn(o){return!(o>=0)||o>.5?.12:.12+.88*Math.sin(Math.min(1,o/.32)*Math.PI)**.8}var Sr=2.2,Mr=.75,Ar=.1,Qt={resting:{motion:.3,followsPointer:!1,blink:[4,9],whim:null},passive:{motion:.75,followsPointer:!0,blink:[2.4,6.2],whim:null},lively:{motion:1,followsPointer:!0,blink:[2.2,5.6],whim:[11,24]},showtime:{motion:1.2,followsPointer:!0,blink:[2,5],whim:[5,12]}};var Rr=["tilt","lookAround","blinkTwice","stretch"],Br=["tilt","lookAround","blinkTwice","smile","nod","hello","stretch","dance"],Er=.3,on=[-2.1,3.1],nn=2.7,rn=.09,Lr=Ue,an=.35,_r=()=>({yaw:0,pitch:0,roll:0,lift:0,lean:0,eyeX:0,eyeY:0,blinkL:0,blinkR:0,smile:0,squint:0,eyeScale:1,glow:Ce.glow,glowWidth:Ce.glowWidth,bodyShift:0,bodyTurn:0,breath:0,armL:de,foreL:me,armR:de,foreR:me,handL:0,handR:0,hop:0,sway:0,crouch:0,cloud:0,energy:.6,iris:0,presence:0,grow:1,face:1,inner:0,mouth:0,time:0}),bt=class{constructor(t={}){x(this,"rig",{...Ce});x(this,"turn",{x:0,y:0});x(this,"spin",0);x(this,"calm",!1);x(this,"hold",null);x(this,"connecting",!1);x(this,"_level","passive");x(this,"_asleep",!1);x(this,"_magic","idle");x(this,"_attention","idle");x(this,"_talk","idle");x(this,"talkAt",0);x(this,"wordAt",-1/0);x(this,"_here",!1);x(this,"_pose",_r());x(this,"held",null);x(this,"heldAt",0);x(this,"_state","idle");x(this,"stateAt",0);x(this,"enterAt",-1/0);x(this,"time",0);x(this,"clips",[]);x(this,"target",null);x(this,"targetAt",0);x(this,"lastLook",{x:0,y:0});x(this,"asleepAt",0);x(this,"magicAt",0);x(this,"magicHeard",0);x(this,"heard",null);x(this,"copied",null);x(this,"dart",{x:0,y:0});x(this,"nextBlink",1.6);x(this,"nextDart",.9);x(this,"nextWhim",0);x(this,"rand");x(this,"clock");x(this,"listeners",new Set);x(this,"_version",0);x(this,"s",{eyeX:new W,eyeY:new W,yaw:new W,pitch:new W,roll:new W,lift:new W,lean:new W,body:new W,smile:new W,squint:new W,eyeScale:new W(1),glow:new W(Ce.glow),energy:new W(.6),iris:new W,presence:new W,turnX:new W,turnY:new W,face:new W(1),inner:new W,mouth:new W,armL:new W(de),foreL:new W(me),armR:new W(de),foreR:new W(me),handL:new W,handR:new W,sway:new W,crouch:new W});x(this,"subscribe",t=>(this.listeners.add(t),()=>this.listeners.delete(t)));this.rand=Do(t.seed??7749),this.clock=t.clock??(()=>Date.now()),this.nextWhim=this.between(8,14)}get pose(){return this._pose}get level(){return this._level}get asleep(){return this._asleep}get magic(){return this._magic}get attention(){return this._attention}get talk(){return this._talk}get state(){return this._state}get holding(){return this.held}get version(){return this._version}isPlaying(t){return this.clips.some(e=>e.id===t&&this.time>=e.start)}set level(t){if(t===this._level)return;this._level=t;let e=Qt[t].whim;e&&(this.nextWhim=this.time+this.between(e[0],e[1])),this.changed()}perform(t){if(t==="sleep"){this._asleep?this.wake():this.sleep();return}if(this._asleep){this.wake();return}this.clips=this.clips.filter(e=>e.id!==t),this.clips.push({id:t,start:this.time})}attend(t,e){if(!t){e===this._attention&&(this.target=null,this._attention="idle");return}if(e==="pointer"){if(!Qt[this._level].followsPointer||this._attention==="pad"||this._asleep)return}else this._asleep&&this.wake();this.target={x:V(t.x,-1.2,1.2),y:V(t.y,-1.2,1.2)},this.targetAt=this.time,this._attention=e}setMagic(t){this.magicHeard=this.clock(),!(t===this._magic&&t!=="done"&&t!=="error")&&(this._magic=t,this.magicAt=this.time,t==="waiting"&&this._asleep&&this.wake(),this.changed())}hear(t){this.heard=t}mirror(t){this.copied=t}setTalk(t){t!==this._talk&&(this._talk=t,this.talkAt=this.time,this.wordAt=-1/0,t!=="idle"&&this._asleep&&this.wake(),this.changed())}word(){this.wordAt=this.time}enter(){!this._here&&this._pose.presence<.5&&(this.enterAt=this.time),this._here=!0}replayEnter(){this.s.presence.set(0),this._pose.presence=0,this._here=!0,this.enterAt=this.time}show(t){this.held=t,this.heldAt=this.time,t==="enter"&&this.replayEnter(),this.changed()}leave(){this._here=!1}settle(){this._here=!0,this.s.presence.set(1),this._pose.presence=1,this.enterAt=-1/0}step(t){let e=V(Number.isFinite(t)?t:0,0,Ar);this.time+=e;let n=this.time,r=Qt[this._level],a=this.calm?Math.min(r.motion,.3):r.motion;this._attention==="pointer"&&n-this.targetAt>Sr&&(this.target=null,this._attention="idle");let s=(this._magic==="done"||this._magic==="error")&&n-this.magicAt>=ut[this._magic],i=(this._magic==="thinking"||this._magic==="acting")&&this.clock()-this.magicHeard>6e4;(s||i)&&(this._magic="idle",this.changed()),this.idleLife(n,r,a);let l=!this.calm&&n-this.enterAt<yt;this.held==="enter"&&n-this.heldAt>=yt&&(this.held="idle",this.changed());let d=this.held??Zo({connecting:this.connecting,talk:this._talk,magic:this._magic,entering:l});d!==this._state&&(this._state=d,this.stateAt=n,this.changed()),this.clips=this.clips.filter(_=>n-_.start<Xt(_.id).seconds);let h=ve(),p=_=>{Tr(h,_),zo(h,_)};if(this._asleep)p(Uo(n-this.asleepAt));else{let _=this._level==="resting"?0:1;this.heard&&p(eo(this.heard,a,_)),this.copied&&p(this.copied);let Y=this._talk==="thinking"&&this._magic==="idle",ne=d==="searching"&&Y?0:_;p(eo(Y?Kt("thinking",n-this.talkAt):Kt(this._magic,n-this.magicAt),1,ne)),(this._talk==="listening"||this._talk==="speaking")&&p(eo($o(this._talk,n-this.talkAt,n-this.wordAt),Math.max(a,.5),_)),p(Qo(d,n-this.stateAt,this.calm))}for(let _ of this.clips)p(qo(_.id,n-_.start));let b=this.calm||this._asleep?{x:0,y:0}:this.wander(n,a),c=this.target??b;h.look&&(c={x:jt(c.x,h.look.x,h.lookWeight),y:jt(c.y,h.look.y,h.lookWeight)}),!this._asleep&&Math.hypot(c.x-this.lastLook.x,c.y-this.lastLook.y)>Mr&&this.clips.push({id:"blink",start:n}),this.lastLook=c;let f=this.target||h.lookWeight>.5?.3:1,u=V(.9*c.x+this.dart.x*f,-1,1),m=V(.9*c.y+this.dart.y*f,-1,1),w=Math.sin(n*Math.PI*2/(this._asleep?5.6:4.4))*(this.calm?0:Math.max(a,.5)),g=this.s,y=this._pose;y.eyeX=g.eyeX.step(u,e,17),y.eyeY=g.eyeY.step(m,e,17),this.spin&&(this.turn={x:this.turn.x+this.spin*e,y:this.turn.y});let v=g.turnX.step(this.turn.x,e,14),M=g.turnY.step(V(this.turn.y,-Jt,Jt),e,14);y.bodyTurn=v,y.yaw=g.yaw.step(c.x*25*k+h.yaw,e,6)+v,y.pitch=g.pitch.step(c.y*17*k+h.pitch,e,6)+M;let T=this.calm?0:Math.sin(n*.47)*1.1*k*a;y.roll=g.roll.step(-c.x*3.5*k+h.roll+T,e,5),y.lift=g.lift.step(h.lift+w*.0055,e,7),y.lean=g.lean.step(h.lean,e,5.5),y.bodyShift=g.body.step(c.x*.02+h.roll*.028,e,2.8)+Math.sin(v)*.018,y.blinkL=V(h.blinkL+this.rig.leftEye,0,1),y.blinkR=V(h.blinkR+this.rig.rightEye,0,1),y.smile=g.smile.step(V(h.smile+this.rig.smile,0,1),e,12),y.squint=g.squint.step(V(h.squint,0,1),e,12),y.eyeScale=g.eyeScale.step(1+h.wide,e,15),y.glow=g.glow.step(V(this.rig.glow+h.glow,0,1.6),e,8),y.glowWidth=this.rig.glowWidth,y.energy=g.energy.step(V(.6+h.energy,0,1.6),e,3),y.iris=g.iris.step(V(h.iris,0,1),e,6),y.presence=V(g.presence.step(this._here?1:0,e,this._here?5.5:8),0,1),y.grow=l?en(n-this.enterAt):1;let P=this._asleep?Zt.idle:Zt[d],F=d==="loading"&&n-this.stateAt<.3&&!this.calm?1:P.face;y.face=V(g.face.step(F,e,F<y.face?4:6),0,1),y.inner=V(g.inner.step(P.inner,e,2.6),0,1),y.mouth=V(g.mouth.step(this._talk==="speaking"?tn(n-this.wordAt):0,e,28),0,1),y.breath=w;let O=this.hold,U=O?Er:1,$=this.calm||this._asleep?0:Math.min(a,1),oe=_=>V(_,on[0],on[1]),re=_=>V(_,-nn,nn);return y.armL=g.armL.step(oe((O?O.arm:de)+h.armL*U+w*.012*$),e,9),y.foreL=g.foreL.step(re((O?O.fore:me)+h.foreL*U),e,10),y.armR=g.armR.step(oe(de+h.armR+w*.012*$),e,9),y.foreR=g.foreR.step(re(me+h.foreR),e,10),y.handL=V(g.handL.step(Math.max(h.handL*U,O?O.front:0),e,11),0,1),y.handR=V(g.handR.step(h.handR,e,11),0,1),y.sway=g.sway.step(V(h.sway+c.x*.012+Math.sin(n*.23)*.01*$,-rn,rn),e,5),y.crouch=V(g.crouch.step(V(h.crouch,0,1),e,16),0,1),y.hop=V(h.hop,0,Lr),this.calm||(y.cloud+=e*V(.4+y.energy,.3,2)),y.time=n,y}idleLife(t,e,n){if(this._asleep)return;if(t>=this.nextBlink){let a=this.rand();this.clips.push({id:a<.12?"blinkTwice":a<.15?"winkLeft":a<.18?"winkRight":"blink",start:t}),this.nextBlink=t+this.between(e.blink[0],e.blink[1])}if(t>=this.nextDart){let a=this.calm||this._level==="resting"?0:n;this.dart={x:(this.rand()-.5)*.46*a,y:(this.rand()-.5)*.32*a},this.nextDart=t+this.between(.7,2.6)}let r=this.calm?null:e.whim;if(r&&t>=this.nextWhim){if(this._attention==="idle"&&this._magic==="idle"&&this.clips.length===0){let s=this._level==="showtime"?Br:Rr;this.clips.push({id:s[Math.floor(this.rand()*s.length)],start:t})}this.nextWhim=t+this.between(r[0],r[1])}}wander(t,e){if(this._level==="resting")return{x:0,y:0};let n=Math.sin(t*.29)*.6+Math.sin(t*.71+1.3)*.4,r=Math.sin(t*.21+.7)*.5+Math.sin(t*.57)*.3;return{x:n*.2*e,y:r*.2*e}}sleep(){this.clips=[],this.target=null,this._attention="idle",this._asleep=!0,this.asleepAt=this.time,this.changed()}wake(){this._asleep=!1,this.clips=[{id:"surprised",start:this.time},{id:"blinkTwice",start:this.time+.12}],this.nextBlink=this.time+this.between(2,4),this.changed()}between(t,e){return t+this.rand()*(e-t)}changed(){this._version++;for(let t of this.listeners)t()}};function eo(o,t,e){return{...o,yaw:o.yaw*t,pitch:o.pitch*t,roll:o.roll*t,lift:o.lift*t,lean:o.lean*t,armL:o.armL*e,foreL:o.foreL*e,armR:o.armR*e,foreR:o.foreR*e,handL:o.handL*e,handR:o.handR*e,hop:o.hop*e,sway:o.sway*e,crouch:o.crouch*e}}function Tr(o,t){let e=1-X(0,an,Math.abs(t.armL)+Math.abs(t.foreL)+t.handL),n=1-X(0,an,Math.abs(t.armR)+Math.abs(t.foreR)+t.handR);o.armL*=e,o.foreL*=e,o.handL*=e,o.armR*=n,o.foreR*=n,o.handR*=n}var Ya=Pe.map(o=>o.id);function oo(o,t,e){let n=t/100,r=e/100,a=n*Math.min(r,1-r),s=i=>{let l=(i+o/30)%12;return r-a*Math.max(-1,Math.min(l-3,9-l,1))};return[s(0),s(8),s(4)]}var E=(o,t,e)=>[o[0]+(t[0]-o[0])*e,o[1]+(t[1]-o[1])*e,o[2]+(t[2]-o[2])*e],H=o=>[o,o,o],to=o=>.2126*o[0]+.7152*o[1]+.0722*o[2],ln=o=>Math.max(o[0],o[1],o[2])-Math.min(o[0],o[1],o[2]),no=[{hsl:[0,95,60],seat:[14,0],from:[-22,-18],to:[14,8],grow:[.9,1.2],loop:7},{hsl:[45,95,58],seat:[8,14],from:[20,-16],to:[-10,18],grow:[1.15,.88],loop:11},{hsl:[140,90,52],seat:[-8,14],from:[-14,22],to:[18,-12],grow:[.95,1.25],loop:13},{hsl:[195,95,58],seat:[-16,0],from:[22,18],to:[-20,-8],grow:[1.05,.85],loop:9},{hsl:[255,95,66],seat:[-8,-14],from:[0,-24],to:[-4,20],grow:[1.2,.9],loop:12},{hsl:[306,95,62],seat:[8,-14],from:[-6,6],to:[8,-10],grow:[.85,1.1],loop:8}],ro=no.map(o=>o.hsl),Ja=ro.map(([o,t,e])=>oo(o,t,e)),Za=no.map(o=>o.loop),Or=12,Fr=17,Cr=.62*Math.SQRT1_2;function hn(o,t=ro){let e=-Or*Math.cos(Math.PI*o/Fr);return no.map((n,r)=>{let[a,s,i]=t[r]??n.hsl,l=.5-.5*Math.cos(Math.PI*o/n.loop),d=n.from[0]+(n.to[0]-n.from[0])*l,h=n.from[1]+(n.to[1]-n.from[1])*l,p=n.grow[0]+(n.grow[1]-n.grow[0])*l;return{x:(n.seat[0]+d*.5)/50,y:(n.seat[1]+h*.5)/50,reach:Cr*p,colour:oo((a+e+360)%360,s,i)}})}var wt=[5/255,5/255,7/255],We=[232/255,233/255,238/255];function Pr(o){let t=Math.max(o[0],o[1],o[2]),e=Math.min(o[0],o[1],o[2]),n=(t+e)/2,r=t-e;if(r<1e-6)return[0,0,n*100];let a=r/(1-Math.abs(2*n-1));return[(t===o[0]?((o[1]-o[2])/r+6)%6:t===o[1]?(o[2]-o[0])/r+2:(o[0]-o[1])/r+4)*60,a*100,n*100]}var He=(o,t,e)=>o.map(n=>[n,t,e]),sn={aurora:[[158,88,54],[176,86,52],[132,80,54],[196,92,58],[268,90,68],[288,84,66]],tide:He([200,186,172,214,228,244],92,60),dusk:He([322,338,286,232,250,268],90,66),rose:He([346,10,24,300,322,334],92,70),ember:He([4,18,34,46,352,338],96,58),gold:He([36,44,52,28,40,48],96,60),moss:He([96,76,58,122,144,162],78,52),mono:[[0,0,78],[0,0,62],[0,0,70],[0,0,86],[0,0,94],[0,0,82]]},cn=.08;function un(o,t=[.98,.98,.98]){if(o==="lens")return ro;if(o!=="accent")return sn[o];if(ln(t)<cn)return sn.mono;let[e,n,r]=Pr(t),a=Math.max(62,Math.min(96,n)),s=Math.max(50,Math.min(68,r));return[-22,-10,8,20,0,0].map((i,l)=>[(e+i+360)%360,a,s+(l===4?0:l===5?6:0)])}function Wr(o,t=[.98,.98,.98]){let e=un(o,t),n=r=>oo(e[r][0],e[r][1],e[r][2]);return o==="accent"?[t,t,t,t]:[n(4),n(5),n(3),n(2)]}var L=[1,1,1],Q=[0,0,0],Xe=[.09,.09,.11];function Hr(o,t,e){return to(o)>.6?{eye:Xe,halo:Q,haloStrength:0}:{eye:L,halo:t,haloStrength:e}}function vt(o,t,e=H(.98)){let{material:n,palette:r}=o,a=un(r,e),s=Wr(r,e),i=r==="mono"||r==="accent"&&ln(e)<cn,l=i?t?H(.3):We:r==="accent"?e:s[1],d=[i?H(t?.34:.86):t?E(l,Q,.08):E(l,L,.08),t?H(.66):We,H(t?.17:.11),i?L:E(l,L,.55)],h={hues:a,stars:0,chrome:0,holo:0,line:0,gloss:0,shade:0,wear:d,hair:i?H(t?.28:.5):E(s[0],Q,t?.42:.38),hairCover:t?.62:.56,floor:t?Q:i?We:E(l,L,.25),floorStrength:t?.14:.2};if(n==="glass")return t?{...h,nebula:1,tint:[[.9,.905,.925],[.915,.92,.94],[.93,.935,.95],[.945,.95,.96]],rim:L,rimStrength:.7,...i?{eye:Xe,halo:Q,haloStrength:0}:{eye:L,halo:[1,.98,.95],haloStrength:.9},edge:.26}:{...h,nebula:1,stars:1,tint:[wt,wt,wt,wt],rim:We,rimStrength:.85,eye:L,halo:[.9,.93,1],haloStrength:.62,edge:.05};let p=[E(s[0],s[1],.7),s[1],s[1],s[1]];if(n==="matte"||n==="clay"){let f=n==="clay",u=p,m;if(i)m=f?t?[H(.9),H(.94),H(.97),H(.99)]:[H(.8),H(.86),H(.9),H(.7)]:t?[H(.7),H(.77),H(.8),H(.72)]:[H(.3),H(.235),H(.175),H(.12)];else if(f)m=t?[E(u[0],L,.3),E(u[1],L,.4),E(u[2],L,.45),E(u[3],L,.4)]:[E(u[0],L,.06),E(u[1],L,.14),E(u[2],L,.16),E(u[3],Q,.12)];else if(t)m=[E(u[0],L,.22),E(u[1],L,.28),E(u[2],L,.36),E(u[3],L,.36)];else{let y=to(s[1])>.82,v=M=>y?E(M,Q,.2):M;m=[v(E(u[0],Q,.4)),v(E(u[1],Q,.3)),v(E(u[2],L,.12)),v(E(u[3],Q,.38))]}let w=m[1],g=to(w)>.6;return{...h,nebula:0,tint:m,rim:i?t?L:We:t?L:E(l,L,.7),rimStrength:f?.3:i?.5:t?.25:.6,...Hr(w,i?[.92,.94,1]:E(l,L,.8),i?.55:t?.8:.7),edge:f?t?.12:.07:i?t?.16:.06:t?.24:.06,gloss:f?.55:0,shade:f?.8:0,wear:g&&i?[H(.3),H(.62),H(.16),L]:d}}if(n==="chrome"){let f=i?[H(.62),H(.97),H(.5),H(.1)]:[E(p[0],L,.2),E(p[1],L,.78),E(p[2],Q,.3),E(p[3],Q,.8)];return{...h,nebula:0,tint:f,chrome:1,gloss:.9,shade:.25,rim:L,rimStrength:.75,eye:Xe,halo:Q,haloStrength:0,edge:t?.08:.05}}if(n==="hologram"){let f=t?E(l,Q,i?0:.28):E(l,L,i?0:.12);return{...h,nebula:i?0:.45,holo:1,tint:[E(f,t?Q:L,.2),f,f,E(f,t?L:Q,.3)],rim:t?E(l,Q,.2):E(l,L,.55),rimStrength:1,...t?{eye:Xe,halo:Q,haloStrength:0}:{eye:L,halo:E(l,L,.4),haloStrength:.9},edge:.1}}let b=t?i?Xe:E(l,Q,.3):i?We:E(l,L,.3),c=t?E(b,L,.8):E(b,Q,.82);return{...h,nebula:0,line:1,tint:[c,c,c,c],rim:b,rimStrength:1,eye:t?b:L,halo:b,haloStrength:t?0:.75,edge:.05}}var xt=[{id:"nebula",label:"Nebula",line:"The Lens cloud, in the shape of a body.",material:"glass",palette:"lens"},{id:"obsidian",label:"Obsidian",line:"Matte and monochrome. Only the eyes are lit.",material:"matte",palette:"mono"},{id:"accent",label:"Accent",line:"Your accent colour, from Settings.",material:"matte",palette:"accent"},{id:"aurora",label:"Aurora",line:"Northern lights in glass.",material:"glass",palette:"aurora"},{id:"tide",label:"Tide",line:"Deep water in glass.",material:"glass",palette:"tide"},{id:"ember",label:"Ember",line:"A slow fire in glass.",material:"glass",palette:"ember"},{id:"dusk",label:"Dusk",line:"The sky after sunset.",material:"glass",palette:"dusk"},{id:"smoke",label:"Smoke",line:"Grey mist in glass.",material:"glass",palette:"mono"},{id:"chrome",label:"Chrome",line:"Polished silver.",material:"chrome",palette:"mono"},{id:"gilded",label:"Gilded",line:"Polished gold.",material:"chrome",palette:"gold"},{id:"porcelain",label:"Porcelain",line:"Soft white clay.",material:"clay",palette:"mono"},{id:"petal",label:"Petal",line:"Soft pink clay.",material:"clay",palette:"rose",eyes:"round"},{id:"fern",label:"Fern",line:"Soft green clay.",material:"clay",palette:"moss",eyes:"round"},{id:"hologram",label:"Hologram",line:"A projection, in blue.",material:"hologram",palette:"tide"},{id:"blueprint",label:"Blueprint",line:"Drawn in one blue line.",material:"line",palette:"tide"},{id:"neon",label:"Neon",line:"Drawn in one pink line.",material:"line",palette:"dusk",eyes:"wide"}],dn=["clay"],Qa=at.filter(o=>!dn.includes(o)),kt=xt.filter(o=>!dn.includes(o.material)),mn=o=>xt.find(t=>t.id===o)??null;var he={ray:{skull:{centre:[0,.105,-.03],radii:[.352,.4,.425]},jaw:{centre:[0,-.17,.055],radii:[.276,.31,.3]},chin:{centre:[0,-.375,.14],radii:[.146,.118,.125]}},iris:{skull:{centre:[0,.105,-.03],radii:[.348,.4,.422]},jaw:{centre:[0,-.165,.055],radii:[.262,.305,.295]},chin:{centre:[0,-.368,.132],radii:[.126,.118,.118]}}},fn=.16,gn={pill:[.053,.07],round:[.061,.061],wide:[.075,.05],dot:[.037,.037]},pe={count:3,from:-.36,step:.56,lean:-.22,fan:.5,length:.036,shorter:.005,thick:.0054},K={top:.5,bottom:-.5,origin:[0,-.02,0],pivot:[0,-.4,-.06],neck:[0,-.2,0],eyeY:-.068,eyeX:.136,eyeW:.053,eyeH:.07};function ao(o,t){let e=(o[0]-t.centre[0])/t.radii[0],n=(o[1]-t.centre[1])/t.radii[1],r=(o[2]-t.centre[2])/t.radii[2];return(Math.hypot(e,n,r)-1)*Math.min(t.radii[0],t.radii[1],t.radii[2])}function pn(o,t,e){let n=Math.max(e-Math.abs(o-t),0)/e;return Math.min(o,t)-n*n*e*.25}function Ne(o,t=he.ray){return pn(pn(ao(o,t.skull),ao(o,t.jaw),fn),ao(o,t.chin),fn*.8)}var yn=20;function Nr(o,t,e=.9,n=.02){let r=K.origin,a=s=>[r[0]+o[0]*s,r[1]+o[1]*s,r[2]+o[2]*s];for(let s=e;s>0;s-=n)if(t(a(s))<0){let i=s,l=s+n;for(let d=0;d<yn;d++){let h=(i+l)/2;t(a(h))<0?i=h:l=h}return(i+l)/2}return 0}function bn(o,t,e,n=.02,r=.96){let a=K.origin,s=d=>[a[0]+o[0]*d,a[1]+o[1]*d,a[2]+o[2]*d];if(!(t(s(e))<0))return e;let i=e;for(;i+n<=r&&t(s(i+n))<0;)i+=n;let l=Math.min(r,i+n);if(t(s(l))<0)return l;for(let d=0;d<yn;d++){let h=(i+l)/2;t(s(h))<0?i=h:l=h}return(i+l)/2}function Me(o,t=he.ray){return Nr(o,e=>Ne(e,t),.7)||.01}function so(o,t){let n=t([o[0]+1e-4,o[1],o[2]])-t([o[0]-1e-4,o[1],o[2]]),r=t([o[0],o[1]+1e-4,o[2]])-t([o[0],o[1]-1e-4,o[2]]),a=t([o[0],o[1],o[2]+1e-4])-t([o[0],o[1],o[2]-1e-4]),s=Math.hypot(n,r,a)||1;return[n/s,r/s,a/s]}function Dr(o,t=he.ray){return so(o,e=>Ne(e,t))}function St(o,t,e,n){let r=Math.PI*o/e,a=Math.sin(r),s=Math.cos(r),i=Math.PI*2*t/n;return[a*Math.sin(i+Math.PI),s,a*Math.cos(i+Math.PI)]}function Ke(o,t,e){let n=t+1,r=[];for(let a=0;a<o;a++)for(let s=0;s<t;s++){let i=a*n+s,l=i+n,d=l+1,h=i+1;e&&!e(i,l,d,h)||r.push(i,l,h,h,l,d)}return new Uint16Array(r)}var De=64,Ie=96;function wn(o,t,e,n){let r=o.get(t);r||o.set(t,r=new Map);let a=r.get(e);return a===void 0&&r.set(e,a=n()),a}var Ir=new WeakMap,zr=new WeakMap;function io(o=he.ray,t=De,e=Ie){return wn(Ir,o,`${t}x${e}`,()=>{let n=new Float64Array((t+1)*(e+1)),r=0;for(let a=0;a<=t;a++)for(let s=0;s<=e;s++)n[r++]=Me(St(a,s,t,e),o);return n})}function vn(o=De,t=Ie,e=he.ray){let n=t+1,r=(o+1)*n;if(r>65535)throw new Error("The head mesh has too many vertices for 16-bit indices.");return wn(zr,e,`${o}x${t}`,()=>{let a=new Float32Array(r*3),s=new Float32Array(r*3),i=io(e,o,t),l=K.origin,d=0;for(let h=0;h<=o;h++)for(let p=0;p<=t;p++){let b=St(h,p,o,t),c=i[d],f=[l[0]+b[0]*c,l[1]+b[1]*c,l[2]+b[2]*c];a.set(f,d*3),s.set(Dr(f,e),d*3),d++}return{positions:a,normals:s,indices:Ke(o,t)}})}var ze={full:{zoom:.36,aim:.77},bust:{zoom:1,aim:.035},close:{zoom:2.05,aim:-.185}};function xn(o){let t=Math.min(1,Math.max(0,(ze.bust.zoom-o.zoom)/(ze.bust.zoom-ze.full.zoom-.08)));return t*t*(3-2*t)}function Mt(o,t,e,n=1,r=1){let a=Math.max(1,Math.min(t*.9,o*1.2)),s=1-Math.min(1,Math.max(0,n)),i=a*e.zoom*(1-.08*s)*(r>0?r:1),l=o/2,d=t/2-e.aim*i+s*.3*i;return{unit:i,x:l,y:d,headX:l,headY:d+-.2*i}}var Vr=.03,Gr=.03;function kn(o,t,e,n,r=1){if(!(t>0))return o;let a=Mt(e,n,o).unit,s=n/2/a,i=-(1+t)*.4*r-Vr,l=Math.max(Math.min(o.aim,i+s),Gr-s);return l===o.aim?o:{zoom:o.zoom,aim:Math.min(o.aim,l)}}function Sn(o,t,e){let n=.55*o.unit;return{x:(t-o.headX)/n,y:-(e-o.headY)/n}}function Mn(o,t,e,n=1){let r=.15*o.unit*n,a=.215*o.unit*n,s=(t-o.headX)/r,i=(e-o.headY)/a;return s*s+i*i<=1}var lo=1.94;function An(o,t,e){if(o!=="full"||Math.abs(e-lo)<.01)return t;let n=(lo+.4)/(e+.4);return{zoom:t.zoom*Math.min(1,n),aim:t.aim+(e-lo)/2}}var ce="none",Rn="auto",Ze=[{id:"cap",slot:"head",label:"Cap",line:"A plain cap."},{id:"beanie",slot:"head",label:"Beanie",line:"For cold mornings."},{id:"tophat",slot:"head",label:"Top hat",line:"For Showtime."},{id:"crown",slot:"head",label:"Crown",line:"For a very good day."},{id:"party",slot:"head",label:"Party hat",line:"For when something is done."},{id:"halo",slot:"head",label:"Halo",line:"A ring of light."},{id:"headphones",slot:"head",label:"Headphones",line:"For Lens Music.",many:!0},{id:"bow",slot:"head",label:"Bow",line:"A bow, a little to one side."},{id:"antenna",slot:"head",label:"Antenna",line:"For listening."},{id:"flower",slot:"head",label:"Flower",line:"One flower, by the ear."},{id:"glasses",slot:"face",label:"Glasses",line:"Round frames.",many:!0},{id:"shades",slot:"face",label:"Shades",line:"For light themes.",many:!0},{id:"monocle",slot:"face",label:"Monocle",line:"One lens. Fitting."},{id:"scarf",slot:"neck",label:"Scarf",line:"Once round, one end hanging.",code:1},{id:"bowtie",slot:"neck",label:"Bow tie",line:"For dressing up.",code:2},{id:"tie",slot:"neck",label:"Tie",line:"For work.",code:3},{id:"pendant",slot:"neck",label:"Pendant",line:"A small lens with the cloud in it.",code:4},{id:"cape",slot:"back",label:"Cape",line:"It hangs to the shins.",code:1},{id:"backpack",slot:"back",label:"Backpack",line:"For Lens on the move.",code:2},{id:"wings",slot:"back",label:"Wings",line:"Small ones. They open and close.",code:3,many:!0},{id:"magnifier",slot:"hand",label:"Magnifier",line:"A lens of its own, for searching.",code:1,hold:{arm:.14,fore:2.5,front:1,grip:1}},{id:"mug",slot:"hand",label:"Mug",line:"For long work.",code:2,hold:{arm:.34,fore:-1.9,front:1,grip:0}},{id:"balloon",slot:"hand",label:"Balloon",line:"It drifts a little.",code:3,hold:{arm:.3,fore:.34,front:0,grip:1}},{id:"wand",slot:"hand",label:"Wand",line:"For Lens Magic.",code:4,hold:{arm:.15,fore:2.3,front:1,grip:1}},{id:"lantern",slot:"hand",label:"Lantern",line:"A little light for dark themes.",code:5,hold:{arm:.34,fore:.5,front:0,grip:1}},{id:"book",slot:"hand",label:"Book",line:"For the Guide.",code:6,hold:{arm:.22,fore:-.86,front:1,grip:0}}],Bn={head:{label:"On the head",none:"Nothing"},face:{label:"On the face",none:"Nothing"},neck:{label:"At the neck",none:"Nothing"},back:{label:"On the back",none:"Nothing"},hand:{label:"In the hand",none:"Nothing"}};var Je=new Map(Ze.map(o=>[o.id,o]));function En(o){return Ze.filter(t=>t.slot===o)}function Ln(o,t){return t===ce?!0:t===Rn?o==="hand":Je.get(t)?.slot===o}function At(){return{head:"look",face:"look",neck:"look",back:"look",hand:"look"}}var qr={ink:[.1,.11,.14],snow:[.93,.94,.96],red:[.86,.2,.22],orange:[.95,.5,.16],gold:[.93,.74,.22],green:[.22,.68,.42],blue:[.2,.46,.92],violet:[.52,.36,.9],pink:[.94,.42,.68]};function ho(o,t,e){let n=o.wearColour[t];return n==="look"?e:qr[n]}function Rt(){return{head:ce,face:ce,neck:ce,back:ce,hand:ce}}function _n(o,t){let e=o.wear.hand;if(e===Rn)return t==="thinking"?Je.get("magnifier"):t==="acting"?Je.get("wand"):null;let n=Je.get(e);return n&&n.slot==="hand"?n:null}function co(o,t){let e=Je.get(o.wear[t]);return e&&e.slot===t?e.code??0:0}var N={main:0,metal:1,dark:2,glow:3,darkGlass:4,clearGlass:5},Qe=(o,t)=>[o[0]+t[0],o[1]+t[1],o[2]+t[2]],Tn=(o,t)=>[o[0]-t[0],o[1]-t[1],o[2]-t[2]],xe=(o,t)=>[o[0]*t,o[1]*t,o[2]*t],uo=(o,t)=>o[0]*t[0]+o[1]*t[1]+o[2]*t[2],Et=(o,t)=>[o[1]*t[2]-o[2]*t[1],o[2]*t[0]-o[0]*t[2],o[0]*t[1]-o[1]*t[0]],Bt=o=>{let t=Math.hypot(o[0],o[1],o[2])||1;return[o[0]/t,o[1]/t,o[2]/t]},On=(o,t)=>Math.hypot(o[0],o[1],o[2])>1e-9?Bt(o):t;function Ur(o,t,e){let n=Et(t,e),r=Math.hypot(n[0],n[1],n[2]);if(r<1e-6)return o;let a=uo(t,e),s=xe(n,1/r);return Qe(Qe(xe(o,a),xe(Et(s,o),r)),xe(s,uo(s,o)*(1-a)))}function Fn(o,t){let[e,n,r]=o,a=Math.cos(t[0]),s=Math.sin(t[0]);[n,r]=[n*a-r*s,n*s+r*a];let i=Math.cos(t[1]),l=Math.sin(t[1]);[e,r]=[e*i+r*l,-e*l+r*i];let d=Math.cos(t[2]),h=Math.sin(t[2]);return[e,n]=[e*d-n*h,e*h+n*d],[e,n,r]}function Cn(o,t,e=5){let n=[],r=[],a=s=>o[Math.min(o.length-1,Math.max(0,s))];for(let s=0;s<o.length-1;s++){let i=a(s-1),l=a(s),d=a(s+1),h=a(s+2);for(let p=0;p<e;p++){let b=p/e,c=b*b,f=c*b,u=(w,g,y,v)=>.5*(2*g+(y-w)*b+(2*w-5*g+4*y-v)*c+(3*g-w-3*y+v)*f);n.push([u(i[0],l[0],d[0],h[0]),u(i[1],l[1],d[1],h[1]),u(i[2],l[2],d[2],h[2])]);let m=b*b*(3-2*b);r.push(t[s]+(t[s+1]-t[s])*m)}}return n.push(o[o.length-1]),r.push(t[t.length-1]),{path:n,radii:r}}var Ve=class{constructor(){x(this,"positions",[]);x(this,"normals",[]);x(this,"extra",[]);x(this,"indices",[]);x(this,"stack",[])}place(t,e,n){return this.stack.push({at:t,rot:e}),n(),this.stack.pop(),this}ball(t,e,n,r={}){let a=r.rings??14,s=r.segments??20,i=r.from??0,l=r.to??1,d=this.count;for(let h=0;h<=a;h++){let p=Math.PI*(i+(l-i)*h/a),b=Math.sin(p),c=Math.cos(p);for(let f=0;f<=s;f++){let u=Math.PI*2*f/s,m=[b*Math.cos(u),c,b*Math.sin(u)];this.vertex([t[0]+m[0]*e[0],t[1]+m[1]*e[1],t[2]+m[2]*e[2]],Bt([m[0]/e[0],m[1]/e[1],m[2]/e[2]]),n)}}return this.grid(d,a,s),this}tube(t,e,n,r={}){let a=r.segments??10,s=t.length;if(s<2)return this;let i=r.closed===!0,l=f=>typeof e=="number"?e:e[Math.min(f,e.length-1)],d=(f,u)=>{let m=t[i?(f-1+s)%s:Math.max(0,f-1)],w=t[i?(f+1)%s:Math.min(s-1,f+1)];return On(Tn(w,m),u)},h=d(0,[0,1,0]),p=Bt(Et(h,Math.abs(h[1])<.9?[0,1,0]:[1,0,0])),b=this.count,c=i?s:s-1;for(let f=0;f<=c;f++){let u=t[f%s],m=d(f%s,h);p=Ur(p,h,m),h=m,p=On(Tn(p,xe(h,uo(p,h))),p);let w=Et(h,p);for(let g=0;g<=a;g++){let y=Math.PI*2*g/a,v=Qe(xe(p,Math.cos(y)),xe(w,Math.sin(y)));this.vertex(Qe(u,xe(v,l(f%s))),v,n)}}if(this.grid(b,c,a),!i)for(let f of[0,s-1]){let u=xe(d(f,h),f===0?-1:1),m=this.count;this.vertex(t[f],u,n);let w=b+(f===0?0:c)*(a+1);for(let g=0;g<a;g++)this.indices.push(m,w+g,w+g+1)}return this}ring(t,e,n,r,a={}){let s=a.steps??28,i=[];for(let l=0;l<s;l++){let d=Math.PI*2*l/s;i.push([t[0]+Math.cos(d)*e[0],t[1],t[2]+Math.sin(d)*e[1]])}return this.tube(i,n,r,{segments:a.segments??8,closed:!0})}turned(t,e,n={}){let r=n.segments??28,a=n.squash??1,s=this.count,i=t.length;for(let l=0;l<i;l++){let d=t[Math.max(0,l-1)],h=t[Math.min(i-1,l+1)],p=Math.hypot(h[0]-d[0],h[1]-d[1])||1,b=(h[1]-d[1])/p,c=-(h[0]-d[0])/p;for(let f=0;f<=r;f++){let u=Math.PI*2*f/r,m=Math.cos(u),w=Math.sin(u);this.vertex([t[l][0]*m,t[l][1],t[l][0]*w*a],Bt([b*m,c,b*w/a]),e)}}return this.grid(s,i-1,r),this}zigzag(t,e,n,r,a,s){let i=this.count,l=a*2;for(let d=0;d<=l;d++){let h=Math.PI*2*d/l+Math.PI/2,p=[Math.cos(h),0,Math.sin(h)];this.vertex([p[0]*t,e,p[2]*t],p,s),this.vertex([p[0]*t,d%2===0?r:n,p[2]*t],p,s)}for(let d=0;d<l;d++){let h=i+d*2;this.indices.push(h,h+2,h+1,h+1,h+2,h+3)}return this}get count(){return this.positions.length/3}build(){if(this.count>65535)throw new Error("A mesh has too many vertices for 16-bit indices.");return{positions:new Float32Array(this.positions),normals:new Float32Array(this.normals),extra:new Float32Array(this.extra),indices:new Uint16Array(this.indices)}}vertex(t,e,n){for(let r=this.stack.length-1;r>=0;r--){let a=this.stack[r];t=Qe(Fn(t,a.rot),a.at),e=Fn(e,a.rot)}this.positions.push(t[0],t[1],t[2]),this.normals.push(e[0],e[1],e[2]),this.extra.push(n)}grid(t,e,n){let r=n+1;for(let a=0;a<e;a++)for(let s=0;s<n;s++){let i=t+a*r+s,l=i+r;this.indices.push(i,l,i+1,i+1,l,l+1)}}};var ae=(o,t,e)=>{let n=Math.min(1,Math.max(0,(e-o)/(t-o)));return n*n*(3-2*n)},Lt=(o,t,e)=>{let n=Math.max(e-Math.abs(o-t),0)/e;return Math.min(o,t)-n*n*e*.25},_t=(o,t,e)=>(Math.hypot((o[0]-t[0])/e[0],(o[1]-t[1])/e[1],(o[2]-t[2])/e[2])-1)*Math.min(e[0],e[1],e[2]),go=.032;function Wn(o,t,e,n=Me(o,t)){let r=K.origin,a=[r[0]+o[0]*n,r[1]+o[1]*n,r[2]+o[2]*n],s=ae(-go,go,e.grows(a));return{reach:s>0?n+(bn(o,e.volume,n,.012)-n)*s:n,cover:s}}function $r(o,t,e=De,n=Ie){let r=n+1,a=(e+1)*r,s=new Float32Array(a*3),i=new Float32Array(a*3),l=new Float32Array(a),d=K.origin,h=[],p=io(o,e,n),b=0;for(let u=0;u<=e;u++)for(let m=0;m<=n;m++){let w=St(u,m,e,n);h.push(w);let{reach:g,cover:y}=Wn(w,o,t,p[b]);s.set([d[0]+w[0]*g,d[1]+w[1]*g,d[2]+w[2]*g],b*3),l[b]=y,b++}let c=(u,m)=>{let w=(Math.min(e,Math.max(0,u))*r+(m%n+n)%n)*3;return[s[w],s[w+1],s[w+2]]};b=0;for(let u=0;u<=e;u++)for(let m=0;m<=n;m++){let w=h[b],g=w;if(u>0&&u<e){let y=c(u,m+1),v=c(u,m-1),M=c(u+1,m),T=c(u-1,m),P=[y[0]-v[0],y[1]-v[1],y[2]-v[2]],F=[M[0]-T[0],M[1]-T[1],M[2]-T[2]],O=[P[1]*F[2]-P[2]*F[1],P[2]*F[0]-P[0]*F[2],P[0]*F[1]-P[1]*F[0]],U=Math.hypot(O[0],O[1],O[2]);if(U>1e-9){let $=O[0]*w[0]+O[1]*w[1]+O[2]*w[2]<0?-1:1;g=[O[0]/U*$,O[1]/U*$,O[2]/U*$]}}i.set(g,b*3),b++}let f=Ke(e,n,(u,m,w,g)=>l[u]+l[m]+l[w]+l[g]>0);return{positions:s,normals:i,extra:l,indices:f}}function mo(o){let t=new Ve;return o(t),t.build()}function yo(o,t,e=!1){let n=(s,i)=>Ne(s,t)-i,r=(s,i,l)=>s[1]-(l+(i-l)*ae(-.1,.3,s[2])),a=(s,i,l)=>{let d=i-l*1.5,h=s[1]>d?(Math.hypot(s[0]/l,(s[1]-d)/(i-d))-1)*l:Math.abs(s[0])-l;return Math.max(h,.02-s[2])};switch(o){case"none":return null;case"crop":return{volume:s=>n(s,.036),grows:s=>r(s,.275-.6*s[0]*s[0],-.3)};case"bob":return{volume:s=>Lt(n(s,.042),_t(s,[0,-.08,-.07],[.385,.42,.39]),.07),grows:s=>Math.min(s[1]+.38,a(s,.2,.25))};case"pony":return{volume:s=>n(s,.036),grows:s=>r(s,.29-.9*s[0]*s[0],-.2)};case"bun":return{volume:s=>n(s,.036),grows:s=>r(s,.29-.9*s[0]*s[0],-.24)};case"long":return{volume:s=>Lt(n(s,.04),_t(s,[0,-.18,-.09],[.368,.5,.37]),.07),grows:s=>Math.min(s[1]+.34,a(s,.27,.24))};case"waves":{let s=D.part,i=l=>{let d=D.face,h=.31,p=l[0]>s?d-s:d+s,b=l[1]>0?(Math.hypot((l[0]-s)/p,l[1]/h)-1)*Math.min(p,h):Math.abs(l[0])-d;return Math.max(b,.02-l[2])};return{volume:l=>{let d=Lt(n(l,.044),_t(l,[0,-.25,D.axis],[.43,.62,.44]),.07),h=e?d:Lt(d,_t(l,[-.15,.35,.04],[.26,.225,.34]),.09),p=.02*Math.exp(-(((l[0]-s)/.035)**2))*ae(.22,.4,l[1])*ae(-.28,.02,l[2]);return Math.max(h+p,D.ends-.14-l[1])},grows:l=>Math.min(l[1]-D.ends,i(l))}}}}var ke=Math.PI*2,D={part:.09,face:.25,ends:-.24,axis:-.05,rise:.06,locks:16,wave:.44,swing:.045,length:-.98,foot:-1.12,seam:105*Math.PI/180,front:10*Math.PI/180},fo=[-.34,-.12];function bo(o,t,e){let n=Math.sin(o),r=Math.cos(o),a=s=>[n*s,t,D.axis+r*s];for(let s=.9;s>.04;s-=.02)if(e(a(s))<0){let i=s,l=s+.02;for(let d=0;d<18;d++){let h=(i+l)/2;e(a(h))<0?i=h:l=h}return(i+l)/2}return .3}function Yr(o,t){let e=.2*Math.sin(ke*t/.5+1),n=-.5*Math.sin(o)*ae(-.78,-1.06,t)**2,r=o/ke*D.locks+e+n,a=Math.floor(r);return{id:a,across:2*(r-a)-1}}function jr(o){return D.length+.055*Math.sin(o*2.4+.7)}var Xr=o=>(o%2+2)%2===0?1:-1;function Hn(o,t,e){let n=Math.sin(o),r=Math.cos(o),{id:a,across:s}=Yr(o,t),i=Math.abs(s),l=ae(-.2,-.6,t),d=.003-.016*ae(D.rise-.03,D.rise+.02,t),h=(.13*ae(-.25,-.85,t)-.05*ae(-.9,-1.1,t))*(.5+.5*n*n),p=D.swing*l*(1+.3*ae(-.7,-1,t))*Math.sin(ke*t/D.wave+1.1*o),b=-.022*l*i**4,c=jr(a)+.09*Math.max(r,0)**2,f=.045*Xr(a)*ae(c+.2,c,t)*(1-i*i),u=e+d+h+p+b+f,m=[n*u,t,D.axis+r*u];m[2]-=.2*ae(-.3,-.95,t)*Math.max(r,0);let w=t-(c+.055*i**2.6);w=Math.min(w,D.rise-t);let g=y=>Math.min(1,Math.max(0,.5+y/(2*go)));return{p:m,cover:g(r>0?Math.min(w,Math.abs(m[0])-Nn(t,n)):w),whole:g(w)}}function Nn(o,t){return D.face+.096*ae(-.2,D.rise,o)-.06*Math.exp(-(((o+.62)/.22)**2))+.03*ae(-.75,-1,o)+.012*ae(-.2,-.6,o)*Math.sin(ke*o/D.wave+(t<0?2:.5))}function po(o,t,e,n,r){let a=D.rise+.07,s=(n+1)*(e+1),i=new Float32Array(s*3),l=new Float32Array(s*3),d=new Float32Array(s),h=g=>o+(t-o)*g/e,p=g=>a+(D.foot-a)*g/n,b=D.ends-.08,c=Array.from({length:e+1},(g,y)=>bo(h(y),b,r)),f=new Float32Array(s*3),u=0;for(let g=0;g<=n;g++){let y=p(g);for(let v=0;v<=e;v++){let M=h(v),T=y>b?bo(M,y,r):c[v],{p:P,cover:F}=Hn(M,y,T);i.set(P,u*3),d[u]=F,y>fo[0]&&f.set(so([Math.sin(M)*T,y,D.axis+Math.cos(M)*T],r),u*3),u++}}let m=(g,y)=>{let v=(Math.min(n,Math.max(0,g))*(e+1)+Math.min(e,Math.max(0,y)))*3;return[i[v],i[v+1],i[v+2]]};u=0;for(let g=0;g<=n;g++){let y=ae(fo[0],fo[1],p(g));for(let v=0;v<=e;v++){let M=m(g,v+1),T=m(g,v-1),P=m(g+1,v),F=m(g-1,v),O=[M[0]-T[0],M[1]-T[1],M[2]-T[2]],U=[P[0]-F[0],P[1]-F[1],P[2]-F[2]],$=[O[1]*U[2]-O[2]*U[1],O[2]*U[0]-O[0]*U[2],O[0]*U[1]-O[1]*U[0]],oe=Math.hypot($[0],$[1],$[2]),re=[Math.sin(h(v)),0,Math.cos(h(v))],_=re;if(oe>1e-9){let Y=$[0]*re[0]+$[2]*re[2]<0?-1:1;_=[$[0]/oe*Y,$[1]/oe*Y,$[2]/oe*Y]}if(y>0){let Y=[_[0]+(f[u*3]-_[0])*y,_[1]+(f[u*3+1]-_[1])*y,_[2]+(f[u*3+2]-_[2])*y],ne=Math.hypot(Y[0],Y[1],Y[2]);ne>1e-9&&(_=[Y[0]/ne,Y[1]/ne,Y[2]/ne])}l.set(_,u*3),u++}}let w=Ke(n,e,(g,y,v,M)=>d[g]+d[y]+d[v]+d[M]>0);return{positions:i,normals:l,extra:d,indices:w}}function Pn(o,t,e){let r=D.rise+.07,a=(t+1)*5,s=new Float32Array(a*3),i=new Float32Array(a*3),l=new Float32Array(a),d=[-o*.96,0,.28],h=D.ends-.08,p=0;for(let c=0;c<=t;c++){let f=r+(D.foot-r)*c/t,u=v=>Hn(o>0?v:ke-v,f,bo(o>0?v:ke-v,Math.max(f,h),e)),m=Nn(f,o),w=D.front,g=Math.PI/2;for(let v=0;v<16;v++){let M=(w+g)/2;Math.abs(u(M).p[0])<m?w=M:g=M}let y=u((w+g)/2);for(let v=0;v<=4;v++){let M=v/4;s.set([y.p[0],f,y.p[2]+(.02-y.p[2])*M],p*3),i.set(d,p*3),l[p]=y.whole,p++}}let b=Ke(t,4,(c,f,u,m)=>l[c]+l[f]+l[u]+l[m]>0);if(o>0)for(let c=0;c<b.length;c+=3)[b[c+1],b[c+2]]=[b[c+2],b[c+1]];return{positions:s,normals:i,extra:l,indices:b}}function Kr(o){return{front:[po(D.front,D.seam,36,58,o),po(ke-D.seam,ke-D.front,36,58,o),Pn(1,58,o),Pn(-1,58,o)],back:[po(D.seam,ke-D.seam,56,58,o)]}}var Ot=["bun","waves"],Jr=["waves"],Zr=new WeakMap,Qr=new WeakMap,ea=new WeakMap,ta=new WeakMap;function Tt(o,t,e,n){let r=o.get(t);r||o.set(t,r=new Map);let a=r.get(e);return a===void 0&&r.set(e,a=n()),a}function wo(o,t,e=!1){let n=e&&Ot.includes(o);return Tt(Zr,t,`${o}:${n?"tucked":"out"}`,()=>oa(o,t,n))}function oa(o,t,e){let n=yo(o,t,e);if(!n)return{front:[],back:[]};let r=Tt(Qr,t,e&&Jr.includes(o)?`${o}:pressed`:o,()=>$r(t,n));switch(o){case"pony":{let a=mo(s=>{s.ball([.08,.36,-.37],[.095,.08,.08],1);let i=Cn([[.06,.35,-.38],[.26,.43,-.42],[.45,.3,-.4],[.53,.04,-.36],[.52,-.24,-.32],[.46,-.44,-.3]],[.075,.11,.12,.105,.075,.02]);s.tube(i.path,i.radii,1,{segments:16})});return{front:[r],back:[a]}}case"bun":{if(e)return{front:[r],back:[]};let a=mo(s=>s.ball([0,.5,-.24],[.165,.15,.165],1,{rings:16,segments:24}));return{front:[r,a],back:[]}}case"long":{let a=mo(s=>s.ball([0,-.62,-.2],[.345,.56,.17],1,{rings:18,segments:26}));return{front:[r],back:[a]}}case"waves":{let a=Tt(ea,t,o,()=>Kr(yo(o,t).volume));return{front:[r,...a.front],back:a.back}}default:return{front:[r],back:[]}}}function vo(o,t,e=!1){let n=e&&Ot.includes(o);return Tt(ta,t,`${o}:${n?"tucked":"out"}`,()=>{let r=yo(o,t,n),a=[0,1,0],s=Me(a,t),i=d=>r?Wn(d,t,r).reach:Me(d,t),l=K.origin[1]+i(a);for(let d of wo(o,t,n).front.slice(1))for(let h=1;h<d.positions.length;h+=3)l=Math.max(l,d.positions[h]);return{reach:i,crown:i(a)-s,top:l}})}function Ft(){let o=new Float32Array(16);return o[0]=o[5]=o[10]=o[15]=1,o}function na(o,t){let e=new Float32Array(16);for(let n=0;n<4;n++)for(let r=0;r<4;r++)e[n*4+r]=o[r]*t[n*4]+o[4+r]*t[n*4+1]+o[8+r]*t[n*4+2]+o[12+r]*t[n*4+3];return e}function xo(...o){return o.reduce((t,e)=>na(t,e))}function et(o,t,e){let n=Ft();return n[12]=o,n[13]=t,n[14]=e,n}function Dn(o){let t=Ft(),e=Math.cos(o),n=Math.sin(o);return t[5]=e,t[6]=n,t[9]=-n,t[10]=e,t}function In(o){let t=Ft(),e=Math.cos(o),n=Math.sin(o);return t[0]=e,t[2]=-n,t[8]=n,t[10]=e,t}function zn(o){let t=Ft(),e=Math.cos(o),n=Math.sin(o);return t[0]=e,t[1]=n,t[4]=-n,t[5]=e,t}function Vn(o,t){let e=o[0]*t[0]+o[4]*t[1]+o[8]*t[2]+o[12],n=o[1]*t[0]+o[5]*t[1]+o[9]*t[2]+o[13],r=o[2]*t[0]+o[6]*t[1]+o[10]*t[2]+o[14],a=o[3]*t[0]+o[7]*t[1]+o[11]*t[2]+o[15];return[e/a,n/a,r/a,a]}var A=o=>o.toFixed(4),J=o=>`vec2(${A(o[0])}, ${A(o[1])})`,Gn=`
precision highp float;

uniform vec2 uRes;        // canvas size, px
uniform vec3 uBlock;      // block origin x, y (px from the top left), one block unit in px
uniform vec3 uTint[4];    // the body's own colour: crown, face, throat, and from the hips down
uniform vec3 uOrb[6];     // the Lens cloud's blobs: middle x, y (lens radii, +y down), reach
uniform vec3 uOrbCol[6];
uniform vec4 uNebMap;     // the lens the cloud is seen through: middle x, y and radii, block units
uniform vec3 uNebula;     // how much of the cloud shows, how bright it is, how much of its colour dark glass keeps far from it
uniform vec4 uRim;        // colour, strength
uniform vec4 uFeel;       // light theme (0 or 1), edge softness, stars, shading
uniform vec4 uMat;        // what it is made of: chrome, hologram, line, gloss (each 0\u20261)
uniform float uPresence;  // 0 arriving and out of focus \u2026 1 in place
uniform float uCloud;     // seconds of billow
uniform float uCut;       // 1: draw nothing, only clear what is behind (see-through looks). 2: only the shadow a hand in front throws

// Upper left, towards the viewer (+y up). Already unit length.
const vec3 LIGHT_FROM = vec3(-0.5014, 0.6217, 0.6017);
// Halfway between the light and the viewer: where a highlight sits.
const vec3 SHINE_FROM = vec3(-0.2802, 0.3474, 0.8949);
const vec3 LENS_BLACK = vec3(0.0196, 0.0196, 0.0275);

vec2 blockAt(vec2 frag) {
  return (vec2(frag.x, uRes.y - frag.y) - uBlock.xy) / uBlock.z;
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 screen(vec3 a, vec3 b) {
  return 1.0 - (1.0 - a) * (1.0 - clamp(b, 0.0, 1.0));
}

// The strongest channel, without the crease a plain max() leaves where two channels cross.
float peak(vec3 c) {
  vec3 c2 = c * c;
  return sqrt(sqrt(dot(c2, c2)));
}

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
  float lambert = dot(n, LIGHT_FROM);
  col *= mix(1.0, 0.6 + 0.52 * clamp(lambert, -0.4, 1.0), uFeel.w);
  col += vec3(pow(max(dot(n, SHINE_FROM), 0.0), 26.0) * uMat.w * (light ? 0.3 : 0.5));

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
    // Only the outline, a couple of pixels wide at any size, over the faintest fill.
    float w = max(0.0095, 1.7 / uBlock.z);
    float stroke = 1.0 - smoothstep(w, w + max(0.004, 1.3 / uBlock.z), inside);
    col = mix(col, uRim.rgb, stroke * uMat.z);
    through = mix(through, max(stroke, 0.085), uMat.z);
  }

  // Out of focus while it arrives.
  float soft = uFeel.y + (1.0 - uPresence) * 0.55;
  float alpha = smoothstep(0.0, soft, facing) * smoothstep(0.0, 0.75, uPresence);
  return vec4(col, alpha);
}
`,Ct=`#version 300 es
// One triangle that covers the canvas.
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`,ko=`#version 300 es
${Gn}
uniform vec4 uBody;       // where the neck leaves the head (x, y), the middle of the shoulders (x), how far the upper body has dropped
uniform vec4 uFrame;      // the slope to the shoulders: middle y, radii; how much of the whole figure shows (0 bust \u2026 1 full)
uniform vec4 uTorso[3];   // chest, waist, hips: middle x, y, half width, half height
uniform vec2 uJ[16];      // the joints (render/body.ts)
uniform vec4 uArm;        // an arm's radius at the shoulder, the elbow and the wrist; a hand's length
uniform vec4 uLeg;        // a leg's radius at the hip, the knee, the calf and the ankle
uniform vec3 uEnds;       // half the neck's width, a foot's length, how far the left hand is closed round what it holds (0\u20261)
uniform vec4 uHands;      // left hand in front (0\u20261), right hand in front; which edge each thumb is on (\u22121\u20261), left then right
uniform vec4 uFloor;      // the pool under the feet: colour, strength
uniform vec4 uGround;     // its middle x, y and half width; how high the feet are (0\u20261)
uniform vec3 uWearCol[4]; // what it wears: the main colour, the metal, the dark parts, the parts that glow
uniform vec3 uWearMain[3]; // the main colour of the thing at the neck, on the back and in the hand
uniform ivec4 uWear;      // what is worn at the neck, on the back and in the hand (render/wear.ts); the layer (each layer is its own program now: bodyFragment)
// Always 1 (renderer.ts). Loops count to it, so the compiler can't see how many times they run and
// keeps them as loops. Unrolled, every sample of the figure was a whole copy of it, and Windows'
// shader compiler took a minute and a half over this shader, with the window frozen meanwhile.
uniform int uOne;
// How much of this figure shows (0\u20261): 1, except while the flat figure and the round body hand
// over to each other a little way off the front (renderer.ts ROUND_FROM \u2026 ROUND_TO).
uniform float uOpacity;
out vec4 outColour;

float sdRound(vec2 p, vec2 size, float r) {
  vec2 d = abs(p) - size + r;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}

// The smaller of two distances, with the crease between them rounded off over k.
float melt(float a, float b, float k) {
  // Cubic, so the bend is smooth to the second order: a mirror finish shows no line where it starts.
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * h * k * (1.0 / 6.0);
}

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

vec2 turn(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * p.x + s * p.y, c * p.y - s * p.x);
}

// A five-pointed star, r to its points. +y is down here, as everywhere in this pass.
float star(vec2 p, float r) {
  const vec2 k1 = vec2(0.809016994, -0.587785252);
  const vec2 k2 = vec2(-0.809016994, -0.587785252);
  p.y = -p.y;
  p.x = abs(p.x);
  p -= 2.0 * max(dot(k1, p), 0.0) * k1;
  p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x);
  p.y -= r;
  vec2 ba = 0.46 * vec2(0.587785252, 0.809016994) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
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
  float d = ell(p, ${J(B.palm)} * lean, ${J(B.palm.slice(2))});
  // Only the left hand holds things. Closed round one, its fingers fold in and its thumb lies over them.
  float g = i == 0 ? uEnds.z : 0.0;
  vec2 f0 = ${J(B.fingers[0])} * lean;
  vec2 f1 = mix(${J(B.fingers[1])}, ${J(B.fist.fingers[0])}, g) * lean;
  vec2 f2 = mix(${J(B.fingers[2])}, ${J(B.fist.fingers[1])}, g) * lean;
  float r1 = mix(${A(B.fingers[1][2])}, ${A(B.fist.fingers[0][2])}, g), r2 = mix(${A(B.fingers[2][2])}, ${A(B.fist.fingers[1][2])}, g);
  float fingers = min(seg(p, f0, f1, ${A(B.fingers[0][2])}, r1), seg(p, f1, f2, r1, r2));
  d = melt(d, fingers, 0.09);
  // The thumb joins with less of a web, so the gap between it and the fingers stays a gap.
  vec2 tip = mix(${J(B.thumb[1])}, ${J(B.fist.thumb)}, g) * lean;
  d = melt(d, seg(p, ${J(B.thumb[0])} * lean, tip, ${A(B.thumb[0][2])}, mix(${A(B.thumb[1][2])}, ${A(B.fist.thumb[2])}, g)), mix(0.03, 0.08, g));
  return d * uArm.w;
}
// The forearm and hand of one arm: it keeps its width below the elbow, then thins to the wrist.
// With hand true, only the hand.
float lowerAt(vec2 q, int i, bool hand) {
  float h = handAt(q, i);
  if (hand) return h;
  int k = i * 3;
  float t;
  float d = along(q, uJ[k + 1], uJ[k + 2], t) - mix(uArm.y * 0.85, uArm.z, smoothstep(0.15, 1.0, t));
  return melt(d, h, 0.012);
}
float foreAt(vec2 q, int i) {
  return lowerAt(q, i, false);
}
float upperAt(vec2 q, int i) {
  int k = i * 3;
  // A little narrower at the elbow by what the melt with the forearm adds there (figureArmsAt).
  return seg(q, uJ[k], uJ[k + 1], uArm.x, uArm.y * 0.85);
}
float legAt(vec2 q, int i) {
  int k = 6 + i * 3;
  float t;
  // The thigh thins towards the knee, slowly at first.
  // The knee is one smooth turn, as on the round body: thigh and shin melt over a wide reach, each a
  // little narrower at the knee by what the melt adds there, so there is no knot and no ring.
  // Both come into the knee level, with no slope, so it never shows as a ring.
  float kr = uLeg.y * 0.9;
  float d = along(q, uJ[k], uJ[k + 1], t) - mix(uLeg.x, kr, smoothstep(0.0, 1.0, t));
  // The shin swells a little at the calf, then thins to the ankle.
  float shin = along(q, uJ[k + 1], uJ[k + 2], t);
  float calf = (uLeg.z - kr) * smoothstep(0.1, 0.42, t) * (1.0 - smoothstep(0.42, 0.88, t));
  d = melt(d, shin - mix(kr, uLeg.w, smoothstep(0.35, 1.0, t)) - calf, uLeg.y * 0.9);
  // The foot, in foot lengths from the ankle: x out to the side, y down (render/body.ts FOOT). The
  // heel carries on from the shin; the front of the foot turns out, lies flat, and melts into both.
  float len = uEnds.y;
  vec2 p = (q - uJ[k + 2]) * vec2(i == 0 ? -1.0 : 1.0, 1.0) / len;
  d = min(d, seg(p, vec2(0.0), ${J(z.heel)}, uLeg.w / len, ${A(z.heel[2])}) * len);
  float front = seg(p, vec2(${A(z.ball[0])}, ${A(z.sole-z.ball[1])}), vec2(${A(z.toes[0])}, ${A(z.sole-z.toes[1])}), ${A(z.ball[1])}, ${A(z.toes[1])}) * len;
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

// The trunk from the front as one outline: at every height as wide as the chest, the waist and the
// hips are where each is, easing from one to the next, with rounded ends (the round body's trunk(),
// seen face on). Built from a slab, an oval and a bar it read as a box with a belt; this tapers to
// the waist and out to the hips in one contour.
float trunkFlat(vec2 q) {
  vec4 c = uTorso[0], w = uTorso[1], h = uTorso[2];
  float top = c.y - c.w, bottom = h.y + h.w;
  float y = clamp(q.y, top, bottom);
  float a = smoothstep(c.y, w.y, y), b = smoothstep(w.y, h.y, y);
  vec2 row = mix(mix(c.xz, w.xz, a), h.xz, b);
  float side = abs(q.x - row.x) - row.y;
  float ends = max(top - q.y, q.y - bottom);
  // A smooth maximum, so the ends are rounded, not cut.
  float k = 0.12;
  float m = max(k - abs(side - ends), 0.0) / k;
  return max(side, ends) + m * m * k * 0.25;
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
  float d = melt(neck, (length(t) - 1.0) * uFrame.z, 0.09);
  // The chest is a rounded slab, the waist an oval, and the hips a bar with round ends. Its flat
  // underside is the top of the notch the legs part at.
  d = melt(d, trunkFlat(q), 0.09);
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
  // The elbow is one smooth turn, not two tubes meeting (the round body's melt, seen from the front).
  for (int i = 0; i < 2 * uOne; i++) f[i] = melt(f[i], u[i], uArm.y * 0.8);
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

// Close in, the figure melts away below the shoulders, sooner at the sides, so what is left is a
// bust and not a pair of arms cut short. From further back it does not: the whole of it shows.
float goneAt(vec2 q) {
  float x = q.x - uBody.z;
  return smoothstep(0.22, 0.45, q.y - uBody.w + 0.9 * x * x) * (1.0 - uFrame.w);
}

float cover(float d) {
  return clamp(0.5 - d * uBlock.z, 0.0, 1.0);
}

// One thing laid over what is there so far. Colours are straight; "acc" is premultiplied.
vec4 over(vec4 acc, vec3 col, float a) {
  return vec4(col * a, a) + acc * (1.0 - a);
}

// A flat thing given a little form: a touch darker close to its edge.
vec3 form(vec3 col, float d) {
  return col * (0.84 + 0.16 * smoothstep(0.0, -0.022, d));
}

// A soft part of the figure laid over what is there: it clears what is behind it first, so a
// see-through look never shows one part of itself through another.
// "d" is its outline and "lit" how far in the light takes a place to be (the same, for most parts).
// "rounded" is 1 for most of it and falls to 0 along the middle of a thin part (see main).
vec4 soft(vec4 acc, vec2 q, float d, float lit, vec2 slope, float fade, float rounded) {
  vec2 out2 = normalize(slope + vec2(0.000001));
  // A soft slab: it turns away from the viewer only close to its outline. A mirror needs more of a
  // curve to show anything, so chrome turns sooner.
  float turn = clamp(-lit / mix(0.042, 0.1, uMat.x), 0.0, 1.0);
  // A mirror shows every crease, so chrome eases into its flat middle; the others keep the crisper turn.
  float facing = mix(sqrt(turn), sin(1.5708 * turn), uMat.x);
  float lean = sqrt(max(1.0 - facing * facing, 0.0)) * rounded;
  // Gentler than a true bevel, so soft light never draws a hard ledge along the shoulders.
  float tilt = mix(0.55, 0.8, uMat.x);
  vec3 n = normalize(vec3(out2.x * lean * tilt, -out2.y * lean * tilt, facing + 0.3));
  float through;
  vec4 c = paint(q, facing, n, 0.0, max(-lit, 0.0), through);
  float shape = c.a * cover(d) * fade;
  if (uCut > 0.5) return vec4(0.0, 0.0, 0.0, max(acc.a, shape));
  return acc * (1.0 - shape) + vec4(c.rgb, 1.0) * (shape * through);
}

// \u2500\u2500 What is worn on the body \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500

vec4 backWear(vec2 q, vec4 acc, float fade) {
  int id = uWear.y;
  vec2 s = vec2(q.x - uBody.z, q.y - uBody.w);
  if (id == 1) {
    // A cape: from the shoulders to the shins. It hangs inside the arms, then opens out below the
    // hands, its hem in slow folds. Its top lies along the shoulders.
    float t = clamp((s.y - 0.08) / 1.48, 0.0, 1.0);
    float x = s.x + (uBody.z - uTorso[2].x) * 1.4 * t * t;
    float hem = 1.56 + 0.018 * sin(x * 21.0 + uCloud * 0.7);
    float d = max(abs(x) - (uFrame.y - 0.012 + 0.03 * t + 0.21 * t * t), s.y - hem);
    // Over the shoulders it shows as a thin collar either side of the neck, and is gone by the arms.
    vec2 e = (s - vec2(0.0, uFrame.x)) / (uFrame.yz + vec2(-0.03, 0.016));
    if (s.y < uFrame.x) d = max(d, (length(e) - 1.0) * uFrame.z);
    vec3 col = uWearMain[1] * (0.66 + 0.1 * sin(x * 27.0 + 0.6) + 0.08 * t);
    acc = over(acc, col, cover(d) * fade);
  } else if (id == 2) {
    // A backpack: seen from the front it shows over the shoulders and at the sides.
    float d = sdRound(s - vec2(0.0, 0.4), vec2(uTorso[0].z + 0.045, 0.37), 0.14);
    acc = over(acc, form(uWearMain[1] * 0.8, d), cover(d) * fade);
  } else if (id == 3) {
    // Small wings behind the shoulders, three feathers a side, that open and close a little.
    float beat = 0.07 * sin(uCloud * 1.3);
    vec2 p = vec2(abs(s.x), s.y);
    float d = 1.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float a = 0.62 - fi * 0.4 + beat * (1.0 + fi * 0.3);
      float len = 0.24 - fi * 0.03;
      vec2 r = turn(p - vec2(0.15, 0.34), -a) - vec2(len, 0.0);
      d = min(d, ell(r, vec2(0.0), vec2(len, 0.066 - fi * 0.007)));
    }
    acc = over(acc, form(uWearCol[3], d), cover(d) * fade);
  }
  return acc;
}

vec4 neckWear(vec2 q, vec4 acc, float fade) {
  int id = uWear.x;
  vec2 s = vec2(q.x - uBody.z, q.y - uBody.w);
  float nw = uEnds.x;
  if (uWear.y == 2) {
    // The backpack's straps come over the shoulders and go under the arms.
    vec2 p = vec2(abs(s.x), s.y);
    float d = seg(p, vec2(nw + 0.058, 0.098), vec2(uTorso[0].z - 0.03, 0.47), 0.02, 0.02);
    acc = over(acc, form(uWearCol[2], d), cover(d) * fade);
  }
  if (id == 1) {
    // A scarf: once round the neck, one end hanging.
    float wrap = sdRound(s - vec2(0.0, 0.078), vec2(nw + 0.056, 0.05), 0.048);
    float tail = sdRound(s - vec2(-0.066, 0.25), vec2(0.042, 0.14), 0.012);
    float d = min(wrap, tail);
    vec3 col = uWearMain[0];
    // Two stripes near the end of the hanging part.
    float stripes = smoothstep(0.308, 0.312, s.y) - smoothstep(0.328, 0.332, s.y) + smoothstep(0.344, 0.348, s.y) - smoothstep(0.364, 0.368, s.y);
    col = mix(col, uWearCol[3], 0.7 * stripes * step(0.0, wrap));
    // The wrap sits over the hanging end.
    col *= 0.9 + 0.1 * smoothstep(0.0, 0.02, wrap);
    acc = over(acc, form(col, d), cover(d) * fade);
  } else if (id == 2) {
    // A bow tie, where the neck meets the chest.
    vec2 p = s - vec2(0.0, 0.118);
    float wings = max(abs(p.y) - (0.012 + 0.4 * abs(p.x)), abs(p.x) - 0.082) - 0.006;
    acc = over(acc, form(uWearMain[0], wings), cover(wings) * fade);
    float knot = sdRound(p, vec2(0.018, 0.022), 0.008);
    acc = over(acc, uWearCol[2], cover(knot) * fade);
  } else if (id == 3) {
    // A tie: a small knot and a long blade that ends in a point above the waist.
    vec2 p = s - vec2(0.0, 0.11);
    float knot = max(abs(p.x) - (0.032 - 0.25 * p.y), abs(p.y) - 0.026) - 0.004;
    float y = p.y - 0.02;
    float wide = y < 0.38 ? mix(0.022, 0.054, clamp(y / 0.38, 0.0, 1.0)) : 0.054 * (1.0 - (y - 0.38) / 0.065);
    float blade = max(abs(p.x) - wide, max(-y, y - 0.445));
    acc = over(acc, form(uWearMain[0], blade), cover(blade) * fade);
    acc = over(acc, uWearMain[0] * 0.78, cover(knot) * fade);
  } else if (id == 4) {
    // A pendant on a fine chain: a small lens with the cloud in it.
    vec2 c = vec2(0.0, 0.31);
    vec2 p = vec2(abs(s.x), s.y);
    float chain = seg(p, vec2(nw + 0.012, 0.075), c + vec2(0.0, -0.03), 0.0045, 0.0045);
    acc = over(acc, uWearCol[1], cover(chain) * fade);
    float r = length(s - c);
    vec4 blend;
    vec3 cloud = screen(LENS_BLACK, cloudAt((s - c) / 0.05, blend) * 1.25);
    acc = over(acc, cloud, cover(r - 0.036) * fade);
    acc = over(acc, uWearCol[1], cover(abs(r - 0.036) - 0.0075) * fade);
  }
  return acc;
}

// What the left hand holds. "h" is the middle of that hand.
vec4 handWear(vec2 q, vec4 acc, float fade) {
  int id = uWear.z;
  vec2 h = uJ[12];
  vec2 p = q - h;
  if (id == 1) {
    // A magnifier: a lens of its own, with the cloud in the glass.
    vec2 c = vec2(-0.018, -0.268);
    float handle = seg(p, vec2(0.008, 0.085), vec2(-0.012, -0.17), 0.016, 0.013);
    acc = over(acc, form(uWearCol[2], handle), cover(handle) * fade);
    float r = length(p - c);
    vec4 blend;
    vec3 cloud = cloudAt((p - c) / 0.11, blend);
    vec3 glass = mix(uWearCol[3], cloud, 0.55) ;
    acc = over(acc, glass, cover(r - 0.086) * fade * 0.4);
    float glint = seg(p - c, vec2(-0.048, -0.03), vec2(-0.022, -0.055), 0.007, 0.007);
    acc = over(acc, vec3(1.0), cover(glint) * fade * 0.55);
    acc = over(acc, form(uWearCol[1], abs(r - 0.086) - 0.013), cover(abs(r - 0.086) - 0.013) * fade);
  } else if (id == 2) {
    // A mug, with a little steam.
    vec2 c = vec2(0.0, -0.088);
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      vec2 w = p - c - vec2(-0.02 + fi * 0.04, -0.075);
      float rise = clamp(-w.y / 0.11, 0.0, 1.0);
      float wisp = abs(w.x - 0.012 * sin(w.y * 55.0 + uCloud * 1.6 + fi * 2.0)) - 0.006;
      float a = cover(max(wisp, max(w.y, -w.y - 0.11))) * (1.0 - rise) * rise * 2.2;
      acc = over(acc, uWearCol[3], a * fade * 0.5);
    }
    float ear = abs(length(p - c - vec2(-0.066, 0.0)) - 0.03) - 0.011;
    acc = over(acc, form(uWearMain[2], ear), cover(max(ear, p.x - c.x + 0.05)) * fade);
    float cup = sdRound(p - c, vec2(0.058, 0.064), 0.02);
    acc = over(acc, form(uWearMain[2], cup), cover(cup) * fade);
    float lip = sdRound(p - c - vec2(0.0, -0.05), vec2(0.046, 0.007), 0.007);
    acc = over(acc, uWearCol[2], cover(lip) * fade * 0.55);
  } else if (id == 3) {
    // A balloon on a string. It leans one way, then the other.
    float drift = 0.022 * sin(uCloud * 0.8);
    vec2 top = vec2(-0.05 + drift, -0.93);
    float cord = seg(p, vec2(0.004, 0.075), top + vec2(0.0, 0.16), 0.0035, 0.0035);
    acc = over(acc, uWearCol[1], cover(cord) * fade * 0.9);
    vec2 b = p - top;
    float skin = ell(b, vec2(0.0), vec2(0.122, 0.148));
    float knot = max(abs(b.x) - (b.y - 0.138) * 0.9, b.y - 0.168);
    acc = over(acc, uWearMain[2] * 0.8, cover(max(knot, 0.14 - b.y)) * fade);
    acc = over(acc, form(uWearMain[2], skin), cover(skin) * fade * 0.94);
    float glint = ell(turn(b - vec2(-0.05, -0.066), 0.6), vec2(0.0), vec2(0.016, 0.036));
    acc = over(acc, vec3(1.0), cover(glint) * fade * 0.5);
  } else if (id == 4) {
    // A wand with a star on it, for Lens Magic.
    vec2 u = vec2(-0.3746, -0.9272);
    float stick = seg(p, -u * 0.095, u * 0.3, 0.009, 0.007);
    acc = over(acc, form(uWearCol[2], stick), cover(stick) * fade);
    vec2 t = p - u * 0.35;
    float pulse = 0.5 + 0.5 * sin(uCloud * 2.1);
    acc = over(acc, uWearCol[3], exp(-dot(t, t) / 0.006) * (0.3 + 0.2 * pulse) * fade);
    float tip = star(turn(t, 0.2), 0.056);
    acc = over(acc, uWearCol[3], cover(tip - 0.004) * fade);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec2 at = vec2(cos(fi * 2.4 + 0.7), sin(fi * 2.4 + 0.7)) * (0.1 + 0.02 * fi);
      float tw = max(0.0, sin(uCloud * (1.3 + fi * 0.5) + fi * 2.0));
      float spark = star(t - at, 0.02 * tw);
      acc = over(acc, uWearCol[3], cover(spark) * fade * tw);
    }
  } else if (id == 5) {
    // A lantern that hangs from the hand and throws a little light.
    vec2 c = vec2(0.0, 0.205);
    vec2 l = p - c;
    float light = exp(-dot(l, l) / 0.03) * (0.2 + 0.05 * sin(uCloud * 1.7)) * (1.0 - 0.6 * uFeel.x);
    acc = over(acc, uWearCol[3], light * fade);
    float loop_ = abs(length(p - vec2(0.0, 0.09)) - 0.044) - 0.006;
    acc = over(acc, uWearCol[1], cover(max(loop_, 0.03 - p.y)) * fade);
    float cage = sdRound(l, vec2(0.046, 0.062), 0.016);
    acc = over(acc, form(uWearCol[1], cage), cover(cage) * fade);
    float flame = sdRound(l, vec2(0.032, 0.046), 0.012);
    acc = over(acc, uWearCol[3], cover(flame) * fade);
    float bar = min(abs(l.x) - 0.004, sdRound(l - vec2(0.0, -0.066), vec2(0.03, 0.012), 0.006));
    acc = over(acc, uWearCol[1], cover(max(bar, cage)) * fade);
    float cap = sdRound(l - vec2(0.0, -0.07), vec2(0.03, 0.013), 0.006);
    acc = over(acc, uWearCol[2], cover(cap) * fade);
  } else if (id == 6) {
    // A book under the arm.
    vec2 c = vec2(0.012, -0.105);
    float cov = sdRound(p - c, vec2(0.078, 0.104), 0.012);
    acc = over(acc, form(uWearMain[2], cov), cover(cov) * fade);
    float pages = sdRound(p - c - vec2(0.064, 0.0), vec2(0.008, 0.094), 0.004);
    acc = over(acc, uWearCol[3], cover(pages) * fade * 0.85);
    float mark = abs(length(p - c - vec2(-0.008, -0.03)) - 0.022) - 0.005;
    acc = over(acc, uWearCol[1], cover(mark) * fade);
  }
  return acc;
}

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
        float pool = exp(-dot(g, g) * 1.5) * uFloor.a * uFrame.w * (1.0 - 0.45 * uGround.w) * here;
        acc = over(acc, uFloor.rgb, pool);
      }
      if (uWear.y != 0) acc = backWear(q, acc, fade * here);
    }
    if (d < 2.0 / uBlock.z) {
      vec4 slopes = figureSlopes(q, E, W);
      vec2 slope = slopes.xy;
      float rounded = 1.0;
      if (uMat.x > 0.0) {
        vec2 wide = slopes.zw;
        rounded = mix(1.0, clamp(length(wide) / (2.0 * W), 0.0, 1.0), uMat.x);
      }
      acc = soft(acc, q, d, at.y, slope, fade * tucked, rounded);
    }
    if (uCut < 0.5 && (uWear.x != 0 || uWear.y == 2)) acc = neckWear(q, acc, fade * here);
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
        float w = hand ? (uWear.z != 0 ? 1.0 : 0.0) : i == 0 ? uHands.x : uHands.y;
        if (w > 0.004) shade = max(shade, w * exp(-max(lowerAt(qs, i, hand), 0.0) / 0.03));
      }
      outColour = vec4(0.0, 0.0, 0.0, 0.34 * shade * fade * here * uOpacity);
      return;
    }
    // In front of the head: what the left hand holds, then any hand that has come forward.
    if (uCut < 0.5 && uWear.z != 0) acc = handWear(q, acc, fade * here);
    // Each arm in turn: the hand on its own while it holds something and the arm is not yet forward
    // (only the left hand holds things), then the forearm with its hand once it has come forward.
    // One loop and one soft(), so the arm and its light are compiled once for all of them.
    for (int j = 0; j < 4 * uOne; j++) {
      int i = j / 2;
      bool hand = j % 2 == 0;
      float w = i == 0 ? uHands.x : uHands.y;
      if (hand ? !(i == 0 && uWear.z != 0 && w < 0.996) : !(w > 0.004)) continue;
      float d = lowerAt(q, i, hand);
      if (d < 2.0 / uBlock.z) {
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
`;function So(o){return ko.replace(`#version 300 es
`,`#version 300 es
#define FRONT ${o?1:0}
`)}var ra=`
uniform float uJz[16];    // how far each joint is towards the viewer (render/body.ts jointDepths)
uniform vec4 uSpin;       // the cosine and sine of the turn, the x it turns about, 1 to draw only the hands that have come in front
uniform vec4 uDepth;      // half the depth of the chest, the waist, the hips and the slope to the shoulders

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
  float d = egg(h - vec3(${J(B.palm)}, 0.0) * l, vec3(${J(B.palm.slice(2))}, 0.229));
  vec3 f0 = vec3(${J(B.fingers[0])}, 0.0) * l;
  vec3 f1 = vec3(mix(${J(B.fingers[1])}, ${J(B.fist.fingers[0])}, g), 0.0) * l;
  vec3 f2 = vec3(mix(${J(B.fingers[2])}, ${J(B.fist.fingers[1])}, g), 0.0) * l;
  float r1 = mix(${A(B.fingers[1][2])}, ${A(B.fist.fingers[0][2])}, g), r2 = mix(${A(B.fingers[2][2])}, ${A(B.fist.fingers[1][2])}, g);
  d = melt(d, min(limb(h, f0, f1, ${A(B.fingers[0][2])}, r1), limb(h, f1, f2, r1, r2)), 0.09);
  vec3 tip = vec3(mix(${J(B.thumb[1])}, ${J(B.fist.thumb)}, g), 0.0) * l;
  d = melt(d, limb(h, vec3(${J(B.thumb[0])}, 0.0) * l, tip, ${A(B.thumb[0][2])}, mix(${A(B.thumb[1][2])}, ${A(B.fist.thumb[2])}, g)), mix(0.03, 0.08, g));
  // Squashed front to back, so a step this long can't pass through it.
  return d * uArm.w * 0.45;
}

// The whole figure as a solid: how far p is from its surface (.x), and from its nearest arm (.y).
// With uSpin.w set, only the forearms and hands that have come in front of the body.
vec2 roundAt(vec3 p, float lit) {
  bool hands = uSpin.w > 0.5;
  float d = 1e5;
  if (!hands) {
    // The neck, from under the jaw to the middle of the shoulders, then the slope out to them. Its
    // top is where the head's own neck is, as the viewer sees it (uBody.xy), turned into the body's
    // space, so the head sits on it however both have turned.
    float seen = uBody.x - uSpin.z;
    vec3 top = vec3(uSpin.z + uSpin.x * seen, uBody.y, uSpin.y * seen);
    float neck = limb(p, top, vec3(uBody.z, uBody.w + 0.12, 0.0), uEnds.x, uEnds.x + 0.02);
    d = melt(neck, egg(p - vec3(uBody.z, uBody.w + uFrame.x, 0.0), vec3(uFrame.y, uFrame.z, uDepth.w)), 0.07);
    d = melt(d, trunk(p), 0.12);
  }
  float arms = 1e5, legs = 1e5, fores = 1e5;
  // The two sides in a loop, so each limb is compiled once (see uOne).
  for (int i = 0; i < 2 * uOne; i++) {
    int k = i * 3;
    float side = i == 0 ? -1.0 : 1.0;
    float forward = i == 0 ? uHands.x : uHands.y;
    if (!hands || forward > 0.004) {
      vec3 sh = jointAt(k), el = jointAt(k + 1), wr = jointAt(k + 2);
      float a = melt(taper(p, el, wr, hands ? uArm.y : uArm.y * 0.85, uArm.z), roundHand(p, i), 0.04);
      if (!hands) {
        // The upper arm leaves the shoulder in one round cap: melted in more at the shoulder, and
        // less on the way to the elbow, so there is no crease round the cap and no web in the pit.
        float upper = taper(p, sh, el, uArm.x, uArm.y * 0.85);
        // For the light (lit = 1) the two are one mass further down: an arm against the chest is
        // not shaded as a ring round the shoulder seen from the side, as on the flat figure.
        float cap = 1.0 - smoothstep(0.05, mix(0.18, 0.3, lit), length(p - sh));
        d = melt(d, upper, mix(0.045, mix(0.09, 0.15, lit), cap));
        fores = min(fores, a);
        // The elbow is one smooth turn, not two tubes meeting.
        a = melt(a, upper, uArm.y * 0.9);
      }
      arms = min(arms, a);
    }
    if (!hands) {
      int m = 6 + i * 3;
      vec3 hip = jointAt(m), knee = jointAt(m + 1), ankle = jointAt(m + 2);
      // The thigh, then the shin with its calf, eased into each other at the knee.
      // The knee is one smooth turn: the two melt over a wide reach, and each is a little narrower
      // at the knee by what the melt adds there, so there is no ring and no bulge.
      float kr = uLeg.y * 0.9;
      float leg = melt(taper(p, hip, knee, uLeg.x, kr), swell(p, knee, ankle, kr, uLeg.z, uLeg.w, 0.4), uLeg.y * 0.9);
      // The foot points forward and turns out, as the flat figure's does to the side.
      float len = uEnds.y;
      vec3 out_ = normalize(vec3(side * 0.7, 0.0, 0.72)) * len;
      vec3 down = vec3(0.0, len, 0.0);
      float heel = limb(p, ankle, ankle + out_ * ${A(z.heel[0])} + down * ${A(z.heel[1])}, uLeg.w, ${A(z.heel[2])} * len);
      vec3 ball = ankle + out_ * ${A(z.ball[0])} + down * ${A(z.sole-z.ball[1])};
      vec3 toes = ankle + out_ * ${A(z.toes[0])} + down * ${A(z.sole-z.toes[1])};
      leg = melt(leg, melt(heel, limb(p, ball, toes, ${A(z.ball[1])} * len, ${A(z.toes[1])} * len), 0.06 * len), uLeg.w * 0.8);
      legs = min(legs, leg);
    }
  }
  if (hands) return vec2(arms, arms);
  // Forearms melt into the body a little more than on the flat figure: seen from the side, an arm
  // lies along the chest, and a hard crease there read as a seam.
  d = melt(d, fores, 0.055);
  d = melt(d, legs, 0.07);
  return vec2(d, arms);
}

// One sheet of what is worn: what is drawn where the ray meets it, and how far along the ray that
// is (t, far away when it does not). What is on the back and at the neck is on a sheet curved round
// the body, half an upright oval tube behind it or in front of it, so seen from the side it is still
// there, round the body's edge. What the hand holds is on a card at the hand (below).
vec4 sheetAt(vec3 ro, vec3 rd, float z, int which, float fade, out float t) {
  t = 1e5;
  float s = -1.0;
  if (which < 2) {
    // The tube, about the upright through the shoulders. On the back it is as wide as a cape's hem
    // and stands off the body by what is worn there: a cape flares out on its way down, a backpack
    // and wings stand out behind, so seen from the side each is a panel, not a line. At the neck it
    // is about as wide as the neck: a scarf, a tie or a pendant then wraps round it, and from the
    // side it still shows as a band (on a tube as wide as the hem it was a sliver at the front). With a
    // backpack its straps are on the neck's sheet, so that one is a little wider.
    float drop = clamp((ro.y - uTorso[0].y) / max(uTorso[2].y + 0.55 - uTorso[0].y, 0.1), 0.0, 1.0);
    float out_ = uWear.y == 1 ? 0.01 + 0.19 * drop * drop
      : uWear.y == 2 ? 0.12 : uWear.y == 3 ? 0.15 : 0.0;
    // A backpack is narrower than the tube a cape needs: on the wide one, seen side on, it was a line.
    vec2 r = which == 0 ? vec2(uWear.y == 2 ? 0.2 : 0.6, abs(z) + out_) : vec2(uWear.y == 2 ? 0.2 : 0.15, abs(z) + 0.03);
    vec2 o = vec2(ro.x - uBody.z, ro.z) / r, d = vec2(rd.x, rd.z) / r;
    float a = dot(d, d), b = 2.0 * dot(o, d), c = dot(o, o) - 1.0;
    float k = b * b - 4.0 * a * c;
    if (k < 0.0 || a < 0.000001) return vec4(0.0);
    k = sqrt(k);
    float s0 = (-b - k) / (2.0 * a), s1 = (-b + k) / (2.0 * a);
    // The half on the sheet's side of the body: behind it for the back, in front for the neck.
    float side = which == 0 ? -1.0 : 1.0;
    if (s0 > 0.0 && (ro.z + rd.z * s0) * side > 0.0) s = s0;
    else if (s1 > 0.0 && (ro.z + rd.z * s1) * side > 0.0) s = s1;
  } else {
    // What the hand holds is on a card that always faces the viewer, where the turned body puts the
    // hand: narrower side on and mirrored from behind, so it never goes edge on and away.
    vec2 h = uJ[12];
    vec3 hv = toView(vec3(h.x - uSpin.z, h.y, z));
    vec3 rv = toView(vec3(ro.x - uSpin.z, ro.y, ro.z));
    float squeeze = (uSpin.x < 0.0 ? -1.0 : 1.0) * max(abs(uSpin.x), 0.55);
    if (rv.z < hv.z) return vec4(0.0);
    t = rv.z - hv.z;
    return handWear(vec2(h.x + (rv.x - hv.x) / squeeze, ro.y), vec4(0.0), fade);
  }
  if (s < 0.0) return vec4(0.0);
  t = s;
  vec2 q = (ro + rd * s).xy;
  if (which == 0) return backWear(q, vec4(0.0), fade);
  if (which == 1) return neckWear(q, vec4(0.0), fade);
  return handWear(q, vec4(0.0), fade);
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
  float t = 0.0, near = 1e5, nearT = 0.0;
  bool hit = false, out_ = false;
  for (int k = 0; k < 72 * uOne; k++) {
    float d = roundAt(ro + rd * t, 0.0).x;
    if (d < near) {
      near = d;
      nearT = t;
    }
    if (d < 0.2 * px) {
      hit = true;
      break;
    }
    t += max(d, 0.4 * px);
    if (t > 2.0 * FROM) {
      out_ = true;
      break;
    }
  }
  // A ray that grazes an arm's edge in front of the chest creeps along it in small steps and can run
  // out of them before it reaches the chest. Left as a miss, it showed as a dark line down the side
  // of the body when turned; it is the body's own surface, so it counts as a hit.
  if (!hit && !out_ && near < 3.0 * px) hit = true;

  vec4 body = vec4(0.0);
  float bodyT = 1e5;
  if (hit || near < 1.5 * px) {
    float at = hit ? t : nearT;
    vec3 p = ro + rd * at;
    // The surface's slope, from four samples round it, then the point itself and just behind it,
    // all in one loop: each place the figure is written out is a whole copy of it for the shader
    // compiler, so it is written out twice in all (here and the march), not five times.
    vec3 g = vec3(0.0);
    vec2 two = vec2(0.0);
    float behind = 1e5;
    for (int k = 0; k < 7 * uOne; k++) {
      vec3 e = vec3(k == 0 || k == 3 ? 1.0 : -1.0, k == 0 || k == 2 ? -1.0 : 1.0, k == 0 || k == 1 ? -1.0 : 1.0);
      // Behind is looked for twice, near and further: an arm's edge with a gap behind it and the
      // chest past the gap is an edge inside the figure too, not its outline.
      vec3 at_ = k < 4 ? p + e * 0.006 : k == 4 ? p : p + rd * (k == 5 ? 0.09 : 0.24);
      vec2 f = roundAt(at_, k < 4 ? 1.0 : 0.0);
      if (k < 4) g += e * f.x;
      else if (k == 4) two = f;
      else behind = min(behind, f.x);
    }
    vec3 v = toView(normalize(g + vec3(0.0, 0.0, 0.000001)));
    // paint() takes +y up, as the viewer sees it.
    vec3 nv = vec3(v.x, -v.y, v.z);
    // A soft slab, like the flat figure: it turns away from the viewer close to its outline.
    float facing = clamp(nv.z * 1.3, 0.0, 1.0);
    // Where there is more of the body just behind (an arm against the chest seen from the side),
    // this is an edge inside the figure, not its outline: it stays solid, and only a little darker,
    // instead of fading to show the stage through as a ring.
    float inside = hit ? 1.0 - smoothstep(-0.01, 0.01, behind) : 0.0;
    facing = max(facing, 0.92 * inside);
    // The top of the neck is behind the jaw: it fades there, unless an arm is the nearest part.
    float tucked = max(smoothstep(uBody.y + 0.02, uBody.y + 0.1, p.y), 1.0 - smoothstep(0.0, 0.03, two.y - two.x));
    if (hands) tucked = 1.0;
    float through;
    vec4 c = paint(q, facing, nv, 0.0, 0.05 * facing * facing, through);
    float shape = mix(c.a, smoothstep(0.0, 0.75, uPresence), inside) * (hit ? 1.0 : cover(near)) * fade * tucked;
    if (uCut > 0.5) {
      outColour = vec4(0.0, 0.0, 0.0, shape * uOpacity);
      return;
    }
    body = vec4(c.rgb * shape * through, shape);
    bodyT = at;
  } else if (uCut > 0.5) {
    outColour = vec4(0.0);
    return;
  }

  // What is worn, on its sheets, and the body, laid down from the furthest to the nearest.
  vec4 layer[4];
  float far_[4];
  layer[0] = body;
  far_[0] = bodyT;
  float worn = fade * here;
  layer[1] = !hands && uWear.y != 0 ? sheetAt(ro, rd, -uDepth.x - 0.035, 0, worn, far_[1]) : vec4(0.0);
  // Seen from behind, what is at the neck is behind the chest; close in, where the figure melts
  // away below the shoulders, it would show through, so it goes.
  layer[2] = !hands && (uWear.x != 0 || uWear.y == 2) ? sheetAt(ro, rd, uDepth.x + 0.01, 1, worn * smoothstep(-0.15, 0.2, uSpin.x), far_[2]) : vec4(0.0);
  layer[3] = uWear.z != 0 ? sheetAt(ro, rd, uJz[12] + 0.03, 2, worn, far_[3]) : vec4(0.0);
  if (layer[1].a <= 0.0) far_[1] = 1e5;
  if (layer[2].a <= 0.0) far_[2] = 1e5;
  if (layer[3].a <= 0.0) far_[3] = 1e5;
  vec4 acc = vec4(0.0);
  if (!hands && uFloor.a > 0.0 && uFrame.w > 0.01) {
    vec2 gq = (q - uGround.xy) / vec2(uGround.z * (1.0 - 0.3 * uGround.w), 0.055 * (1.0 - 0.3 * uGround.w));
    float pool = exp(-dot(gq, gq) * 1.5) * uFloor.a * uFrame.w * (1.0 - 0.45 * uGround.w) * here;
    acc = over(acc, uFloor.rgb, pool);
  }
  // Four layers: each time round, the furthest left.
  for (int k = 0; k < 4 * uOne; k++) {
    int f = 0;
    float most = -1.0;
    for (int j = 0; j < 4; j++) {
      if (far_[j] < 1e4 + 1.0 && far_[j] > most) {
        most = far_[j];
        f = j;
      }
    }
    if (most < 0.0) break;
    vec4 l = f == 0 ? layer[0] : f == 1 ? layer[1] : f == 2 ? layer[2] : layer[3];
    acc = l + acc * (1.0 - l.a);
    if (f == 0) far_[0] = -2.0;
    else if (f == 1) far_[1] = -2.0;
    else if (f == 2) far_[2] = -2.0;
    else far_[3] = -2.0;
  }
  outColour = acc * uOpacity;
}
`;function qn(){return ko.slice(0,ko.indexOf("void main() {"))+ra}var Un=`#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aCover;   // hair only: 1 where there is hair, 0 where the skin shows
uniform mat4 uSee;    // head space to the canvas
uniform mat4 uTurn;   // head space to the viewer's space
out vec3 vHead;
out vec3 vNormal;
out vec3 vSeen;
out float vCover;
void main() {
  vHead = aPlace;
  vCover = aCover;
  vec4 seen = uTurn * vec4(aPlace, 1.0);
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * aNormal;
  gl_Position = uSee * vec4(aPlace, 1.0);
}
`,$n=`#version 300 es
${Gn}
uniform vec4 uEyeShape;   // half the gap between the eyes, their height on the face, half width, half height
uniform vec4 uEye;        // where they look (x, y), their size, how much of the cloud shows in them
uniform vec4 uLids;       // left shut, right shut, smile, squint ("left" is the left of the screen)
uniform vec4 uEyeCol;     // colour, brightness
uniform vec4 uHalo;       // colour, strength
uniform vec4 uHair;       // hair: colour, how much of it covers the body's own
uniform vec4 uPart;       // 1 for hair (0 for the head), lashes (0 or 1), the head's radius in block units, a mouth (0 or 1)
uniform float uHaloReach; // head units
uniform vec4 uFace;       // how much of the face shows, how open the mouth is, unused, the light inside the head (src/buddy/states.ts)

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
  for (int i = 0; i < ${pe.count}; i++) {
    float fi = float(i);
    // Where it stands: a third of the way in from the middle, over the middle of the outer half, and near the corner.
    float x = w * (${A(pe.from)} + ${A(pe.step)} * fi);
    float ex = max(abs(x) - (w - r), 0.0);
    float top = min(h - r + sqrt(max(r * r - ex * ex, 0.0)), lid);
    float arch = sqrt(max(radius * radius - x * x, 0.0)) - radius * 0.6 + h0 * 0.2;
    float y = mix(top, arch, smile);
    // Which way it leans, from straight up: the first a little inwards, the last well out.
    float lean = ${A(pe.lean)} + ${A(pe.fan)} * fi;
    float len = ${A(pe.length)} - ${A(pe.shorter)} * abs(fi - ${A((pe.count-1)/2)});
    d = min(d, sdLine(o, vec2(x, y - 0.006), vec2(x + sin(lean) * len, y + cos(lean) * len)));
  }
  return d - ${A(pe.thick)};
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
    float soften = fwidth(vCover) + 0.0001;
    float there = smoothstep(0.5 - soften, 0.5 + soften, vCover);
    if (there < 0.004) discard;
    col = mix(col, uHair.rgb * (0.84 + 0.34 * clamp(dot(n, LIGHT_FROM), -0.2, 1.0)), uHair.a);
    a *= there;
    if (uCut > 0.5) {
      outColour = vec4(0.0, 0.0, 0.0, a);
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
  if (uPart.y > 0.5) {
    dl = min(dl, lashAt(pl, -1.0, uLids.x));
    dr = min(dr, lashAt(pr, 1.0, uLids.y));
  }
  float d = min(dl, dr);
  vec2 pe = dl < dr ? pl : pr;
  // The mouth rides with the eyes, a little less far. Off, it is far enough away to change nothing.
  float dm = uPart.w > 0.5 ? mouthAt(vHead.xy - vec2(0.0, uEyeShape.y - 0.135) - gaze * 0.8, uLids.z, uFace.y) : 1e4;
  float front = smoothstep(0.0, 0.14, vHead.z) * uFace.x;
  float blur = (1.0 - uPresence) * 0.03;
  float aa = fwidth(d) * 0.75 + 0.00002 + blur;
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
  col = mix(col, eye, core * uEyeCol.a);
  // The mouth, in the same light as the eyes.
  float am = fwidth(dm) * 0.75 + 0.00002 + blur;
  float mouth = (1.0 - smoothstep(-am, am, dm)) * front;
  col = mix(col, uEyeCol.rgb, mouth * uEyeCol.a);
  core = max(core, mouth);
  // A see-through head keeps its eyes, and the light around them.
  through = max(through, max(core * uEyeCol.a, min(halo * 0.8, 0.8)));

  outColour = vec4(col, 1.0) * (a * through);
}
`,Yn=`#version 300 es
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in float aSlot;   // which of its colours this part wears
uniform mat4 uSee;
uniform mat4 uTurn;
out vec3 vNormal;
out vec3 vSeen;
out float vSlot;
void main() {
  vSlot = aSlot;
  vec4 seen = uTurn * vec4(aPlace, 1.0);
  vSeen = seen.xyz;
  vNormal = mat3(uTurn) * aNormal;
  gl_Position = uSee * vec4(aPlace, 1.0);
}
`,jn=`#version 300 es
precision highp float;
uniform vec3 uWearCol[4];  // main, metal, dark, glow
uniform vec4 uRim;         // the look's rim colour, and how strongly the dark parts catch it
uniform float uPresence;
uniform float uCloud;
in vec3 vNormal;
in vec3 vSeen;
in float vSlot;
out vec4 outColour;

const vec3 LIGHT_FROM = vec3(-0.5014, 0.6217, 0.6017);
const vec3 SHINE_FROM = vec3(-0.2802, 0.3474, 0.8949);

void main() {
  vec3 n = normalize(vNormal);
  // Thin things (a brim, a crown) are seen from both sides: light whichever side is being looked at.
  if (dot(n, vSeen) > 0.0) n = -n;
  int slot = int(vSlot + 0.5);
  float facing = clamp(dot(n, normalize(-vSeen)), 0.0, 1.0);
  float lambert = clamp(dot(n, LIGHT_FROM), -0.3, 1.0);
  float shine = pow(max(dot(n, SHINE_FROM), 0.0), 30.0);
  float edge = pow(1.0 - facing, 2.5);
  vec3 col;
  float a = 1.0;
  if (slot == 1) {
    // Metal: brighter towards its edge, with a highlight.
    col = uWearCol[1] * (0.6 + 0.4 * lambert) + vec3(0.3 * edge + 0.55 * shine);
  } else if (slot == 3) {
    // The parts that glow are not lit by anything.
    col = uWearCol[3] * (0.92 + 0.08 * sin(uCloud * 2.0));
  } else if (slot == 4) {
    // Dark glass: the eyes still show through it, dimly.
    col = uWearCol[2] * 0.5 + vec3(0.4 * shine) + uRim.rgb * (0.35 * edge * uRim.a);
    a = 0.8;
  } else if (slot == 5) {
    // Clear glass: only a sheen.
    col = vec3(1.0);
    a = 0.07 + 0.5 * shine + 0.12 * edge;
  } else if (slot == 2) {
    // The dark parts catch the rim light, so a black hat still has an outline on a black desktop.
    col = uWearCol[2] * (0.7 + 0.4 * lambert) + uRim.rgb * (0.55 * edge * uRim.a) + vec3(0.12 * shine);
  } else {
    // Cloth: soft light from the upper left, a little of its own colour at the edge where it turns
    // away, and the faintest sheen, so a hat reads as a round thing and not a flat patch.
    col = uWearCol[0] * (0.6 + 0.42 * lambert) + uWearCol[0] * (0.3 * edge) + vec3(0.07 * shine + 0.05 * edge);
  }
  a *= smoothstep(0.0, 0.75, uPresence);
  outColour = vec4(col * a, a);
}
`;var Pt=o=>{let t=Math.hypot(o[0],o[1],o[2])||1;return[o[0]/t,o[1]/t,o[2]/t]},Mo=["cap","beanie","tophat","crown","party","halo","headphones","bow","antenna","flower"],aa=["glasses","shades","monocle"],Wt=["cap","beanie","tophat"],Ae=.25,sa=.13;function Ao(o,t,e="none"){let n=Mo.includes(o);if(!n&&!aa.includes(o))return null;let r=n?e:"none",a=Xn.get(t);a||Xn.set(t,a=new Map);let s=`${o}:${r}`,i=a.get(s);return i||a.set(s,i=ia(o,t,r)),i}var Xn=new WeakMap;function ia(o,t,e){let n=new Ve,r=K.origin,a=vo(e,t,Wt.includes(o)),s=(c,f=0)=>{let u=Pt(c),m=a.reach(u)+f;return[r[0]+u[0]*m,r[1]+u[1]*m,r[2]+u[2]*m]},i=(c,f=0)=>{let u=Pt(c),m=Me(u,t)+f;return[r[0]+u[0]*m,r[1]+u[1]*m,r[2]+u[2]*m]},l=a.crown,d=(c,f)=>{let u=0,m=.7;for(let w=0;w<30;w++){let g=(u+m)/2;Ne([c,f,g],t)<0?u=g:m=g}return u},h=t.skull,p=(c,f,u)=>{let m=c+l;n.ball(h.centre,[h.radii[0]+m,h.radii[1]+m,h.radii[2]+m],u,{rings:16,segments:36,to:f})},b=(c,f)=>{let u=Math.PI*f,m=c+l;return{y:h.centre[1]+Math.cos(u)*(h.radii[1]+m),rx:Math.sin(u)*(h.radii[0]+m),rz:Math.sin(u)*(h.radii[2]+m)}};switch(o){case"cap":{p(.026,.46,N.main);let c=b(.026,.46);n.place([0,c.y+.006,h.centre[2]+c.rz*.74],[.2,0,0],()=>n.ball([0,0,.13],[c.rx*.74,.016,.2],N.main,{rings:8,segments:24})),n.ball([0,h.centre[1]+h.radii[1]+l+.03,h.centre[2]],[.035,.02,.035],N.metal,{rings:6,segments:12});break}case"beanie":{p(.034,.44,N.main);let c=b(.034,.44);n.place([0,c.y+.02,h.centre[2]],[0,0,0],()=>n.ring([0,0,0],[c.rx+.004,c.rz+.004],.05,N.dark,{steps:40,segments:10})),n.ball([0,h.centre[1]+h.radii[1]+l+.09,h.centre[2]],[.085,.08,.085],N.glow);break}case"tophat":n.place([.02,.36+l,h.centre[2]],[-.06,0,-.1],()=>{n.turned([[.4,0],[.41,.012],[.27,.03],[.265,.03],[.262,.42],[.24,.435],[0,.435]],N.dark,{segments:36}),n.turned([[.268,.04],[.268,.115]],N.glow,{segments:36}),n.turned([[0,-.002],[.4,-.002]],N.dark,{segments:36})});break;case"crown":{let c=y=>{let v=Pt([y-r[0],.43-r[1],h.centre[2]-r[2]]);return a.reach(v)-Me(v,t)},f=c(-Ae),u=c(Ae),m=Math.abs(f-u)<.01,w=m?l:(f+u)/2,g=m?0:-Math.atan2(f-u,Ae*2);n.place([0,.43+w,h.centre[2]],[-.1,0,g],()=>{n.zigzag(Ae,0,.11,.25,7,N.metal),n.ring([0,.012,0],[Ae+.002,Ae+.002],.018,N.metal,{steps:36,segments:8});for(let y=0;y<7;y++){let v=Math.PI*2*y/7+Math.PI/2;n.ball([Math.cos(v)*Ae,.256,Math.sin(v)*Ae],[.026,.026,.026],N.glow,{rings:6,segments:10})}});break}case"party":n.place([.06,.39+l,h.centre[2]],[-.05,0,-.2],()=>{n.turned([[.19,0],[0,.44]],N.main,{segments:28}),n.turned([[.196,0],[.196,.03]],N.glow,{segments:28}),n.ball([0,.46,0],[.048,.048,.048],N.glow,{rings:8,segments:12})});break;case"halo":n.place([0,Math.max(.69,a.top+sa),h.centre[2]],[.3,0,.06],()=>n.ring([0,0,0],[.24,.24],.021,N.glow,{steps:40,segments:10}));break;case"headphones":{let c=[];for(let f=0;f<=24;f++){let u=-1.42+2.84*f/24;c.push(s([Math.sin(u),Math.cos(u),-.04],.03))}n.tube(c,.024,N.dark,{segments:10});for(let f of[-1,1]){let u=s([f,-.1,-.04],.03);n.place(u,[0,0,0],()=>{n.ball([0,0,0],[.062,.13,.11],N.main,{rings:12,segments:20}),n.ball([f*.045,0,0],[.03,.075,.064],N.glow,{rings:8,segments:16})})}break}case"bow":{let c=s([.5,.82,.22],.045);n.place(c,[-.2,.25,-.52],()=>{for(let f of[-1,1])n.place([f*.105,0,0],[0,0,f*.18],()=>n.ball([0,0,0],[.11,.078,.042],N.main,{rings:10,segments:18}));n.ball([0,0,.012],[.04,.046,.042],N.dark,{rings:8,segments:12})});break}case"antenna":{let c=s([.08,1,-.06],-.01),f=[c[0]+.07,c[1]+.25,c[2]];n.tube([c,[c[0]+.012,c[1]+.1,c[2]],[c[0]+.04,c[1]+.19,c[2]],f],.011,N.metal,{segments:8}),n.ball(f,[.05,.05,.05],N.glow,{rings:10,segments:14});break}case"flower":{let c=Pt([-.66,.5,.56]),f=s(c,.05);n.place(f,[-Math.asin(c[1])*.8,Math.atan2(c[0],c[2]),0],()=>{for(let u=0;u<5;u++){let m=Math.PI*2*u/5+.3;n.place([Math.cos(m)*.07,Math.sin(m)*.07,0],[0,0,m],()=>n.ball([0,0,0],[.07,.046,.02],N.main,{rings:8,segments:14}))}n.ball([0,0,.016],[.04,.04,.028],N.glow,{rings:8,segments:12})});break}case"glasses":case"shades":case"monocle":{let c=K.eyeY-.004,f=o==="monocle"?[1]:[-1,1],u=o==="shades"?.112:.104,m=o==="shades"?.086:.104,w=d(K.eyeX,c)+.045,g=o==="monocle"?N.metal:N.dark,y=v=>{let M=[];for(let T=0;T<28;T++){let P=Math.PI*2*T/28;M.push([v*(K.eyeX+.006)+Math.cos(P)*u,c+Math.sin(P)*m,w-.03*Math.abs(Math.cos(P)*.5+v*.5)])}return M};for(let v of f)n.tube(y(v),o==="shades"?.013:.0115,g,{segments:8,closed:!0});if(o!=="monocle"){let v=K.eyeX+.006-u;n.tube([[-v,c+.03,w],[0,c+.05,w+.012],[v,c+.03,w]],.011,g,{segments:8});for(let M of[-1,1]){let T=i([M,.02,.02],.012);n.tube([[M*(K.eyeX+.006+u),c+.02,w-.03],[M*(Math.abs(T[0])+.004),c+.03,(w+T[2])/2],T],.0095,g,{segments:8})}}else{let v=K.eyeX+.006+u;n.tube([[v,c-.03,w-.03],[v+.05,c-.2,w-.08],[v+.02,c-.34,w-.12],i([.62,-.72,.3],.004)],.006,N.metal,{segments:6})}for(let v of f)n.place([v*(K.eyeX+.006),c,w-.012],[Math.PI/2,0,0],()=>n.turned([[0,0],[u,0]],o==="shades"?N.darkGlass:N.clearGlass,{segments:28,squash:m/u}));break}}return n.build()}var Kn=new WeakMap;function Jn(o,t,e){let n=Kn.get(o);n||Kn.set(o,n=new Map);let r=`${t}:${e}`,a=n.get(r);if(a===void 0){a=vo(t,o,Wt.includes(e)).top-K.top;let s=Ao(e,o,t);if(s)for(let i=1;i<s.positions.length;i+=3)a=Math.max(a,s.positions[i]-K.top);a=Math.max(0,a),n.set(r,a)}return a}var se=class extends Error{},tt={x:0,y:.07,rx:.64,ry:.92,reach:.8},Ht={x:0,y:.48,rx:.9,ry:1.5,reach:1.2},ha=.22,ca=.58,ua=7.5,da=1.85,Zn=["uRes","uBlock","uTint","uOrb","uOrbCol","uNebMap","uNebula","uRim","uFeel","uMat","uPresence","uCloud","uCut"],Ro=[...Zn,"uBody","uFrame","uTorso","uJ","uArm","uLeg","uEnds","uHands","uFloor","uGround","uWearCol","uWearMain","uWear","uOne","uOpacity"],ma=[...Ro,"uJz","uSpin","uDepth"],fa=300,pa=[...Zn,"uSee","uTurn","uEyeShape","uEye","uLids","uEyeCol","uHalo","uHair","uPart","uHaloReach","uFace"],ga=["uSee","uTurn","uWearCol","uRim","uPresence","uCloud"],_e=(o,t,e)=>o+(t-o)*e;var Nt=class{constructor(t,e,{keep:n=!1,round:r=!0}={}){this.canvas=t;this.onTrouble=e;x(this,"gl");x(this,"body",null);x(this,"front",null);x(this,"head",null);x(this,"wear",null);x(this,"round",null);x(this,"roundLinking",null);x(this,"roundFailed",!1);x(this,"roundSince",0);x(this,"flatSeen",!1);x(this,"depths",new Float32Array(16));x(this,"bodyShape",null);x(this,"heads",new Map);x(this,"hairs",new Map);x(this,"wears",new Map);x(this,"buffers",[]);x(this,"shapes",[]);x(this,"lost",!1);x(this,"linking",null);x(this,"parallel");x(this,"tint",new Float32Array(12));x(this,"orb",new Float32Array(18));x(this,"orbCol",new Float32Array(18));x(this,"wearCol",new Float32Array(12));x(this,"wearMain",new Float32Array(9));x(this,"joints",$t());x(this,"onLost",t=>{t.preventDefault(),this.lost=!0});x(this,"onRestored",()=>{this.forget(),this.lost=!1;try{this.build()}catch(t){this.lost=!0,this.onTrouble?.(t instanceof se?t:new se(String(t)))}});let a=t.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!0,depth:!0,stencil:!1,powerPreference:"low-power",preserveDrawingBuffer:n});if(!a)throw new se("WebGL 2 is not available here.");this.gl=a,this.roundFailed=!r,this.parallel=a.getExtension("KHR_parallel_shader_compile"),t.addEventListener("webglcontextlost",this.onLost),t.addEventListener("webglcontextrestored",this.onRestored),this.build()}get ready(){return this.linking&&!this.lost&&this.settle(),!this.lost&&this.body!==null&&this.front!==null&&this.head!==null&&this.wear!==null}layout(t){return Mt(this.gl.drawingBufferWidth,this.gl.drawingBufferHeight,t.frame,t.pose.presence,t.pose.grow)}draw(t){let e=this.gl,n=e.drawingBufferWidth,r=e.drawingBufferHeight;if(!this.ready||!this.body||!this.front||!this.head||!this.wear||n<2||r<2)return;let{pose:a,paint:s,frame:i,style:l,held:d}=t,h={...t.rig,size:t.rig.size*je(l.shape)},p=Mt(n,r,i,a.presence,a.grow),b=Math.cos(a.bodyTurn),c=this.roundBody(),f=gt(l.who,l.shape),u=c?f:Ko(f,a.bodyTurn,Xo),m=Wo(a,u,this.joints),w=xn(i),g=.4*p.unit*h.size,y=_e(ua,da,h.lens),v=2*y*g/r,M=Math.max(.1,y-1.6),T=y+1.6,P=new Float32Array(16);P[0]=v*r/n,P[5]=v,P[10]=(T+M)/(M-T),P[11]=-1,P[14]=2*T*M/(M-T);let F=p.x+m.headX*p.unit,O=p.y+m.headY*p.unit-.5*g,U=et(F/n*2-1,1-O/r*2,0),[$,oe,re]=K.pivot,_=xo(et(0,a.lift,a.lean-y),et($,oe,re),In(a.yaw),Dn(-a.pitch),zn(a.roll),et(-$,-oe,-re)),Y=xo(U,P,_),ne=Vn(Y,K.neck),ge=((ne[0]*.5+.5)*n-p.x)/p.unit,ye=((.5-ne[1]*.5)*r-p.y)/p.unit,S=this.headOf(l.who),C=this.hairOf(l.who,l.hair,Wt.includes(l.wear.head)&&Ot.includes(l.hair)),j=[this.wearOf(l.who,l.wear.head,l.hair),this.wearOf(l.who,l.wear.face,l.hair)],te=s.holo>0||s.line>0;e.viewport(0,0,n,r),e.disable(e.SCISSOR_TEST),e.clearColor(0,0,0,0),e.clearDepth(1),e.depthMask(!0),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),e.depthFunc(e.LEQUAL),e.frontFace(e.CCW),e.cullFace(e.BACK);let be=()=>{let R=this.head.at;e.useProgram(this.head.program),this.common(R,t,p,n,r,w),e.uniformMatrix4fv(R.uSee,!1,Y),e.uniformMatrix4fv(R.uTurn,!1,_);let q=gn[l.eyes];e.uniform4f(R.uEyeShape,K.eyeX,K.eyeY,q[0],q[1]),e.uniform4f(R.uEye,a.eyeX,a.eyeY,a.eyeScale,a.iris),e.uniform4f(R.uLids,a.blinkL,a.blinkR,a.smile,a.squint);let Z=Math.min(1,Math.max(0,a.glow/.45));e.uniform4f(R.uEyeCol,s.eye[0],s.eye[1],s.eye[2],_e(.5,1,Z)),e.uniform4f(R.uHalo,s.halo[0],s.halo[1],s.halo[2],s.haloStrength*a.glow),e.uniform4f(R.uHair,s.hair[0],s.hair[1],s.hair[2],s.hairCover),e.uniform1f(R.uHaloReach,.006+a.glowWidth*.05),e.uniform4f(R.uFace,a.face,a.mouth,0,a.inner)},le=(R,q,Z="outside")=>{let ie=this.head.at;e.uniform4f(ie.uPart,q?1:0,l.lashes?1:0,.16*h.size,l.mouth?1:0),e.enable(e.CULL_FACE),e.cullFace(Z==="inside"?e.FRONT:e.BACK);for(let qt of R)e.bindVertexArray(qt.vao),te&&(e.uniform1f(ie.uCut,1),e.blendFunc(e.ZERO,e.ONE_MINUS_SRC_ALPHA),e.drawElements(e.TRIANGLES,qt.count,e.UNSIGNED_SHORT,0),e.uniform1f(ie.uCut,0),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA)),e.drawElements(e.TRIANGLES,qt.count,e.UNSIGNED_SHORT,0);e.cullFace(e.BACK)},Te=()=>{e.enable(e.DEPTH_TEST),be(),le(C.back,!0,"inside"),le(C.back,!0,"outside")};C.back.length&&b>=0&&Te();let Oe=this.wear,Re=()=>{if(e.enable(e.DEPTH_TEST),j[0]||j[1]){e.disable(e.CULL_FACE);let R=Oe.at;e.useProgram(Oe.program),e.uniformMatrix4fv(R.uSee,!1,Y),e.uniformMatrix4fv(R.uTurn,!1,_),s.wear.forEach((q,Z)=>this.wearCol.set(q,Z*3)),e.uniform3fv(R.uWearCol,this.wearCol),e.uniform4f(R.uRim,s.rim[0],s.rim[1],s.rim[2],t.light?.15:1),e.uniform1f(R.uPresence,a.presence),e.uniform1f(R.uCloud,a.cloud);for(let[q,Z]of j.entries())Z&&(this.wearCol.set(ho(l,q===0?"head":"face",s.wear[0]),0),e.uniform3fv(R.uWearCol,this.wearCol),e.bindVertexArray(Z.vao),e.drawElements(e.TRIANGLES,Z.count,e.UNSIGNED_SHORT,0))}};b<0&&Re(),e.disable(e.DEPTH_TEST),e.disable(e.CULL_FACE);let ue=Math.max(0,Math.floor(p.x-1.25*p.unit)),we=Math.min(n,Math.ceil(p.x+1.25*p.unit)),Se=Math.max(0,Math.floor(p.y-1.05*p.unit)),Be=Math.min(r,Math.ceil(p.y+(m.ground[1]+.18)*p.unit)),zt=we>ue&&Be>Se,Vt=R=>{let q=R.at;e.useProgram(R.program),this.common(q,t,p,n,r,w),e.uniform4f(q.uBody,ge,ye,m.shoulderX,m.drop),e.uniform4f(q.uFrame,u.slope[0],u.slope[1],u.slope[2],w),e.uniform4fv(q.uTorso,m.torso),e.uniform2fv(q.uJ,m.joints),e.uniform4f(q.uArm,u.armThick[0],u.armThick[1],u.armThick[2],u.hand),e.uniform4f(q.uLeg,u.legThick[0],u.legThick[1],u.legThick[2],u.legThick[3]),e.uniform3f(q.uEnds,u.neck,u.foot,d?.hold?.grip??0),e.uniform4f(q.uHands,a.handL,a.handR,m.thumbs[0],m.thumbs[1]),e.uniform4f(q.uFloor,s.floor[0],s.floor[1],s.floor[2],s.floorStrength),e.uniform4f(q.uGround,m.ground[0],m.ground[1],m.ground[2],m.ground[3]),s.wear.forEach((Z,ie)=>this.wearCol.set(Z,ie*3)),e.uniform3fv(q.uWearCol,this.wearCol),["neck","back","hand"].forEach((Z,ie)=>this.wearMain.set(ho(l,Z,s.wear[0]),ie*3)),e.uniform3fv(q.uWearMain,this.wearMain),e.uniform1f(q.uOpacity,1)},Lo=(R,q)=>{Vt(R);let Z=R.at;e.uniform4f(Z.uBody,ge,ye,m.shoulderX,m.drop),e.uniform1fv(Z.uJz,No(u,m,this.depths)),e.uniform4f(Z.uSpin,b,Math.sin(a.bodyTurn),m.shoulderX,q?1:0),e.uniform4f(Z.uDepth,u.chest[1]*Fe.chest,u.waist[1]*Fe.waist,u.hips[1]*Fe.hips,u.chest[1]*Fe.chest*Fe.slope)},Gt=zt&&(d!==null||a.handL>.004||a.handR>.004)&&(!c||b>.15),rt=0;if(c){let R=performance.now();this.roundSince||(this.roundSince=R),rt=this.flatSeen?Math.min(1,(R-this.roundSince)/fa):1}else zt&&(this.flatSeen=!0);let _o=(R,q)=>{let Z=R&&c?c:this.body;R&&c?Lo(c,!1):Vt(this.body);let ie=Z.at;e.uniform1f(ie.uOpacity,q),e.uniform4i(ie.uWear,co(l,"neck"),co(l,"back"),R&&Gt?0:d?.code??0,0),e.bindVertexArray(this.bodyShape),te&&C.back.length&&(e.uniform1f(ie.uCut,1),e.blendFunc(e.ZERO,e.ONE_MINUS_SRC_ALPHA),e.drawArrays(e.TRIANGLES,0,3),e.uniform1f(ie.uCut,0),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA)),e.drawArrays(e.TRIANGLES,0,3)};if(zt&&(e.enable(e.SCISSOR_TEST),e.scissor(ue,r-Be,we-ue,Be-Se),rt<1&&_o(!1,Math.min(1,2*(1-rt))),c&&_o(!0,Math.min(1,2*rt)),e.disable(e.SCISSOR_TEST)),C.back.length&&b<0&&Te(),e.enable(e.DEPTH_TEST),be(),C.front.length&&le(C.front,!0,"inside"),le([S],!1),C.front.length&&le(C.front,!0,"outside"),b>=0&&Re(),Gt&&c)e.disable(e.DEPTH_TEST),e.disable(e.CULL_FACE),e.enable(e.SCISSOR_TEST),e.scissor(ue,r-Be,we-ue,Be-Se),Lo(c,!0),e.uniform4i(c.at.uWear,0,0,d?.code??0,1),e.bindVertexArray(this.bodyShape),te&&(e.uniform1f(c.at.uCut,1),e.blendFunc(e.ZERO,e.ONE_MINUS_SRC_ALPHA),e.drawArrays(e.TRIANGLES,0,3),e.uniform1f(c.at.uCut,0),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA)),e.drawArrays(e.TRIANGLES,0,3),e.disable(e.SCISSOR_TEST);else if(Gt){e.disable(e.DEPTH_TEST),e.disable(e.CULL_FACE),e.enable(e.SCISSOR_TEST),e.scissor(ue,r-Be,we-ue,Be-Se),Vt(this.front);let R=this.front.at;e.uniform4i(R.uWear,0,0,d?.code??0,1),e.bindVertexArray(this.bodyShape),e.uniform1f(R.uCut,2),e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE),e.drawArrays(e.TRIANGLES,0,3),e.uniform1f(R.uCut,0),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),te&&(e.uniform1f(R.uCut,1),e.blendFunc(e.ZERO,e.ONE_MINUS_SRC_ALPHA),e.drawArrays(e.TRIANGLES,0,3),e.uniform1f(R.uCut,0),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA)),e.drawArrays(e.TRIANGLES,0,3),e.disable(e.SCISSOR_TEST)}e.bindVertexArray(null)}dispose(){this.canvas.removeEventListener("webglcontextlost",this.onLost),this.canvas.removeEventListener("webglcontextrestored",this.onRestored),this.release()}common(t,e,n,r,a,s){let i=this.gl,{pose:l,rig:d,paint:h,light:p}=e;i.uniform2f(t.uRes,r,a),i.uniform3f(t.uBlock,n.x,n.y,n.unit),h.tint.forEach((c,f)=>this.tint.set(c,f*3)),i.uniform3fv(t.uTint,this.tint);let b=_e(tt.reach,Ht.reach,s);hn(l.cloud,h.hues).forEach((c,f)=>{this.orb[f*3]=c.x,this.orb[f*3+1]=c.y,this.orb[f*3+2]=c.reach*b,this.orbCol.set(c.colour,f*3)}),i.uniform3fv(t.uOrb,this.orb),i.uniform3fv(t.uOrbCol,this.orbCol),i.uniform4f(t.uNebMap,tt.x+l.bodyShift*.5+l.sway*.6,_e(tt.y,Ht.y,s),_e(tt.rx,Ht.rx,s),_e(tt.ry,Ht.ry,s)),i.uniform3f(t.uNebula,h.nebula,.5+.58*l.energy,_e(ha,ca,s)),i.uniform4f(t.uRim,h.rim[0],h.rim[1],h.rim[2],h.rimStrength),i.uniform4f(t.uFeel,p?1:0,h.edge,h.stars,Math.min(1,d.shading+h.shade)),i.uniform4f(t.uMat,h.chrome,h.holo,h.line,h.gloss),i.uniform1f(t.uPresence,l.presence),i.uniform1f(t.uCloud,l.cloud),i.uniform1f(t.uCut,0)}headOf(t){let e=this.heads.get(t);return e||(e=this.shape(vn(De,Ie,he[t])),this.heads.set(t,e)),e}hairOf(t,e,n){let r=`${t}:${e}:${n?"tucked":"out"}`,a=this.hairs.get(r);if(!a){let s=wo(e,he[t],n);a={front:s.front.map(i=>this.shape(i)),back:s.back.map(i=>this.shape(i))},this.hairs.set(r,a)}return a}wearOf(t,e,n){if(e==="none")return null;let r=Mo.includes(e)?n:"none",a=`${t}:${e}:${r}`,s=this.wears.get(a);if(s===void 0){let i=Ao(e,he[t],r);s=i?this.shape(i):null,this.wears.set(a,s)}return s}shape(t){let e=this.gl,n=e.createVertexArray();if(!n)throw new se("The graphics driver would not make room for the Buddy.");this.shapes.push(n),e.bindVertexArray(n);let r=(a,s)=>{let i=e.createBuffer();if(!i)throw new se("The graphics driver would not make room for the Buddy.");this.buffers.push(i),e.bindBuffer(a,i),e.bufferData(a,s,e.STATIC_DRAW)};return r(e.ARRAY_BUFFER,t.positions),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,3,e.FLOAT,!1,0,0),r(e.ARRAY_BUFFER,t.normals),e.enableVertexAttribArray(1),e.vertexAttribPointer(1,3,e.FLOAT,!1,0,0),t.extra?(r(e.ARRAY_BUFFER,t.extra),e.enableVertexAttribArray(2),e.vertexAttribPointer(2,1,e.FLOAT,!1,0,0)):e.disableVertexAttribArray(2),r(e.ELEMENT_ARRAY_BUFFER,t.indices),e.bindVertexArray(null),{vao:n,count:t.indices.length}}build(){let t=this.gl;this.linking={body:this.start(Ct,So(!1)),front:this.start(Ct,So(!0)),head:this.start(Un,$n),wear:this.start(Yn,jn)},this.bodyShape=t.createVertexArray(),t.vertexAttrib1f(2,1),this.parallel||this.settle()}settle(){let t=this.linking;if(!t)return;let e=n=>!this.parallel||this.gl.getProgramParameter(n.program,this.parallel.COMPLETION_STATUS_KHR)===!0;if(!(!e(t.body)||!e(t.front)||!e(t.head)||!e(t.wear))){this.linking=null;try{this.body=this.finish(t.body,Ro),this.front=this.finish(t.front,Ro),this.head=this.finish(t.head,pa),this.wear=this.finish(t.wear,ga)}catch(n){if(this.release(),this.lost=!0,!(n instanceof se))throw n;this.onTrouble?.(n);return}if(performance.mark?.("lens-buddy:shaders-ready"),!this.roundFailed)try{this.roundLinking=this.start(Ct,qn())}catch{this.roundFailed=!0}for(let n of[this.body,this.front])this.gl.useProgram(n.program),this.gl.uniform1i(n.at.uOne,1)}}roundBody(){if(this.round||this.roundFailed||this.lost)return this.round;let t=this.roundLinking;if(!t||this.parallel&&this.gl.getProgramParameter(t.program,this.parallel.COMPLETION_STATUS_KHR)!==!0)return null;this.roundLinking=null;try{this.round=this.finish(t,ma)}catch{return this.roundFailed=!0,null}return performance.mark?.("lens-buddy:round-ready"),this.gl.useProgram(this.round.program),this.gl.uniform1i(this.round.at.uOne,1),this.round}get turnsRound(){return this.roundBody()!==null}start(t,e){let n=this.gl,r=(l,d)=>{let h=n.createShader(l);if(!h)throw new se("The graphics driver would not make a shader.");return n.shaderSource(h,d),n.compileShader(h),h},a=n.createProgram();if(!a)throw new se("The graphics driver would not make a program.");let s=r(n.VERTEX_SHADER,t),i=r(n.FRAGMENT_SHADER,e);return n.attachShader(a,s),n.attachShader(a,i),n.linkProgram(a),{program:a,vs:s,fs:i}}finish({program:t,vs:e,fs:n},r){let a=this.gl;if(!a.getProgramParameter(t,a.LINK_STATUS)&&!a.isContextLost()){let i=[e,n].map(d=>a.getShaderParameter(d,a.COMPILE_STATUS)?"":a.getShaderInfoLog(d)??"").join(" ").trim(),l=a.getProgramInfoLog(t)??"";throw a.deleteShader(e),a.deleteShader(n),a.deleteProgram(t),new se(i?`A shader did not compile. ${i}`:`The shaders did not link. ${l.trim()}`)}a.deleteShader(e),a.deleteShader(n);let s={};for(let i of r)s[i]=a.getUniformLocation(t,i);return{program:t,at:s}}forget(){this.body=this.front=this.head=this.wear=this.round=null,this.linking=this.roundLinking=null,this.bodyShape=null,this.heads.clear(),this.hairs.clear(),this.wears.clear(),this.buffers=[],this.shapes=[]}release(){let t=this.gl;for(let e of[this.body,this.front,this.head,this.wear,this.round])e&&t.deleteProgram(e.program);if(this.linking)for(let e of Object.values(this.linking))t.deleteProgram(e.program);this.roundLinking&&t.deleteProgram(this.roundLinking.program);for(let e of this.buffers)t.deleteBuffer(e);for(let e of this.shapes)t.deleteVertexArray(e);this.bodyShape&&t.deleteVertexArray(this.bodyShape),this.forget()}};var ya=[.49,.55,1],Qn=["smile","blinkTwice","tilt","nod"],ba=2200,wa=520,er=300;function tr(o,t){let e=new bt;e.level=t.level??"lively";let n=t.style,r=t.shot??"bust",a=t.light??!1,s=t.accent??ya,i=document.createElement("canvas");i.setAttribute("aria-hidden","true"),i.className="lens-buddy-canvas",o.appendChild(i);let l=()=>{},d;try{d=new Nt(i,l,{round:t.turnable===!0})}catch(S){if(!(S instanceof se))throw S;return i.remove(),{ok:!1,engine:e,setStyle:l,setShot:l,setLook:l,perform:l,setTalk:l,setMagic:l,setPaused:l,destroy:l}}let h=typeof matchMedia=="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;e.calm=h,h?e.settle():e.enter();let p=()=>{let S=o.getBoundingClientRect(),C=Math.min(window.devicePixelRatio||1,t.maxDpr??2),j=Math.max(2,Math.round(S.width*C)),te=Math.max(2,Math.round(S.height*C));i.width!==j&&(i.width=j),i.height!==te&&(i.height=te)};p();let b=typeof ResizeObserver=="function"?new ResizeObserver(p):null;b?.observe(o);let c=ze[r],f=vt(n,a,s),u=0,m=0,w=0,g=!0,y=!1,v=()=>{let S=e.rig.size*je(n.shape),C=t.frame&&r===(t.shot??"bust")?t.frame:An(r,ze[r],Yt(gt(n.who,n.shape)));return kn(C,Jn(he[n.who],n.hair,n.wear.head),i.width,i.height,S)},M=S=>{if(!g)return;if(u=requestAnimationFrame(M),!d.ready){m=0;return}let C=m?Math.min(.25,(S-m)/1e3):0;if(t.maxFps&&m&&C<1/t.maxFps-.003)return;m=S;let j=_n(n,e.magic);e.hold=j?.hold??null;let te=e.step(C);c=v(),d.draw({pose:te,rig:e.rig,style:n,paint:f,light:a,frame:c,held:j})},T=()=>{document.hidden||y?(cancelAnimationFrame(u),u=0):u||(m=0,u=requestAnimationFrame(M))};document.addEventListener("visibilitychange",T),T();let P=S=>{let C=i.getBoundingClientRect();return{x:(S.clientX-C.left)/Math.max(1,C.width)*i.width,y:(S.clientY-C.top)/Math.max(1,C.height)*i.height}},F=null,O=0,U=0,$=0,oe=0,re=!1,_=()=>{window.clearTimeout(O),O=window.setTimeout(()=>{let S=Math.PI*2;e.turn={x:Math.round(e.turn.x/S)*S,y:0}},ba)},Y=S=>{window.clearTimeout(O),F={x:S.clientX,y:S.clientY,turn:e.turn.x,moved:!1},re=!1,window.clearTimeout(U),U=window.setTimeout(()=>{F&&!F.moved&&(re=!0,e.perform("hello"))},wa)},ne=S=>{if(F&&S.buttons){let j=S.clientX-F.x;if(!F.moved&&Math.hypot(j,S.clientY-F.y)>=8&&window.clearTimeout(U),!t.turnable||!F.moved&&Math.abs(j)<4)return;F.moved=!0;let te=Math.max(120,i.getBoundingClientRect().width);e.turn={x:F.turn+j/te*Math.PI*2,y:0};return}if(t.follow===!1)return;let C=P(S);e.attend(Sn(d.layout({frame:c,pose:e.pose}),C.x,C.y),"pointer")},ge=S=>{let C=F;if(F=null,window.clearTimeout(U),C?.moved){_();return}if(re||!C)return;let j=performance.now();if(t.shots&&t.shots.length>1&&j-$<er){window.clearTimeout(oe),$=0,r=t.shots[(t.shots.indexOf(r)+1)%t.shots.length];return}$=j;let te=P(S),be=()=>{let le=e.rig.size*je(n.shape);Mn(d.layout({frame:c,pose:e.pose}),te.x,te.y,le)?e.perform(Qn[w++%Qn.length]):e.perform("blink")};t.shots&&t.shots.length>1?oe=window.setTimeout(be,er):be()},ye=()=>e.attend(null,"pointer");return o.addEventListener("pointerdown",Y),o.addEventListener("pointermove",ne),o.addEventListener("pointerup",ge),o.addEventListener("pointerleave",ye),{ok:!0,engine:e,setStyle:S=>{n=S,f=vt(n,a,s)},setShot:S=>{r=S},setLook:(S,C)=>{a=S,s=C??s,f=vt(n,a,s)},perform:S=>e.perform(S),setTalk:S=>e.setTalk(S),setMagic:S=>e.setMagic(S),setPaused:S=>{y=S,T()},destroy:()=>{g=!1,cancelAnimationFrame(u),window.clearTimeout(O),window.clearTimeout(U),window.clearTimeout(oe),document.removeEventListener("visibilitychange",T),o.removeEventListener("pointerdown",Y),o.removeEventListener("pointermove",ne),o.removeEventListener("pointerup",ge),o.removeEventListener("pointerleave",ye),b?.disconnect(),d.dispose(),i.remove()}}}var Dt="Buddy",Bo={ray:{name:"Broad",line:"Square shoulders, a steady stance."},iris:{name:"Slender",line:"Narrower shoulders, more of a waist, finer arms and legs."}},or={ray:{who:"ray",material:"glass",palette:"lens",eyes:"pill",lashes:!1,mouth:!0,hair:"none",wear:Rt(),wearColour:At(),shape:fe()},iris:{who:"iris",material:"glass",palette:"lens",eyes:"pill",lashes:!0,mouth:!0,hair:"waves",wear:Rt(),wearColour:At(),shape:fe()}};function ot(o){let t=or[o];return{...t,wear:{...t.wear},wearColour:{...t.wearColour},shape:{...t.shape}}}function It(o,t){return{...o,material:t.material,palette:t.palette,eyes:t.eyes??o.eyes}}function nt(o,t="ray"){let e=o&&typeof o=="object"?o:{},n=(p,b,c)=>p.includes(b)?b:c,r=n($e,e.who,t),a=or[r],s=e.wear&&typeof e.wear=="object"?e.wear:{},i=Rt();for(let p of Ye){let b=s[p];i[p]=typeof b=="string"&&Ln(p,b)?b:ce}let l=e.wearColour&&typeof e.wearColour=="object"?e.wearColour:{},d=At();for(let p of Ye)d[p]=n(ht,l[p],"look");let h=typeof e.look=="string"?mn(e.look):null;return{who:r,material:n(at,e.material,h?.material??a.material),palette:n(Io,e.palette,h?.palette??a.palette),eyes:n(st,e.eyes,h?.eyes??a.eyes),lashes:typeof e.lashes=="boolean"?e.lashes:a.lashes,mouth:typeof e.mouth=="boolean"?e.mouth:a.mouth,hair:n(it,e.hair,a.hair),wear:i,wearColour:d,shape:Yo(e.shape)}}var va=20;function nr(o){return(typeof o=="string"?o.replace(/\s+/g," ").trim().slice(0,va).trim():"")||Dt}var rr="lensbuddy:",sr=4e3;function ar(o){if(typeof o!="string"||o.length>sr)return null;let t;try{t=JSON.parse(o)}catch{return null}if(!t||typeof t!="object"||Array.isArray(t))return null;let e=t;if(e.lensBuddy!==1||!e.style||typeof e.style!="object")return null;let n=nt(e.style);return{name:nr(e.name),style:n}}var xa=o=>{try{let t=atob(o.replace(/-/g,"+").replace(/_/g,"/"));return new TextDecoder().decode(Uint8Array.from(t,e=>e.charCodeAt(0)))}catch{return null}};function ir(o){let t=typeof o=="string"?o.trim():"";if(!t||t.length>sr*2)return null;if(!t.startsWith(rr))return ar(t);let e=xa(t.slice(rr.length));return e?ar(e):null}function lr(o=Math.random){let t=r=>r[Math.min(r.length-1,Math.floor(o()*r.length))],e=t($e),n=It(ot(e),t(kt));n.eyes=t(st),n.hair=t(it),n.lashes=o()<.4,n.shape={...t(pt).shape};for(let r of Ye)o()<.5||(n.wear[r]=t(En(r))?.id??ce,n.wearColour[r]=o()<.5?"look":t(ht));return n}var hr={none:"None",crop:"Crop",bob:"Bob",waves:"Waves",pony:"Ponytail",bun:"Bun",long:"Long"};var Eo={toRig:o=>o/100,fromRig:o=>Math.round(o*100)},di=[{key:"size",label:"Head size",line:"Small to large",min:80,max:120,...Eo},{key:"lens",label:"Lens",line:"Flat to wide",min:0,max:100,...Eo},{key:"shading",label:"Shading",line:"Flat to soft",min:0,max:100,...Eo}];var ka={mount:tr,styleFor:ot,readStyle:nt,withLook:It,rollStyle:lr,readBuddyCode:ir,LOOKS:xt,SHOWN_LOOKS:kt,MOVES:Pe,WEAR:Ze,SLOT_COPY:Bn,SHAPE_PRESETS:pt,BODY_COPY:Bo,HAIR_COPY:hr,BUDDY_NAME:Dt};globalThis.LensBuddy=ka;})();
