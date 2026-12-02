// Blocking script for the root document. It runs before paint and applies the
// same rules as next-themes: localStorage key `theme`, class `light` or `dark`
// on <html>, and `color-scheme`. Missing or `system` follows the OS. A saved
// `light` or `dark` wins. The widget embed overwrites this a moment later with
// the host theme (src/app/widget/theme.ts).
//
// Inline on purpose. The Content-Security-Policy already allows 'unsafe-inline'
// scripts because Next, JSON-LD, and next-themes inject them. This does not add
// a host or a nonce, and it does not change that policy.

export const themeInitScript = `(function(){try{var t=localStorage.getItem('theme')||'system';var m=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t;var e=document.documentElement;e.classList.remove('light','dark');if(m==='dark'||m==='light'){e.classList.add(m);e.style.colorScheme=m}}catch(e){}})();`
