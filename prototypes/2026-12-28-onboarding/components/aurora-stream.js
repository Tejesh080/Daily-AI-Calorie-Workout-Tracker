// <aurora-stream>: one ribbon of silk with light on it, drifting across the dark.
//
// The cloth is folded. Every fold has one crisp lit edge and falls away softly behind it, the folds run together and
// apart along the stream, and between them the page is truly dark. Nothing in it is a blurred blob.
import { mix, still, tick } from './motion.js';

const FRAG = `
#extension GL_OES_standard_derivatives : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r; uniform float t; uniform vec4 A; uniform vec2 B;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
// x along the stream, y across it. Gives the light, and where across the cloth it is (-1 to 1).
vec2 silk(vec2 p,float s,float wide,float T){
  float x=p.x;
  float c=.15*sin(x*1.55+s+T*.16)+.05*sin(x*3.3-T*.12+s*2.3);
  float w=wide*(.62+.38*sin(x*1.9+s*1.7-T*.11));             // narrows and widens, never closes
  float d=(p.y-c)/w;
  float bend=n(vec2(x*1.05-T*.07+s*7.,d*.42+s))*1.7+.16*sin(x*3.1+T*.13+d*1.3+s);
  float f=d*2.7+bend*1.7+s;
  float g=fract(f), id=floor(f);
#ifdef GL_OES_standard_derivatives
  float px=min(fwidth(f),.5);
#else
  float px=.03;
#endif
  float lit=(pow(g,5.)*.85+g*g*.30)*smoothstep(1.,min(.945,1.-px*2.6),g)*(1.-.35*smoothstep(.08,.4,px));                 // the fold: a soft back and a crisp edge
  float g2=fract(f*3.+bend*.7), l2=pow(g2,3.)*smoothstep(1.,.86,g2)*.34*smoothstep(.13,.04,px);
  float each=.34+.92*h(vec2(id,floor(s*10.)));
  float thread=.80+.30*n(vec2(f*34.,x*2.2-T*.15));
  float along=.50+.75*n(vec2(x*2.1-T*.20+id*3.7,id));         // the light travels along each fold
  float body=exp(-d*d*1.55);
  return vec2((lit*each*along+l2*g*.55*along)*thread*body,d);
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*r)/r.x;
  float ca=cos(A.x),sa=sin(A.x); vec2 q=vec2(ca*p.x+sa*p.y,-sa*p.x+ca*p.y); q.y-=A.y;
  float ends=smoothstep(-1.7,-.5,q.x)*smoothstep(1.7,.5,q.x); q.x+=B.x;
  vec2 a=silk(q,B.y,A.z,t);
  float I=a.x*ends*2.6; I=I*I*1.35/(.40+I);                        // dark stays dark, light stays light
  vec3 lime=vec3(.722,1.,.173), mint=vec3(.486,1.,.796), gold=vec3(1.,.80,.42), pale=vec3(.95,1.,.86);
  vec3 col=mix(lime,mint,smoothstep(.1,1.25,a.y)*.60);
  col=mix(col,gold,smoothstep(.2,1.3,-a.y)*.45);
  col=mix(col*vec3(.50,.86,.70),col,smoothstep(.0,.30,I));    // the shade side is cool, never olive
  col=mix(col,pale,smoothstep(.55,1.7,I)*.80);
  vec2 v=vec2((gl_FragCoord.x/r.x-.5)*1.05,(gl_FragCoord.y/r.y-.5)*1.18);
  float dark=smoothstep(.80,.20,length(v));
  vec3 o=vec3(.0196,.0235,.0196)+col*I*A.w*dark;
  o+=(h(gl_FragCoord.xy+fract(t)*61.)-.5)*.012;
  gl_FragColor=vec4(o,1.);
}`;
class AuroraStream extends HTMLElement {
  /** Angle, place across the screen, width and strength; how far along the ribbon we are, and which ribbon it is. */
  now = [0.95, 0, 0.3, 0, 0, 1.2];
  want = [0.95, 0, 0.3, 0.5, 0, 1.2];
  t = 14;
  connectedCallback() {
    const c = document.createElement('canvas'), gl = c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    this.append(c); this.setAttribute('aria-hidden', 'true');
    gl?.getExtension('OES_standard_derivatives');
    if (!gl) return void this.classList.add('plain');
    const p = gl.createProgram();
    for (const [k, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = Object.fromEntries(['r', 't', 'A', 'B'].map((k) => [k, gl.getUniformLocation(p, k)]));
    let fresh = true, wait = 0;
    new ResizeObserver(() => { const s = 1; c.width = Math.max(2, this.clientWidth * s); c.height = Math.max(2, this.clientHeight * s); gl.viewport(0, 0, c.width, c.height); fresh = true; }).observe(this);
    tick((dt) => {
      wait += dt;
      if (document.hidden || wait < 0.03 || (still.matches && !fresh)) return;
      const f = still.matches ? 1 : 1 - Math.exp(-wait * 1.9);
      if (!still.matches) this.t += wait;
      wait = 0; fresh = false;
      this.now = this.now.map((x, i) => mix(x, this.want[i], f));
      const [a, b, w, s, x, k] = this.now;
      gl.uniform2f(u.r, c.width, c.height); gl.uniform1f(u.t, this.t); gl.uniform4f(u.A, a, b, w, s); gl.uniform2f(u.B, x, k);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    this.refresh = () => { fresh = true; };
  }
  to(...want) { this.want = want; this.refresh?.(); }
}
customElements.define('aurora-stream', AuroraStream);
