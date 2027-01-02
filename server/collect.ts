export type Kind = 'page' | 'logo' | 'action' | 'link' | 'heading' | 'text' | 'surface' | 'border' | 'graphic';
/** `at` names the element, for the first few of each colour. */
export type Sample = { hex: string; kind: Kind; at?: string };

/** Runs inside the scanned page, so it must stay self-contained: no imports or outer variables. */
export function collectSamples(): Sample[] {
  type Rgba = [number, number, number, number];
  const samples: Sample[] = [];
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const parsed = new Map<string, Rgba>();
  // Painting a pixel converts every CSS colour syntax (oklch, color(), …) to sRGB.
  const parse = (css: string): Rgba => {
    let rgba = parsed.get(css);
    if (!rgba) {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'transparent'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      parsed.set(css, rgba = [r, g, b, a / 255]);
    }
    return rgba;
  };
  const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Rgba;
  const backdrops = new Map<Element, Rgba>();
  const backdrop = (el: Element | null): Rgba => {
    if (!el) return [255, 255, 255, 1];
    let value = backdrops.get(el);
    if (!value) backdrops.set(el, value = over(parse(getComputedStyle(el).backgroundColor), backdrop(el.parentElement)));
    return value;
  };
  const named = new Map<string, number>();
  let current: Element = document.body;
  const name = (el: Element) => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : [...el.classList].slice(0, 2).map(c => `.${c}`).join(''));
  const add = (css: string, kind: Kind, under: Rgba) => {
    if (!css || css === 'none' || css.startsWith('url(')) return;
    const rgba = parse(css);
    if (rgba[3] < .05) return;
    const hex = '#' + over(rgba, under).slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), times = named.get(hex + kind) ?? 0;
    named.set(hex + kind, times + 1);
    samples.push(times < 3 ? { hex, kind, at: name(current) } : { hex, kind });
  };
  const box = (style: CSSStyleDeclaration, kind: Kind, under: Rgba, own: Rgba) => {
    add(style.backgroundColor, kind, under);
    for (const colour of style.backgroundImage.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g) ?? []) add(colour, kind === 'action' ? kind : 'graphic', own);
    for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
      if (parseFloat(style[`border${side}Width`]) > 0) { add(style[`border${side}Color`], 'border', own); break; }
    }
    if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) add(style.outlineColor, 'border', under);
  };

  add(`rgb(${backdrop(document.body).slice(0, 3).map(Math.round).join(' ')})`, 'page', [255, 255, 255, 1]);
  // shortcut: first 5,000 elements in document order, raise if long pages miss colours
  for (const el of [...document.body.querySelectorAll('*')].slice(0, 5000)) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    current = el;
    const style = getComputedStyle(el), under = backdrop(el.parentElement), own = backdrop(el);
    const action = el.matches('button,[role=button],input[type=submit],a[class*=btn i],a[class*=button i]');
    const link = !!el.closest('a[href]');
    if (el instanceof SVGElement) {
      if (!el.matches('path,rect,circle,ellipse,polygon,polyline,line,text')) continue;
      const kind = el.closest('header [class*=logo i],header [id*=logo i],header [aria-label*=logo i],header a[href="/"]') ? 'logo' : 'graphic';
      add(style.fill, kind, under); add(style.stroke, kind, under);
      continue;
    }
    box(style, action ? 'action' : 'surface', under, own);
    if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent?.trim())) {
      const kind = el.closest('h1,h2,h3,h4,h5,h6') ? 'heading' : link && !action ? 'link' : 'text';
      add(style.color, kind, own);
      if (style.textDecorationLine !== 'none') add(style.textDecorationColor, kind, own);
    }
    for (const pseudo of ['::before', '::after']) {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content !== 'none' && ps.content !== 'normal' && ps.display !== 'none') box(ps, 'graphic', own, own);
    }
  }
  return samples;
}

