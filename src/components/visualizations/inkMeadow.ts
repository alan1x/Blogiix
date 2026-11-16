export async function animateMeadow(meadow: HTMLElement) {
  const canvas = meadow.querySelector('canvas')!;
  const artwork = meadow.querySelector('img')!;
  const button = meadow.querySelector('button')!;
  const mask = new Image();
  mask.src = canvas.dataset.mask!;
  await Promise.all([artwork.decode(), mask.decode()]);
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return;

  function compile(type: number, source: string) {
    const shader = gl!.createShader(type)!;
    gl!.shaderSource(shader, source);
    gl!.compileShader(shader);
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(shader) ?? 'Shader compilation failed');
    return shader;
  }
  const vertex = compile(gl.VERTEX_SHADER, `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
      gl_Position = vec4(position, 0.0, 1.0);
    }
  `);
  const fragment = compile(gl.FRAGMENT_SHADER, `
    precision mediump float;
    uniform sampler2D artwork;
    uniform sampler2D mask;
    uniform float time;
    varying vec2 uv;
    bool box(vec2 p, vec4 bounds) {
      return p.x > bounds.x && p.y > bounds.y && p.x < bounds.z && p.y < bounds.w;
    }
    void main() {
      vec3 color = texture2D(artwork, uv).rgb;
      float moving = step(0.5, texture2D(mask, uv).r);
      vec2 p = uv * vec2(1199.0, 672.0);
      bool bird = box(p, vec4(965.0, 7.0, 1107.0, 82.0))
        || box(p, vec4(927.0, 114.0, 987.0, 170.0))
        || box(p, vec4(975.0, 104.0, 1020.0, 142.0))
        || box(p, vec4(758.0, 180.0, 787.0, 207.0));
      if (bird) {
        vec2 flight = vec2(sin(time * 0.6) * 0.0012, sin(time * 1.7 + uv.x * 80.0) - sin(uv.x * 80.0)) * vec2(1.0, 0.0017);
        vec2 shifted = uv + flight;
        color = mix(color, vec3(1.0), moving);
        if (texture2D(mask, shifted).r > 0.5) color = texture2D(artwork, shifted).rgb;
      } else if (moving > 0.5) {
        float wind = (sin(time * 0.9 + uv.y * 10.0) - sin(uv.y * 10.0)) * 0.0025;
        vec2 shifted = uv + vec2(wind, wind * 0.2) * smoothstep(0.25, 1.0, uv.y);
        if (texture2D(mask, shifted).r > 0.5) color = texture2D(artwork, shifted).rgb;
      }
      gl_FragColor = vec4(color, 1.0);
    }
  `);
  const program = gl.createProgram()!;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Shader linking failed');
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  [artwork, mask].forEach((image, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, unit ? gl.NEAREST : gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(gl.getUniformLocation(program, unit ? 'mask' : 'artwork'), unit);
  });
  const clock = gl.getUniformLocation(program, 'time');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reducedMotion.matches;
  let visible = false;
  let frame = 0;
  let previous = 0;
  let elapsed = 0;
  function draw() {
    gl!.uniform1f(clock, elapsed);
    gl!.drawArrays(gl!.TRIANGLES, 0, 6);
  }
  function tick(timestamp: number) {
    if (previous) elapsed += (timestamp - previous) / 1000;
    previous = timestamp;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    previous = 0;
    button.dataset.playing = String(playing);
    button.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} landscape animation`);
    if (playing && visible && !document.hidden && !gl!.isContextLost()) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.max(1, Math.round(bounds.width * scale));
    canvas.height = Math.max(1, Math.round(bounds.height * scale));
    gl!.viewport(0, 0, canvas.width, canvas.height);
    draw();
  }
  resize();
  canvas.dataset.ready = '';
  button.hidden = false;
  sync();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', () => { playing = !reducedMotion.matches; sync(); });
  button.addEventListener('click', () => { playing = !playing; sync(); });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    playing = false;
    sync();
    canvas.removeAttribute('data-ready');
    button.hidden = true;
  });
}
