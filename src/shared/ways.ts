/**
 * The moving background: one fine grid of dots behind the start page and the chats, and many slow ways to move. Each way
 * gives every dot a strength from 0 to 1, in the language of the graphics card. Size, colour and strength of a dot follow it.
 */
export type Way = readonly [name: string, about: string, glsl: string];
export const WAYS: readonly { group: string; ways: readonly Way[] }[] = [
  {
    group: 'Random pixels',
    ways: [
      ['Stardust', 'Single grains glow up and go out, thick at the top, thin below.', `float r1=hash(cell+3.1),r2=hash(cell*1.3+7.7);float m=exp(-pow(p.y/(.16+.22*n2(vec2(p.x*1.7+t*.02,t*.03))),1.4))+rim(p,w,.72)*.55;v=m*(.07+1.05*pow(.5+.5*sin(t*(.22+.4*r1)+r2*6.283),5.)*step(.55,hash(cell+21.)));`],
      ['Twinkle', 'Random dots all over the window glow up and go out.', `float a=hash(cell+3.1),b=hash(cell+17.7);v=pow(.5+.5*sin(t*(.25+.5*a)+b*6.283),7.)*step(.35,hash(cell+21.))*mid(p,w)*1.1+.04;`],
      ['Pixel dust', 'Sparse bright pixels on an almost empty ground.', `sq=1.;float a=hash(cell+5.);float k=pow(.5+.5*sin(t*(.18+.3*a)+a*90.),4.);v=step(.87,hash(cell+2.))*k*(.55+.45*a)+.03*step(.5,a);`],
      ['Soft static', 'Every pixel slides to a new random strength again and again.', `sq=1.;float T=t*.35+hash(cell)*7.,n=floor(T);v=mix(hash(cell+n*1.7),hash(cell+(n+1.)*1.7),smoothstep(0.,1.,fract(T)));v=v*v*.85*mid(p,w);`],
      ['Dissolve', 'Clouds fall apart into random pixels and come together again.', `sq=1.;float f=n2(p*1.1+vec2(t*.03,-t*.02))*.65+n2(p*2.3-t*.025)*.35;v=smoothstep(0.,.20,smoothstep(.25,.80,f)*mid(p,w)*1.05-hash(cell+9.))*(.45+.5*f);`],
      ['Crumbling edge', 'Pixels lie close at the edges and break up towards the middle.', `sq=1.;float e=rim(p,w,.12)*.95+.30*(n2(p*1.6+t*.03)-.5);float T=t*.12+hash(cell+4.)*5.;float h=mix(hash(cell+floor(T)),hash(cell+floor(T)+1.),smoothstep(0.,1.,fract(T)));v=smoothstep(0.,.22,e-h)*(.35+.6*e);`],
      ['Pixel sunset', 'A fade from below, made only of scattered pixels.', `sq=1.;float g=pow(clamp(1.-q.y*1.02+.18*(n2(vec2(p.x*1.4+t*.03,t*.03))-.5),0.,1.),1.6);v=smoothstep(0.,.18,g-hash(cell+floor(t*.10+hash(cell)*3.)*.37))*(.30+.65*g);`],
      ['Pixel dusk', 'The same fade from above, looser and quieter.', `sq=1.;float g=pow(clamp(1.-p.y*1.05+.20*(n2(vec2(p.x*1.2-t*.03,t*.03+5.))-.5),0.,1.),1.8);v=smoothstep(0.,.18,g*.9-hash(cell+floor(t*.08+hash(cell+3.)*3.)*.71))*(.28+.6*g);`],
      ['Woven dither', 'Soft clouds drawn in the neat cross pattern of old computers.', `sq=1.;float f=smoothstep(.22,.82,n2(p*1.0+vec2(t*.028,t*.016))*.7+n2(p*2.1-t*.022)*.3)*mid(p,w);v=smoothstep(0.,.10,f-bayer(cell))*(.35+.55*f);`],
      ['Dither drift', 'A turning fade from light to dark in the same neat pattern.', `sq=1.;float a=t*.04+.8;vec2 c=p/vec2(w,1.)-.5;float f=smoothstep(-.60,.66,dot(c,vec2(cos(a),sin(a)))+.20*(n2(p*1.3+t*.03)-.5))*.95*mix(.7,1.,mid(p,w));v=smoothstep(0.,.10,f-bayer(cell))*(.32+.6*f);`],
      ['Big pixels', 'Blocks of dots light up at random, as on a coarse screen.', `vec2 b=floor(cell/vec2(5.,5.));float a=hash(b+1.),T=t*.22+a*9.,n=floor(T);float l=mix(hash(b+n*2.3),hash(b+(n+1.)*2.3),smoothstep(0.,1.,fract(T)));sq=1.;v=pow(l,3.2)*.8*mid(p,w);`],
      ['Pixel rain', 'Single pixels fall in every column and leave a short, fading trail.', `sq=1.;float a=hash(vec2(cell.x,3.)),b=hash(vec2(cell.x,8.));float L=90.+70.*b;float y=mod(cell.y-t*(5.+7.*a)-b*900.,L)/L;v=pow(y,9.)*step(.45,hash(vec2(cell.x,5.)))*(.35+.6*a)*mid(p,w);`],
      ['Pixel snow', 'Loose pixels sink slowly over the whole window.', `sq=1.;for(float i=0.;i<3.;i++){float T=t*(2.4-.6*i);float x=cell.x+floor(3.*sin(t*.10+i*2.+cell.y*.02));float y=cell.y-floor(T);float fr=fract(T);float h=step(.985,hash(vec2(x,y)+i*40.))*(1.-fr)+step(.985,hash(vec2(x,y-1.)+i*40.))*fr;v=max(v,h*(.9-.22*i));}v*=mix(.6,1.,mid(p,w));`],
      ['Embers', 'Pixels rise from below like sparks and fade on the way.', `sq=1.;for(float i=0.;i<3.;i++){float T=t*(3.4+1.2*i);float x=cell.x+floor(4.*sin(t*.13+i+cell.y*.05));float y=cell.y+floor(T),fr=fract(T);float h=step(.975,hash(vec2(x,y)+i*40.))*(1.-fr)+step(.975,hash(vec2(x,y+1.)+i*40.))*fr;v=max(v,h);}v*=pow(clamp(1.1-q.y*1.05,0.,1.),1.4);v+=.10*exp(-q.y*5.);`],
      ['Passing wave', 'A wide, unseen wave wakes the pixels it touches.', `sq=1.;float a=hash(cell+6.);float d=p.x/w*.8+p.y*.35+.25*(n2(p*1.2)-.5)+a*.16;v=pow(.5+.5*sin(d*6.0-t*.30),5.)*(.25+.75*hash(cell+12.))*mix(.7,1.,mid(p,w))+.03;`],
      ['Pixel ripple', 'Rings of scattered pixels spread out and get lost.', `sq=1.;float d=length((p-vec2(w*.5,.5))*vec2(.8,1.))+hash(cell+1.)*.20;v=pow(.5+.5*sin(d*9.-t*.34),6.)*(.25+.75*hash(cell+8.))*smoothstep(.10,.75,d)*.95;`],
      ['Confetti', 'Scattered pixels, each in its own colour of the palette.', `sq=1.;shift=hash(cell+44.);float a=hash(cell+5.);v=step(.80,hash(cell+2.))*(.25+.65*pow(.5+.5*sin(t*(.15+.25*a)+a*70.),2.))*mid(p,w);`],
      ['Chessboard melt', 'A fine chessboard appears in clouds and melts away again.', `sq=1.;float c=mod(cell.x+cell.y,2.);float f=smoothstep(.25,.80,n2(p*1.1+t*.028));v=mix(f*.35,f*.85,c)*mid(p,w);`],
      ['Signal', 'Short and long dashes travel sideways, every row at its own pace.', `sq=1.;float r=floor(cell.y/3.);float a=hash(vec2(r,2.));float x=cell.x+floor(t*(1.5+2.5*a)*(mod(r,2.)*2.-1.));float n=hash(vec2(floor(x/(3.+floor(a*6.))),r));v=step(.68,n)*step(mod(cell.y,3.),.5)*(.25+.6*n2(p*1.3+t*.03))*mid(p,w)*1.1;`],
      ['Skyline', 'Columns of pixels at the bottom grow and sink very slowly.', `sq=1.;float b=floor(cell.x/4.);float h=.08+.50*pow(n2(vec2(b*.23,t*.05)),1.6)+.10*hash(vec2(b,1.));float y=q.y/h;v=step(mod(cell.x,4.),2.5)*step(mod(cell.y,2.),.5)*smoothstep(1.02,.90,y)*(.85-.6*y);`],
      ['Firefly swarm', 'Thick and thin clouds of blinking pixels wander about.', `float a=hash(cell+3.),f=smoothstep(.35,.80,n2(p*1.5+vec2(t*.035,-t*.02)));v=step(1.-.55*f,hash(cell+11.))*(.15+.85*pow(.5+.5*sin(t*(.3+.4*a)+a*50.),3.))*mix(.6,1.,mid(p,w));`],
      ['Milky way', 'A wide band of stars crosses the window, with single ones everywhere.', `float d=(p.x/w-.5)*.62+(p.y-.5)+.16*(n2(p*1.7+t*.01)-.5);float m=exp(-d*d*9.);float a=hash(cell+3.);v=step(.965-.42*m,hash(cell+7.))*(.20+.75*pow(.5+.5*sin(t*(.2+.35*a)+a*70.),2.))+m*.10;v*=mix(.55,1.,mid(p,w));`],
      ['Pixel spiral', 'Random pixels turn round the middle in two wide arms.', `vec2 c=(p-vec2(w*.5,.5))*vec2(.8,1.);float r=length(c),g=atan(c.y,c.x);float m=pow(.5+.5*cos(g*2.-r*6.+t*.11),1.5)*smoothstep(.08,.5,r);sq=1.;float a=hash(cell+3.);v=smoothstep(0.,.25,m*.9-a)*(.35+.55*m)*(.75+.25*sin(t*.4+a*50.));`],
      ['Pixel breath', 'Random pixels fill the window and thin out again, like one slow breath.', `sq=1.;float b=.10+.34*(.5+.5*sin(t*.16))+.16*n2(p*1.3+t*.02);v=smoothstep(0.,.16,b-hash(cell+5.))*(.35+.5*hash(cell+8.))*mid(p,w);`],
      ['Two layers', 'A near and a far layer of pixels glide past each other.', `sq=1.;for(float i=0.;i<2.;i++){float T=t*(2.2-1.3*i),fr=fract(T);vec2 c=cell-vec2(floor(T)*(1.-2.*i),0.);float h=step(.955-.03*i,hash(c+i*50.))*(1.-fr)+step(.955-.03*i,hash(c-vec2(1.-2.*i,0.)+i*50.))*fr;v=max(v,h*(.85-.45*i));}v*=mix(.6,1.,mid(p,w));`],
      ['Pixel clouds', 'Clouds made of large soft blocks drift by.', `sq=1.;vec2 b=(floor(cell/4.)+.5)*4.*.0052;float f=n2(b*1.5+vec2(t*.03,0.))*.65+n2(b*3.4-t*.02)*.35;v=floor(smoothstep(.30,.80,f)*5.+.5*hash(floor(cell/4.)))/5.*.75*mid(p,w);`],
      ['Pixel hills', 'Three rows of pixel hills, one behind the other, move very slowly.', `sq=1.;for(float i=0.;i<3.;i++){float x=floor(cell.x/2.)*2.*.0052;float h=.80-.20*i;h*=.45+.80*n2(vec2(x*(1.3+.5*i)+t*(.012+.008*i)+i*9.,i));float y=h-q.y;if(y>0.)v=(.22+.16*i)*smoothstep(0.,.16,y+.05-.20*hash(cell+i*3.))*(.55+.45*q.y/h);}v*=1.9;`],
      ['Pixel aurora', 'Curtains of light that fall apart into random pixels at the bottom.', `sq=1.;float x=floor(cell.x/2.)*.0104;float f=smoothstep(.28,.78,n2(vec2(x*1.9+t*.02,t*.03))*.7+n2(vec2(x*5.-t*.03,2.))*.3);float g=f*pow(1.-p.y*.85,1.2);v=smoothstep(0.,.25,g-hash(cell+2.)*.75)*(.30+.65*g)*mix(.65,1.,mid(p,w));`],
      ['Falling apart', 'Pixels lie thick at the top, come loose and trickle down.', `sq=1.;float a=hash(vec2(cell.x,2.));float T=t*(1.2+2.2*a),fr=fract(T);float y=cell.y-floor(T);float h=mix(hash(vec2(cell.x,y)),hash(vec2(cell.x,y-1.)),fr);float g=pow(1.-p.y,1.7)*.72+.03;v=smoothstep(0.,.20,g-h)*(.35+.5*g)*mix(.7,1.,mid(p,w));`],
    ],
  },
  {
    group: 'Wide and gradual',
    ways: [
      ['Drift', 'Soft light and shade wander over the whole window.', `v=smoothstep(.18,.84,n2(p*.95+vec2(t*.030,-t*.018))*.7+n2(p*1.9-vec2(t*.022,t*.03)+5.)*.3)*mid(p,w);`],
      ['Slow sky', 'Wide clouds without edges change shape everywhere at once.', `vec2 k=warp(p*1.05,1.5,t*.022);v=smoothstep(.20,.80,fbm(k+vec2(t*.016,0.)))*mid(p,w);`],
      ['Turning light', 'One long fade from light to dark, and its direction turns very slowly.', `float a=t*.045;vec2 c=(p-vec2(w*.5,.5))/vec2(w,1.);float g=dot(c,vec2(cos(a),sin(a)));v=smoothstep(-.62,.62,g+.22*(n2(p*1.1+t*.025)-.5))*.95*mix(.75,1.,mid(p,w));`],
      ['Long swell', 'Very long waves from two sides lift and lower the dots.', `float a=sin(p.x*2.3+p.y*1.1-t*.16),b=sin(p.x*1.2-p.y*2.6+t*.12),c=sin((p.x+p.y)*1.5+t*.07);v=(.46+.20*a+.18*b+.12*c)*mid(p,w);`],
      ['One breath', 'The whole field breathes, each part a little later than the next.', `float f=n2(p*.75+t*.008)*9.;v=(.16+.70*pow(.5+.5*sin(t*.26+f),1.3))*mid(p,w);`],
      ['Four corners', 'The light passes from corner to corner and never goes out between them.', `vec2 c=p/vec2(w,1.);float a=t*.10;float A=(1.-c.x)*(1.-c.y),B=c.x*(1.-c.y),C=c.x*c.y,D=(1.-c.x)*c.y;v=A*(.5+.5*sin(a))+B*(.5+.5*sin(a-1.571))+C*(.5+.5*sin(a-3.142))+D*(.5+.5*sin(a-4.712));v=smoothstep(0.,.95,v+.18*(n2(p*1.3+t*.03)-.5))*mid(p,w);`],
      ['First light', 'Light rises from below and thins out all the way to the top.', `float g=q.y+.26*(n2(vec2(p.x*1.1+t*.03,t*.025))-.5)+.10*sin(t*.11);v=pow(clamp(1.-g*.98,0.,1.),1.5)*.95+.05*n2(p*2.);`],
      ['Evening', 'Light sinks from above and thins out all the way to the bottom.', `float g=p.y+.26*(n2(vec2(p.x*1.0-t*.028,4.+t*.025))-.5)+.08*sin(t*.10);v=pow(clamp(1.-g*.95,0.,1.),1.5)*.92+.05*n2(p*2.);`],
      ['Passing day', 'A very wide light crosses from one side to the other and comes back.', `float x=.5+.62*sin(t*.055);float d=p.x/w-x+.16*(n2(p*1.1+t*.02)-.5);v=(.10+.84*exp(-d*d*4.2))*mid(p,w);`],
      ['Far glow', 'One huge soft light wanders, and the window fades away from it.', `vec2 c=vec2(w*(.5+.46*sin(t*.061)),.5+.44*cos(t*.047));float d=length((p-c)*vec2(.72,1.));v=(.05+.92*exp(-d*d*2.6))*mix(.72,1.,mid(p,w))+.05*n2(p*2.+t*.03);`],
      ['Two moons', 'Two wide lights drift round each other and mix.', `vec2 a=vec2(w*(.5+.42*cos(t*.05)),.5+.40*sin(t*.05)),b=vec2(w,1.)-a;a.y+=.1*sin(t*.083);vec2 s=vec2(.78,1.);float d=length((p-a)*s),e=length((p-b)*s);v=(1.-(1.-.88*exp(-d*d*4.2))*(1.-.66*exp(-e*e*5.2))+.05)*mix(.7,1.,mid(p,w));`],
      ['Soft shadow', 'The field is full, and one wide shadow wanders through it.', `vec2 c=vec2(w*(.5+.24*sin(t*.07)),.5+.22*cos(t*.053));float d=length((p-c)*vec2(.66,1.)+.14*(n2(p*1.4+t*.03)-.5));v=.84*smoothstep(.05,.95,d)*(.78+.34*n2(p*1.2-t*.02))+.03;`],
      ['Deep water', 'Light fades with depth and shimmers softly on the way down.', `float g=pow(1.-p.y*.86,1.35);vec2 k=warp(p*vec2(1.5,2.2),.9,t*.035);float f=n2(k+vec2(t*.03,-t*.02))*.6+n2(k*1.8-t*.035)*.4;v=g*(.30+1.0*smoothstep(.25,.80,f))*mix(.8,1.,mid(p,w));`],
      ['Fog', 'Thin and thick fog change places over the whole window.', `float a=n2(vec2(p.x*.8-t*.030,p.y*1.5+t*.008)),b=n2(vec2(p.x*1.4+t*.022,p.y*2.3)+9.);v=smoothstep(.16,.88,a*.64+b*.36)*mid(p,w)*.96;`],
      ['Cotton', 'Round, puffed clouds lie close together and swell slowly.', `vec2 k=warp(p*1.3,.7,t*.02);float a=abs(2.*n2(k+t*.018)-1.),b=abs(2.*n2(k*2.1-t*.022+4.)-1.);v=(1.-smoothstep(-.1,.80,a*.72+b*.34))*mid(p,w)*1.05;`],
      ['Warm pools', 'Very wide pools of light flow together and apart.', `float s=0.;for(float i=0.;i<5.;i++){vec2 c=vec2(w*(.5+.50*sin(t*(.035+.006*i)+i*2.4)),.5+.48*cos(t*(.030+.007*i)+i*1.7));float d=length((p-c)*vec2(.82,1.));s+=exp(-d*d*6.5)*.62;}v=(1.-exp(-s*1.5))*mid(p,w)*1.1+.03;`],
      ['Soft hills of light', 'Three slow waves cross and make gentle hills and valleys.', `float s=0.;for(float i=0.;i<3.;i++){float a=i*1.047+.3;s+=sin(dot(p,vec2(cos(a),sin(a)))*5.2+t*(.11-.02*i)+i*2.);}v=smoothstep(-2.6,2.7,s)*mid(p,w);`],
      ['Inhale', 'One wide wave at a time runs from the edge to the middle.', `float d=length((p-vec2(w*.5,.5))*vec2(.72,1.));v=(.12+.72*pow(.5+.5*sin(d*4.6+t*.24+.9*(n2(p*1.1)-.5)),1.25))*mid(p,w);`],
      ['Exhale', 'Wide waves leave one corner and cross the whole window.', `float d=length((p-vec2(-.1,1.1))*vec2(.80,1.))+.16*(n2(p*1.2+t*.02)-.5);v=(.10+.74*pow(.5+.5*sin(d*5.0-t*.23),1.2))*mid(p,w)*mix(1.,.78,d/1.8);`],
      ['Colour field', 'Evenly filled and very calm. Only the colours wander.', `v=(.50+.16*(n2(p*1.1+t*.025)-.5)*2.+.05*sin(t*.15+p.x*2.))*mid(p,w);`],
      ['Meadow', 'Wind runs over the field as over tall grass.', `vec2 k=vec2(p.x*1.1-t*.055,p.y*1.6+t*.012);float a=n2(warp(k,.8,t*.02)),b=n2(vec2(p.x*4.2-t*.11,p.y*5.6));v=(smoothstep(.22,.80,a)*.82+.16*b)*mid(p,w);`],
      ['Quiet sparkle', 'Every dot glows in its own time, and wide light moves over them all.', `float r1=hash(cell+3.1),r2=hash(cell*1.3+7.7);float m=smoothstep(.20,.82,n2(p*.95+vec2(t*.02,-t*.015)));v=(.10+.74*m)*(.42+.58*pow(.5+.5*sin(t*(.25+.35*r1)+r2*6.283),1.6))*mid(p,w)*1.1;`],
      ['Velvet', 'Broad, soft folds as in heavy cloth, over the whole window.', `vec2 k=warp(p*.95,1.9,t*.018);float f=.5+.5*sin(k.x*3.1+k.y*2.5+t*.06);v=(.09+.80*f*f*(3.-2.*f))*mid(p,w);`],
      ['Rising warmth', 'Warm air climbs slowly through the whole window.', `vec2 k=vec2(p.x*1.25+.5*(n2(vec2(p.x*1.3,p.y*1.2+t*.05))-.5),p.y*.95+t*.045);float f=n2(k)*.66+n2(k*2.05+3.)*.34;v=smoothstep(.20,.82,f+.12*(p.y-.5))*mid(p,w);`],
      ['Great sphere', 'The window lies on a huge ball, and the light moves round it.', `vec2 c=(p-vec2(w*.5,.5))/vec2(w*.5,.5)*.68;float z=sqrt(max(0.,1.-dot(c,c)));vec3 l=normalize(vec3(1.1*cos(t*.07),.95*sin(t*.07),.35));v=(.06+.92*pow(clamp(dot(vec3(c,z),l)*.5+.5,0.,1.),2.3))*mix(.8,1.,mid(p,w));`],
      ['Patchwork light', 'Wide light and dark places change over, like a slow chessboard without lines.', `vec2 k=warp(p,.35,t*.02);float a=sin(k.x*3.3+t*.06)*cos(k.y*3.9-t*.05);float b=sin(k.x*2.1-k.y*1.6+t*.045);v=(.46+.30*a+.14*b)*mid(p,w);`],
      ['Slow spiral', 'One very wide arm turns round the middle and fades at both sides.', `vec2 c=(p-vec2(w*.5,.5))*vec2(.74,1.);float r=length(c),g=atan(c.y,c.x);float s=.5+.5*cos(g-r*3.6+t*.09);v=(.10+.78*mix(.5,s,smoothstep(.0,.42,r)))*mid(p,w);`],
      ['Milk in tea', 'Light spreads in swirls so wide that no line is left.', `vec2 k=p*.9;vec2 a=vec2(n2(k+t*.018),n2(k+vec2(5.2,1.3)-t*.015));vec2 b=vec2(n2(k+a*1.9+vec2(1.7,9.2)),n2(k+a*1.9+vec2(8.3,2.8)+t*.014));v=smoothstep(.20,.80,n2(k+b*1.7)*.8+a.x*.2)*mid(p,w);`],
      ['Edge glow', 'Brighter towards every edge and softer towards the middle, always moving a little.', `vec2 c=(p/vec2(w,1.)-.5)*2.;float d=length(c*vec2(.92,.96))+.34*(n2(p*1.2+t*.03)-.5);v=.05+.86*smoothstep(.10,1.35,d+.10*sin(t*.18));`],
      ['Diagonal dusk', 'A long fade from one corner to the other that sways gently.', `float g=(p.x/w*.55+q.y*.45)+.20*(n2(p*1.1+t*.025)-.5)+.07*sin(t*.10);v=(.05+.90*pow(smoothstep(.02,1.02,g),1.15))*mix(.8,1.,mid(p,w));`],
    ],
  },
  {
    group: 'Nature and flow',
    ways: [
      ['Plasma', 'The slow, round waves of early computer art, without the loud colours.', `float s=sin(p.x*4.+t*.13)+sin(p.y*4.6-t*.11)+sin((p.x+p.y)*3.4+t*.09)+sin(length(p-vec2(w*(.5+.3*sin(t*.05)),.5+.3*cos(t*.04)))*7.5-t*.10);v=smoothstep(.22,.92,.5+.16*s)*.85*mid(p,w);`],
      ['Candle', 'A warm light below flickers a little and fills the room.', `float fl=.5+.22*n2(vec2(t*.55,1.))+.10*n2(vec2(t*1.3,7.));vec2 c=vec2(p.x-w*.5-.03*sin(t*.3),q.y+.12);float d=length(c*vec2(.60,1.));v=(1.05-.0*d)*exp(-d*d*(3.1-1.6*fl))*(.55+.55*fl)*.95;`],
      ['Whole aurora', 'Northern lights over the entire sky, soft and without a lower edge.', `float x=p.x+.35*(n2(vec2(p.x*1.1,t*.03))-.5)+.20*p.y;float f=n2(vec2(x*2.1+t*.02,p.y*.55+t*.025))*.7+n2(vec2(x*4.6-t*.03,p.y*.8))*.3;v=smoothstep(.26,.80,f)*(.35+.65*pow(1.-p.y,.7))*mix(.7,1.,mid(p,w));`],
      ['Sea from above', 'Long ocean waves seen from a plane, crossing at a small angle.', `vec2 k=p+.05*vec2(n2(p*2.+t*.03),n2(p*2.+6.-t*.03));float a=sin(dot(k,vec2(6.,15.))-t*.22),b=sin(dot(k,vec2(-5.,19.))-t*.17);float f=.5+.25*(a+b);v=pow(f,2.)*(.20+.68*n2(p*1.2+t*.02))*1.9*mid(p,w);`],
      ['Ink', 'Ink spreads from the edges in water and never quite settles.', `vec2 a=vec2(fbm(p*1.3+t*.02),fbm(p*1.3+vec2(5.2,1.3)-t*.018)),b=vec2(fbm(p*1.3+a*2.6+vec2(1.7,9.2)+t*.022),fbm(p*1.3+a*2.6+vec2(8.3,2.8)));float f=fbm(p*1.3+b*2.4);v=smoothstep(.38,.74,f+.34*rim(p,w,.25)-.16)*rim(p,w,.42)*1.1;`],
      ['Silk', 'Folds of cloth slide over each other in the corners.', `vec2 k=swirl(p*1.5,.55,t*.10);float f=.5+.5*sin(k.x*3.1+k.y*2.3+t*.08);v=(pow(f,3.)*.95+.10)*rim(p,w,.55)*1.1;`],
      ['Mist', 'Fog drifts along the bottom in two layers.', `float a=fbm(vec2(p.x*1.1-t*.035,p.y*2.3+t*.01)),b=fbm(vec2(p.x*1.9+t*.028,p.y*3.4-t*.012)+7.);v=smoothstep(.36,.9,a+.60-q.y*1.8)*.56+smoothstep(.42,.95,b+.5-q.y*2.1)*.42+smoothstep(.45,.95,b+.42-p.y*2.9)*.35;`],
      ['Breath', 'A soft frame of light that breathes in and out.', `float e=rim(p,w,.48+.13*sin(t*.35));v=e*e*(.18+1.0*fbm(p*1.6+vec2(t*.04,-t*.03)))*.92;`],
      ['Water light', 'The net of light that the sun draws on the bottom of a pool.', `vec2 k=p*2.3+.28*(vec2(n2(p*2.+t*.05),n2(p*2.+8.-t*.045))-.5);float a=1.-abs(2.*n2(k+t*.035)-1.),b=1.-abs(2.*n2(k*1.27+vec2(5.,2.)-t*.04)-1.);float c=max(pow(a,3.4),pow(b,3.4));v=(c*.9+.06)*rim(p,w,.38)*1.1;`],
      ['Breeze', 'Broad gusts of wind pass along the top and the bottom.', `float y=p.y+.07*sin(p.x*2.2-t*.10)+.04*sin(p.x*4.1+t*.07);float a=n2(vec2(p.x*1.1-t*.08,y*9.)),b=n2(vec2(p.x*1.9-t*.12+5.,y*17.));v=smoothstep(.34,.72,a*.65+b*.37)*smoothstep(.42,1.,abs(p.y-.5)*2.)*1.1;`],
    ],
  },
];
const all = new Map(WAYS.flatMap((g) => g.ways).map((w) => [w[0], w]));
export const WAY_NAMES: string[] = [...all.keys()];
export const wayOf = (name: string): Way => all.get(name) || WAYS[0].ways[0];
/** Square dots stand in straight rows. Round ones stand closer, every second row half a step aside. */
export const square = (way: Way) => /sq=1/.test(way[2]);