/** Lists the page's likely theme and palette switches. With `press`, activates the one with that label instead. Runs inside the scanned page. */
export function themeControls(press?: string): string[] {
  // Class names are left out: utility classes such as `transition-colors` would match almost everything.
  const hint = /theme|dark|light|appearance|colou?r|palette|skin|accent|contrast|edition|scheme/i, found = new Map<string, HTMLElement>();
  for (const el of document.querySelectorAll<HTMLElement>('button,summary,select,label,[role=button],[role=switch],[role=radio],[role=option],[role=tab],[role=menuitem],[role=menuitemradio],input[type=checkbox],input[type=radio],input[type=button]')) {
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const group = el.closest('[role=radiogroup],[role=group],[role=listbox],[role=menu],fieldset,dialog,[role=dialog]');
    const about = [el, group].map(e => e ? [e.getAttribute('aria-label'), e.getAttribute('title'), e.id, ...Object.entries((e as HTMLElement).dataset).flat()].join(' ') : '').join(' ');
    const text = (el instanceof HTMLSelectElement ? '' : el.innerText ?? '').trim();
    if (!hint.test(about) && !(text.length < 30 && hint.test(text))) continue;
    const name = (el.getAttribute('aria-label') || text || el.getAttribute('title') || el.id || 'Colour control').replace(/\s+/g, ' ').slice(0, 40);
    let label = name;
    for (let n = 2; found.has(label); n++) label = `${name} (${n})`;
    found.set(label, el);
  }
  const target = press === undefined ? undefined : found.get(press);
  if (target instanceof HTMLSelectElement) {
    target.selectedIndex = (target.selectedIndex + 1) % target.options.length;
    for (const type of ['input', 'change']) target.dispatchEvent(new Event(type, { bubbles: true }));
  } else target?.click();
  return [...found.keys()].slice(0, 16);
}

export type Listed = { colours: [css: string, rgba: number[]][]; variables: [name: string, rgba: number[]][] };

