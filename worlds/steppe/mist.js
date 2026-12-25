// Sun shafts: the light that the low mist sends back, marched at half size through the shadow of whatever stands in it.
import * as THREE from "three";
import { COMMON, FULL_VS } from "./glsl.js";
export function createMist(U) {
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const u = { uDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uR: { value: new THREE.Vector2() }, uBeam: { value: new THREE.Vector4(.02, .2, 0, 0) }, uReach: { value: 420 }, uBank: { value: new THREE.Vector4(-22, -168, 92, .16) } };
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, ...u }, vertexShader: FULL_VS, depthTest: false, depthWrite: false, fragmentShader: COMMON + /* glsl */`
    uniform sampler2D uDepth; uniform mat4 uInv; uniform vec2 uR; uniform vec4 uBeam; uniform float uReach; uniform vec4 uBank;   // where the mist is thick: x, z, radius, how much elsewhere; density, falloff, base height, strength
    void main(){ vec2 uv=gl_FragCoord.xy/uR; float z=textureLod(uDepth,uv,0.).r; vec4 q=uInv*vec4(vec3(uv,z)*2.-1.,1.); vec3 r=q.xyz/q.w-cameraPosition; float D=length(r); vec3 d=r/D; float L=min(D,uReach);
      vec2 g=floor(gl_FragCoord.xy); float j=fract(52.9829189*fract(dot(g,vec2(.06711056,.00583715)))); float s=0.,T=1.;
      for(int i=0;i<26;i++){ float a=(float(i)+j)/26., t=L*a; vec3 p=cameraPosition+d*t; vec2 w=p.xz+vec2(uWind.x*1.6,uWind.x*.5);
        float n=nzl(vec2(w.x/330.,w.y/118.)).r*.64+nzl(vec2(w.x/88.+.2,w.y/39.+p.y*.01)).r*.36; float k=uBeam.x*exp(-max(p.y-uBeam.z,-3.)*uBeam.y)*(.10+1.7*smoothstep(.40,.62,n))*mix(uBank.w,1.,smoothstep(uBank.z,uBank.z*.25,length(p.xz-uBank.xy)))*L/26.;
        s+=T*k*ceilVis(p)*objVis1(p); T*=exp(-k*1.1); }
      float m=max(dot(d,uSun),0.); float ph=.075+.10*pow(m,4.)+.25*pow(m,30.);
      gl_FragColor=vec4(uSunCol*s*ph*uBeam.w,1.); }` });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3)); mesh.frustumCulled = false; const scene = new THREE.Scene(); scene.add(mesh);
  return { rt, u, scene, size(w, h, depth) { rt.setSize(w >> 1, h >> 1); u.uR.value.set(w >> 1, h >> 1); u.uDepth.value = depth; },
    render(renderer, cam) { if (u.uBeam.value.w < .003) return false; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); return true; },
    dispose() { rt.dispose(); mat.dispose(); mesh.geometry.dispose(); } };
}
