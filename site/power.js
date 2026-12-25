// How fast is this graphics chip? Draws a fixed amount of arithmetic and waits for it; returns milliseconds (a gaming card about 0.3, office graphics 3 to 6).
export function measure(gl) {
  const S = 1024, prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1., 0., 1.); }"], [gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float; uniform float k; out vec4 o; void main(){ vec4 v = vec4(gl_FragCoord.xy, k, 1.)*.001; for (int i = 0; i < 48; i++) v = v.yzwx*v + vec4(.31, .27, .19, .23)*v.wxyz; o = v; }"]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  const tex = gl.createTexture(), fb = gl.createFramebuffer(), px = new Uint8Array(4), vao = gl.createVertexArray();
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindVertexArray(vao); gl.useProgram(prog); gl.viewport(0, 0, S, S); const at = gl.getUniformLocation(prog, "k"); let best = 1e9;
  for (let i = 0; i < 7; i++) { gl.uniform1f(at, i); const t = performance.now(); for (let q = 0; q < 2; q++) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - t; if (i) best = Math.min(best, ms); if (i > 2 && best < 1) break; }
  gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(tex); gl.deleteProgram(prog); gl.deleteVertexArray(vao); gl.useProgram(null);
  return best;
}