/** Undoes any earlier repaint and lists the page's colours, or, given replacements, applies them. Runs inside the scanned page. */
export function repaint(next?: { colours: Record<string, string>; variables: Record<string, string> }): Listed {
  type Undo = [style: CSSStyleDeclaration, prop: string, value: string, priority: string];
  const store = window as unknown as { chromatic38Undo?: Undo[] }, root = document.documentElement;
  // Without this, colours would be read halfway through the site's own transitions.
  const freeze = new CSSStyleSheet();
  freeze.replaceSync('*,*::before,*::after{transition:none!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, freeze];
  for (const [style, prop, value, priority] of (store.chromatic38Undo ?? []).reverse()) style.setProperty(prop, value, priority);
  const undo: Undo[] = store.chromatic38Undo = [];
  const set = (el: HTMLElement | SVGElement, prop: string, value: string) => {
    undo.push([el.style, prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
    el.style.setProperty(prop, value, 'important');
  };
  const props = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'text-decoration-color', 'background-image'];
  const pattern = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g;
  const uses: [HTMLElement | SVGElement, string, string][] = [];
  for (const el of [root, ...root.querySelectorAll('body,body *')].slice(0, 5000)) {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue;
    const style = getComputedStyle(el);
    for (const prop of el instanceof SVGElement ? [...props, 'fill', 'stroke'] : props) {
      const value = style.getPropertyValue(prop);
      if (value.includes('(') && value !== 'rgba(0, 0, 0, 0)') uses.push([el, prop, value]);
    }
  }
  const listed: Listed = { colours: [], variables: [] };
  if (next) {
    for (const [name, value] of Object.entries(next.variables)) set(root, name, value);
    // Whatever the variables did not reach is set on the element itself.
    for (const [el, prop, value] of uses) {
      const wanted = value.replace(pattern, c => Object.hasOwn(next.colours, c) ? next.colours[c] : c);
      if (wanted !== value && getComputedStyle(el).getPropertyValue(prop) !== wanted) set(el, prop, wanted);
    }
  } else {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const parse = (css: string) => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'transparent'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    listed.colours = [...new Set(uses.flatMap(([, , value]) => value.match(pattern) ?? []))].slice(0, 2000).map(css => [css, parse(css)]);
    // Mixed values are left out: they follow the variables they are mixed from.
    // shortcut: bare channel values such as `210 40% 98%` are not recognised, parse them if shadcn-style sites matter
    listed.variables = [...(root.computedStyleMap() as unknown as Iterable<[string, unknown]>)].filter(([name]) => name.startsWith('--')).map(([name, value]): [string, string] => [name, String(value).trim()])
      .filter(([, value]) => CSS.supports('color', value) && !/color-mix|from |currentcolor|var\(/i.test(value)).slice(0, 3000).map(([name, value]) => [name, parse(value)]);
  }
  void document.body.offsetHeight; // settle the new colours before transitions come back
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== freeze);
  return listed;
}

/** Text and the solid colour behind it, for contrast checks. Runs inside the scanned page. */
export function textPairs(): { text: number[]; background: number[]; large: boolean; count: number; sample: string }[] {
  type Rgba = [number, number, number, number];
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, parsed = new Map<string, Rgba>();
  const parse = (css: string): Rgba => {
    let rgba = parsed.get(css);
    if (!rgba) {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'transparent'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      parsed.set(css, rgba = [r, g, b, a / 255]);
    }
    return rgba;
  };
  const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map(i => Math.round(top[i] * top[3] + under[i] * (1 - top[3]))).concat(1) as Rgba;
  const known = new Map<Element, Rgba | null>();
  // null: an image or gradient is behind the text, so there is no single colour to compare with.
  const behind = (el: Element | null): Rgba | null => {
    if (!el) return [255, 255, 255, 1];
    let value = known.get(el);
    if (value === undefined) {
      const style = getComputedStyle(el), own = parse(style.backgroundColor);
      if (style.backgroundImage !== 'none') value = null;
      else if (own[3] === 1) value = own;
      else { const under = behind(el.parentElement); value = under && over(own, under); }
      known.set(el, value);
    }
    return value;
  };
  const pairs = new Map<string, { text: number[]; background: number[]; large: boolean; count: number; sample: string }>();
  for (const el of [...document.body.querySelectorAll('*')].slice(0, 5000)) {
    if (!(el instanceof HTMLElement)) continue;
    const words = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim();
    if (!words || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = el.getBoundingClientRect(), background = behind(el);
    if (box.width < 2 || box.height < 2 || !background) continue;
    const style = getComputedStyle(el), size = parseFloat(style.fontSize), large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    const text = over(parse(style.color), background), key = [text, background, large].join();
    const pair = pairs.get(key);
    if (pair) pair.count++; else pairs.set(key, { text: text.slice(0, 3), background: background.slice(0, 3), large, count: 1, sample: words.slice(0, 40) });
  }
  return [...pairs.values()].sort((a, b) => b.count - a.count).slice(0, 60);
}

/** Scrolls through the page once, so parts that appear on scroll are there to be read. Runs inside the scanned page. */
export async function scrollThrough() {
  const from = scrollY, wait = (ms: number) => new Promise(done => setTimeout(done, ms));
  for (let step = 1; step <= 15 && step * innerHeight < document.documentElement.scrollHeight; step++) { scrollTo({ top: step * innerHeight, behavior: 'instant' }); await wait(70); }
  scrollTo({ top: from, behavior: 'instant' });
  await wait(250);
}

/** Waits for fades to end, so nothing is measured halfway. Endless animations are not waited for. Runs inside the scanned page. */
export async function settle() {
  const ending = document.getAnimations().filter(a => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().endTime));
  await Promise.race([Promise.allSettled(ending.map(a => a.finished)), new Promise(done => setTimeout(done, 1500))]);
}

/** Measures how colours work together on the page: text on what is behind it, field edges, focus marks, surfaces. Runs inside the scanned page, so it must stay self-contained. */
export function inspect(tryFocus: boolean) {
  type Rgba = [number, number, number, number];
  type Layer = { fill: Rgba; stops: Rgba[]; picture: boolean; opacity: number; afloat: boolean; veil: boolean };
  const MAX = 5000, root = document.documentElement, every = [...document.body.querySelectorAll('*')], els = every.slice(0, MAX);
  // Stops the site's own transitions, so no colour is read halfway.
  const freeze = new CSSStyleSheet();
  freeze.replaceSync('*,*::before,*::after{transition:none!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, freeze];

  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, parsed = new Map<string, Rgba>();
  const parse = (css: string): Rgba => {
    let rgba = parsed.get(css);
    if (!rgba) {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = 'transparent'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      parsed.set(css, rgba = [r, g, b, a / 255]);
    }
    return rgba;
  };
  const coloursIn = (css: string) => (css.match(/(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g) ?? []).map(parse);
  const clear: Rgba = [0, 0, 0, 0];
  /** `top` painted over `under`, either of which may be see-through. */
  const over = (top: Rgba, under: Rgba): Rgba => {
    const a = top[3] + under[3] * (1 - top[3]);
    return a ? [0, 1, 2].map(i => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) as Rgba : clear;
  };
  const hex = (c: Rgba) => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const shown = (el: Element) => { const box = el.getBoundingClientRect(); return box.width >= 2 && box.height >= 2 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
  const name = (el: Element) => {
    const one = (e: Element) => e.tagName.toLowerCase() + (e.id ? `#${e.id}` : [...e.classList].slice(0, 2).map(c => `.${c}`).join(''));
    return (el.id || !el.parentElement || el.parentElement === document.body ? one(el) : `${one(el.parentElement)} > ${one(el)}`).slice(0, 120);
  };

  const layers = new Map<Element, Layer>();
  const layer = (el: Element): Layer => {
    let value = layers.get(el);
    if (!value) {
      const style = getComputedStyle(el), clipped = style.backgroundClip.includes('text'), image = clipped ? 'none' : style.backgroundImage;
      const veil = ['::before', '::after'].some(part => {
        const p = getComputedStyle(el, part);
        return p.content !== 'none' && p.content !== 'normal' && /absolute|fixed/.test(p.position) && Number(p.opacity) > .05 && (p.backgroundImage !== 'none' || parse(p.backgroundColor)[3] > .05) && parseFloat(p.width) >= el.clientWidth / 2 && parseFloat(p.height) >= el.clientHeight / 2;
      });
      layers.set(el, value = { fill: clipped ? clear : parse(style.backgroundColor), stops: image.includes('url(') ? [] : coloursIn(image).slice(0, 6), picture: image.includes('url('), opacity: Number(style.opacity), afloat: /absolute|fixed|sticky/.test(style.position), veil });
    }
    return value;
  };
  const scheme = getComputedStyle(root).colorScheme, darkCanvas = scheme.includes('dark') && (!scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches);
  const pictures = els.filter(el => (el.matches('img,video,canvas') || (el instanceof HTMLElement && layer(el).picture)) && shown(el)).slice(0, 400).map(el => ({ el, box: el.getBoundingClientRect() }));
  // Backgrounds that are not ancestors of the text, such as the pill that slides behind the chosen tab.
  const pills = els.filter(el => el instanceof HTMLElement && layer(el).afloat && layer(el).fill[3] > .05 && !layer(el).picture && shown(el)).slice(0, 200).map(el => ({ el, box: el.getBoundingClientRect(), fill: layer(el).fill }));
  /** What `top`, painted in `el`, looks like once every layer and opacity behind it is counted. */
  const seen = (el: Element | null, top: Rgba, stop = 0, x = NaN, y = NaN) => {
    let colour = top, stops = 0, picture = false, afloat = false;
    for (let n = el; n; n = n.parentElement) {
      const l = layer(n);
      if (colour[3] < .99) {
        if (l.picture || pictures.some(p => p.el !== n && n!.contains(p.el) && !p.el.contains(el) && x > p.box.left && x < p.box.right && y > p.box.top && y < p.box.bottom)) picture = true;
        for (const p of pills) {
          if (p.el === n || !n.contains(p.el) || p.el.contains(el) || !(x > p.box.left && x < p.box.right && y > p.box.top && y < p.box.bottom) || n !== commonAncestor(p.el, el!)) continue;
          // Earlier in the page is painted first, unless stacking says otherwise, so the result is marked as less certain.
          if (p.el.compareDocumentPosition(el!) & Node.DOCUMENT_POSITION_FOLLOWING || Number(getComputedStyle(p.el).zIndex) < 0) colour = over(colour, p.fill);
          afloat = true;
        }
        if (l.veil) afloat = true;
        if (l.stops.length) { stops = Math.max(stops, l.stops.length); colour = over(colour, l.stops[Math.min(stop, l.stops.length - 1)]); }
      }
      colour = over(colour, l.fill);
      if (colour[3] < .99 && l.afloat) afloat = true;
      colour = [colour[0], colour[1], colour[2], colour[3] * l.opacity];
    }
    return { colour: over(colour, darkCanvas ? [18, 18, 18, 1] : [255, 255, 255, 1]), stops, picture, afloat };
  };
  const commonAncestor = (a: Element, b: Element) => { let n: Element | null = a; while (n && !n.contains(b)) n = n.parentElement; return n; };
  const behind = (el: Element | null) => seen(el, clear);
  const edges = (el: Element, style = getComputedStyle(el)) => (['Top', 'Right', 'Bottom', 'Left'] as const).filter(side => parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none').map(side => parse(style[`border${side}Color`])).filter(c => c[3] > .01);

  // Text, and what is behind it.
  type Text = { options: [text: string, background: string][]; size: number; weight: number; kind: string; at: string; sample: string; count: number; doubt: string; faded: boolean };
  const texts = new Map<string, Text>(), missed = { count: 0, at: [] as string[] };
  const miss = (el: Element) => { missed.count++; if (missed.at.length < 5 && !missed.at.includes(name(el))) missed.at.push(name(el)); };
  const addText = (el: Element, css: string, kind: string, words: string, box: DOMRect, style: CSSStyleDeclaration, fade = 1) => {
    const own = parse(css), x = box.left + box.width / 2, y = box.top + box.height / 2, first = seen(el, clear, 0, x, y);
    if (own[3] < .05 || first.picture) { miss(el); return; }
    let faded = own[3] < .99 || fade < 1;
    for (let n: Element | null = el; n; n = n.parentElement) if (layer(n).opacity < .99) faded = true;
    const ink: Rgba = [own[0], own[1], own[2], own[3] * fade];
    const options = Array.from({ length: Math.max(1, first.stops) }, (_, i): [string, string] => [hex(seen(el, ink, i, x, y).colour), hex(seen(el, clear, i, x, y).colour)]);
    const size = parseFloat(style.fontSize), weight = Number(style.fontWeight) || 400, doubt = first.stops ? 'gradient' : first.afloat ? 'afloat' : el.closest('[aria-hidden=true]') ? 'decoration' : '';
    const key = [options, size >= 24 || (size >= 18.66 && weight >= 700), kind, doubt].join('|'), same = texts.get(key);
    if (same) { same.count++; same.size = Math.min(same.size, size); } else texts.set(key, { options, size, weight, kind, at: name(el), sample: words.slice(0, 40), count: 1, doubt, faded });
  };
  for (const el of els) {
    if (!(el instanceof HTMLElement) || !shown(el)) continue;
    const disabled = !!el.closest(':disabled,[aria-disabled=true],[inert]');
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const typed = el instanceof HTMLTextAreaElement || !/^(hidden|checkbox|radio|range|color|file|image)$/.test(el.type);
      if (typed && el.value) addText(el, getComputedStyle(el).color, disabled ? 'disabled' : 'text', el.type === 'password' ? '••••' : el.value, el.getBoundingClientRect(), getComputedStyle(el));
      else if (typed && el.placeholder) { const style = getComputedStyle(el, '::placeholder'); addText(el, style.color, disabled ? 'disabled' : 'placeholder', el.placeholder, el.getBoundingClientRect(), style, Number(style.opacity)); }
      continue;
    }
    const nodes = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent?.trim());
    if (!nodes.length || el.matches('script,style,noscript,option')) continue;
    const range = document.createRange(); range.selectNodeContents(nodes[0]);
    const box = range.getClientRects()[0], style = getComputedStyle(el);
    if (!box || box.width < 2) continue;
    const kind = disabled ? 'disabled' : el.closest('[class*=logo i],[id*=logo i]') ? 'logo' : el.closest('button,[role=button],a[class*=btn i],a[class*=button i]') ? 'action' : el.closest('h1,h2,h3,h4,h5,h6') ? 'heading' : el.closest('a[href]') ? 'link' : 'text';
    addText(el, style.webkitTextFillColor || style.color, kind, nodes.map(n => n.textContent).join(' ').replace(/\s+/g, ' ').trim(), box, style);
  }

  // Edges of form fields. A field without its own edge may sit in a wrapper that draws it.
  type Field = { edges: string[]; outside: string; at: string; count: number; doubt: string };
  const fields = new Map<string, Field>();
  for (const el of els) {
    if (!el.matches('input:not([type=hidden],[type=submit],[type=button],[type=reset],[type=image],[type=range],[type=color],[type=file]),textarea,select') || !shown(el) || el.matches(':disabled')) continue;
    if (el.matches('[type=checkbox],[type=radio]') && getComputedStyle(el).appearance !== 'none') continue;
    let box = el, found: string[] = [], outside = behind(el.parentElement);
    for (let up = 0; up < 3 && box.parentElement; up++, box = box.parentElement) {
      if (up && box.clientHeight > el.clientHeight * 2.5) break;
      const around = behind(box.parentElement), here = [...edges(box), ...coloursIn(getComputedStyle(box).boxShadow)].map(c => hex(seen(box, c).colour)), fill = hex(behind(box).colour);
      if (fill !== hex(around.colour)) here.push(fill);
      if (here.length) { found = here; outside = around; break; }
    }
    const field: Field = { edges: [...new Set(found)], outside: hex(outside.colour), at: name(el), count: 1, doubt: outside.stops || outside.picture ? 'gradient' : '' };
    const key = [field.edges, field.outside].join('|'), same = fields.get(key);
    if (same) same.count++; else fields.set(key, field);
  }

  // Surfaces, status colours, and how much of the page each background covers.
  type Surface = { fill: string; outside: string; border: string; shadow: boolean; kind: string; at: string; count: number };
  const surfaces = new Map<string, Surface>(), statuses = new Map<string, { tone: string; hex: string; cue: boolean; at: string }>();
  const COLS = 32, cell = Math.max(1, innerWidth / COLS), rows = Math.min(1000, Math.ceil(root.scrollHeight / cell)), grid: string[] = Array(COLS * rows).fill(hex(behind(document.body).colour));
  const fillGrid = (box: DOMRect, value: string) => {
    const from = Math.max(0, Math.round(box.left / cell)), to = Math.min(COLS, Math.round(box.right / cell)), end = Math.min(rows, Math.round((box.bottom + scrollY) / cell));
    for (let y = Math.max(0, Math.round((box.top + scrollY) / cell)); y < end; y++) for (let x = from; x < to; x++) grid[y * COLS + x] = value;
  };
  for (const el of els) {
    if (!(el instanceof HTMLElement) || !shown(el)) continue;
    const box = el.getBoundingClientRect(), l = layer(el), style = getComputedStyle(el), painted = l.fill[3] > .05 || l.stops.length > 0;
    if (l.picture || el.matches('img,video,canvas')) fillGrid(box, 'picture'); else if (painted) fillGrid(box, hex(behind(el).colour));
    const words = `${el.className} ${el.getAttribute('role') ?? ''} ${el.dataset.tone ?? ''} ${el.dataset.status ?? ''} ${el.dataset.variant ?? ''}`.toLowerCase();
    const tone = words.match(/(?:^|[-_\s])(success|error|danger|destructive|warning|warn|info)(?:$|[-_\s])/)?.[1];
    if (tone && statuses.size < 40 && (tone !== 'info' || /alert|badge|status|toast|banner|notice|message/.test(words))) {
      const colours = [parse(style.color), l.fill, ...edges(el, style)].filter(c => c[3] > .05), vivid = (c: Rgba) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
      const main = colours.sort((a, b) => vivid(b) - vivid(a))[0];
      if (main) { const colour = hex(seen(el, main).colour), kind = { danger: 'error', destructive: 'error', warn: 'warning' }[tone] ?? tone; statuses.set(kind + colour, { tone: kind, hex: colour, cue: !!el.innerText.trim() || !!el.querySelector('svg,img') || !!el.getAttribute('aria-label'), at: name(el) }); }
    }
    if (box.width < 120 || box.height < 48 || el.closest('button,[role=button],a[class*=btn i]') || l.picture || l.stops.length) continue;
    const lines = edges(el, style), shadow = coloursIn(style.boxShadow).some(c => c[3] > .02);
    if (!painted && !lines.length && !shadow) continue;
    const around = behind(el.parentElement);
    if (around.picture || around.stops) continue;
    const kind = el.matches('dialog,[role=dialog],[role=menu],[role=listbox],[role=tooltip],[popover]') ? 'raised' : el.matches('input,textarea,select,pre,code') ? 'sunken' : el.matches('article,li,[class*=card i],[class*=panel i],[class*=tile i]') ? 'card' : el.matches('main,section,header,footer,aside,nav') ? 'section' : 'box';
    const surface: Surface = { fill: hex(behind(el).colour), outside: hex(around.colour), border: lines.length ? hex(seen(el, lines[0]).colour) : '', shadow, kind, at: name(el), count: 1 };
    const key = [surface.fill, surface.outside, surface.border, shadow, kind].join('|'), same = surfaces.get(key);
    if (same) same.count++; else surfaces.set(key, surface);
  }
  const cover = new Map<string, number>();
  for (const value of grid) cover.set(value, (cover.get(value) ?? 0) + 1 / grid.length);

  // Spacing as the site set it, and left edges that almost line up.
  type Space = { value: number; kind: string; at: string; count: number };
  const spaces = new Map<string, Space>(), blocks: { el: Element; x: number }[] = [];
  for (const el of els) {
    if (!(el instanceof HTMLElement) || !shown(el) || el.matches('br,hr,option')) continue;
    const style = getComputedStyle(el), set = el.computedStyleMap();
    if (/^(inline|contents)$/.test(style.display)) continue;
    const grid = /flex|grid/.test(style.display);
    for (const prop of ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', ...(grid ? ['row-gap', 'column-gap'] : [])]) {
      // `auto` and percentages follow the window, so they are not choices about spacing.
      const given = set.get(prop) as { value?: number; unit?: string } | undefined;
      if (given?.unit !== 'px' || typeof given.value !== 'number') continue;
      const value = Math.round(Math.abs(given.value) * 100) / 100, kind = prop.split('-').find(w => w === 'padding' || w === 'margin' || w === 'gap')!, key = kind + value;
      if (value <= 2) continue; // hairline nudges
      const same = spaces.get(key);
      if (same) same.count++; else spaces.set(key, { value, kind, at: name(el), count: 1 });
    }
    const box = el.getBoundingClientRect();
    if (box.width >= 40 && box.height >= 12 && box.left >= 0 && box.right <= innerWidth + 1 && !/absolute|fixed/.test(style.position) && style.transform === 'none' && !el.parentElement?.closest('button,[role=button],table,pre')) blocks.push({ el, x: Math.round(box.left * 10) / 10 });
  }
  const lanes = new Map<number, number>();
  for (const { x } of blocks) lanes.set(x, (lanes.get(x) ?? 0) + 1);
  const common = [...lanes].filter(([, count]) => count >= 5).sort((a, b) => b[1] - a[1]).slice(0, 20), nearly = new Map<string, { x: number; near: number; at: string; count: number }>();
  for (const { el, x } of blocks) {
    if (lanes.get(x)! >= 5) continue;
    // A gap of 1px is normally a border, and a small inset is normally meant unless a sibling keeps to the line.
    const near = common.find(([lane]) => Math.abs(lane - x) > 1.5 && Math.abs(lane - x) <= 3.5)?.[0], parent = el.parentElement?.getBoundingClientRect().left ?? NaN;
    if (near === undefined || Math.abs(parent - x) <= 1) continue;
    if (Math.abs(parent - near) <= 1 && ![...el.parentElement!.children].some(e => e !== el && shown(e) && Math.abs(e.getBoundingClientRect().left - near) <= 1)) continue;
    const key = `${x}|${near}`, same = nearly.get(key);
    if (same) same.count++; else nearly.set(key, { x, near, at: name(el), count: 1 });
  }

  // What changes on the element, or just around it, when it takes keyboard focus.
  const focus: { at: string; changed: boolean; native: boolean; marks: [string, string][] }[] = [];
  if (tryFocus) {
    const tried = new Set<string>(), before = document.activeElement as HTMLElement | null;
    for (const el of document.querySelectorAll<HTMLElement>('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex="0"]')) {
      const like = el.tagName + el.className;
      if (focus.length >= 15) break;
      if (tried.has(like) || el.matches(':disabled') || !shown(el)) continue;
      tried.add(like);
      const around = [el, el.parentElement, el.parentElement?.parentElement].filter((e): e is HTMLElement => e instanceof HTMLElement);
      const read = (e: HTMLElement) => { const s = getComputedStyle(e); return { outline: s.outlineStyle === 'none' || !parseFloat(s.outlineWidth) ? '' : `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, native: s.outlineStyle === 'auto', line: s.outlineColor, shadow: s.boxShadow, border: `${s.borderTopWidth} ${s.borderTopColor} ${s.borderBottomWidth} ${s.borderBottomColor}`, edge: s.borderBottomColor, fill: s.backgroundColor, other: [s, getComputedStyle(e, '::before'), getComputedStyle(e, '::after')].flatMap(p => [p.color, p.textDecorationLine, p.backgroundImage, p.backgroundSize, p.transform, p.translate, p.scale, p.opacity, p.width, p.backgroundColor, p.borderTopColor, p.boxShadow, p.clipPath]).join() }; };
      const was = around.map(read);
      el.focus({ preventScroll: true });
      if (document.activeElement !== el) continue;
      const now = around.map(read), mark = { at: name(el), changed: false, native: false, marks: [] as [string, string][] };
      now.forEach((n, i) => {
        const w = was[i], e = around[i], outside = behind(e.parentElement).colour, add = (css: Rgba, against = outside) => { mark.marks.push([hex(over(css, against)), hex(against)]); };
        if (JSON.stringify(n) !== JSON.stringify(w)) mark.changed = true;
        if (n.outline && n.outline !== w.outline) { if (n.native) mark.native = true; else add(parse(n.line)); }
        if (n.shadow !== w.shadow) for (const c of coloursIn(n.shadow).slice(0, 4)) add(c);
        if (n.border !== w.border) add(parse(n.edge));
        if (n.fill !== w.fill) add(over(parse(n.fill), outside), over(parse(w.fill), outside));
      });
      focus.push(mark);
      el.blur();
    }
    before?.focus?.({ preventScroll: true });
  }

  const tokens = [...(root.computedStyleMap() as unknown as Iterable<[string, unknown]>)].filter(([key]) => key.startsWith('--')).map(([key, value]): [string, string] => [key, String(value).trim()])
    .filter(([, value]) => value.length < 100 && CSS.supports('color', value) && !/currentcolor|var\(/i.test(value)).slice(0, 300).map(([key, value]) => [key, value, hex(over(parse(value), [255, 255, 255, 1]))]);
  const hints = [root, document.body].flatMap(el => [...[...el.attributes].filter(a => /theme|mode|scheme/i.test(a.name)).map(a => `${a.name}="${a.value}"`), ...[...el.classList].filter(c => /^(dark|light)([-_]|$)|[-_](dark|light)$/i.test(c)).map(c => `class "${c}"`)]).slice(0, 6);
  const result = {
    body: hex(behind(document.body).colour), scheme, hints, meta: document.querySelector<HTMLMetaElement>('meta[name=color-scheme]')?.content ?? '',
    elements: every.length, cut: every.length > MAX, frames: [...document.querySelectorAll('iframe')].filter(shown).length, shadows: every.filter(el => el.shadowRoot).length,
    texts: [...texts.values()].sort((a, b) => b.count - a.count).slice(0, 400), missed, fields: [...fields.values()].slice(0, 60), surfaces: [...surfaces.values()].sort((a, b) => b.count - a.count).slice(0, 80),
    spaces: [...spaces.values()].sort((a, b) => b.count - a.count).slice(0, 120), nearly: [...nearly.values()].slice(0, 20), statuses: [...statuses.values()], focus, tokens, cover: [...cover].sort((a, b) => b[1] - a[1]).slice(0, 30),
  };
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== freeze);
  return result;
}
