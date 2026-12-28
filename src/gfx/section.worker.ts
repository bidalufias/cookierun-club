import { buildJob, packGeometry, type Job, type Palette } from './section';

let atlas:Palette;
self.onmessage=({data}:{data:{atlas:Palette}|Job})=>{
  if('atlas' in data) {atlas=data.atlas;return;}
  const packet=packGeometry(buildJob(data,atlas));
  const buffers=[packet.index.buffer,...Object.values(packet.fields).map(f=>f.data.buffer)];
  self.postMessage({key:data.key,packet},{transfer:buffers as ArrayBuffer[]});
};
