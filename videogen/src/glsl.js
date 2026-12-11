// Shared GLSL snippets
export const NOISE = /* glsl */`
float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 hash22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),u.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<6;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float fbm4(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float sdEl(vec2 p, vec2 c, vec2 r){ return (length((p-c)/r)-1.)*min(r.x,r.y); }
float sdBox(vec2 p, vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
mat2 rot2(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
vec3 srgb2lin(vec3 c){ return pow(c, vec3(2.2)); }
`;

// Brain / head drawing. Coordinates: head roughly in [-0.5,0.5], facing left (-x).
export const BRAIN = /* glsl */`
float brainSDF(vec2 q){
  float cer = sdEl(q, vec2(0.04,0.10), vec2(0.30,0.235));
  cer = max(cer, -(q.y+0.07 - 0.25*max(0.,q.x-0.05)) );           // flatten underside
  float temporal = sdEl(q, vec2(-0.02,-0.02), vec2(0.20,0.10));
  cer = smin(cer, temporal, 0.06);
  float cbl = sdEl(q, vec2(0.21,-0.12), vec2(0.11,0.075));
  float stem = sdBox(rot2(-0.35)*(q-vec2(0.12,-0.2)), vec2(0.04,0.1));
  return smin(smin(cer, cbl, 0.03), stem, 0.03);
}
float headSDF(vec2 q){
  float skull = sdEl(q, vec2(0.04,0.08), vec2(0.355,0.315));
  float face  = sdEl(q, vec2(-0.13,-0.13), vec2(0.22,0.28));
  float jaw   = sdEl(q, vec2(-0.07,-0.31), vec2(0.17,0.11));
  float nose  = sdEl(q, vec2(-0.345,-0.07), vec2(0.045,0.07));
  float lips  = sdEl(q, vec2(-0.30,-0.25), vec2(0.04,0.05));
  float neck  = sdBox(q-vec2(0.09,-0.43), vec2(0.13,0.16));
  float d = smin(skull, face, 0.08); d = smin(d, jaw, 0.06); d = smin(d, nose, 0.03); d = smin(d, lips, 0.03); d = smin(d, neck, 0.08);
  return d;
}
// gyri pattern: returns 0..1 fold darkness
float gyri(vec2 q, float px){
  vec2 w = q*9.0 + vec2(fbm4(q*5.+1.7), fbm4(q*5.+8.3))*1.6;
  float g = fbm(w);
  float f = abs(fract(g*7.0)-0.5);
  float lw = 0.11 + px*40.;
  return 1.0 - smoothstep(lw, lw+0.08+px*60., f);
}
// lateral brain colour (fiery orange) ; returns vec4(rgb, alpha)
vec4 brainCol(vec2 q, float px){
  float d = brainSDF(q);
  if(d > 0.02) return vec4(0.);
  float a = smoothstep(px*2.+0.002, -px*2.-0.002, d);
  float folds = gyri(q, px);
  float tone = fbm4(q*3.+4.);
  vec3 base = mix(vec3(1.0,0.36,0.03), vec3(1.0,0.75,0.22), tone);
  vec3 c = mix(base*1.25, vec3(0.45,0.04,0.0), folds*0.85);
  c *= 0.7 + 0.6*smoothstep(-0.25, 0.0, -length(q-vec2(-0.05,0.2)));
  c += vec3(1.0,0.8,0.4)*smoothstep(-0.015, 0.0, d)*0.6;     // rim
  return vec4(c, a);
}
// sagittal MRI-like head ; returns vec4
vec4 headCol(vec2 q, float px){
  float hd = headSDF(q);
  if(hd > 0.02) return vec4(0.);
  float a = smoothstep(px*2.+0.002, -px*2.-0.002, hd);
  float bd = brainSDF(q);
  float n = fbm4(q*12.);
  vec3 tissue = mix(vec3(0.9,0.22,0.0), vec3(1.0,0.55,0.08), n);
  tissue *= 0.55 + 0.45*smoothstep(0.0,-0.05,hd);
  // skull ring
  float skull = smoothstep(0.035,0.012,abs(bd-0.03));
  vec3 c = mix(tissue, vec3(1.0,0.85,0.4)*1.3, skull*0.8);
  // eye / sinus
  c *= 1.0 - 0.7*smoothstep(0.05,0.0,sdEl(q, vec2(-0.24,0.0), vec2(0.06,0.045)));
  c *= 1.0 - 0.6*smoothstep(0.04,0.0,sdEl(q, vec2(-0.17,-0.13), vec2(0.08,0.04)));
  // brain inside
  if(bd < 0.0){
    float folds = gyri(q, px);
    vec3 b = mix(vec3(1.0,0.45,0.05), vec3(1.0,0.78,0.25), fbm4(q*4.));
    b = mix(b*1.2, vec3(0.5,0.05,0.0), folds*0.8);
    // corpus callosum
    float cc = smoothstep(0.02,0.0, abs(sdEl(q, vec2(0.04,0.04), vec2(0.13,0.06))));
    b = mix(b, vec3(1.0,0.9,0.55)*1.3, cc*0.7);
    c = mix(c, b, smoothstep(0.0,-0.01,bd));
  }
  return vec4(c, a);
}
`;
