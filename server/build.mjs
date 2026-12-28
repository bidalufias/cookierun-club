import {build} from 'vite';
await build({configFile:false,publicDir:false,build:{
  outDir:'server/dist',target:'es2022',minify:true,
  lib:{entry:'server/api.ts',formats:['es'],fileName:()=> 'core.js'}
}});
