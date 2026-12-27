// Relights a photo: every light was rendered on its own, and light is additive, so the browser only has
// to add the passes up in linear space. No 3D library, one quad, drawn only when something changes.

export interface Light {
  /** Where the key light stands, 0 to 1 across and down. */
  x: number
  y: number
  /** Lime glow and key light, 0 to 1. */
  on: number
  key: number
  /** Room light. */
  amb: number
}

const VERT = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x,-p.y)*.5+.5;gl_Position=vec4(p,0.,1.);}'

// The dither (d) must not use the usual sin() noise: sin() of a large number is undefined on some GPUs and drew a black corner.
const frag = (keys: string[]) => `precision highp float;varying vec2 uv;
uniform sampler2D amb,lime,hgt,${keys.join()};
uniform vec2 cover,focus,par;uniform float wa,wl,w[${keys.length}];
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
  vec2 p=uv*cover+(1.-cover)*focus,q=p;
  for(int i=0;i<4;i++)q=p-par*texture2D(hgt,q).r;
  vec3 c=lin(texture2D(amb,q).rgb)*wa+lin(texture2D(lime,q).rgb)*wl;
  ${keys.map((k, i) => `c+=lin(texture2D(${k},q).rgb)*w[${i}];`).join('')}
  float d=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  gl_FragColor=vec4(enc(clamp(c,0.,1.))+d/255.,1.);
}`

async function load(src: string) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

/**
 * `passes` are the picture's URLs: room light, lime, height map, then the key light from left to right.
 * At `rest` the parallax is zero, so the drawing matches the poster exactly. Resolves to null without WebGL.
 */
export async function createSignLight(canvas: HTMLCanvasElement, passes: string[], rest: { x: number; y: number }) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null
  const images = await Promise.all(passes.map(load)).catch((error: unknown) => {
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    throw error
  })
  const keys = passes.slice(3).map((_, i) => `k${i}`)

  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag(keys)]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.bindAttribLocation(program, 0, 'p')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const at = (name: string) => gl.getUniformLocation(program, name)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  for (const [i, name] of ['amb', 'lime', 'hgt', ...keys].entries()) {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, images[i]!)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR) // the default needs mipmaps
    gl.uniform1i(at(name), i)
  }
  const u = { cover: at('cover'), focus: at('focus'), par: at('par'), wa: at('wa'), wl: at('wl'), w: at('w') }
  const shape = images[0]!.width / images[0]!.height

  return {
    /** Crops like `object-fit: cover`, around the same `object-position` as the poster (0 to 1). Draw right after it. */
    resize(focusX: number, focusY: number) {
      const ratio = Math.min(devicePixelRatio, images[0]!.width / canvas.clientWidth) // never more pixels than the picture has
      canvas.width = Math.round(canvas.clientWidth * ratio)
      canvas.height = Math.round(canvas.clientHeight * ratio)
      const box = canvas.width / canvas.height
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(u.cover, Math.min(1, box / shape), Math.min(1, shape / box))
      gl.uniform2f(u.focus, focusX, focusY)
    },
    draw({ x, y, on, key, amb }: Light) {
      const lamp = x * (keys.length - 1)
      gl.uniform1fv(u.w, keys.map((_, i) => Math.max(0, 1 - Math.abs(i - lamp)) * key))
      gl.uniform1f(u.wa, amb)
      gl.uniform1f(u.wl, on * 0.9)
      gl.uniform2f(u.par, (rest.x - x) * 0.01, (rest.y - y) * 0.007)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}
