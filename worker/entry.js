// The build embeds static assets and the API bundle into one Worker ES module.
export default { async fetch(req,env) {
  const url=new URL(req.url);
  if(url.pathname.startsWith('/api/'))return handleApi(req,env);
  if(req.method!=='GET'&&req.method!=='HEAD')return new Response('Method not allowed',{status:405});
  const asset=ASSETS[url.pathname==='/'?'/index.html':url.pathname];
  if(!asset)return new Response('Not found',{status:404});
  const headers={'content-type':asset.type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','cache-control':asset.type.includes('html')?'no-store':'public, max-age=300','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"};
  return new Response(req.method==='HEAD'?null:asset.binary?Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0)):asset.data,{headers});
}};
