// Blocking script for the root document. It runs before paint and applies the
// same rules as next-themes: localStorage key `theme`, class `light`, `dark`,
// `plasma`, or `tor` on <html>, and `color-scheme`. A saved light, dark,
// plasma, or tor choice wins. Missing or `system` follows the OS (green and
// gold), except on a .onion host or in Tor Browser, where the first visit
// uses the Tor theme and stores that choice so next-themes does not replace
// it. The widget embed overwrites this a moment later with the host theme
// (src/app/widget/theme.ts).
//
// Tor detection matches src/lib/tor-context.ts: onion hostname, a Tor Browser
// token, or Firefox with no WebRTC. No canvas, font, or screen probe.
//
// Inline on purpose. The Content-Security-Policy already allows 'unsafe-inline'
// scripts because Next, JSON-LD, and next-themes inject them. This does not add
// a host or a nonce, and it does not change that policy.

export const themeInitScript = `(function(){try{
var saved=localStorage.getItem('theme');
var known=saved==='dark'||saved==='light'||saved==='plasma'||saved==='tor';
var host=(location.hostname||'').replace(/\\.$/,'').toLowerCase();
var ua=navigator.userAgent||'';
var w=window;
var firefox=ua.indexOf('Firefox/')!==-1&&ua.indexOf('Seamonkey')===-1;
var noRtc=!w.RTCPeerConnection&&!w.webkitRTCPeerConnection&&!w.mozRTCPeerConnection;
var tor=host.endsWith('.onion')||ua.indexOf('TorBrowser')!==-1||ua.indexOf('Tor Browser')!==-1||(firefox&&noRtc);
var m;
if(known)m=saved;
else if(tor){m='tor';try{localStorage.setItem('theme','tor')}catch(e){}}
else m=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
if(m!=='dark'&&m!=='light'&&m!=='plasma'&&m!=='tor')m=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
var e=document.documentElement;
e.classList.remove('light','dark','plasma','tor');
e.classList.add(m);
e.style.colorScheme=m==='light'?'light':'dark'
}catch(e){}})();`
