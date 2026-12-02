/*
 * Aurum scene — one persistent WebGL "molten gold" field shared by Home and Work with me.
 * The public API (window.CosmicScene: mount / sync / expand / settle) is unchanged, so
 * page-transitions.js keeps the canvas connected while only the foreground is replaced.
 */
(() => {
  "use strict";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let stage, canvas, gl, program, uniforms;
  let expanded = false;
  let scheduled = false;
  let frame = 0;
  let running = false;
  let width = 0;
  let height = 0;
  let boost = 0;
  let boostTarget = 0;
  const startTime = performance.now();
  const mouse = { x: 0.62, y: 0.55, tx: 0.62, ty: 0.55 };

  const vertex = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const fragment = `
precision highp float;
uniform vec2 r;
uniform float t;
uniform vec2 m;
uniform float b;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);
}
float fbm(vec2 p){
  float v=0.,a=.5;
  mat2 R=mat2(.8,.6,-.6,.8);
  for(int i=0;i<5;i++){v+=a*noise(p);p=R*p*2.03;a*=.5;}
  return v;
}
float field(vec2 p){
  vec2 q=vec2(fbm(p+vec2(0.,t*.035)),fbm(p+vec2(5.2,1.3)-t*.03));
  vec2 s=vec2(fbm(p+3.6*q+vec2(1.7,9.2)+t*.05),fbm(p+3.6*q+vec2(8.3,2.8)-t*.045));
  return fbm(p+3.2*s);
}
void main(){
  vec2 uv=gl_FragCoord.xy/r;
  vec2 p=(gl_FragCoord.xy-.5*r)/r.y;
  vec2 mm=(m-.5)*vec2(r.x/r.y,1.);
  float d=length(p-mm);
  p+=(p-mm)*(.22+b*.4)*exp(-d*2.6);
  p=p*1.35+vec2(.4,.1);
  float e=.006;
  float h=field(p);
  float hx=field(p+vec2(e,0.));
  float hy=field(p+vec2(0.,e));
  vec3 n=normalize(vec3((h-hx)/e*.09,(h-hy)/e*.09,1.));
  vec3 l=normalize(vec3(mm.x-.2,mm.y+.4,.9));
  float diff=max(dot(n,l),0.);
  float spec=pow(max(dot(reflect(-l,n),vec3(0.,0.,1.)),0.),18.);
  float band=smoothstep(.42,.78,h);
  vec3 ink=vec3(.031,.027,.035);
  vec3 deep=vec3(.36,.19,.05);
  vec3 gold=vec3(.93,.66,.28);
  vec3 pale=vec3(1.,.9,.66);
  vec3 col=mix(ink,deep,band*.9);
  col+=gold*band*diff*.55;
  col+=pale*spec*band*(.85+b*.6);
  col+=gold*.08*exp(-d*3.)*(1.+b*2.);
  float vig=smoothstep(1.25,.25,length((uv-vec2(.62,.48))*vec2(1.,1.25)));
  col*=.35+.65*vig;
  col*=mix(.55,1.,smoothstep(.0,.55,uv.x));
  gl_FragColor=vec4(pow(col,vec3(.95)),1.);
}`;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  function setupGL() {
    gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!gl) return false;
    try {
      program = gl.createProgram();
      gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    } catch (error) {
      stage.dataset.mediaError = String(error.message || error);
      gl = null;
      return false;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const location = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    uniforms = {
      r: gl.getUniformLocation(program, "r"),
      t: gl.getUniformLocation(program, "t"),
      m: gl.getUniformLocation(program, "m"),
      b: gl.getUniformLocation(program, "b"),
    };
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); stop(); stage.classList.remove("is-playing"); });
    return true;
  }
  function resize() {
    // Render at a reduced resolution: the field is soft, so this costs nothing visually.
    const cssW = innerWidth;
    const cssH = Math.max(1, parseFloat(stage.style.height) || innerHeight);
    const scale = Math.min(0.6, 1100 / Math.max(cssW, 1));
    const w = Math.max(2, Math.round(cssW * scale));
    const h = Math.max(2, Math.round(cssH * scale));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    gl?.viewport(0, 0, w, h);
  }
  function draw(now) {
    if (!gl) return;
    mouse.x += (mouse.tx - mouse.x) * 0.045;
    mouse.y += (mouse.ty - mouse.y) * 0.045;
    boost += (boostTarget - boost) * 0.06;
    gl.uniform2f(uniforms.r, width, height);
    gl.uniform1f(uniforms.t, motion.matches ? 18 : (now - startTime) / 1000);
    gl.uniform2f(uniforms.m, mouse.x, mouse.y);
    gl.uniform1f(uniforms.b, boost);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) {
    frame = requestAnimationFrame(loop);
    draw(now);
  }
  function start() {
    if (running || !gl) return;
    running = true;
    frame = requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(frame);
  }
  function playback() {
    if (!stage || !gl) return;
    const outsideScene = !expanded && !document.documentElement.dataset.pageTransition && stage.dataset.visible === "false";
    if (document.hidden || outsideScene) return stop();
    if (motion.matches) { stop(); draw(performance.now()); return; }
    start();
  }
  function target() {
    const regions = [...document.querySelectorAll("[data-cosmic-region]")];
    const visibleHeight = (rect) => Math.max(0, Math.min(innerHeight, rect.bottom) - Math.max(0, rect.top));
    const region = regions.sort((a, b) => visibleHeight(b.getBoundingClientRect()) - visibleHeight(a.getBoundingClientRect()))[0];
    if (!region) return { top: 0, height: innerHeight, visible: false };
    const rect = region.getBoundingClientRect();
    const h = rect.height + Number(region.dataset.cosmicBleed || 0);
    return { top: rect.top, height: h, visible: rect.top < innerHeight && rect.top + h > 0 };
  }
  function sync() {
    scheduled = false;
    if (!stage || expanded) return;
    const rect = target();
    stage.style.top = `${rect.top}px`;
    stage.style.height = `${rect.height}px`;
    stage.dataset.visible = String(rect.visible);
    resize();
    playback();
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(sync);
  }
  function pointer(event) {
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    mouse.tx = event.clientX / innerWidth;
    mouse.ty = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1);
  }
  function mount() {
    if (!stage) {
      stage = document.createElement("div");
      stage.id = "cosmic-stage";
      stage.dataset.sceneId = Date.now().toString(36);
      stage.setAttribute("aria-hidden", "true");
      canvas = document.createElement("canvas");
      canvas.id = "aurum-field";
      stage.append(canvas);
      document.body.append(stage);
      if (setupGL()) {
        resize();
        draw(performance.now());
        stage.classList.add("is-playing");
      } else {
        stage.classList.add("is-static");
      }
      document.addEventListener("visibilitychange", playback);
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", () => { resize(); schedule(); }, { passive: true });
      window.addEventListener("pointermove", pointer, { passive: true });
      motion.addEventListener("change", playback);
    }
    document.documentElement.dataset.cosmicScene = "continuous";
    sync();
    return stage;
  }
  window.CosmicScene = {
    mount,
    sync,
    /** Briefly intensify the field (hover on key actions, page transitions). */
    pulse(on) { boostTarget = on ? 1 : 0; },
    expand() {
      mount();
      expanded = true;
      boostTarget = 1;
      stage.dataset.visible = "true";
      stage.style.top = "0px";
      stage.style.height = `${innerHeight}px`;
      resize();
      playback();
    },
    settle() { expanded = false; boostTarget = 0; sync(); },
  };
})();
