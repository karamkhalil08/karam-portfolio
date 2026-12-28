/* The 3D world behind the page: a red and black liquid, and one planet that changes with every section.
   js/story.js decides where the planet is and what it is doing. Needs vendor/three.min.js. */
(function () {
  'use strict';
  const T = window.THREE, D = document, $ = s => D.querySelector(s), RAD = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, smooth = k => k * k * (3 - 2 * k);
  const random = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const ll = (lon, lat, r = 1) => new T.Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD) * r, Math.sin(lat * RAD) * r, Math.cos(lat * RAD) * Math.cos(lon * RAD) * r);
  const AMMAN = [35.93, 31.95], WEDGE = 108; // 108 degrees is 30% of a full turn
  const MONO = '"Spline Sans Mono",Consolas,monospace', FACE = '"Anybody","Alexandria",sans-serif';

  /* ---------- 1. the liquid: black rippling through red ---------- */
  const SILK = `
    vec2 silk(vec2 p, float t) {
      for (int i = 1; i < 7; i++) { float k = float(i);
        p += .62 / k * sin(k * 1.25 * p.yx + t * (.16 + .035 * k) + vec2(1.7, 2.9) * k); }
      return p;
    }`;
  function liquid(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    const P = gl.createProgram();
    gl.attachShader(P, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID<<1&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'));
    gl.attachShader(P, make(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float; out vec4 o; uniform vec2 R, M; uniform float t, scroll, red, stir;
      ${SILK}
      float height(vec2 p) { vec2 q = silk(p, t); return .5 + .5 * sin(q.x * 1.15 + q.y * .85); }
      void main() {
        vec2 u = (gl_FragCoord.xy - .5 * R) / min(R.y, R.x * 1.5), m = u - M;
        float d = length(m);
        u += m * stir * .55 * exp(-d * d * 9.) * sin(d * 16. - t * 5.);
        vec2 p = u * 1.55 + vec2(scroll * .12, -scroll * .55); float e = .012;
        float h = height(p), hx = height(p + vec2(e, 0)), hy = height(p + vec2(0, e));
        vec3 n = normalize(vec3(h - hx, h - hy, e * 1.5));
        float band = smoothstep(.62 - red * .62, 1.06 - red * .6, h);
        float light = clamp(dot(n, normalize(vec3(-.5, .65, .55))), 0., 1.), edge = pow(1. - n.z, 2.);
        vec3 ink = mix(vec3(.016, .006, .009), vec3(.09, .012, .018), light), blood = mix(vec3(.17, .0, .012), vec3(.80, .035, .055), light);
        vec3 c = mix(ink, blood, band);
        c += vec3(.95, .12, .10) * pow(light, 14.) * (.10 + .22 * band) + vec3(.5, .01, .02) * edge * .16;
        c *= 1. - .35 * dot(u, u);
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 200.;
        o = vec4(c, 1);
      }`));
    gl.linkProgram(P); gl.useProgram(P);
    const U = {}; ['R', 'M', 't', 'scroll', 'red', 'stir'].forEach(k => { U[k] = gl.getUniformLocation(P, k); });
    return {
      size(w, h) { const k = Math.min(1, 900 / Math.max(w, h)) * 1; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); gl.viewport(0, 0, canvas.width, canvas.height); },
      draw(t, scroll, red, mx, my, stir) { gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform2f(U.M, mx, my); gl.uniform1f(U.t, t); gl.uniform1f(U.scroll, scroll); gl.uniform1f(U.red, red); gl.uniform1f(U.stir, stir); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    };
  }

  /* ---------- 2. the planet ---------- */
  const LIGHT = `
    vec3 studio(vec3 d) { // what a glossy surface reflects: one long softbox, one red wall, darkness
      float key = smoothstep(.10, .0, abs(d.y - .62 - d.x * .22)) * smoothstep(-.95, -.3, d.x) * smoothstep(.75, .15, d.x) * smoothstep(-.1, .3, d.z);
      float wall = smoothstep(.2, 1., d.x) * smoothstep(-.8, .2, d.y);
      float low = smoothstep(-.35, -.95, d.y);
      return vec3(1., .93, .9) * key * 1.25 + vec3(.95, .05, .06) * wall * .75 + vec3(.6, .02, .03) * low * .5 + vec3(.05, .012, .016);
    }`;
  const VERT = `varying vec3 vO, vN, vV; void main() { vO = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); vV = -m.xyz; gl_Position = projectionMatrix * m; }`;
  const planetMaterial = (U, part) => new T.ShaderMaterial({
    uniforms: { ...U, part: { value: part } }, vertexShader: VERT,
    fragmentShader: `
      varying vec3 vO, vN, vV; uniform sampler2D earth, region; uniform float t, bevel, wave, open, part, city, near; uniform vec3 amman; uniform mat3 normalMatrix;
      ${SILK} ${LIGHT}
      float shore(vec3 p) { // distance to the coast in degrees, positive on land
        float lon = atan(p.x, p.z) * 57.29578, lat = asin(clamp(p.y, -1., 1.)) * 57.29578;
        float a = (texture2D(earth, vec2(lon / 360. + .5, lat / 180. + .5)).r - .5) * 6.;
        vec2 q = vec2((lon - 20.) / 64., (lat - 6.) / 44.); vec2 s = smoothstep(vec2(0.), vec2(.06), q) * smoothstep(vec2(0.), vec2(.06), 1. - q);
        float b = (texture2D(region, q).r - .5) * 1.6;
        return mix(a, clamp(a, -.8, .8) * .0 + b, s.x * s.y);
      }
      void main() {
        vec3 p = normalize(vO), V = normalize(vV);
        float rel = mod(atan(p.x, p.z) * 57.29578 - ${AMMAN[0]} + 540., 360.) - 180.;
        if (part < .5 ? abs(rel) < open * .5 : abs(rel) > open * .5) discard;
        vec3 east = normalize(cross(vec3(0, 1, 0), p) + vec3(1e-5)), north = cross(p, east);
        float s = shore(p), w = fwidth(s) + 1e-4, land = smoothstep(-w, w, s), e = max(bevel * .16, .05) * .01745;
        float sx = shore(normalize(p + east * e)), sy = shore(normalize(p + north * e));
        float lift = smoothstep(bevel, 0., s) * land;
        vec3 q = p * 3.2; vec2 f = silk(q.xy + q.zx * .7, t * .5 + 4.), z = silk((q.xy + q.zx * .7) * 7., t * .6);
        float swirl = .5 + .5 * sin(f.x + f.y), fine = .5 + .5 * sin(z.x + z.y), wavy = .5 + .5 * sin((f.x - f.y) * 9.);
        swirl = mix(swirl, fine, near * .85);
        vec2 g = clamp(vec2(sx - s, sy - s) / (e * 57.3), -1.5, 1.5) * lift * 1.1 * -1.;
        vec2 rip = vec2(sin(f.x * 2.), cos(f.y * 2.)) * .055 * (1. - land) + vec2(cos(f.x), sin(f.y)) * .05 * land;
        vec3 nO = normalize(p + east * (g.x * -1. * -1. + rip.x) + north * (g.y + rip.y));
        vec3 N = normalize(normalMatrix * nO), Rf = reflect(-V, N);
        float fres = pow(1. - clamp(dot(normalize(vN), V), 0., 1.), 3.), dif = clamp(dot(N, normalize(vec3(-.45, .6, .65))), 0., 1.);
        vec3 sea = vec3(.012, .005, .007) + vec3(.10, .005, .012) * smoothstep(.55, 1., swirl) * .6;
        vec3 soil = mix(vec3(.24, .004, .016), vec3(.80, .03, .05), smoothstep(.1, .85, swirl)) * (.42 + .62 * dif);
        soil *= mix(1. - .5 * smoothstep(.62, .95, wavy) * (1. - near), 1., smoothstep(.0, .5, fres));
        vec3 c = mix(sea, soil, land) + studio(Rf) * mix(.55, .34, land) * (.35 + .65 * fres + .3);
        c += vec3(1., .3, .22) * lift * smoothstep(bevel * .35, 0., s) * .28;
        c += vec3(1., .07, .08) * fres * .9;
        float a = acos(clamp(dot(p, amman), -1., 1.)), k = fract(a * 1.55 - t * .16);
        c += (vec3(1., .82, .78) * smoothstep(.06, .0, abs(k - .5) - .004) * .55 + vec3(1., .1, .1) * smoothstep(0., .5, k) * smoothstep(.52, .5, k) * .5) * wave * (1. - a / 3.6);
        c += vec3(1., .75, .68) * exp(-a * a * 700.) * city;
        gl_FragColor = vec4(c, 1.);
      }` });

  const MOLTEN = `
    vec3 molten(vec3 p, float t) { vec2 f = silk(p.xy * 3. + p.zx * 2., t * 1.6); float k = .5 + .5 * sin(f.x * 1.4 + f.y);
      return mix(vec3(.42, .0, .015), vec3(1., .16, .08), k) + vec3(1., .72, .5) * smoothstep(.8, 1., k) * .7; }`;
  const cutMaterial = U => new T.ShaderMaterial({
    uniforms: U, side: T.DoubleSide, vertexShader: 'varying vec3 vO; void main() { vO = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vO; uniform float t; ${SILK} ${MOLTEN}
      void main() { float r = length(vO); vec2 f = silk(vO.xy * 3.4, t * .4); float k = .5 + .5 * sin(f.x + f.y), g = smoothstep(.95, .42, r);
        vec3 c = mix(vec3(.035, .006, .01), vec3(.50, .012, .03), smoothstep(.35, .9, k)) * (.55 + g) + vec3(1., .16, .07) * pow(g, 5.) * .8;
        c = mix(c, vec3(.95, .07, .07), smoothstep(.952, .958, r)); c = mix(c, vec3(.02, .004, .008), smoothstep(.935, .941, r) * smoothstep(.958, .952, r));
        c = mix(molten(vO, t), c, smoothstep(.418, .424, r)); gl_FragColor = vec4(c, 1.); }` });

  /* ---------- 3. a band of live packets in orbit, one of them an attack ---------- */
  const CLEAN = ['443 → 51522 [ACK] Len=0', '51522 → 443 [SYN]', 'TLSv1.3 Application Data', 'DNS A www.example.com', 'NTP client time sync', 'GET /about.html HTTP/1.1', 'HTTP/1.1 200 OK', 'GET /products?id=7', 'POST /login 302 Found', 'ARP who has 192.168.1.7?', 'ICMP echo reply ttl=57', 'SMB2 read report.docx', 'TLSv1.3 Client Hello', 'DNS AAAA cdn.example.net', 'GET /img/logo.png', '443 → 51522 [SYN, ACK]'];
  const ATTACKS = [["GET /products?id=1' OR '1'='1", 'sqli'], ['GET /../../../etc/passwd', 'traversal'], ['DNS TXT dGhlIHNlY3Jl.x.example', 'tunnel'], ['51233 → 4444 [PSH] /bin/sh -i', 'shell'], ['192.168.1.1 is at de:ad:be:ef', 'arp']];
  function packetRing(n) {
    const cw = 512, ch = 112, canvas = D.createElement('canvas'); canvas.width = cw * n; canvas.height = ch;
    const g = canvas.getContext('2d'), tex = new T.CanvasTexture(canvas), r = 1.62, plate = TAU * r / n, U = { map: { value: tex }, n: { value: n }, on: { value: 1 }, hot: { value: -1 }, hit: { value: -1 }, k: { value: 0 } };
    tex.colorSpace = T.NoColorSpace; tex.minFilter = T.LinearMipmapLinearFilter; tex.anisotropy = 8;
    let texts = CLEAN.slice(0, n), bad = 0, round = 0;
    const cell = (i, text, done) => { const x = i * cw; g.clearRect(x, 0, cw, ch); g.fillStyle = done ? '#fff' : '#0b0406'; g.fillRect(x + 7, 5, cw - 14, ch - 10); if (!done) { g.strokeStyle = '#ff2a35'; g.lineWidth = 3; g.strokeRect(x + 8.5, 6.5, cw - 17, ch - 13); }
      let px = 44; do g.font = `700 ${--px}px ${MONO}`; while (g.measureText(text).width > cw - 52); g.fillStyle = done ? '#b00012' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + cw / 2, ch / 2 + 2); };
    const draw = () => { texts.forEach((s, i) => cell(i, s)); tex.needsUpdate = true; };
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, plate * ch / cw, 160, 1, true), new T.ShaderMaterial({
      uniforms: U, side: T.DoubleSide, transparent: true,
      vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D map; uniform float n, on, hot, hit, k; void main() { float x = vU.x * n, i = floor(x), f = fract(x);
        vec2 dx = dFdx(vU), dy = dFdy(vU); if (!gl_FrontFacing) f = 1. - f; vec4 c = textureGrad(map, vec2((i + f) / n, vU.y), dx, dy);
        if (abs(i - hot) < .5 && k < .01) c.rgb = mix(c.rgb, vec3(.55, .0, .03), .55 * (1. - c.r));
        if (!gl_FrontFacing) c.rgb *= .42; c.a *= on; if (c.a < .02) discard; gl_FragColor = c; }` }));
    const next = () => { texts = [...CLEAN].sort(() => Math.random() - .5).slice(0, n); bad = Math.random() * n | 0; texts[bad] = ATTACKS[round % ATTACKS.length][0]; U.hot.value = -1; draw(); };
    next(); D.fonts.load(`700 40px ${MONO}`, 'a').then(draw, () => {});
    return { mesh, U, at: uv => Math.floor(uv.x * n) % n, hover(i) { U.hot.value = i; }, isBad: i => i === bad, kind: () => ATTACKS[round % ATTACKS.length][1], block() { cell(bad, 'BLOCKED', true); tex.needsUpdate = true; }, next() { round++; next(); } };
  }

  /* ---------- 4. routes ---------- */
  const CITIES = [ // name, Arabic, lon, lat, label offset in px
    ['Bucharest', 'بوخارست', 26.1, 44.43, 0, -20], ['Riyadh', 'الرياض', 46.7, 24.7, -46, 26], ['Dammam', 'الدمام', 50.1, 26.4, 8, -24],
    ['Abu Dhabi', 'أبوظبي', 54.4, 24.45, 4, 28], ['Dubai', 'دبي', 55.3, 25.2, 40, -8], ['Vellore', 'فيلور', 79.1, 12.9, 0, 26]];
  const routeMaterial = () => new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, on: { value: 1 }, seed: { value: 0 }, speed: { value: .22 } }, transparent: true, depthWrite: false,
    vertexShader: 'varying float vU; void main() { vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vU; uniform float t, on, seed, speed; void main() { float h = fract(t * speed + seed) * 1.35, d = h - vU, tail = d > 0. ? exp(-d * 9.) : 0.; gl_FragColor = vec4(mix(vec3(1., .55, .5), vec3(1.), tail), (.42 + tail) * on * smoothstep(on - 1., 1., 1.01)); }' });
  function route(a, b, thick, seed, mat, lift = .42) {
    const A = ll(...a), B = ll(...b), ang = A.angleTo(B), pts = [];
    for (let i = 0; i <= 40; i++) { const k = i / 40, p = A.clone().multiplyScalar(Math.sin((1 - k) * ang)).add(B.clone().multiplyScalar(Math.sin(k * ang))).divideScalar(Math.sin(ang)); pts.push(p.normalize().multiplyScalar(1.004 + Math.sin(k * Math.PI) * ang * lift)); }
    const m = mat.clone(); m.uniforms.seed.value = seed; return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, thick, 6, false), m);
  }

  /* ---------- 5. Jordan, lifted off the planet with its flag on top ---------- */
  function jordan(U) {
    const flat = window.JORDAN, ring = []; for (let i = 0; i < flat.length; i += 2) ring.push(new T.Vector2(flat[i], flat[i + 1]));
    if (T.ShapeUtils.isClockWise(ring)) ring.reverse();
    const xs = ring.map(p => p.x), ys = ring.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const c = D.createElement('canvas'), W = c.width = 1024, H = c.height = 1024, g = c.getContext('2d');
    ['#0a0a0a', '#f6f2f0', '#0b7a3b'].forEach((q, i) => { g.fillStyle = q; g.fillRect(0, H / 3 * i, W, H / 3 + 1); });
    g.fillStyle = '#d3121f'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W * .56, H / 2); g.lineTo(0, H); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7 - Math.PI / 2, r = i % 2 ? 34 : 78; g.lineTo(W * .2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); } g.fill();
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.NoColorSpace; tex.anisotropy = 8;
    const pos = [], uv = [], side = [], up = [], put = (p, h, s) => { const v = ll(p.x, p.y); pos.push(v.x, v.y, v.z); uv.push((p.x - x0) / (x1 - x0), (p.y - y0) / (y1 - y0)); side.push(s); up.push(h); };
    T.ShapeUtils.triangulateShape(ring, []).forEach(f => f.forEach(i => put(ring[i], 1, 0)));
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; [[p, 0], [q, 0], [q, 1], [p, 0], [q, 1], [p, 1]].forEach(([v, h]) => put(v, h, 1)); });
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setAttribute('side', new T.Float32BufferAttribute(side, 1)); geo.setAttribute('up', new T.Float32BufferAttribute(up, 1));
    const V = { ...U, map: { value: tex }, lift: { value: 0 } };
    return { U: V, mesh: new T.Mesh(geo, new T.ShaderMaterial({ uniforms: V, side: T.DoubleSide,
      vertexShader: 'attribute float side, up; varying vec2 vU; varying float vS, vH; varying vec3 vN, vV; uniform float lift; void main() { vU = uv; vS = side; vH = up; vec3 p = position * (1.0006 + up * lift); vN = normalMatrix * normalize(position); vec4 m = modelViewMatrix * vec4(p, 1.); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vU; varying float vS, vH; varying vec3 vN, vV; uniform sampler2D map; uniform float t; ${LIGHT}
        void main() { float a = vU.x * 7. - t * 1.7 + vU.y * 1.5, b = cos(a) * .22; vec3 N = normalize(normalize(vN) + vec3(b, b * .25, 0.)), R = reflect(-normalize(vV), N);
          vec3 c = texture2D(map, vU).rgb * (.82 + b * 1.1) + studio(R) * .22; if (vS > .5) c = mix(vec3(.10, .0, .01), vec3(.78, .03, .05), vH); gl_FragColor = vec4(c, 1.); }` })) };
  }

  /* ---------- 6. 1,252 teams as satellites, the top six bright ---------- */
  function satellites() {
    const N = 1252, r = random(6), u = [], v = [], q = [], six = [];
    for (let i = 0; i < N; i++) { const top = i < 6, a = new T.Vector3(r() - .5, r() - .5, r() - .5).normalize(), b = new T.Vector3(r() - .5, r() - .5, r() - .5).cross(a).normalize(); if (top) { a.set(1, .12 * (i - 2.5), 0).normalize(); b.set(0, .28 - i * .11, 1).normalize(); }
      const rad = top ? 1.36 + i * .13 : 1.16 + Math.pow(r(), 1.4) * .95, ph = top ? i * 1.047 + .4 : r() * TAU, sp = top ? .16 : (.1 + r() * .2) * (r() < .5 ? -1 : 1); u.push(a.x, a.y, a.z); v.push(b.x, b.y, b.z); q.push(rad, ph, sp, top ? 1 : 0); if (top) six.push({ a, b, rad, ph, sp }); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(u, 3)); geo.setAttribute('v', new T.Float32BufferAttribute(v, 3)); geo.setAttribute('q', new T.Float32BufferAttribute(q, 4));
    const U = { t: { value: 0 }, on: { value: 0 }, px: { value: 1 } }, points = new T.Points(geo, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 v; attribute vec4 q; uniform float t, on, px; varying float top; void main() { top = q.w; float a = q.y + t * q.z; vec3 p = (position * cos(a) + v * sin(a)) * mix(1., q.x, on); vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = px * mix(3.2, 17., top) * 11. / -m.z; }',
      fragmentShader: 'varying float top; uniform float on; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = top > .5 ? smoothstep(.42, .34, d) + .4 * smoothstep(1., .3, d) : smoothstep(1., .5, d); if (a < .02) discard; gl_FragColor = vec4(mix(vec3(1., .42, .38), vec3(1.), top), a * min(1., on * 3.)); }' }));
    points.frustumCulled = false;
    return { points, U, at: (i, t, on) => { const s = six[i], k = s.ph + t * s.sp; return s.a.clone().multiplyScalar(Math.cos(k)).add(s.b.clone().multiplyScalar(Math.sin(k))).multiplyScalar(mix(1, s.rad, on)); } };
  }

  /* ---------- 7. the shield, with attacks breaking on it ---------- */
  function shield() {
    const HN = 6, dirs = Array.from({ length: HN }, () => new T.Vector3(0, 1, 0)), ages = new Float32Array(HN).fill(9), R = 1.24, r = random(4);
    const geo = new T.IcosahedronGeometry(R, 7), n = geo.attributes.position.count, bar = new Float32Array(n * 3); for (let i = 0; i < n; i++) bar[i * 3 + i % 3] = 1; geo.setAttribute('bar', new T.BufferAttribute(bar, 3));
    const U = { on: { value: 0 }, dirs: { value: dirs }, ages: { value: ages } };
    const mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: T.FrontSide,
      vertexShader: 'attribute vec3 bar; varying vec3 vB, vO, vN, vV; void main() { vB = bar; vO = normalize(position); vN = normalMatrix * vO; vec4 m = modelViewMatrix * vec4(position, 1.); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec3 vB, vO, vN, vV; uniform float on, ages[${HN}]; uniform vec3 dirs[${HN}]; void main() { vec3 w = fwidth(vB), s = smoothstep(vec3(0.), w * 1.3, vB); float line = 1. - min(min(s.x, s.y), s.z), f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2), hit = 0.;
        for (int i = 0; i < ${HN}; i++) { float d = acos(clamp(dot(vO, dirs[i]), -1., 1.)), a = ages[i]; hit += smoothstep(.12, 0., abs(d - a * .75)) * smoothstep(1.3, 0., a) + smoothstep(.22, 0., d) * smoothstep(.5, 0., a); }
        vec3 c = mix(vec3(1., .16, .16), vec3(1.), clamp(hit, 0., 1.)); gl_FragColor = vec4(c, clamp(line * (.24 + hit) + f * .5 + hit * .28, 0., 1.) * on); }` }));
    const shots = dirs.map((d, i) => { const m = new T.Mesh(new T.CylinderGeometry(.013, .001, .5, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true })); m.userData = { t: -i * .45, dir: d }; return m; });
    const aim = (s, side) => s.userData.next = new T.Vector3((r() - .25) * 1.6 * side, r() * 1.5 - .5, .35 + r() * .8).normalize(), Y = new T.Vector3(0, 1, 0);
    return { mesh, shots, U, step(dt, on, inverse, side) { shots.forEach((s, i) => { const q = s.userData; q.t += dt; ages[i] += dt; if (!q.next) aim(s, side); const k = q.t / .85; s.visible = on > .5 && k > 0 && k < 1; if (k >= 1) { q.dir.copy(q.next).applyQuaternion(inverse).normalize(); ages[i] = 0; q.t = -.8 - r() * 1.4; aim(s, side); } else if (s.visible) { s.position.copy(q.next).multiplyScalar(mix(4.6, R + .25, k)); s.quaternion.setFromUnitVectors(Y, q.next); } }); } };
  }

  /* ---------- 8. the core, assembled from blocks ---------- */
  function blocks() {
    const s = .092, at = [], r = random(11); for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) for (let z = -5; z <= 5; z++) { const d = Math.hypot(x, y, z) * s; if (d < .44 && d > .27) at.push({ p: new T.Vector3(x, y, z).multiplyScalar(s), o: new T.Vector3(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(.9 + r() * .7), d: r(), a: r() * 6 }); }
    const mesh = new T.InstancedMesh(new T.BoxGeometry(s * .9, s * .9, s * .9), new T.MeshStandardMaterial({ color: 0xe0121f, roughness: .22, metalness: .35, emissive: 0x7a0008, emissiveIntensity: .7 }), at.length), o = new T.Object3D(); mesh.frustumCulled = false;
    at.forEach((_, i) => mesh.setColorAt(i, new T.Color(r() < .16 ? 0xffffff : r() < .4 ? 0x33060a : 0xff3a40)));
    return { mesh, step(t, on) { at.forEach((b, i) => { const c = ((t * .085 + b.d * .16) % 1), away = c > .8 ? smooth((c - .8) / .1 > 1 ? 1 - Math.min(1, (c - .9) / .1) : (c - .8) / .1) : 0, k = Math.max(away, 1 - on); o.position.copy(b.p).addScaledVector(b.o, k); o.rotation.set(k * b.a, k * b.a * .7, 0); o.scale.setScalar(on > .02 ? 1 : .001); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; } };
  }

  /* ---------- 9. certificates in orbit ---------- */
  function certCards(items) {
    const w = 640, h = 420, geo = new T.PlaneGeometry(1.06, 1.06 * h / w);
    const cards = items.map((c, i) => {
      const k = D.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d'), tex = new T.CanvasTexture(k); tex.colorSpace = T.NoColorSpace; tex.anisotropy = 8;
      const draw = () => {
        const red = c.cat === 'comp', q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, red ? '#e01522' : '#1c070b'); q.addColorStop(1, red ? '#6d0410' : '#080304'); g.fillStyle = q; g.fillRect(0, 0, w, h);
        g.strokeStyle = red ? '#ff8a86' : '#ff2a35'; g.lineWidth = 5; g.strokeRect(2.5, 2.5, w - 5, h - 5);
        let px = 66, lines; do { px -= 3; g.font = `800 ${px}px ${FACE}`; lines = ['']; c.title.split(/\s+/).forEach(word => { const s = lines[lines.length - 1]; if (s && g.measureText(s + ' ' + word).width > w - 76) lines.push(word); else lines[lines.length - 1] = s ? s + ' ' + word : word; }); } while (lines.length * px > 215 || lines.some(s => g.measureText(s).width > w - 76));
        g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; lines.forEach((s, j) => g.fillText(s, 38, 34 + px * (j + .9)));
        g.font = `600 29px ${FACE}`; g.fillStyle = red ? '#ffe3e0' : '#f2c9c6'; let is = c.issuer; while (g.measureText(is).width > w - 76) is = is.slice(0, -2); g.fillText(is, 38, h - 78); g.fillText(c.date, 38, h - 36);
        if (c.note) { g.textAlign = 'right'; g.font = `800 34px ${FACE}`; g.fillStyle = '#fff'; g.fillText(c.note, w - 38, h - 36); } tex.needsUpdate = true;
      };
      draw(); D.fonts.load(`800 40px "Anybody"`, 'A').then(draw, () => {});
      const m = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: { map: { value: tex }, on: { value: 0 }, lit: { value: 0 } }, side: T.DoubleSide, transparent: true,
        vertexShader: 'varying vec2 vU; varying float vZ; void main() { vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vZ = (modelMatrix * vec4(0., 0., 1., 0.)).z; gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying vec2 vU; varying float vZ; uniform sampler2D map; uniform float on, lit; void main() { vec3 c = gl_FrontFacing ? texture2D(map, vU).rgb : vec3(.10, .008, .016); c *= .5 + .5 * smoothstep(-.3, .9, vZ) + lit * .12; gl_FragColor = vec4(c, on); }' }));
      m.userData = { i, a: i / 8 * TAU, y: (i - (items.length - 1) / 2) * -.1, show: 1 }; return m;
    });
    return cards;
  }

  /* ---------- everything together ---------- */
  window.makeWorld = function (certs) {
    const back = $('#liquid'), front = $('#planet'), silk = liquid(back); if (!silk) return null;
    const rnd = new T.WebGLRenderer({ canvas: front, alpha: true, antialias: true, powerPreference: 'high-performance' });
    rnd.outputColorSpace = T.LinearSRGBColorSpace; rnd.setClearColor(0, 0);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 260), place = new T.Group(), globe = new T.Group(); cam.position.z = 10; place.add(globe); scene.add(place);
    const sun = new T.DirectionalLight(0xffffff, 2.6); sun.position.set(-4, 6, 7); scene.add(sun, new T.AmbientLight(0xff6060, .8));
    const load = src => { const t = new T.TextureLoader().load(src); t.colorSpace = T.NoColorSpace; t.minFilter = T.LinearFilter; t.generateMipmaps = false; return t; };
    const earth = load('assets/earth.png'); earth.wrapS = T.RepeatWrapping;
    const U = { t: { value: 0 }, earth: { value: earth }, region: { value: load('assets/region.png') }, bevel: { value: .8 }, wave: { value: 0 }, open: { value: 0 }, city: { value: 1 }, near: { value: 0 }, amman: { value: ll(...AMMAN) } };
    const ball = new T.SphereGeometry(1, 192, 128), body = new T.Mesh(ball, planetMaterial(U, 0)), slice = new T.Group(), out = ll(AMMAN[0], 0); globe.add(body, slice);
    const cut = cutMaterial(U), half = new T.CircleGeometry(1, 72, -Math.PI / 2, Math.PI), face = lon => { const m = new T.Mesh(half, cut); m.rotation.y = (lon - 90) * RAD; return m; };
    const faces = new T.Group(); faces.add(face(AMMAN[0] - WEDGE / 2), face(AMMAN[0] + WEDGE / 2)); globe.add(faces);
    slice.add(new T.Mesh(ball, planetMaterial(U, 1)), face(AMMAN[0] - WEDGE / 2), face(AMMAN[0] + WEDGE / 2));
    const core = new T.Mesh(new T.SphereGeometry(.42, 64, 48), new T.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: `varying vec3 vO, vN, vV; uniform float t; ${SILK} ${MOLTEN} void main() { float f = dot(normalize(vN), normalize(vV)); gl_FragColor = vec4(molten(vO, t) * (.55 + .6 * f), 1.); }` })); globe.add(core);
    const air = new T.Mesh(new T.SphereGeometry(1.16, 96, 64), new T.ShaderMaterial({ uniforms: { on: { value: 1 } }, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending, premultipliedAlpha: true, vertexShader: VERT, fragmentShader: 'varying vec3 vO, vN, vV; uniform float on; void main() { float f = clamp(-dot(normalize(vN), normalize(vV)), 0., 1.); gl_FragColor = vec4(vec3(1., .08, .08) * pow(f, 3.2) * 2.1 * on, 0.); }' })); place.add(air);

    let ring = null, ringN = 0; const tilt = new T.Group(); tilt.rotation.set(.34, 0, -.2); place.add(tilt);
    const rm = routeMaterial(), trips = CITIES.map((c, i) => route(AMMAN, [c[2], c[3]], .0042, i * .17, rm)), dots = CITIES.map(c => { const m = new T.Mesh(new T.SphereGeometry(.011, 16, 12), new T.MeshBasicMaterial({ color: 0xffffff })); m.position.copy(ll(c[2], c[3], 1.004)); return m; }); globe.add(...trips, ...dots);
    const TOWNS = [[35.9, 32], [31.2, 30], [55.3, 25.2], [28.9, 41], [2.3, 48.8], [-.1, 51.5], [13.4, 52.5], [77.2, 28.6], [103.8, 1.35], [139.7, 35.7], [37.6, 55.7], [3.4, 6.5], [36.8, -1.3], [28, -26.2], [-3.7, 40.4], [72.9, 19], [116.4, 39.9], [-7.6, 33.6], [46.7, 24.7], [100.5, 13.7], [151.2, -33.9], [-74, 40.7], [12.5, 41.9], [18, 59.3]];
    const tr = random(8), web = Array.from({ length: 40 }, (_, i) => { const a = i < 15 ? 0 : tr() * TOWNS.length | 0; let b = i < 15 ? i + 1 : tr() * TOWNS.length | 0; if (a === b) b = (b + 5) % TOWNS.length; const m = route(TOWNS[a], TOWNS[b], .0034, tr(), rm, .09); m.material.uniforms.speed.value = .3 + tr() * .25; return m; }), people = TOWNS.map(c => { const m = new T.Mesh(dots[0].geometry, dots[0].material); m.position.copy(ll(c[0], c[1], 1.004)); m.scale.setScalar(1.5); return m; }); globe.add(...web, ...people);
    const land = jordan(U); globe.add(land.mesh);
    const sats = satellites(); place.add(sats.points);
    const guard = shield(); globe.add(guard.mesh); place.add(...guard.shots);
    const cubes = blocks(); globe.add(cubes.mesh);
    const wheel = new T.Group(), cards = certCards(certs); wheel.rotation.x = .16; wheel.add(...cards); place.add(wheel);

    /* labels are HTML so they stay sharp and switch language */
    const holder = $('#labels'), label = cls => { const e = D.createElement('span'); e.className = 'lbl ' + cls; holder.append(e); return e; };
    const names = CITIES.map(() => label('city')), home = label('home'), ranks = [1, 2, 3, 4, 5, 6].map(n => { const e = label(n === 6 ? 'rank six' : 'rank'); e.textContent = n; return e; }), shell = label('shell'), pct = label('pct'); pct.textContent = '30%';
    let W = 1, H = 1, unitW = 1, unitH = 1, narrow = false, rtl = false; const tmp = new T.Vector3(), q = new T.Quaternion(), q2 = new T.Quaternion();
    const pin = (e, world, on, dx = 0, dy = 0, centre = null) => { if (on < .5) { e.style.opacity = 0; return; } tmp.copy(world); let hid = false; if (centre) { const n = world.clone().sub(centre).normalize(), v = cam.position.clone().sub(world).normalize(); hid = n.dot(v) < .04; } tmp.project(cam); e.style.opacity = hid ? 0 : 1; e.style.transform = `translate(${((tmp.x * .5 + .5) * W + dx).toFixed(1)}px,${((-tmp.y * .5 + .5) * H + dy).toFixed(1)}px) translate(-50%,-50%)`; };

    const world = {
      get narrow() { return narrow; },
      size() {
        W = innerWidth; H = front.clientHeight || innerHeight; narrow = W < 900; const dpr = Math.min(devicePixelRatio || 1, narrow ? 1.75 : 1.6);
        rnd.setPixelRatio(dpr); rnd.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); silk.size(W, H); unitH = 2 * Math.tan(15 * RAD) * 9; unitW = unitH * cam.aspect; sats.U.px.value = dpr * (narrow ? .8 : 1);
        const n = W < 640 ? 9 : 16; if (n !== ringN) { if (ring) tilt.remove(ring.mesh); ring = packetRing(n); ringN = n; tilt.add(ring.mesh); world.ring = ring; }
      },
      lang(ar) { rtl = ar; names.forEach((e, i) => { e.textContent = CITIES[i][ar ? 1 : 0]; }); home.textContent = ar ? 'عمّان' : 'Amman'; },
      ring: null, cards, spinRing: 0, wheelAt: 0, wheelY: 0, pulse: 0,
      draw(s, t, dt, mouse, scroll) {
        const m = rtl ? -1 : 1, u = narrow ? unitW : unitH, r = s.r * u; U.t.value = t;
        silk.draw(t, scroll, s.red, mouse.x * .5 * W / Math.min(H, W * 1.5), mouse.y * .5 * H / Math.min(H, W * 1.5), mouse.stir);
        place.position.set(s.x * unitW * m, s.y * unitH, 1 - r); place.scale.setScalar(r);
        const near = clamp(1.2 / r, 0, 1);
        globe.rotation.set((s.lat + mouse.y * -5 * near) * RAD, -(s.lon + (s.lonTurn || 0) * (rtl ? 1 : 0) + Math.sin(t * .11) * 34 * s.spin - mouse.x * 9 * near) * RAD, 0); place.updateMatrixWorld(true);
        U.bevel.value = clamp(.75 / Math.pow(r / 2, .8), .09, .78); U.near.value = smooth(clamp((r - 4) / 16, 0, 1)); U.wave.value = Math.max(s.wave, world.pulse); U.city.value = 1 - s.jor;
        const cutOpen = s.pull > .002 || s.sl < .995; U.open.value = cutOpen ? WEDGE : 0; body.material.uniforms.open.value = U.open.value; faces.visible = core.visible = cutOpen; slice.visible = cutOpen && s.sl > .01; slice.position.copy(out).multiplyScalar(s.pull); slice.scale.setScalar(Math.max(.001, s.sl));
        core.scale.setScalar(Math.max(.001, 1 - s.asm * .32)); cubes.mesh.visible = s.asm > .01 && cutOpen; if (cubes.mesh.visible) cubes.step(t, s.asm);
        air.material.uniforms.on.value = 1 - clamp((r - 6) / 10, 0, 1);
        tilt.visible = s.ring > .01; world.spinRing += dt * .16; if (ring) { ring.mesh.rotation.y = -world.spinRing; ring.U.on.value = s.ring; tilt.scale.setScalar(mix(1.7, 1, smooth(s.ring))); }
        const show = (list, on) => list.forEach(o => { o.visible = on > .02; if (o.material.uniforms) { o.material.uniforms.on.value = on; o.material.uniforms.t.value = t; } });
        show(trips, s.arcs); show(dots, s.arcs); show(web, s.net); show(people, s.net);
        land.mesh.visible = s.jor > .005; land.U.lift.value = s.jor * .0075;
        sats.points.visible = s.sats > .01; sats.U.t.value = t; sats.U.on.value = s.sats; sats.points.rotation.set(.22, 0, 0);
        guard.mesh.visible = s.shield > .01; guard.U.on.value = s.shield; guard.mesh.scale.setScalar(mix(.8, 1, s.shield)); globe.getWorldQuaternion(q); guard.step(dt, s.shield, q2.copy(q).invert(), m);
        wheel.visible = s.cert > .01; if (wheel.visible) { wheel.rotation.y = 0; cards.forEach(c => { const a = c.userData.a + world.wheelAt, rr = mix(1.1, 1.72, smooth(s.cert)); c.position.set(Math.sin(a) * rr, (c.userData.y + world.wheelY) * smooth(s.cert), Math.cos(a) * rr); c.rotation.y = a; c.visible = c.userData.show > .02; c.scale.setScalar(c.userData.show * (1 + c.material.uniforms.lit.value * .22)); c.material.uniforms.on.value = Math.min(1, s.cert * 1.5) * Math.min(1, c.userData.show * 2); c.renderOrder = Math.cos(a) * 10; }); }
        rnd.render(scene, cam);
        const centre = place.position, z = narrow ? .72 : 1;
        names.forEach((e, i) => pin(e, dots[i].getWorldPosition(new T.Vector3()), s.arcs, CITIES[i][4] * z, CITIES[i][5] * z, centre));
        const base = globe.localToWorld(ll(...AMMAN, 1.004)); pin(home, base, Math.max(s.arcs, s.home), -38 * z, 4, centre);
        pin(shell, globe.localToWorld(ll(38.7, 29.9, 1.0082)), s.jor > .7 ? 1 : 0, 0, narrow ? 34 : 0);
        ranks.forEach((e, i) => { const p = sats.at(i, t, s.sats).applyEuler(sats.points.rotation), wp = place.localToWorld(p); const behind = wp.z < centre.z && Math.hypot(wp.x - centre.x, wp.y - centre.y) < r * 1.02; pin(e, wp, behind ? 0 : s.sats > .7 ? 1 : 0, 0, narrow ? -15 : -22); });
        pin(pct, slice.localToWorld(ll(AMMAN[0], 8, 1.02)), s.pull > .2 && s.sl > .8 ? 1 : 0);
      },
      shell(text) { shell.textContent = text; },
      pick(x, y, s) { // what is under the pointer: a packet or a certificate, unless the planet is in the way
        const ray = new T.Raycaster(); ray.setFromCamera(new T.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam);
        const block = ray.intersectObject(body)[0], far = block ? block.distance : 1e9;
        if (s.ring > .8 && ring) { const h = ray.intersectObject(ring.mesh)[0]; if (h && h.distance < far) return { packet: ring.at(h.uv) }; }
        if (s.cert > .8) { const h = ray.intersectObjects(cards.filter(c => c.visible))[0]; if (h && h.distance < far) return { cert: h.object.userData.i }; }
        return null;
      }
    };
    front.addEventListener('webglcontextlost', e => e.preventDefault());
    world.size(); return world;
  };
})();
