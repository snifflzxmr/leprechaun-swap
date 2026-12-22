// Blocking script for the root document. It runs before paint and applies the
// same rules as next-themes: localStorage key `theme`, class `dark`, `plasma`,
// `tor`, `monero`, `cannabis`, or `psilocybin` on <html>, and `color-scheme`. The forest (dark) theme is
// the default. A saved `light` or `system` choice is rewritten to `dark`, and
// the OS color scheme is ignored. A missing choice on a .onion host or in Tor
// Browser still starts on Tor and stores that choice so next-themes does not
// replace it. The widget embed overwrites this a moment later
// (src/app/widget/theme.ts).
//
// Tor detection matches src/lib/tor-context.ts: onion hostname, a Tor Browser
// token, or Firefox with no WebRTC. No canvas, font, or screen probe.
//
// Inline on purpose, so it can run before paint. The root layout puts the
// per-request CSP nonce on this tag. The script body itself stays free of
// that word so a saved theme still applies with no extra lookup.

export const themeInitScript = `(function(){try{
var saved=localStorage.getItem('theme');
if(saved==='light'||saved==='system'){saved='dark';try{localStorage.setItem('theme','dark')}catch(e){}}
var known=saved==='dark'||saved==='plasma'||saved==='tor'||saved==='monero'||saved==='cannabis'||saved==='psilocybin';
var host=(location.hostname||'').replace(/\\.$/,'').toLowerCase();
var ua=navigator.userAgent||'';
var w=window;
var firefox=ua.indexOf('Firefox/')!==-1&&ua.indexOf('Seamonkey')===-1;
var noRtc=!w.RTCPeerConnection&&!w.webkitRTCPeerConnection&&!w.mozRTCPeerConnection;
var tor=host.endsWith('.onion')||ua.indexOf('TorBrowser')!==-1||ua.indexOf('Tor Browser')!==-1||(firefox&&noRtc);
var m;
if(known)m=saved;
else if(tor){m='tor';try{localStorage.setItem('theme','tor')}catch(e){}}
else m='dark';
var e=document.documentElement;
e.classList.remove('light','dark','plasma','tor','monero','cannabis','psilocybin');
e.classList.add(m);
e.style.colorScheme='dark'
}catch(e){}})();`
