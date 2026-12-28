/** Runs inside the page. Gives back a list of what is wrong with what can be seen now. */
export function checks() {
  const wrong = [], W = innerWidth, H = innerHeight;
  if (document.documentElement.scrollWidth > W) wrong.push(`scrolls sideways, ${document.documentElement.scrollWidth} px in ${W}`);

  // any colour the browser can name, as red, green, blue, alpha
  const pen = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const read = (colour) => { pen.clearRect(0, 0, 1, 1); pen.fillStyle = colour; pen.fillRect(0, 0, 1, 1); const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const over = (top, under) => under.map((u, i) => (i < 3 ? top[i] * top[3] + u * (1 - top[3]) : 1));
  const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  const page = read(getComputedStyle(document.documentElement).backgroundColor), seen = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walk.nextNode()); ) {
    const text = node.nodeValue.trim(), el = node.parentElement;
    if (!text || el.closest("script,style,noscript,.unseen,.skip,nextjs-portal,option")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (!box.width || box.bottom <= 0 || box.top >= H) continue;

    let opacity = 1, under = null, scrolls = false, half = false;
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const style = getComputedStyle(e);
      opacity *= Number(style.opacity);
      if (style.visibility === "hidden") opacity = 0;
      if (/auto|scroll|hidden|clip/.test(style.overflowX) && e !== document.body && e !== document.documentElement) scrolls = true;
      if (/auto|scroll|hidden|clip/.test(style.overflowY) && e !== document.body && e !== document.documentElement) {
        const r = e.getBoundingClientRect(), shows = Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top);
        if (shows <= 1) opacity = 0; else if (shows < box.height - 5 && !(/auto|scroll/.test(style.overflowY) && e.scrollTop > 0)) half = true; // a list that has been scrolled always cuts a row somewhere. One at its start must not
      }
      const back = read(style.backgroundColor);
      if (!under && back[3] > 0) { layers.push(back); if (back[3] > 0.99) under = true; }
    }
    if (opacity < 0.05) continue;
    const name = `"${text.slice(0, 40)}"`;
    if (half) wrong.push(`${name} is cut through by its own box`);
    if (opacity > 0.98 && !el.closest(":disabled")) {
      const behind = layers.reduceRight((below, layer) => over(layer, below), page), ratio = contrast(over(read(getComputedStyle(el).color), behind), behind);
      if (ratio < 4.5) wrong.push(`${name} has a contrast of ${ratio.toFixed(2)}`);
    }
    // text in a row that scrolls by itself may run past the edge
    if (!scrolls && (box.left < -0.5 || box.right > W + 0.5)) wrong.push(`${name} is cut off at the side`);
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth && /hidden|clip/.test(getComputedStyle(el).overflowX)) wrong.push(`${name} is cut off by its own box`);
    // a page that doesn't scroll by itself has to show all of its words
    let still = null;
    for (let e = el; e && !still; e = e.parentElement) if (getComputedStyle(e).position === "fixed") still = e;
    if (still && (box.top < -0.5 || box.bottom > H + 0.5) && !scrolls) wrong.push(`${name} is cut off at the ${box.top < 0 ? "top" : "bottom"}`);
    if (!scrolls) seen.push({ name, el, still, lines: [...range.getClientRects()].filter((r) => r.width > 1) });
  }
  // two pieces of text on top of each other. Letters are shorter than their line, so a little overlap is fine
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
    const a = seen[i], b = seen[j];
    if (a.el.closest("[data-same]") && a.el.closest("[data-same]") === b.el.closest("[data-same]")) continue;
    if (a.lines.some((p) => b.lines.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 0.45 * Math.min(p.height, q.height)))) wrong.push(`${a.name} is on top of ${b.name}`);
  }
  return wrong;
}
