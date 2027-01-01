import { inkAt, shadow, shapeSvg, toolCss, type Mode, type Tools } from './css.ts';
import { contrastRatio, hexToRgb, inkOn, type Swatch } from './colorEngine.ts';
import { fontOf, pairNote } from './pairs.ts';
import { originNote, safe } from './starter.ts';

/** A brand on a page or two: colours, fonts, components, pattern and shape, in one file that prints well. */
export function brandSheet(tools:Tools,palette:readonly Swatch[],{name,mood,link,faces='',mode}:{name:string;mood:string;link:string;faces?:string;mode:Mode}){
  const own={...tools,dark:'attribute' as const},{heading,body}=tools.fonts,wavy=tools.shape.style!=='blob';
  const swatch=({hex,role}:Swatch)=>{const {r,g,b}=hexToRgb(hex),ink=inkOn(hex);return `<li style="background:${hex};color:${ink}"><strong>${safe(role)}</strong><span>${hex}<br>${r} ${g} ${b}</span><small>${ink==='#FFFFFF'?'White':'Dark'} text, ${contrastRatio(ink,hex).toFixed(1)}:1</small></li>`};
  return `<!doctype html>
${originNote(link)}
<html lang="en" data-theme="${mode}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(name)} brand sheet</title>
<style>${faces?`\n${faces}`:''}
${toolCss('all',own,palette,false)}
:root { color-scheme: ${mode}; }
*, ::before, ::after { box-sizing: border-box; }
html { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
body { margin: 0; background: var(--color-background); color: var(--color-text); font-size: 1rem; line-height: 1.55; }
h1, h2, h3, p, ul, dl, dd { margin: 0; padding: 0; }
ul { list-style: none; }
main { width: min(62rem, 100% - 2.5rem); margin-inline: auto; padding-block: 2.5rem; display: grid; gap: 2.5rem; }
header { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem; }
h1 { font-size: clamp(2.25rem, 7vw, 4rem); line-height: 1.05; letter-spacing: -0.02em; }
h2 { margin-bottom: 1rem; font-size: 1.35rem; }
section { break-inside: avoid; }
.colours { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); border-radius: var(--radius); overflow: hidden; }
.colours li { display: grid; align-content: space-between; gap: 1.5rem; min-height: 11rem; padding: 1rem; font-size: 0.9rem; }
.two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); gap: 2rem; }
.big { font-size: 2.5rem; line-height: 1.1; overflow-wrap: anywhere; }
.letters { margin-top: 0.75rem; overflow-wrap: anywhere; }
.head { font-family: var(--font-heading); font-weight: var(--weight-heading); }
.parts { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
.tile { display: grid; min-height: 12rem; border: 1px solid var(--color-border); border-radius: var(--radius); overflow: hidden; }
.shape { place-items: ${wavy?'end stretch':'center'}; }
.shape svg { width: ${wavy?'100%':'9rem'}; height: ${wavy?`${tools.shape.tall}px`:'9rem'}; }
.shadows { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5rem; text-align: center; }
.shadows li { padding: 2rem 0.5rem; border-radius: var(--radius); background: var(--color-surface); }
.ui-enter { animation: none; }
@page { size: A4; margin: 0; }
@media print { main { width: auto; margin: 0; padding: 10mm 12mm; gap: 5.5mm; box-decoration-break: clone; -webkit-box-decoration-break: clone; } h1 { font-size: 2.5rem; } h2 { margin-bottom: 0.6rem; } .ui-button[onclick] { display: none; } .colours li { min-height: 7rem; gap: 0.5rem; } .tile { min-height: 9rem; }${wavy?'':' .shape svg { width: 7.5rem; height: 7.5rem; }'} .shadows li { padding-block: 1.25rem; } }
</style>
</head>
<body>
<main>
  <header>
    <div><h1>${safe(name)}</h1><p>${safe(mood)}</p></div>
    <button class="ui-button" type="button" onclick="print()">Print or save as PDF</button>
  </header>
  <section>
    <h2>Colours</h2>
    <ul class="colours">${palette.map(swatch).join('')}</ul>
  </section>
  <section>
    <h2>Fonts</h2>
    <div class="two">
      <div><p>Headings: ${fontOf(heading).name}</p><p class="big head">Colour first</p><p class="letters head">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789</p></div>
      <div><p>Text: ${fontOf(body).name}</p><p class="big">Colour first</p><p class="letters">ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789</p></div>
    </div>
    <p class="letters">${pairNote(tools.fonts).text}</p>
  </section>
  <section>
    <h2>Components</h2>
    <div class="two">
      <div class="ui-card"><h3>A card</h3><p>Corners are ${tools.parts.corner}px on buttons and ${tools.parts.corner*1.5}px on cards.</p></div>
      <div class="parts"><span class="ui-button">Button</span><input class="ui-input" aria-label="Text field" value="Text field" readonly></div>
    </div>
  </section>
  <section>
    <h2>Shadows</h2>
    <ul class="shadows">${([['Small',.35],['Medium',1],['Large',2]] as const).map(([label,size])=>`<li style="box-shadow:${shadow(tools.shadow,palette[0].hex,mode,size)}">${label}</li>`).join('')}</ul>
  </section>
  <section>
    <h2>Pattern and shape</h2>
    <div class="two"><div class="tile ui-pattern" role="img" aria-label="Pattern in ${inkAt(palette,tools.pattern.colour)}"></div><div class="tile shape" role="img" aria-label="Shape in ${inkAt(palette,tools.shape.colour)}">${shapeSvg(tools.shape,inkAt(palette,tools.shape.colour))}</div></div>
  </section>
</main>
</body>
</html>
`;
}
