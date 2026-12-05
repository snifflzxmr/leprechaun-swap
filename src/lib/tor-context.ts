// Runs in the document head before paint. It only sets attributes on <html>,
// which already opts out of hydration warnings. The Tor badge, the clearnet
// tip, and the third-party gates read those attributes, so the first client
// render matches the server.
//
// Detection stays on three signals. None of them read canvas, fonts, WebGL,
// screen size, timezone, or the plugin list:
//   1. The hostname ends in .onion.
//   2. The user agent still carries the historical Tor Browser token.
//   3. Firefox with no WebRTC constructor. Tor Browser is Firefox with peer
//      connections disabled. Stock Firefox keeps WebRTC. Chrome is ignored.

export const torInitScript = `(function(){try{
var host=(location.hostname||'').replace(/\\.$/,'').toLowerCase();
var onion=host.endsWith('.onion');
if(onion)document.documentElement.setAttribute('data-onion','');
var ua=navigator.userAgent||'';
var announced=ua.indexOf('TorBrowser')!==-1||ua.indexOf('Tor Browser')!==-1;
var firefox=ua.indexOf('Firefox/')!==-1&&ua.indexOf('Seamonkey')===-1;
var w=window;
var noRtc=!w.RTCPeerConnection&&!w.webkitRTCPeerConnection&&!w.mozRTCPeerConnection;
if(onion||announced||(firefox&&noRtc))document.documentElement.setAttribute('data-tor','');
}catch(e){}})();`

export function isTorDocument(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-tor')
}
