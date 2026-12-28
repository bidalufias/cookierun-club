export const project='https://xutzfyqgvvtlerlarnlz.supabase.co';
// The local content tool can preview the exact shipped files with the network
// pointed at a loopback-only mock. A public link can never select another host.
const local=typeof location!=='undefined' && ['127.0.0.1','localhost'].includes(location.hostname)
  && (location.port==='4180'||new URLSearchParams(location.search).get('catalog')==='local');
const origin=local ? location.origin : project;
export const base=origin+'/functions/v1/cookie-club-v';
export const artBase=origin+'/storage/v1/object/public/club-art/';
