/** Script inline: aplica tema, acento y fondo guardados antes del primer paint. */
export const prefsScript = `try{var d=document.documentElement;["theme","accent","wallpaper"].forEach(function(k){var v=localStorage.getItem(k);if(v)d.dataset[k]=v})}catch(e){}`;
