import { inkAt, toolCss, type Mode, type Tools } from './css.ts';
import { inkOn, type Swatch } from './colorEngine.ts';

export const safe=(text:string)=>text.replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
export const originNote=(link:string)=>`<!-- Made with Chromatic 38. Open this link to change the colours or settings:
     ${link.replace(/--+|[<>]/g,'')} -->`;
/** A small finished web page in one file, using everything from the Tools page. `faces` holds its fonts, as @font-face rules with the files inside. `show` fixes it to one mode, for the preview. */
export function starterPage(tools:Tools,palette:readonly Swatch[],{name,link,faces='',show}:{name:string;link:string;faces?:string;show?:Mode}){
  const wavy=tools.shape.style!=='blob',own=show?{...tools,dark:'attribute' as const}:tools,button=own.dark==='attribute'&&!show,shape='<div class="ui-shape" aria-hidden="true"></div>';
  return `<!doctype html>
${originNote(link)}
<html lang="en"${show?` data-theme="${show}"`:''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your name here</title>
<meta name="description" content="One sentence about what you do. Search engines show it under your link.">${button?`
<script>
  // Before anything shows: the visitor's last choice, or else what their device uses.
  let theme; try { theme = localStorage.getItem('theme') } catch {}
  document.documentElement.dataset.theme = theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
</script>`:''}
<style>${faces?`
/* Fonts, built into this file. They cover Western European letters. */
${faces}`:''}
/* 1. Colours, sizes and components (${safe(name)}) */
${toolCss('all',own,palette,false)}
/* 2. This page */
:root { color-scheme: ${own.dark==='attribute'?'light':'light dark'}; --color-on-shape: ${inkOn(inkAt(palette,tools.shape.colour))}; }
[data-theme="dark"] { color-scheme: dark; }
*, ::before, ::after { box-sizing: border-box; }
body { margin: 0; background: var(--color-background); color: var(--color-text); font-size: var(--text-base); line-height: var(--leading-base); }
h1, h2, h3, p { margin: 0; }
h1 { font-size: var(--text-4xl); line-height: var(--leading-4xl); letter-spacing: -0.03em; text-wrap: balance; overflow-wrap: break-word; }
h2 { font-size: var(--text-2xl); line-height: var(--leading-2xl); letter-spacing: -0.02em; text-wrap: balance; }
h3 { font-size: var(--text-lg); line-height: var(--leading-lg); }
.wrap { width: min(70rem, 100% - 2.5rem); margin-inline: auto; }
.site-header { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-6); padding-block: var(--space-4); }
.site-header strong { margin-right: auto; font-size: var(--text-lg); }
.site-header a, .site-footer a { color: var(--color-link); }
.site-header a { padding-block: 0.6rem; text-decoration: none; }
a:focus-visible { outline: ${tools.parts.ring}px solid var(--color-focus); outline-offset: 2px; }
.hero { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); align-items: center; gap: var(--space-12); padding-block: var(--space-16); }
.hero .ui-shape { width: min(100%, 24rem); margin-inline: auto; }
.lede { max-width: 34rem; margin-block: var(--space-4) var(--space-6); font-size: var(--text-lg); line-height: var(--leading-base); }
.section { padding-block: var(--space-16); }
.on-shape { background: var(--color-shape); color: var(--color-on-shape); }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: var(--space-6); margin-top: var(--space-8); }
.cards p { margin-top: var(--space-2); }
.contact { max-width: 34rem; }
.contact p { margin-block: var(--space-3) var(--space-6); }
.site-footer { padding-block: var(--space-8); font-size: var(--text-sm); }
</style>
</head>
<body>
<header class="wrap site-header">
  <strong>Your name</strong>
  <a href="#work">What I do</a>
  <a href="#contact">Contact</a>${button?`
  <button class="ui-button" type="button" id="theme" hidden>Dark</button>`:''}
</header>

<main>
  <div class="wrap hero">
    <div>
      <h1 class="ui-enter">Say what you do in one line</h1>
      <p class="lede ui-enter" style="--order: 1">Then say who it is for. Two short sentences are plenty, because most people only read the first one.</p>
      <p class="ui-enter" style="--order: 2"><a class="ui-button" href="#contact">Get in touch</a></p>
    </div>${wavy?'':`
    ${shape}`}
  </div>${wavy?`
  ${shape}`:''}

  <section class="section${wavy?' on-shape':''}" id="work">
    <div class="wrap">
      <h2>Three things you offer</h2>
      <div class="cards">
        <article class="ui-card"><h3>The main one</h3><p>Start with what people ask you for most, in the words they use.</p></article>
        <article class="ui-card"><h3>The quick one</h3><p>Something small that a new customer can say yes to today.</p></article>
        <article class="ui-card"><h3>The big one</h3><p>The work you would like more of. Say how long it takes.</p></article>
      </div>
    </div>
  </section>

  <section class="section ui-pattern" id="contact">
    <div class="wrap">
      <div class="ui-card contact">
        <h2>Make it easy to reach you</h2>
        <p>Tell people how soon you reply. Change the address in the button to your own.</p>
        <a class="ui-button" href="mailto:you@example.com">Email me</a>
      </div>
    </div>
  </section>
</main>

<footer class="wrap site-footer">© Your name</footer>${button?`
<script>
  const button = document.getElementById('theme'), root = document.documentElement;
  const label = () => { button.textContent = root.dataset.theme === 'dark' ? 'Light' : 'Dark'; button.setAttribute('aria-label', button.textContent + ' theme'); };
  button.hidden = false; label();
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; label();
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  });
</script>`:''}
</body>
</html>
`;
}
