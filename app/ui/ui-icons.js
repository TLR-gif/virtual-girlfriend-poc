/* Original UI icon set. */
(function(g){
const ICON={
 menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
 dev:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-16-4 20"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
 send:'<path d="m3 4 18 8-18 8 4-8-4-8Z"/><path d="M7 12h14"/>',
 video:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
 eyes:'<path d="M1 12c3.4-5.3 7.6-5.3 11 0-3.4 5.3-7.6 5.3-11 0Z"/><circle cx="6.5" cy="12" r="1.75"/><path d="M12 12c3.4-5.3 7.6-5.3 11 0-3.4 5.3-7.6 5.3-11 0Z"/><circle cx="17.5" cy="12" r="1.75"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M20 12a8 8 0 0 0-14-5M4 12a8 8 0 0 0 14 5"/>',
 edit:'<path d="m14 5 5 5M3 21l5-1L21 7l-4-4L4 16l-1 5Z"/>',
 trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m5 4h2m4 0h2m-8 3h2"/>',
 contacts:'<path d="M3 5h18v14H3zM7 10a2 2 0 1 1 4 0 2 2 0 0 1-4 0zm-2 6c0-3 8-3 8 0m3-6h3m-3 4h3"/>',
 thumbup:'<path d="M7 10v10H3V10zm0 0 5-7c2 0 3 1 2 4l-1 3h6c2 0 2 1 2 3l-2 7H7"/>',
 thumbdown:'<path d="M7 4v10H3V4zm0 10 5 7c2 0 3-1 2-4l-1-3h6c2 0 2-1 2-3l-2-7H7"/>',
 image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-5 4 4 4-6 5 7"/>'
};
function icon(name){const el=document.createElement("span");el.innerHTML='<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+ICON[name]+'</svg>';return el.firstChild;}
g.VGUiIcon=icon;
})(globalThis);
