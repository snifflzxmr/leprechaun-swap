// Blocking script for the root document. It runs before paint and applies the
// same rules as next-themes: localStorage key `theme`, class `light`, `dark`,
// or `plasma` on <html>, and `color-scheme`. Missing or `system` follows the
// OS (green and gold). A saved `light`, `dark`, or `plasma` wins. Plasma is
// the dark Monero palette. The widget embed overwrites this a moment later
// with the host theme (src/app/widget/theme.ts).
//
// Inline on purpose. The Content-Security-Policy already allows 'unsafe-inline'
// scripts because Next, JSON-LD, and next-themes inject them. This does not add
// a host or a nonce, and it does not change that policy.

export const themeInitScript = `(function(){try{var t=localStorage.getItem('theme')||'system';var m=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;if(m!=='dark'&&m!=='light'&&m!=='plasma')m=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var e=document.documentElement;e.classList.remove('light','dark','plasma');e.classList.add(m);e.style.colorScheme=m==='light'?'light':'dark'}catch(e){}})();`
