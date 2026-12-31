export type Kind = 'page' | 'logo' | 'action' | 'link' | 'heading' | 'text' | 'surface' | 'border' | 'graphic';
export type Sample = { hex: string; kind: Kind };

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
  const add = (css: string, kind: Kind, under: Rgba) => {
    if (!css || css === 'none' || css.startsWith('url(')) return;
    const rgba = parse(css);
    if (rgba[3] < .05) return;
    samples.push({ hex: '#' + over(rgba, under).slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), kind });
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
