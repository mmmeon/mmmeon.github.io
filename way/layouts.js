// The layouts of way that its config turns on, ported from the Rust
// (wm-rs/src/layout) without size limits, aspect ratios and pixel-exact sharing
// among them. Plain data: windows in, rectangles out. demo.js draws them.
const wayLayouts = (() => {
  const names = ["fair", "accordion", "centered", "magnifier", "deck", "scroll-x", "scroll-y", "floating"];
  const gap = 5;
  const border = 1;
  const sliver = 48;
  const boostBy = 1.5;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  // As the Rust has it: half rounds up, also below zero.
  const round = (value) => Math.floor(value + 0.5);
  const sum = (list) => list.reduce((a, b) => a + b, 0);

  // A tree of splits: a window, or { axis, children, weights }.
  const node = (axis, children, weights = children.map(() => 1)) =>
    children.length === 1 ? children[0] : { axis, children, weights };

  const trees = {
    fair(windows) {
      const rows = windows.length === 2 ? 1 : Math.ceil(Math.sqrt(windows.length));
      const columns = [];
      for (let i = 0; i < windows.length; i += rows) columns.push(node("y", windows.slice(i, i + rows)));
      return node("x", columns);
    },
    centered(windows, { f, m }) {
      const main = windows.slice(0, m).reverse();
      const side = windows.slice(m);
      const right = side.filter((_, i) => i % 2 === 0);
      const left = side.filter((_, i) => i % 2 === 1);
      if (!side.length) return node("y", main);
      if (!main.length) return side.length === 1 ? side[0] : node("x", [node("y", left), node("y", right)]);
      if (side.length === 1) return node("x", [node("y", main), right[0]], [f, 1 - f]);
      return node("x", [node("y", left), node("y", main), node("y", right)], [(1 - f) / 2, f, (1 - f) / 2]);
    },
  };

  const holds = (tree, window) => tree === window || Boolean(tree.axis && tree.children.some((child) => holds(child, window)));

  // Super+B: in every split, the side with the focused window weighs more.
  function boosted(tree, focus) {
    if (!tree.axis) return tree;
    return {
      axis: tree.axis,
      children: tree.children.map((child) => boosted(child, focus)),
      weights: tree.weights.map((weight, i) => weight * (holds(tree.children[i], focus) ? boostBy : 1)),
    };
  }

  function solve(tree, rect, out = new Map()) {
    if (!tree.axis) return out.set(tree, { rect });
    const [start, length] = tree.axis === "x" ? ["x", "w"] : ["y", "h"];
    const total = sum(tree.weights);
    let done = 0;
    let from = rect[start];
    tree.children.forEach((child, i) => {
      done += (rect[length] * tree.weights[i]) / total;
      const last = i === tree.children.length - 1;
      const to = rect[start] + (last ? rect[length] : round(done));
      solve(child, { ...rect, [start]: from, [length]: to - from }, out);
      from = to;
    });
    return out;
  }

  function accordion(windows, tag, area, focus) {
    const n = windows.length;
    const thin = area.h - (n - 1) * sliver < sliver ? Math.floor(area.h / n) : sliver;
    const open = area.h - (n - 1) * thin;
    const out = new Map();
    let y = area.y;
    windows.forEach((window, i) => {
      const band = i === Math.max(0, windows.indexOf(focus)) ? open : thin;
      const to = i === n - 1 ? area.y + area.h : y + band;
      const rect = { ...area, y, h: open };
      out.set(window, { rect, visible: to - y < open ? { ...rect, h: to - y } : undefined });
      y = to;
    });
    return out;
  }

  function magnifier(windows, { f }, area, focus) {
    const at = Math.max(0, windows.indexOf(focus));
    const others = windows.slice(1).map((_, i) => windows[(at + i + 1) % windows.length]);
    const out = solve(node("y", others), area);
    const w = round(area.w * Math.sqrt(f));
    const h = round(area.h * Math.sqrt(f));
    return out.set(windows[at], {
      rect: { x: area.x + round((area.w - w) / 2), y: area.y + round((area.h - h) / 2), w, h },
    });
  }

  function deck(windows, { f }, area) {
    const between = 2 * (windows.length - 1);
    const dx = (area.w * (1 - f)) / between;
    const dy = (area.h * (1 - f)) / between;
    const w = round((area.w * (1 + f)) / 2);
    const h = round((area.h * (1 + f)) / 2);
    return new Map(windows.map((window, i) => [
      window,
      { rect: { x: area.x + round(i * dx), y: area.y + round(i * dy), w, h } },
    ]));
  }

  // The strip: windows next to each other with the same slice share it.
  function slices(windows, tag) {
    const list = [];
    for (const window of windows) {
      if (!tag.slices.has(window)) tag.slices.set(window, { size: 0.5 });
      const slice = tag.slices.get(window);
      if (list.at(-1)?.slice === slice) list.at(-1).windows.push(window);
      else list.push({ slice, windows: [window] });
    }
    return list;
  }

  function scroll(axis, windows, tag, area, focus) {
    const [start, length] = axis === "x" ? ["x", "w"] : ["y", "h"];
    const view = area[length];
    const list = slices(windows, tag);
    let end = 0;
    for (const item of list) {
      item.from = end;
      item.length = round(item.slice.size * view);
      end += item.length;
    }
    // It moves just enough to show the focused slice whole.
    const item = list.find(({ windows: own }) => own.includes(focus));
    let offset = tag.offset;
    if (item && (item.from < offset || item.length > view)) offset = item.from;
    else if (item && item.from + item.length > offset + view) offset = item.from + item.length - view;
    tag.offset = Math.max(0, Math.min(offset, end - view));
    const out = new Map();
    for (const { windows: own, from, length: size } of list) {
      solve(node(axis === "x" ? "y" : "x", own), { ...area, [start]: area[start] + from - tag.offset, [length]: size }, out);
    }
    return out;
  }

  const inset = (rect) => ({
    x: rect.x + gap + border,
    y: rect.y + gap + border,
    w: Math.max(1, rect.w - gap - 2 * border),
    h: Math.max(1, rect.h - gap - 2 * border),
  });

  return {
    names,
    border,
    solve,
    node,
    makeTag: () => ({ layout: "fair", f: 0.5, m: 1, boost: false, slices: new Map(), offset: 0 }),

    // The screen without its last gap; every window then leaves one at its
    // left and top.
    inner: (area) => ({ ...area, w: area.w - gap, h: area.h - gap }),

    // Where each window's content goes, or nothing for floating.
    arrange(tag, area, windows, focus) {
      const { layout } = tag;
      if (layout === "floating") return undefined;
      if (!windows.length) return new Map();
      let out;
      if (layout in trees) {
        const tree = trees[layout](windows, tag);
        out = solve(tag.boost ? boosted(tree, focus) : tree, area);
      } else if (layout === "accordion") out = accordion(windows, tag, area, focus);
      else if (layout.startsWith("scroll")) out = scroll(layout.at(-1), windows, tag, area, focus);
      else if (windows.length === 1) out = new Map([[windows[0], { rect: area }]]);
      else out = { magnifier, deck }[layout](windows, tag, area, focus);
      for (const slot of out.values()) {
        slot.rect = inset(slot.rect);
        if (slot.visible) slot.visible = inset(slot.visible);
      }
      return out;
    },

    resize(tag, step, focus, windows) {
      if (tag.layout.startsWith("scroll")) {
        slices(windows, tag);
        const slice = tag.slices.get(focus);
        if (slice) slice.size = clamp(slice.size + step, 0.1, 1);
      } else tag.f = clamp(tag.f + step, 0.05, 0.95);
    },

    count(tag, step, focus, windows) {
      if (!tag.layout.startsWith("scroll")) {
        tag.m = Math.max(0, tag.m + step);
        return;
      }
      slices(windows, tag);
      const before = windows[windows.indexOf(focus) - 1];
      if (step < 0 && focus) tag.slices.set(focus, { size: 0.5 });
      else if (before) tag.slices.set(focus, tag.slices.get(before));
    },
  };
})();
