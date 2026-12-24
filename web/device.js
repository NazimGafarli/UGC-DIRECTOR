// Namespaces protect local drafts from accidental exposure when another account signs in
// on this browser. They are not a substitute for device/OS access controls.
export const LEGACY_KEYS=Object.freeze({projects:'ugc-director-preview-projects-v1',brand:'ugc-director-brand-v2',metrics:'ugc-director-performance-v2',prefs:'ugc-director-settings-v2',captions:'ugc-director-captions-v1'});
export const LEGACY_MEDIA_DB='ugc-director-preview-media-v1';
export function scopedKeys(scope){
 if(typeof scope!=='string'||!/^(guest|[a-f0-9]{32}|session-[a-f0-9-]{36})$/.test(scope))throw Error('Invalid device scope.');
 return Object.fromEntries(Object.entries(LEGACY_KEYS).map(([name,key])=>[name,key+':'+scope]));
}
export function deviceMediaName(scope){scopedKeys(scope);return LEGACY_MEDIA_DB+':'+scope;}
export function legacyMediaIds(projects){return [...new Set((Array.isArray(projects)?projects:[]).flatMap(p=>[p?.photoId,p?.export?.id,...(Array.isArray(p?.clips)?p.clips.map(x=>x?.id):[])].filter(x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x))))];}

export function uiStorageKey(scope){scopedKeys(scope);return 'ugc-ui-v1:'+scope;}
