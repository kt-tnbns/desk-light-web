// A small WebGL model of the desk. It mirrors the real lights, sensor and schedule.
// Scene.update(state) feeds it, Scene.camera(t) moves along the camera stops,
// Scene.hit(x, y) says which light is under a tap. It draws only while something changes.
const Scene = (() => {
  const canvas = document.getElementById('gl');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;

  // ---------- geometry ----------
  const V = [];
  const M = { desk: 0, metal: 1, screen: 2, floor: 3, wall: 4, bar: 5, strip: 7, ceramic: 8, dark: 9, dial: 10, pulse: 11, paper: 12, fabric: 20, chairMetal: 21 };
  const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, k) => a.map(v => v * k);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = a => mul(a, 1 / (Math.hypot(...a) || 1));
  const vert = (p, n, m) => V.push(...p, ...n, m);
  const quad = (p, n, m) => { for (const i of [0, 1, 2, 0, 2, 3]) vert(p[i], n[i], m); };

  // Box with rounded edges: points on a cube, pulled in to radius r around an inner box.
  function box(c, size, m, r = 0.004) {
    const h = size.map(v => v / 2);
    const cuts = h.map(v => [-v, -v + r * 0.3, -v + r, v - r, v - r * 0.3, v]);
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const u = (a + 1) % 3, w = (a + 2) % 3;
      const at = (i, j) => {
        const q = []; q[a] = s * h[a]; q[u] = cuts[u][i]; q[w] = cuts[w][j];
        const inner = q.map((v, k) => Math.max(-(h[k] - r), Math.min(h[k] - r, v)));
        const n = norm(sub(q, inner));
        return [add(add(inner, mul(n, r)), c), n];
      };
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        quad(q.map(v => v[0]), q.map(v => v[1]), m);
      }
    }
  }
  // Surface of revolution around the axis from `o` along `dir`; profile = [radius, distance].
  function lathe(o, dir, profile, m, seg = 40) {
    const y = norm(dir), x = norm(cross(Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y)), z = cross(x, y);
    const around = (r, h, t) => add(o, add(mul(y, h), add(mul(x, r * Math.cos(t)), mul(z, r * Math.sin(t)))));
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, h0] = profile[k], [r1, h1] = profile[k + 1];
      const nr = h1 - h0, nh = r0 - r1;
      const nn = t => norm(add(mul(y, nh), add(mul(x, nr * Math.cos(t)), mul(z, nr * Math.sin(t)))));
      for (let i = 0; i < seg; i++) {
        const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2;
        quad([around(r0, h0, a), around(r1, h1, a), around(r1, h1, b), around(r0, h0, b)], [nn(a), nn(a), nn(b), nn(b)], m);
      }
    }
  }
  const tube = (a, b, r, m, seg = 20) => { const L = Math.hypot(...sub(b, a)); lathe(a, sub(b, a), [[0, 0], [r, 0], [r, L], [0, L]], m, seg); };

  const BAR = [0.12, 1.352, -0.135], SENSOR = [0.12, 0.845, -0.2], DIAL = [0.66, 1.6, -0.575];
  quad([[-6, 0, -0.6], [6, 0, -0.6], [6, 0, 6], [-6, 0, 6]], Array(4).fill([0, 1, 0]), M.floor);
  quad([[-6, 0, -0.6], [6, 0, -0.6], [6, 4, -0.6], [-6, 4, -0.6]], Array(4).fill([0, 0, 1]), M.wall);
  box([0, 0.735, 0], [1.7, 0.035, 0.76], M.desk, 0.008);
  box([-0.78, 0.36, 0], [0.035, 0.715, 0.66], M.desk);
  box([0.78, 0.36, 0], [0.035, 0.715, 0.66], M.desk);
  // monitor
  box([0.12, 1.12, -0.185], [0.84, 0.42, 0.022], M.dark, 0.006);
  quad([[-0.292, 0.918, -0.1735], [0.532, 0.918, -0.1735], [0.532, 1.322, -0.1735], [-0.292, 1.322, -0.1735]], Array(4).fill([0, 0, 1]), M.screen);
  box([0.12, 0.87, -0.215], [0.05, 0.25, 0.018], M.metal);
  box([0.12, 0.759, -0.2], [0.24, 0.01, 0.17], M.metal, 0.004);
  // light bar and its clamp
  tube([-0.13, 1.352, -0.15], [0.37, 1.352, -0.15], 0.0125, M.metal, 28);
  box([0.12, 1.339, -0.143], [0.47, 0.006, 0.012], M.bar, 0.002);
  box([0.12, 1.35, -0.19], [0.055, 0.03, 0.06], M.metal, 0.006);
  // LED strip along the back edge of the desk, facing the wall
  box([0, 0.735, -0.384], [1.6, 0.01, 0.006], M.strip, 0.002);
  // things on the desk
  box([0.1, 0.762, 0.17], [0.36, 0.014, 0.12], M.dark, 0.005);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 13; k++) box([-0.062 + k * 0.027, 0.771, 0.129 + r * 0.027], [0.023, 0.007, 0.023], M.metal, 0.0025);
  box([0.4, 0.765, 0.18], [0.058, 0.022, 0.1], M.ceramic, 0.0105);
  lathe([0.64, 0.753, 0.02], [0, 1, 0], [[0, 0], [0.03, 0], [0.038, 0.012], [0.04, 0.085], [0.036, 0.085], [0.034, 0.02], [0, 0.018]], M.ceramic, 48);
  box([-0.55, 0.764, 0.2], [0.17, 0.022, 0.23], M.paper, 0.003);
  box([-0.545, 0.784, 0.195], [0.15, 0.016, 0.21], M.dark, 0.003);
  // distance sensor: a small round dot on the monitor stand
  lathe([SENSOR[0], SENSOR[1], -0.207], [0, 0, 1], [[0.009, 0], [0.009, 0.002], [0.0075, 0.004], [0.004, 0.0055], [0, 0.006]], M.ceramic, 32);
  // wall dial
  lathe(DIAL, [0, 0, 1], [[0.205, -0.02], [0.205, 0.008], [0.2, 0.012], [0, 0.012]], M.dial, 96);
  // chair, modelled around x=0 z=0 and moved in the vertex shader
  box([0, 0.47, 0], [0.5, 0.075, 0.48], M.fabric, 0.034);
  box([0, 0.79, 0.24], [0.46, 0.44, 0.06], M.fabric, 0.029);
  for (const s of [-1, 1]) { tube([s * 0.16, 0.45, 0.22], [s * 0.16, 0.68, 0.255], 0.009, M.chairMetal, 14); }
  tube([0, 0.09, 0], [0, 0.44, 0], 0.022, M.chairMetal);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + 0.3; tube([0, 0.085, 0], [0.27 * Math.sin(a), 0.05, 0.27 * Math.cos(a)], 0.012, M.chairMetal, 12); lathe([0.27 * Math.sin(a), 0.026, 0.27 * Math.cos(a) - 0.012], [0, 0, 1], [[0, 0], [0.026, 0], [0.026, 0.024], [0, 0.024]], M.chairMetal, 18); }
  const solid = V.length / 7;
  // three sensor pulses: flat rings; normal.x = ring index, normal.y = edge
  for (let k = 0; k < 3; k++) for (let i = 0; i < 64; i++) {
    const a = i / 64 * 6.2832, b = (i + 1) / 64 * 6.2832, p = (t, e) => [[Math.cos(t), Math.sin(t), 0], [k, e, 0]];
    const q = [p(a, 0), p(b, 0), p(b, 1), p(a, 1)];
    quad(q.map(v => v[0]), q.map(v => v[1]), M.pulse);
  }
  const total = V.length / 7;

  // ---------- shaders ----------
  const vs = `
attribute vec3 p,n;attribute float m;
uniform mat4 vp;uniform vec3 chair;uniform vec4 pulse;
varying vec3 P,N;varying float I;varying float A;
void main(){
  P=p;N=n;I=m;A=1.;
  if(m>19.5){
    float s=sin(chair.z),c=cos(chair.z);
    P.xz=mat2(c,-s,s,c)*P.xz+chair.xy;N.xz=mat2(c,-s,s,c)*N.xz;
  }else if(m>10.5&&m<11.5){
    float t=fract(pulse.x+n.x/3.);
    float r=.02+.2*t*pulse.y+n.y*.011;
    P=vec3(.12+p.x*r,.845+p.y*r+t*.09,-.17+t*pulse.y);
    A=pulse.z*(1.-t)*smoothstep(0.,.08,t);N=vec3(0,0,1);
  }
  gl_Position=vp*vec4(P,1.);
}`;
  const fs = `
precision highp float;
varying vec3 P,N;varying float I;varying float A;
uniform vec3 eye,barCol,lampCol,bc[7],bh[7];uniform vec4 dial;uniform float screenOn;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
bool slab(vec3 o,vec3 d,vec3 c,vec3 h,out float t){
  vec3 k=1./d,a=(c-h-o)*k,b=(c+h-o)*k,l=min(a,b),g=max(a,b);
  t=max(max(l.x,l.y),l.z);float f=min(min(g.x,g.y),g.z);
  return f>max(t,0.);
}
float seen(vec3 o,vec3 to){
  vec3 d=to-o+vec3(1e-5);float t;
  for(int i=0;i<7;i++)if(slab(o,d,bc[i],bh[i],t)&&t<1.&&t>-.02)return 0.;
  return 1.;
}
// Light from the whole strip, integrated exactly so the wall glow has no hot spots.
float strip(vec3 p,vec3 n){
  vec3 D=vec3(0.,.735-p.y,-.392-p.z);float h=dot(D,D)+.0012,a=-.8-p.x,b=.8-p.x,ra=sqrt(h+a*a),rb=sqrt(h+b*b);
  return max(0.,dot(n,D)/h*(b/rb-a/ra)-n.x*(1./rb-1./ra));
}
vec3 lights(vec3 p,vec3 n,float jit){
  vec3 o=p+n*.006,c=vec3(0);
  if(barCol.r+barCol.b>.002)for(int i=0;i<5;i++){
    vec3 q=vec3(.12+(float(i)-2.+jit)*.094,1.331,-.128),l=q-o;float d2=dot(l,l);l/=sqrt(d2);
    float e=max(0.,dot(-l,vec3(0.,-.94,.34))),f=max(0.,dot(n,l))*e/(d2+.03);
    if(f>.003)c+=barCol*f*.15*seen(o,q);
  }
  if(lampCol.r>.002){
    float f=strip(o,n);
    if(f>.004){
      float k=0.;
      for(int i=0;i<3;i++)k+=seen(o,vec3(clamp(p.x+(float(i)-1.+jit)*.12,-.79,.79),.735,-.392));
      c+=lampCol*f*k*.14;
    }
  }
  // dim evening light from a window on the left, plus light bounced around the room
  c+=vec3(.17,.175,.19)*max(0.,dot(n,normalize(vec3(-.55,.6,.65))))*.55;
  c+=(vec3(.042,.042,.046)+barCol*.05+lampCol*.05)*(.65+.35*n.y);
  return c;
}
float glint(vec3 o,vec3 r,float w){
  // how close the reflected ray passes to the glowing strip of the light bar
  float t=(-.135-o.z)/r.z;if(t<0.)return 0.;vec3 q=o+r*t;
  float dx=max(0.,abs(q.x-.12)-.235),dy=q.y-1.338;
  return exp(-(dx*dx+dy*dy)/(w*w));
}
vec3 mirror(vec3 o,vec3 r){
  float best=1e3,t;int hit=-1;
  for(int i=0;i<7;i++)if(slab(o,r+vec3(1e-5),bc[i],bh[i],t)&&t>.001&&t<best){best=t;hit=i;}
  if(hit==1)return mix(vec3(.006),vec3(.04,.04,.044),screenOn);
  if(hit>=0)return vec3(.008);
  vec3 c=vec3(.014)+(barCol+lampCol)*.02;
  if(r.z<-.01){vec3 q=o+r*((-.6-o.z)/r.z);c+=lampCol*.10*strip(q,vec3(0,0,1))*.42;}  // the lit wall
  return c;
}
void main(){
  vec3 n=normalize(N),v=normalize(eye-P),base=vec3(.1),c;
  float jit=hash(gl_FragCoord.xy)-.5,gloss=0.,w=.03,spec=0.;
  if(dot(n,v)<0.)n=-n;
  if(I<.5){base=vec3(.016,.016,.018);gloss=1.;w=.016;}
  else if(I<1.5){base=vec3(.20,.20,.21);gloss=.6;w=.07;}
  else if(I<2.5){base=vec3(.008);gloss=.7;w=.03;}
  else if(I<3.5){base=vec3(.045,.044,.045);gloss=.28;w=.12;}
  else if(I<4.5){
    base=vec3(.10,.10,.104);
    float far=clamp(1.-length(eye-P)*.16,0.,1.),x=fract(P.x/.075)*2.-1.;
    n=normalize(vec3(x*.85*far,0.,1.));base*=mix(1.,.45+.55*smoothstep(1.,.75,abs(x)),far);
  }
  else if(I<5.5){gl_FragColor=vec4(pow(min(vec3(1),vec3(.05)+barCol*2.2),vec3(.4545)),1);return;}
  else if(I<7.5){gl_FragColor=vec4(pow(min(vec3(1),vec3(.06)+lampCol*2.),vec3(.4545)),1);return;}
  else if(I<8.5){base=vec3(.30,.30,.31);gloss=.25;w=.09;}
  else if(I<9.5){base=vec3(.022,.022,.024);gloss=.35;w=.06;}
  else if(I<10.5){base=vec3(.022,.022,.024);gloss=.3;w=.08;}
  else if(I<11.5){gl_FragColor=vec4(vec3(1.,.86,.68)*A,A);return;}
  else if(I<12.5)base=vec3(.34,.33,.32);
  else if(I<20.5)base=vec3(.17,.17,.18)*(.88+.12*hash(floor(P.xy*420.)));
  else{base=vec3(.17,.17,.18);gloss=.5;w=.09;}
  c=base*lights(P,n,jit);
  if(gloss>0.){
    vec3 r=reflect(-v,n);float f=gloss*(.05+.95*pow(1.-max(0.,dot(n,v)),5.));
    vec3 o=P+n*.004;
    if(I<.5||I>1.5&&I<3.5)c+=mirror(o,r)*f*3.;
    if(r.z<0.)c+=barCol*glint(o,r,w)*(f+.04*gloss)*2.4;
  }
  if(I>1.5&&I<2.5){
    vec2 q=(P.xy-vec2(.12,1.12))/vec2(.41,.2);
    c+=screenOn*mix(vec3(.03,.032,.04),vec3(.30,.31,.35),smoothstep(-1.1,1.3,q.y+.45*sin(q.x*1.7+.6)))*.2;
  }
  if(I>9.5&&I<10.5&&N.z>.9){
    vec2 q=P.xy-vec2(.66,1.6);float r=length(q),a=fract(atan(q.x,q.y)/6.28318+1.);
    float in_=dial.x<dial.y?step(dial.x,a)*step(a,dial.y):max(step(dial.x,a),step(a,dial.y));
    float px=length(eye-P)*.0011;
    float ring=smoothstep(.013+px,.013-px,abs(r-.165));
    vec3 lit=vec3(1.,.74,.45);
    c+=ring*mix(vec3(.04),lit*.95,in_*dial.w);
    c+=lit*in_*dial.w*.10*exp(-abs(r-.165)*26.);
    float k=abs(fract(a*24.+.5)-.5)/24.*6.283*r,major=step(abs(fract(a*4.+.5)-.5),.03);
    c+=smoothstep(.0014+px,.0014-px,k)*step(mix(.137,.126,major),r)*step(r,.145)*vec3(.5,.42,.34);
    if(dial.z>=0.){
      float t=dial.z*6.28318;vec2 d=vec2(sin(t),cos(t));float along=dot(q,d),side=abs(dot(q,vec2(d.y,-d.x)));
      c+=smoothstep(.0028+px,.0028-px,side)*step(-.02,along)*step(along,.135)*vec3(.95,.87,.76);
    }
    c+=smoothstep(.009+px,.009-px,r)*vec3(.7,.6,.5);
  }
  float fog=smoothstep(2.2,5.5,length(P.xz-vec2(0.,.2)));
  c=mix(c,vec3(.0022),fog);
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(.4545))+(hash(gl_FragCoord.xy+7.)-.5)/255.*1.6;
  gl_FragColor=vec4(c,1);
}`;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
  [['p', 3, 0], ['n', 3, 12], ['m', 1, 24]].forEach(([name, size, off]) => {
    const l = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 28, off);
  });
  const U = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(prog, k) });
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE);

  // ---------- camera ----------
  // One stop per [data-cam] section: eye, target.
  const STOPS = [
    [[1.35, 1.62, 2.15], [0.06, 0.98, 0.0]],
    [[0.78, 1.17, 0.78], [0.08, 1.14, -0.14]],
    [[1.5, 1.2, 1.2], [0.12, 0.83, 0.12]],
    [[0.34, 1.54, 0.6], [0.64, 1.575, -0.57]],
    [[-1.75, 1.75, 2.3], [0.08, 0.92, 0.0]],
  ];
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const goal = { t: 0, bar: 0, warm: 0.3, lamp: 0, z: 1.3, x: 0.25, turn: 0.9, start: 0, end: 1, sched: 0.35, reach: 1.2, screen: 0, px: 0, py: 0 };
  const cur = { ...goal };
  let now = -1, matrix = null, last = 0, running = false, phase = 0, visible = true, scale = Math.min(devicePixelRatio || 1, 2), slow = 0;

  function viewProjection(eye, target, aspect) {
    const f = norm(sub(target, eye)), s = norm(cross(f, [0, 1, 0])), u = cross(s, f);
    // Keep the subject inside narrow stages by widening the lens.
    const half = 0.36 * Math.max(1, 1.12 / aspect), k = 1 / Math.tan(half), n = 0.05, r = 20;
    const P = [k / aspect, k, (r + n) / (n - r), 2 * r * n / (n - r)];
    const tr = [-dot(s, eye), -dot(u, eye), dot(f, eye)], out = [];
    for (let c = 0; c < 4; c++) {
      const [a, b, z] = c < 3 ? [s[c], u[c], -f[c]] : tr;
      out.push(P[0] * a, P[1] * b, P[2] * z + (c === 3 ? P[3] : 0), -z);
    }
    return out;
  }
  // Light colour from warm amber to cool white.
  const tint = w => [1, 0.62 + 0.30 * w, 0.28 + 0.66 * w];

  function draw() {
    const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.03, 0.03, 0.03, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const i = Math.min(STOPS.length - 2, Math.floor(cur.t)), f = Math.min(1, cur.t - i), mix = (a, b) => a.map((v, k) => v + (b[k] - v) * f);
    let eye = mix(STOPS[i][0], STOPS[i + 1][0]);
    const target = mix(STOPS[i][1], STOPS[i + 1][1]);
    // Swing around instead of cutting straight through the desk.
    eye = add(eye, [0, Math.sin(f * Math.PI) * 0.12, Math.sin(f * Math.PI) * 0.3]);
    eye = add(eye, [cur.px * 0.12, cur.py * 0.07, 0]);
    matrix = viewProjection(eye, target, w / h);
    gl.uniformMatrix4fv(U.vp, false, matrix);
    gl.uniform3fv(U.eye, eye);
    gl.uniform3fv(U.barCol, mul(tint(cur.warm), cur.bar));
    gl.uniform3fv(U.lampCol, mul([1, 0.76, 0.5], cur.lamp));
    gl.uniform3f(U.chair, cur.x, cur.z, cur.turn);
    gl.uniform4f(U.dial, cur.start, cur.end, now, cur.sched);
    gl.uniform1f(U.screenOn, cur.screen);
    const pulse = Math.max(0, 1 - Math.abs(cur.t - 2) * 2.2);
    gl.uniform4f(U.pulse, phase, cur.reach, pulse, 0);
    const boxes = [[[0, 0.735, 0], [0.848, 0.016, 0.378]], [[0.12, 1.12, -0.186], [0.418, 0.208, 0.009]], [[-0.78, 0.36, 0], [0.016, 0.35, 0.328]], [[0.78, 0.36, 0], [0.016, 0.35, 0.328]],
      [[cur.x, 0.47, cur.z], [0.23, 0.03, 0.22]], [[cur.x + 0.24 * Math.sin(cur.turn), 0.79, cur.z + 0.24 * Math.cos(cur.turn)], [0.21, 0.2, 0.024]], [[0.1, 0.76, 0.17], [0.178, 0.006, 0.058]]];
    gl.uniform3fv(U.bc, boxes.flatMap(b => b[0]));
    gl.uniform3fv(U.bh, boxes.flatMap(b => b[1]));
    gl.disable(gl.BLEND); gl.depthMask(true);
    gl.drawArrays(gl.TRIANGLES, 0, solid);
    if (pulse > 0) { gl.enable(gl.BLEND); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, solid, total - solid); }
    gl.depthMask(true);
    return pulse > 0;
  }
  function frame(time) {
    const dt = Math.max(0, Math.min(0.05, (time - last) / 1000)), raw = time - last;
    last = time;
    let moving = false;
    const rate = { t: 7, bar: 6, lamp: 6, warm: 6, screen: 3, px: 4, py: 4 };
    for (const k in goal) {
      const d = goal[k] - cur[k];
      if (Math.abs(d) < 0.0008 || still.matches) cur[k] = goal[k];
      else { cur[k] += d * (1 - Math.exp(-dt * (rate[k] || 3))); moving = true; }
    }
    if (!still.matches) phase = (phase + dt * 0.45) % 1;
    const pulsing = draw() && !still.matches;
    // Slow phone: lower the resolution rather than drop frames.
    if (raw > 26 && raw < 200) { if (++slow > 14 && scale > 0.75) { scale *= 0.8; slow = 0; } } else if (slow > 0) slow -= 0.5;
    if ((moving || pulsing) && visible && !document.hidden) requestAnimationFrame(frame);
    else running = false;
  }
  const wake = () => { if (!running && visible && !document.hidden) { running = true; last = performance.now(); requestAnimationFrame(frame); } };

  new ResizeObserver(wake).observe(canvas);
  new IntersectionObserver(e => { visible = e[0].isIntersecting; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', () => { document.body.classList.add('flat'); visible = false; });
  if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => {
    if (still.matches) return;
    goal.px = e.clientX / innerWidth * 2 - 1; goal.py = 1 - e.clientY / innerHeight * 2; wake();
  });

  const project = p => {
    const m = matrix, c = i => m[i] * p[0] + m[i + 4] * p[1] + m[i + 8] * p[2] + m[i + 12], w = c(3);
    return w <= 0 ? null : [(c(0) / w + 1) / 2 * canvas.clientWidth, (1 - c(1) / w) / 2 * canvas.clientHeight];
  };
  return {
    tint: w => `rgb(${tint(w).map(v => Math.round(255 * Math.pow(v, 0.55))).join(' ')})`,
    camera(t) { goal.t = Math.max(0, Math.min(STOPS.length - 1, t)); wake(); },
    light(level, warm) { if (level !== null) goal.bar = level; if (warm !== null) goal.warm = warm; wake(); },
    update(s) {
      const c = s.cfg, d = s.cm < 0 ? 1.3 : Math.min(1.3, s.cm / 100);
      goal.lamp = s.desk ? 1 : 0;
      goal.screen = s.seated ? 1 : 0;
      goal.z = s.seated ? Math.max(0.55, Math.min(0.95, d + 0.06)) : 1.12;
      goal.reach = s.seated ? goal.z + 0.32 : Math.max(0.2, d);
      goal.x = s.seated ? 0.12 : 0.3;
      goal.turn = s.seated ? 0 : 0.95;
      goal.start = c.sched ? c.start / 1440 : 0;
      goal.end = c.sched ? c.end / 1440 : 1;
      goal.sched = c.sched ? 1 : 0.3;
      const minute = s.clock ? ((s.clock + 25200) % 86400) / 86400 : -1;
      now = minute;
      wake();
    },
    hit(x, y) {
      if (!matrix) return null;
      let best = null, near = 46;
      const reach = (name, points) => { for (const p of points) { const q = project(p); if (q) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < near) { near = d; best = name; } } } };
      reach('desk', [-0.8, -0.65, -0.5, -0.35, 0.6, 0.7, 0.8].flatMap(x => [[x, 0.76, -0.38], [x, 0.9, -0.59]]));
      reach('bar', [-0.24, -0.12, 0, 0.12, 0.24].map(o => [BAR[0] + o, BAR[1], BAR[2]]));
      return best;
    },
  };
})();
