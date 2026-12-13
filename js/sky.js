// Home hero artwork: a living engraving. A moon (dark) or sun (light) over a moving sea, drawn entirely
// by one WebGL fragment shader as carved lines. The pointer moves the moon; a click drops a ripple.
const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 res, moon, boat; uniform float dpr, t, R, hor, day, wide;
uniform vec3 drop[4]; uniform vec4 wave[5]; // direction * frequency, height, phase

float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+1.0), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }

// Carved line: the brighter L is, the thicker the line. Where lines crowd closer than pixels they melt into an even tone.
float carve(float c, float L, float gap){
  float g = c/gap, f = abs(fract(g) - 0.5) * 2.0, aa = 2.0/(gap*dpr), crowd = 0.0;
#ifdef GL_OES_standard_derivatives
  float w = fwidth(g); aa = clamp(2.0*w, 0.03, 1.0); crowd = smoothstep(0.3, 0.55, w);
#endif
  return mix(clamp((L - f)/aa + 0.5, 0.0, 1.0), min(L, 1.0), crowd) * smoothstep(0.0, 0.07, L);
}
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p-a, ba = b-a; return length(pa - ba*clamp(dot(pa,ba)/dot(ba,ba), 0.0, 1.0)); }
float tri(vec2 p, vec2 a, vec2 b, vec2 c){
  vec3 s = vec3((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x), (c.x-b.x)*(p.y-b.y)-(c.y-b.y)*(p.x-b.x), (a.x-c.x)*(p.y-c.y)-(a.y-c.y)*(p.x-c.x));
  return (all(greaterThanEqual(s, vec3(0))) || all(lessThanEqual(s, vec3(0)))) ? 1.0 : 0.0;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, res.y*dpr - gl_FragCoord.y) / dpr;
  vec3 paper = vec3(day), white = vec3(0.93,0.94,0.96), black = vec3(0.07);
  vec3 ink = mix(white, black, day);
  vec3 hot = mix(vec3(1.0,0.66,0.12), vec3(0.91,0.2,0.07), clamp((p.y - moon.y + R)/(2.0*R), 0.0, 1.0));
  vec3 col = paper;
  // Everything behind the text stays quiet, so the eye goes to the name, then the moon.
  float quiet = wide > 0.5 ? mix(0.13, 1.0, smoothstep(res.x*0.3, res.x*0.66, p.x)) : mix(1.0, 0.3, smoothstep(res.y*0.22, res.y*0.34, p.y));

  if (p.y < hor) {
    vec2 q = p - moon; float r = length(q), a = atan(q.y, q.x), out_ = max(0.0, r - R);
    if (day < 0.5) {
      // Halo: rings breathing outwards from the moon.
      float L = 0.5*exp(-out_/(R*0.85))*step(R+7.0, r);
      if (L*quiet > 0.004) col = mix(col, ink, carve(r + fbm(q*0.012 + vec2(t*0.05, 0.0))*26.0 - t*7.0, L, 10.0) * 0.34 * quiet);
      // Stars
      vec2 cell = floor(p/34.0), at = (cell + vec2(hash(cell), hash(cell+3.0)))*34.0;
      float tw = 0.55 + 0.45*sin(t*(0.6+hash(cell+9.0)*2.0) + hash(cell)*6.28);
      float star = smoothstep(1.3, 0.2, length(p-at)) * step(0.62, hash(cell+5.0)) * step(R*1.25, r);
      col = mix(col, ink, star*tw*quiet);
    } else {
      // Corona: engraved rays slowly turning.
      float n = noise(vec2(a*9.0, r*0.012 - t*0.35));
      float L = (0.25 + 0.75*n) * exp(-out_/(R*1.15)) * step(R+8.0, r);
      col = mix(col, hot, carve(a*120.0/6.28318 + t*0.35, L*0.85, 1.0) * quiet);
    }
    if (r < R) {
      vec2 d = q/R; vec3 n = vec3(d.x, -d.y, sqrt(max(0.0, 1.0 - dot(d,d))));
      // Tilt the sphere so the carved lines wrap around it.
      vec3 m = vec3(n.x*0.94 - n.y*0.34, n.x*0.34 + n.y*0.94, n.z);
      float lat = asin(clamp(m.y, -1.0, 1.0)), lon = atan(m.x, m.z) + t*0.06;
      float groove = lat*R*0.85 + n.z*R*0.3; // bowed lines, with no visible pole
      vec2 s = vec2(lon*1.6, lat*2.2);
      float land = fbm(s*1.7 + fbm(s*3.0));
      float edge = smoothstep(R, R-1.2, r);
      col = mix(col, paper, edge);
      if (day < 0.5) {
        float lit = clamp(dot(n, normalize(vec3(-0.55, 0.45, 0.7))), 0.0, 1.0);
        float L = 0.04 + pow(lit, 0.8) * smoothstep(0.2, 0.75, land) * 1.05 + pow(1.0-n.z, 3.0)*0.35;
        col = mix(col, ink, carve(groove + land*2.5, L, 5.4) * edge);
      } else {
        float boil = fbm(s*3.5 + vec2(t*0.18, -t*0.11) + fbm(s*5.0 - t*0.12));
        float L = clamp(0.3 + boil*0.9 + pow(1.0-n.z, 2.0)*0.35, 0.0, 0.96);
        col = mix(col, hot, carve(groove + boil*4.0, L, 6.5) * edge);
      }
    }
  } else {
    // Sea in perspective: swell, carved lines that bend with it, and the path of light.
    float dy = p.y - hor, f = res.y*0.9, z = f/(dy + 3.0);
    vec2 w = vec2((p.x - res.x*0.5)/f*z, z);
    float h = 0.0, gx = 0.0;
    for (int i=0;i<5;i++) {
      float k = length(wave[i].xy), a = wave[i].z * smoothstep(0.0, 1.0, 40.0/(z*k)), ph = dot(w, wave[i].xy) + wave[i].w;
      h += sin(ph)*a; gx += cos(ph)*a*wave[i].x/k*2.0;
    }
    for (int i=0;i<4;i++) {
      float age = t - drop[i].z;
      if (drop[i].z > 0.0 && age < 4.0) {
        float dd = length((p - drop[i].xy) * vec2(1.0, 2.6));
        float ring = sin(dd*0.16 - age*11.0) * exp(-age*1.1) * smoothstep(40.0, 0.0, abs(dd - age*120.0));
        h += ring*1.6; gx += ring;
      }
    }
    float depth = dy/(res.y - hor);
    float c = pow(dy, 0.82)*1.9 + h*5.0;
    float px = p.x - moon.x + gx*(14.0 + depth*34.0);
    float width = R*(0.5 + depth*0.75);
    float path = exp(-px*px/(width*width));
    float glint = smoothstep(-0.55, 0.75, h + 0.35*noise(vec2(p.x*0.06, c*0.7 - t*2.0)));
    float base = (0.13 + 0.2*smoothstep(0.1, 0.9, h)) * quiet * smoothstep(0.0, 14.0, dy);
    float light = path * (0.25 + 0.95*glint) * mix(1.0, 0.5, depth);
    float shore = smoothstep(1.0, 0.7, depth); // towards the page below, the lines thin out to nothing
    float m = carve(c, clamp(base + light*(wide > 0.5 ? 1.0 : quiet+0.3), 0.0, 1.0) * shore, 6.5);
    col = mix(col, day > 0.5 ? mix(black, hot, clamp(path*1.6, 0.0, 1.0)) : ink, m * mix(mix(0.5, 1.0, path), 1.0, 1.0-day) * mix(wide > 0.5 ? 0.4 : 0.7, 1.0, smoothstep(res.x*0.34, res.x*0.66, p.x)));
    col = mix(col, day > 0.5 ? black : ink, smoothstep(1.2, 0.0, abs(dy-1.0)) * 0.45 * quiet);
  }

  // A small paper boat riding the light: something to find, and it gives the moon its size.
  if (abs(p.x - boat.x) < 44.0 && abs(p.y - boat.y) < 44.0) {
    vec2 b = p - boat; float tilt = sin(t*0.9)*0.09;
    b = vec2(b.x*cos(tilt) - b.y*sin(tilt), b.x*sin(tilt) + b.y*cos(tilt)) / (wide > 0.5 ? 1.25 : 0.85);
    float hull = max(tri(b, vec2(-26,0), vec2(26,0), vec2(13,10)), tri(b, vec2(-26,0), vec2(13,10), vec2(-13,10)));
    float sail = max(tri(b, vec2(-13,0), vec2(0,-24), vec2(0,0)), tri(b, vec2(0,0), vec2(0,-24), vec2(13,0)));
    if (hull + sail > 0.0) col = paper;
    float line = min(min(seg(b,vec2(-26,0),vec2(26,0)), seg(b,vec2(26,0),vec2(13,10))), min(seg(b,vec2(13,10),vec2(-13,10)), seg(b,vec2(-13,10),vec2(-26,0))));
    line = min(line, min(min(seg(b,vec2(-13,0),vec2(0,-24)), seg(b,vec2(0,-24),vec2(13,0))), seg(b,vec2(0,-24),vec2(0,0))));
    col = mix(col, ink, smoothstep(1.3, 0.4, line));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

// Five crossing swells, each steeper and shorter than the last.
const SWELL = [[0.3303, 0.9439], [-0.8006, 0.5992], [-0.8125, -0.583], [0.3112, -0.9503], [0.9999, 0.0106]].map(([x, y], i) => { const k = 2.2 * 1.62 ** i; return { x: x * k, y: y * k, high: 0.55 * 0.68 ** i, speed: Math.sqrt(k) * 1.1 }; });

export function Sky(hero) {
  const wrap = document.createElement('div');
  wrap.className = 'sky';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'motion';
  wrap.append(canvas, button);

  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) { button.remove(); return wrap; } // no WebGL: the page simply has no artwork
  const U = {};
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s)); return s; };
  const setup = () => {
    gl.getExtension('OES_standard_derivatives');
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['res', 'moon', 'boat', 'dpr', 't', 'R', 'hor', 'day', 'wide', 'drop[0]', 'wave[0]']) U[n] = gl.getUniformLocation(prog, n);
  };
  setup();

  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // calmer: slower, and no rising intro
  let playing = true;
  try { playing = localStorage.getItem('motion') !== 'off'; } catch {}
  let W = 0, H = 0, dpr = 1, t = 20, last = 0, raf = 0, rise = calm ? 1 : 0, dropAt = 0;
  let home = { x: 0, y: 0, R: 0, hor: 0 }, moon = { x: 0, y: 0 }, target = { x: 0, y: 0 };
  const drops = new Float32Array(12), waves = new Float32Array(20);
  let sharp = 1, slow = 0; // drops the resolution a little if this machine can't keep up

  const draw = () => {
    if (!W) return;
    const ease = 1 - (1 - rise) ** 3;
    const y = moon.y + (1 - ease) * (home.hor - moon.y + home.R * 0.7);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, W, H); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.t, t);
    gl.uniform2f(U.moon, moon.x, y); gl.uniform1f(U.R, home.R); gl.uniform1f(U.hor, home.hor);
    gl.uniform2f(U.boat, moon.x + Math.sin(t * 0.13) * home.R * 0.25, home.hor + (H - home.hor) * 0.36 + Math.sin(t * 1.3) * 2.5);
    gl.uniform1f(U.day, root.dataset.theme === 'light' ? 1 : 0); gl.uniform1f(U.wide, W >= 900 ? 1 : 0);
    SWELL.forEach((s, i) => waves.set([s.x, s.y, s.high, (t * s.speed) % (Math.PI * 2)], i * 4));
    gl.uniform4fv(U['wave[0]'], waves); gl.uniform3fv(U['drop[0]'], drops);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const loop = (now) => {
    if (!canvas.isConnected) { stop(); return; } // left the home page
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    if (dt < 0.03 || canvas.getBoundingClientRect().bottom < 0) return; // ~30fps, idle when scrolled past
    slow = dt > 0.045 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && sharp > 0.55) { sharp *= 0.8; slow = 0; fit(); }
    last = now; t += dt * (calm ? 0.6 : 1); rise = Math.min(1, rise + dt / 2.6);
    moon.x += (target.x - moon.x) * Math.min(1, dt * 2.2); moon.y += (target.y - moon.y) * Math.min(1, dt * 2.2);
    draw();
  };
  const run = () => {
    cancelAnimationFrame(raf); raf = 0;
    button.textContent = playing ? 'Pause' : 'Play';
    button.setAttribute('aria-label', `${button.textContent} background animation`);
    if (playing) { last = performance.now(); raf = requestAnimationFrame(loop); } else { rise = 1; draw(); }
  };

  const fit = () => { dpr = Math.min(1.5, devicePixelRatio || 1) * sharp; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); };
  const size = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; fit();
    home = W >= 900
      ? { x: W * 0.72, y: H * 0.39, R: Math.min(W * 0.14, H * 0.27), hor: H * 0.78 }
      : { x: W * (H < 470 ? 0.8 : 0.7), y: H * 0.19, R: Math.min(W * 0.2, H * 0.13), hor: H * 0.83 }; // short screens: further right, clear of the name
    hero.style.setProperty('--hor', `${home.hor}px`); // the text stays above the water line
    moon = { x: home.x, y: home.y }; target = { x: home.x, y: home.y };
    run(); draw();
  });
  const theme = new MutationObserver(() => { if (!canvas.isConnected) { stop(); return; } if (playing && !calm) rise = 0; draw(); }); // the other one rises
  const stop = () => { cancelAnimationFrame(raf); size.disconnect(); theme.disconnect(); };
  // The computer's graphics driver can restart and wipe the canvas: draw everything again when it's back.
  canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); cancelAnimationFrame(raf); });
  canvas.addEventListener('webglcontextrestored', () => { setup(); run(); draw(); });
  size.observe(canvas);
  theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  const spot = (ev) => { const b = canvas.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
  hero.addEventListener('pointermove', (ev) => { // hold the moon: it drifts after the pointer, staying clear of the text
    const s = spot(ev);
    target = { x: home.x + (s.x / W - 0.72) * W * 0.22, y: home.y + Math.max(-0.5, Math.min(0.7, (s.y - home.y) / H)) * H * 0.22 };
  });
  hero.addEventListener('pointerleave', () => { target = { x: home.x, y: home.y }; });
  hero.addEventListener('pointerdown', (ev) => {
    const s = spot(ev);
    if (ev.target.closest('a, button') || s.y < home.hor) return;
    drops.set([s.x, s.y, t], dropAt); dropAt = (dropAt + 3) % 12;
  });
  button.addEventListener('click', () => {
    playing = !playing;
    try { localStorage.setItem('motion', playing ? 'on' : 'off'); } catch {}
    run();
  });
  return wrap;
}
