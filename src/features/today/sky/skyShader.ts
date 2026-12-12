/**
 * 하늘을 그리는 셰이더 (12-06). 그림 파일이 없다 — 화소마다 계산한다.
 *
 * 구름은 겹친 잡음 두 겹이고, 빛(달 · 해) 쪽으로 한 번 더 읽어 밝은 면과 그늘을 가른다. 달 · 해는 오른쪽 위 구석에
 * 작게 선다(12-13) — 가운데에 두던 때는 지난 7일 칸 바로 뒤에 걸렸다. 비는 굵기와 속도가 다른
 * 세 겹의 짧은 선 — 위쪽 띠에서만 떨어지고 지난 7일 칸 높이에서 사라진다(12-13, 그 글자 위로 줄기가 지나가지 않게).
 * 별은 격자 칸마다 하나씩 흩은 점이다. 끝에 한 화소 미만의 잡음을 더해 색 띠가 서지 않게 한다.
 */

export const SKY_VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

export const SKY_FRAGMENT = `
precision highp float;
uniform vec2 R; uniform float T;
uniform vec3 top, bot, lit, shade, light;
uniform float cover, rain, stars, glow, disc;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * n(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
float cloud(vec2 p, float t){ vec2 q = p + vec2(t, 0.); return fbm(q + .9 * vec2(fbm(q * 1.4 + t * .4), fbm(q * 1.4 - 3.7))); }
void main(){
  vec2 uv = gl_FragCoord.xy / R; float asp = R.x / R.y;
  vec2 p = vec2(uv.x * asp, uv.y);
  vec3 col = mix(bot, top, pow(uv.y, .8));
  vec2 lp = vec2(.94 * asp, .86); float d = length(p - lp);
  col += light * glow * (exp(-d * 2.4) * .55 + exp(-d * 9.) * .5);
  vec2 g = p * 70.; vec2 id = floor(g); float r = h(id);
  vec2 o = (vec2(h(id + 1.3), h(id + 2.7)) - .5) * .7;
  float st = smoothstep(.09 * r + .02, 0., length(fract(g) - .5 - o)) * step(.9, r);
  col += stars * st * (.55 + .45 * sin(T * 1.3 + r * 50.)) * vec3(.9, .95, 1.) * smoothstep(0., .5, uv.y);
  col = mix(col, light, disc * smoothstep(.06, .05, d));
  float t = T * .010;
  vec2 a = p * vec2(.75, 1.9) + vec2(0., 1.), b = p * vec2(1.5, 3.4) + vec2(7., 3.);
  float c1 = cloud(a, t), c2 = cloud(b, t * 1.7);
  float th = mix(.78, .30, cover);
  float m1 = smoothstep(th, th + .22, c1), m2 = smoothstep(th + .06, th + .26, c2);
  vec2 ld = normalize(lp - p + 1e-4) * .09;
  float lt = clamp((c1 - cloud(a + ld * vec2(.75, 1.9), t)) * 5.5 + .45, 0., 1.);
  vec3 cc = mix(shade, lit, lt) + light * glow * exp(-d * 3.2) * .55;
  col = mix(col, cc, m1 * .95);
  col = mix(col, mix(shade, lit, .55 + .3 * lt), m2 * .5 * (1. - m1 * .6));
  float acc = 0.;
  for (int i = 0; i < 3; i++) { float fi = float(i); float sc = 46. + fi * 38.;
    vec2 q = vec2(p.x + p.y * .16, p.y); float cx = floor(q.x * sc); float rr = h(vec2(cx, fi * 7.3));
    float y = fract(q.y * (1.6 + fi * .9) + T * (1.5 + rr * 1.1 + fi * .45) + rr * 13.);
    float xw = abs(fract(q.x * sc) - .5);
    acc += smoothstep(.10 - fi * .02, 0., xw) * smoothstep(0., .04, y) * smoothstep(.30, .04, y) * step(.45, rr) * (.55 - fi * .14); }
  col += rain * acc * vec3(.72, .8, .95) * .42 * smoothstep(.4, .78, uv.y);
  col = mix(col, vec3(.30, .35, .43), rain * .16 * (1. - uv.y));
  col += (h(gl_FragCoord.xy + fract(T)) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

export const SKY_UNIFORMS = ["top", "bot", "lit", "shade", "light", "cover", "rain", "stars", "glow", "disc"] as const;
