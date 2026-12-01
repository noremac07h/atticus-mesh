/* Runs before the page draws: offline support, and the light/dark choice so there is no flash. */
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
/* Light or dark: follows the system unless one is picked with the sun/moon button. The choice
   is kept in localStorage ("atticus-theme"), which all the Atticus web apps share, so it applies to every one. */
try { var t = localStorage.getItem("atticus-theme"); if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t); } catch (e) {}
