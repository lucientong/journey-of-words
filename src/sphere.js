// Orthographic ray/sphere intersection. The CPU projects labels in the same basis.
const vertex = `
attribute vec2 position;
void main() { gl_Position = vec4(position,0.,1.); }`

const fragment = `
precision highp float;
uniform sampler2D earth;
uniform vec2 size, center;
uniform float radius, texel;
const float pi = 3.14159265;

float grain(vec2 p) {
  vec3 a = fract(vec3(p.xyx)*.1031);
  a += dot(a, a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}

void main() {
  vec2 p = (gl_FragCoord.xy - size*.5)/radius;
  float d = length(p);
  float edge = (1.-d)*radius;
  if (edge < -1.) {
    float halo = exp(edge*.058)*.34 + exp(edge*.015)*.09;
    gl_FragColor = vec4(.23,.61,.73,halo);
    return;
  }
  vec3 n = vec3(p, sqrt(max(0.,1.-d*d)));
  float c = cos(center.y), s = sin(center.y);
  float lat = asin(clamp(n.y*c+n.z*s,-1.,1.));
  float lon = center.x + atan(n.x,n.z*c-n.y*s);
  vec2 uv = vec2(.5 + lon/(2.*pi), .5 - lat/pi);
  vec2 dx = vec2(texel,0.), dy = vec2(0.,texel*2.);
  float mask = texture2D(earth,uv).a;
  float border = max(max(texture2D(earth,uv+dx).a,texture2D(earth,uv-dx).a),
                     max(texture2D(earth,uv+dy).a,texture2D(earth,uv-dy).a));
  float light = max(0.,dot(n,normalize(vec3(-.62,.58,.75))));
  float rim = pow(1.-n.z,3.);
  vec3 sea = mix(vec3(.019,.062,.115),vec3(.077,.218,.296), light);
  vec3 land = mix(vec3(.102,.204,.245),vec3(.395,.606,.592),light);
  vec3 color = mix(sea, land, mask);
  color += vec3(.65,.68,.52) * max(0.,border-mask)*(.24+.45*light);
  vec2 grid = abs(fract(vec2(lon,lat)*12./pi+.5)-.5)*pi/12.*radius;
  float line = min(grid.x*max(.12,cos(lat)),grid.y);
  color += vec3(.19,.37,.42)*(1.-smoothstep(0.,1.25,line))*.52;
  color += (grain(gl_FragCoord.xy)-.5)*(.034+.059*mask);
  color += rim*vec3(.28,.55,.69) + .37*exp(-abs(edge)*.55);
  gl_FragColor = vec4(color, smoothstep(-1.,1.,edge)*.67+.33);
}`

export function renderer(canvas, image) {
  const gl = canvas.getContext('webgl', {
    alpha:true, premultipliedAlpha:false, depth:false, antialias:false, powerPreference:'low-power'
  })
  if (!gl) return null
  const program = gl.createProgram()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertex)
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program,'position')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0)
  const map = document.createElement('canvas')
  map.width = Math.min(innerWidth < 768 ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE))
  map.height = map.width / 2
  map.getContext('2d').drawImage(image,0,0,map.width,map.height)
  const target = gl.TEXTURE_2D
  gl.bindTexture(target, gl.createTexture())
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,map)
  gl.generateMipmap(target)
  const uniform = name => gl.getUniformLocation(program,name)
  gl.uniform1f(uniform('texel'),1/map.width)
  const size = uniform('size'), center = uniform('center'), scale = uniform('radius')
  return (width,height,radius,lon,lat) => {
    const ratio = Math.min(innerWidth < 768 ? 1.5 : 2, devicePixelRatio, 1800 / Math.max(width,height))
    const w = Math.round(width*ratio), h = Math.round(height*ratio)
    if (w !== canvas.width || h !== canvas.height) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0,0,w,h)
    }
    gl.uniform2f(size,w,h)
    gl.uniform2f(center,lon,lat)
    gl.uniform1f(scale,radius*ratio)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}

export function project(lon, lat, lon0, lat0) {
  const x = Math.cos(lat)*Math.sin(lon-lon0)
  const up = Math.sin(lat)
  const front = Math.cos(lat)*Math.cos(lon-lon0)
  return [x, front*Math.sin(lat0)-up*Math.cos(lat0), front*Math.cos(lat0)+up*Math.sin(lat0)]
}