/** What the ways are written with. */
export const NOISE = `
vec2 grad(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);float a=6.2832*fract((p.x+p.y)*p.y*43.7);return vec2(cos(a),sin(a));}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);return .5+.72*mix(mix(dot(grad(i),f),dot(grad(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(grad(i+vec2(0,1)),f-vec2(0,1)),dot(grad(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y);}
float fbm(vec2 p){return n2(p)*.56+n2(mat2(.8,.6,-.6,.8)*p*2.02+19.)*.29+n2(mat2(.6,.8,-.8,.6)*p*4.1+47.)*.15;}
float soft(float d,float r){d/=r;return exp(-d*d);}
vec2 swirl(vec2 p,float k,float s){for(float i=1.;i<5.;i++){p.x+=k/i*sin(i*1.6*p.y+s+i);p.y+=k/i*cos(i*1.4*p.x-s*.8+i*2.);}return p;}
// Everything stays filled; towards the middle it only gets quieter, without a border.
float sq=0.,shift=-1.;
float bayer(vec2 c){float r=0.,k=.25;for(int i=0;i<3;i++){vec2 m=mod(c,2.);r+=k*(m.x<.5?(m.y<.5?0.:3.):(m.y<.5?2.:1.));c=floor(c*.5);k*=.25;}return r+.008;}
float mid(vec2 p,float w){vec2 c=(p/vec2(w,1.)-.5)*2.;return mix(.40,1.,smoothstep(.0,1.2,length(c)));}
vec2 warp(vec2 p,float k,float s){return p+k*(vec2(n2(p*.9+s),n2(p*.9+vec2(7.3,2.1)-s))-.5);}
// How near the edge: 0 in the middle, 1 at the border.
float rim(vec2 p,float w,float from){vec2 c=abs(p/vec2(w,1.)-.5)*2.;c*=c;float d=sqrt(sqrt(c.x*c.x+c.y*c.y));return smoothstep(from,1.06,d);}
`;
