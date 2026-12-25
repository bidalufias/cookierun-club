import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Runner } from './gfx/runner';
import { SCALE } from './gfx/gait';

// A small studio pass on the game's existing WebGL context. Render the actual
// race mesh after the street effects so neither rain nor motion blur hides the face.
export class Portrait {
  private camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,10);
  private target = new THREE.WebGLRenderTarget(1,1);
  private light = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
  private previous = new THREE.Color();
  private viewport = new THREE.Vector4();
  private foot = [new THREE.Vector3(),new THREE.Vector3()];
  private motion = matchMedia('(prefers-reduced-motion: reduce)');
  private material = new THREE.ShaderMaterial({
    uniforms:{
      image:{value:this.target.texture}, px:{value:0},
      left:{value:this.foot[0]}, right:{value:this.foot[1]},
    },
    transparent:true, depthTest:false, depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 vUv;
      uniform sampler2D image;
      uniform float px;
      uniform vec3 left,right;
      float shade(vec2 p,vec2 size) {
        vec2 q=p/size;
        return exp(-dot(q,q));
      }
      void main(){
        vec4 col=texture2D(image,vUv);
        vec2 d=vec2(px,0.);
        float ink=max(max(texture2D(image,vUv+d.xy).a,texture2D(image,vUv-d.xy).a),
                      max(texture2D(image,vUv+d.yx).a,texture2D(image,vUv-d.yx).a));
        float contact=shade(vUv-left.xy,vec2(.065,.016))*left.z+
                      shade(vUv-right.xy,vec2(.065,.016))*right.z;
        float dark=shade(vUv-vec2(.5,.049),vec2(.22,.036))*.56+contact*.65;
        float a=col.a+(1.-col.a)*clamp(max(ink*.94,dark),0.,1.);
        if(a<.002)discard;
        gl_FragColor=vec4((col.rgb+vec3(.006,.009,.033)*(a-col.a))/a,a);
        #include <colorspace_fragment>
      }`
  });
  private quad = new FullScreenQuad(this.material);

  constructor(readonly slot:HTMLElement) {
    this.light.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 vLight;\n' + shader.vertexShader
        // The longer shirts must ride up the leading thigh when a knee
        // lifts. Blend the lower front panel more firmly to that leg.
        .replace('#include <skinning_vertex>', `
          #include <skinning_vertex>
          if(skinIndex.x==0. && position.y<.93 && skinWeight.y>0. && uv.y>.24) {
            float front=1.-smoothstep(-.17,.06,position.z);
            float follow=mix(.39,.95,front)*smoothstep(.01,.068,.93-position.y);
            // For a high knee, bunch the front at the hip instead of flipping the hem inside out.
            vec3 thigh=(bindMatrixInverse*boneMatY*bindMatrix*vec4(0.,-1.,0.,0.)).xyz;
            float high=smoothstep(-.41,0.,thigh.y);
            follow=mix(follow,skinWeight.y,.91*high);
            vec4 shift=(boneMatY-boneMatX)*skinVertex;
            transformed+=(bindMatrixInverse*shift).xyz*max(0.,follow-skinWeight.y);
            float gather = (1.-high)*front*smoothstep(.015,.145,(bindMatrixInverse*shift).y);
            transformed.y+=.008*gather;
            transformed.z-=.028*gather;
          }
        `)
        .replace('#include <project_vertex>', `
          #include <project_vertex>
          vLight = normalize(normalMatrix*objectNormal);
        `);
      shader.fragmentShader = 'varying vec3 vLight;\n' + shader.fragmentShader
        .replace('#include <opaque_fragment>', `
          vec3 n = normalize(vLight);
          if(n.z<0.) n=-n;
          float key=dot(n,normalize(vec3(-.65,.72,.76)));
          float sun=smoothstep(-.08,.13,key);
          float rim=pow(1.-abs(n.z),3.);
          outgoingLight *= mix(vec3(.52,.51,.65),vec3(1.13,1.06,1.),sun)+.17*key;
          outgoingLight += rim*(vec3(.21,.32,.47)*max(n.x,0.)+vec3(.74,.51,.19)*max(-n.x,0.));
          if(!gl_FrontFacing && vMapUv.y>.24 && vMapUv.y<.5) outgoingLight*=.19;
          #include <opaque_fragment>
        `);
    };
  }

  tap(x:number,y:number,runner:Runner) {
    const box=this.slot.getBoundingClientRect();
    if(!this.motion.matches && Math.abs(x-box.left-box.width/2)<box.height*.36 && y>=box.top && y<=box.bottom)
      runner.nextDrill();
  }

  draw(r:THREE.WebGLRenderer,runner:Runner,dt:number) {
    const rect=this.slot.getBoundingClientRect();
    const h=Math.min(rect.height,rect.width*1.2);
    if(h<2) return;
    const canvas=r.domElement.getBoundingClientRect();
    const size=Math.min(800,Math.ceil(h*2));
    this.target.setSize(size,size);
    this.material.uniforms.px.value=1.45/h;
    const frame=1.046*SCALE;
    this.camera.zoom=1/frame;
    this.camera.position.set(0,.946*SCALE,0);
    this.camera.rotation.x=-.069;
    this.camera.translateZ(4);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const {root,mesh}=runner, race=mesh.material as THREE.MeshStandardMaterial;
    this.light.map=race.map;
    root.visible=true;
    root.position.set(0,0,0);
    runner.warmUp(dt,this.motion.matches);
    root.updateMatrixWorld(true);
    for (let i=0;i<2;i++) {
      const shoe=mesh.skeleton.getBoneByName(i?'ankle1':'ankle-1')!;
      const p=this.foot[i].set(0,-.095,-.045).applyMatrix4(shoe.matrixWorld);
      const weight=Math.exp(-6*Math.max(p.y,0));
      p.y=0; p.project(this.camera); p.set(.5+p.x*.5,.5+p.y*.5,weight);
    }
    const alpha=r.getClearAlpha(), clear=r.autoClear;
    r.getClearColor(this.previous); r.getViewport(this.viewport);
    mesh.material=this.light;
    r.setRenderTarget(this.target); r.setClearColor(0,0);
    r.render(root,this.camera);
    mesh.material=race;
    root.visible=false;
    r.setClearColor(this.previous,alpha); r.setRenderTarget(null);
    r.autoClear=false;
    r.setViewport(rect.left-canvas.left+(rect.width-h)/2,canvas.bottom-rect.bottom,h,h);
    this.quad.render(r);
    r.setViewport(this.viewport); r.autoClear=clear;
  }
}
