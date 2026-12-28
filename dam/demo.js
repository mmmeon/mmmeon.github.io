// The sketch of DAM on this page: one state, shown by the screens, the menu,
// the Touch Bar and the caption. Labels and messages are the app's own
// (ControlStripPresenter.swift, SpokenMessages.swift, HotkeyPreference.swift).
(() => {
  const demo = document.querySelector(".dam-demo");
  const at = (selector) => demo.querySelector(selector);
  const map = at(".dam-screens > div");
  const bar = at(".dam-touchbar");
  const caption = at(".dam-caption");
  const aloud = at("[name=aloud]");

  // ✦ marks a size the screen lacks, which DAM gets from a virtual display.
  const displays = {
    tv: { name: "Living Room TV", sizes: [[1280, 720], [1920, 1080], [2560, 1440, "✦"], [3840, 2160, "✦"]] },
    ipad: { name: "iPad", sizes: [[1024, 768, "✦"], [1366, 1024, "✦"], [1600, 1200, "✦"]] },
  };
  // In order of preference.
  const outputs = { tv: "Living Room TV", airpods: "AirPods", mac: "MacBook Pro Speakers" };
  const sides = { left: ["Left", "left of"], right: ["Right", "right of"], above: ["Top", "above"], below: ["Bottom", "below"] };
  const setups = {
    Desk: { side: "left", mirrored: false, main: "tv", audio: "airpods", size: { tv: 2, ipad: 1 } },
    Couch: { side: "right", mirrored: true, main: "tv", audio: "tv", size: { tv: 0, ipad: 0 } },
  };

  const state = { on: { tv: true, ipad: false }, main: "tv", mirrored: false, side: "right", audio: "tv", size: { tv: 1, ipad: 1 } };
  let page = { name: "home" };

  const other = (id) => (id === "tv" ? "ipad" : "tv");
  const both = () => state.on.tv && state.on.ipad;
  const available = () => Object.keys(outputs).filter((id) => id !== "tv" || state.on.tv);
  const after = (list, current) => list[(list.indexOf(current) + 1) % list.length];

  function say(text) {
    caption.textContent = text;
    caption.title = text;
    if (!aloud.checked) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text.replace("×", "by")));
  }

  // --- What the controls do.

  function connect(id, on) {
    state.on[id] = on;
    if (!on) state.mirrored = false;
    if (!state.on[state.main] && state.on[other(state.main)]) state.main = other(state.main);
    // The preferred output takes over as it connects; the next one as it drops.
    if (id === "tv" && on) state.audio = "tv";
    if (!available().includes(state.audio)) state.audio = available()[0];
    const { name } = displays[id];
    if (id === "tv") say(on ? `Selected ${name}` : `Deselected ${name}`);
    else say(on ? `Connecting to ${name} over USB` : `Disconnecting ${name}`);
  }

  function setAudio(id) {
    state.audio = id;
    say(outputs[id]);
  }

  function setSize(id, index) {
    state.size[id] = index;
    say(displays[id].sizes[index].slice(0, 2).join(" × "));
  }

  function setMirrored(on) {
    state.mirrored = on;
    if (on) state.main = "tv";
    say(on ? "Mirror on iPad" : "Separate Display");
  }

  function setMain(id) {
    state.main = id;
    state.mirrored = false;
    say(displays[id].name);
  }

  function applySetup(name) {
    const missing = Object.keys(displays).filter((id) => !state.on[id]);
    if (missing.length === 2) return say(`None of the displays in ${name} are connected`);
    const setup = setups[name];
    state.side = setup.side;
    state.size = { ...setup.size };
    if (both()) Object.assign(state, { mirrored: setup.mirrored, main: setup.main });
    if (available().includes(setup.audio)) state.audio = setup.audio;
    say(missing.length ? `Set up ${name} without ${displays[missing[0]].name}` : `Setting up ${name}`);
  }

  const shortcuts = {
    b() {
      page = { name: "home" };
    },
    a() {
      const id = Object.keys(displays).find((d) => !state.on[d]);
      if (id) connect(id, true);
      else say("All displays already connected");
    },
    m() {
      if (!state.on.tv) say("No AirPlay display connected");
      else if (!state.on.ipad) say("No other display to mirror");
      else setMirrored(!state.mirrored);
    },
    o() {
      setAudio(after(available(), state.audio));
    },
    d() {
      if (both()) setMain(other(state.main));
      else say("No other display");
    },
    r() {
      if (!state.on[state.main]) return say("The display is not connected");
      setSize(state.main, (state.size[state.main] + 1) % displays[state.main].sizes.length);
    },
    s() {
      state.setup = after(Object.keys(setups), state.setup);
      applySetup(state.setup);
    },
  };

  // --- The Touch Bar. Each page is a list of buttons, groups and a space.

  const button = (label, run, pressed) => {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    if (label === "◀") el.setAttribute("aria-label", "Back");
    if (pressed !== undefined) el.setAttribute("aria-pressed", pressed);
    el.addEventListener("click", () => act(run));
    return el;
  };
  const go = (label, to) => button(label, () => { page = to; });
  const back = (to = { name: "home" }) => go("◀", to);
  const group = (label, buttons) => {
    const el = document.createElement("span");
    el.role = "group";
    el.ariaLabel = label;
    el.append(...buttons);
    return el;
  };
  const text = (value) => Object.assign(document.createElement("span"), { textContent: value });
  const space = () => {
    const el = document.createElement("span");
    el.dataset.space = "";
    return el;
  };
  const short = (name) => (name.length > 10 ? `${name.slice(0, 9)}…` : name);

  const pages = {
    home() {
      const ids = Object.keys(displays);
      const away = ids.filter((id) => !state.on[id]);
      return [
        both() && !state.mirrored && go("Arrange", { name: "pick" }),
        go("Setups", { name: "setups" }),
        go("Audio", { name: "audio" }),
        away.length
          ? group("Connect", away.map((id) => button(displays[id].name, () => connect(id, true))))
          : text("Displays connected"),
        space(),
        ...ids.filter((id) => state.on[id]).map((id) => go(short(displays[id].name), { name: "display", id })),
      ];
    },
    audio: () => [
      back(),
      space(),
      group("Audio output", available().map((id) => button(outputs[id], () => setAudio(id), state.audio === id))),
    ],
    setups: () => [
      back(),
      space(),
      group("Setups", Object.keys(setups).map((name) => button(name, () => {
        applySetup(name);
        page = { name: "home" };
      }))),
    ],
    display: ({ id }) => [
      back(),
      both() && button(state.mirrored ? "Extend" : "Mirror", () => setMirrored(!state.mirrored)),
      both() && !state.mirrored && state.main !== id && button("Main", () => setMain(id)),
      button("Disconnect", () => {
        connect(id, false);
        page = { name: "home" };
      }),
      space(),
      group("Resolution", displays[id].sizes.map(([, height, mark], i) =>
        button(`${height}p${mark ? ` ${mark}` : ""}`, () => setSize(id, i), state.size[id] === i))),
    ],
    pick: () => [
      back(),
      space(),
      text("Move"),
      ...Object.keys(displays).map((id) => go(displays[id].name, { name: "side", id })),
    ],
    side: ({ id }) => [
      back({ name: "pick" }),
      space(),
      text(`Put ${displays[id].name}`),
      ...Object.entries(sides).map(([side, [label]]) => go(label, { name: "confirm", id, side })),
    ],
    confirm({ id, side }) {
      const sentence = `${displays[id].name} ${sides[side][1]} ${displays[other(id)].name}`;
      const opposite = { left: "right", right: "left", above: "below", below: "above" };
      return [
        back({ name: "side", id }),
        space(),
        text(sentence),
        button("Arrange", () => {
          state.side = id === "ipad" ? side : opposite[side];
          page = { name: "home" };
          say(sentence);
        }),
      ];
    },
  };

  // --- Showing the state.

  function render() {
    // A page about a display that has gone, or that needs two, closes.
    if (page.name === "display" && !state.on[page.id]) page = { name: "home" };
    if (["pick", "side", "confirm"].includes(page.name) && (!both() || state.mirrored)) page = { name: "home" };

    map.dataset.side = state.side;
    for (const [id, { sizes }] of Object.entries(displays)) {
      const el = at(`[data-screen=${id}]`);
      const on = state.on[id];
      const follows = state.mirrored && id !== "tv";
      const [width, height] = follows ? displays.tv.sizes[state.size.tv] : sizes[state.size[id]];
      el.dataset.state = on ? "on" : "off";
      el.toggleAttribute("data-main", on && (state.mirrored || state.main === id));
      el.style.setProperty("--points", height);
      el.querySelector("span").textContent = !on ? "Not connected" : follows ? "Mirrors the TV" : `${width} × ${height}`;
      at(`[name=${id}]`).checked = on;
    }
    for (const input of demo.querySelectorAll("[name=audio]")) {
      input.checked = input.value === state.audio;
      input.disabled = !available().includes(input.value);
    }

    // The bar's buttons are made again, so focus goes to the one in its place.
    const index = [...bar.querySelectorAll("button")].indexOf(document.activeElement);
    bar.replaceChildren(...pages[page.name](page).filter(Boolean));
    if (index >= 0) {
      const buttons = bar.querySelectorAll("button");
      buttons[Math.min(index, buttons.length - 1)].focus({ preventScroll: true });
    }
  }

  function act(run) {
    run();
    render();
  }

  at(".dam-menu").addEventListener("change", ({ target }) => {
    if (target.name === "audio") act(() => setAudio(target.value));
    else if (target.name in displays) act(() => connect(target.name, target.checked));
    else if (target === aloud) aloud.checked ? say(caption.textContent) : speechSynthesis.cancel();
  });
  at(".dam-keys").addEventListener("click", ({ target }) => {
    const key = target.closest("button")?.dataset.key;
    if (key) act(shortcuts[key]);
  });
  addEventListener("keydown", (event) => {
    if (!event.ctrlKey || !event.altKey || !event.metaKey || event.repeat) return;
    const key = event.code.replace("Key", "").toLowerCase();
    if (!Object.hasOwn(shortcuts, key)) return;
    event.preventDefault();
    act(shortcuts[key]);
  });

  if (!("speechSynthesis" in window)) aloud.closest("fieldset").hidden = true;
  for (const el of demo.querySelectorAll("fieldset, .dam-keys button")) el.disabled = false;
  render();
})();
