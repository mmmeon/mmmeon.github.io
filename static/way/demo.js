// The sketch of way on this page: two tags, made-up windows and way's default
// keys as buttons. layouts.js says where the windows go. No key is caught.
(() => {
  const sketch = document.querySelector(".way-sketch");
  const list = sketch.querySelector("ol");
  const said = sketch.querySelector("output");
  const screen = { x: 0, y: 0, w: 800, h: 450 };
  const most = 8;
  const more = [
    ["Mail", "Two new messages"],
    ["Music", "Side B, track 3"],
    ["Pictures", "The lake, 14 photos"],
    ["Calendar", "Dentist, 9:30"],
    ["Map", "Bus 12 to the market"],
    ["Terminal", "$ make test"],
  ];
  let opened = 0;

  const tags = [
    { name: "!", number: 1, windows: [], ...wayLayouts.makeTag() },
    { name: "@", number: 2, windows: [], ...wayLayouts.makeTag() },
  ];
  let viewed = [tags[0]];
  let focus;
  const raised = []; // the last one is on top

  const nameOf = (win) => win.querySelector("strong").textContent;
  const tagOf = (win) => tags.find((tag) => tag.windows.includes(win));
  const shown = () => viewed.flatMap((tag) => tag.windows);
  const current = () => (focus && tagOf(focus)) || viewed[0];

  function setFocus(win) {
    focus = win;
    if (!win) return;
    if (raised.includes(win)) raised.splice(raised.indexOf(win), 1);
    raised.push(win);
  }
  const focusTop = () => setFocus(raised.findLast((win) => shown().includes(win)));

  function add(win, tag) {
    tag.windows.push(win);
    raised.push(win);
    win.querySelector("button").disabled = false;
    win.addEventListener("click", () => {
      setFocus(win);
      render();
    });
  }

  function open() {
    if (tags.flatMap((tag) => tag.windows).length === most) return `The sketch stops at ${most} windows`;
    const [name, text] = more[opened++ % more.length];
    const win = list.firstElementChild?.cloneNode(true) ?? spare.cloneNode(true);
    win.querySelector("strong").textContent = name;
    win.querySelector("span").textContent = text;
    // A floating layout leaves a window where it opened.
    win.at = { x: 200, y: 112, w: 400, h: 225 };
    list.append(win);
    add(win, current());
    setFocus(win);
  }

  function close() {
    if (!focus) return "No window to close";
    const tag = tagOf(focus);
    tag.windows.splice(tag.windows.indexOf(focus), 1);
    tag.slices.delete(focus);
    raised.splice(raised.indexOf(focus), 1);
    focus.remove();
    focusTop();
  }

  const step = (windows, by) => windows[(windows.indexOf(focus) + by + windows.length) % windows.length];

  function move(by) {
    if (shown().length) setFocus(step(shown(), by));
  }

  function swap(by) {
    if (!focus) return;
    const { windows } = tagOf(focus);
    const from = windows.indexOf(focus);
    const to = windows.indexOf(step(windows, by));
    [windows[from], windows[to]] = [windows[to], windows[from]];
  }

  function layout(by) {
    const { names } = wayLayouts;
    const tag = current();
    tag.layout = names[(names.indexOf(tag.layout) + by + names.length) % names.length];
  }

  const sized = ["centered", "magnifier", "deck", "scroll-x", "scroll-y"];
  function resize(by) {
    const tag = current();
    if (!sized.includes(tag.layout)) return `${tag.layout} has no width to change`;
    wayLayouts.resize(tag, by, focus, tag.windows);
  }

  function count(by) {
    const tag = current();
    if (tag.layout !== "centered" && !tag.layout.startsWith("scroll")) return `${tag.layout} has no main windows to count`;
    wayLayouts.count(tag, by, focus, tag.windows);
  }

  function boost() {
    const tag = current();
    tag.boost = !tag.boost;
    if (!["fair", "centered"].includes(tag.layout)) return `Boost ${tag.boost ? "on" : "off"}, but ${tag.layout} has no use for it`;
  }

  function view(next) {
    viewed = tags.filter((tag) => next.includes(tag));
    if (!shown().includes(focus)) focusTop();
  }

  const actions = {
    "layout-next": () => layout(1),
    "layout-prev": () => layout(-1),
    "focus-next": () => move(1),
    "focus-prev": () => move(-1),
    "swap-next": () => swap(1),
    "swap-prev": () => swap(-1),
    wider: () => resize(0.05),
    narrower: () => resize(-0.05),
    "more-main": () => count(1),
    "fewer-main": () => count(-1),
    boost,
    terminal: open,
    close,
    "view-1": () => view([tags[0]]),
    "view-2": () => view([tags[1]]),
    "toggle-2"() {
      if (!viewed.includes(tags[1])) view(tags);
      else if (viewed.length === 2) view([tags[0]]);
      else return "Only tag @ is in view";
    },
  };

  // --- Showing the state.

  const percent = (part, whole) => `${(100 * part) / whole}%`;

  // The part of the box that is cut off: past its region, or under the next.
  function cut(box, by) {
    const side = (value, whole) => percent(Math.max(0, value), whole);
    return `inset(${side(by.y - box.y, box.h)} ${side(box.x + box.w - by.x - by.w, box.w)} ${side(box.y + box.h - by.y - by.h, box.h)} ${side(by.x - box.x, box.w)})`;
  }

  function place(win, { rect, visible }, region) {
    const { border } = wayLayouts;
    const around = ({ x, y, w, h }) => ({ x: x - border, y: y - border, w: w + 2 * border, h: h + 2 * border });
    const box = around(rect);
    win.at = rect;
    win.hidden = box.x >= region.x + region.w || box.x + box.w <= region.x || box.y >= region.y + region.h || box.y + box.h <= region.y;
    win.style.left = percent(box.x, screen.w);
    win.style.top = percent(box.y, screen.h);
    win.style.width = percent(box.w, screen.w);
    win.style.height = percent(box.h, screen.h);
    win.style.clipPath = cut(box, visible ? around(visible) : region);
  }

  function describe() {
    const looks = viewed.map((tag) => {
      const main = ["centered", "magnifier", "deck"].includes(tag.layout) ? ` ${Math.round(tag.f * 100)}%` : "";
      const more = tag.boost && ["fair", "centered"].includes(tag.layout) ? " boosted" : "";
      return `tag ${tag.name} ${tag.layout}${main}${more}`;
    });
    looks[0] = looks[0].replace("tag", "Tag");
    return `${looks.join(", ")}. ${focus ? `${nameOf(focus)} has focus` : "No windows"}`;
  }

  function render(note) {
    const area = wayLayouts.inner(screen);
    const regions = wayLayouts.solve(wayLayouts.node("x", viewed), area);
    for (const win of list.children) win.hidden = true;
    for (const tag of viewed) {
      const region = regions.get(tag).rect;
      const slots = wayLayouts.arrange(tag, region, tag.windows, focus);
      for (const win of tag.windows) place(win, slots?.get(win) ?? { rect: win.at }, slots ? region : screen);
    }
    // In the order the focus keys walk them.
    for (const win of list.children) {
      win.style.zIndex = raised.indexOf(win) + 1;
      win.querySelector("button").setAttribute("aria-current", win === focus);
    }
    said.textContent = note ?? describe();
    said.title = said.textContent;
  }

  sketch.querySelector(".way-keys").addEventListener("click", ({ target }) => {
    const button = target.closest("button");
    if (button) render(actions[button.value]());
  });

  const spare = list.firstElementChild.cloneNode(true);
  for (const win of [...list.children]) add(win, tags[Number(win.dataset.tag) - 1]);
  for (const button of sketch.querySelectorAll(".way-keys button")) button.disabled = false;
  setFocus(tags[0].windows[0]);
  render();
})();
