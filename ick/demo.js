// The sketch of ick's keyboard on this page. Without it, the kaomoji are text
// to select and the pages still turn. With it, a tap types or sends, as in the
// app (StickerKeyboard.kt, StickerPanel.kt); the messages are the app's own.
(() => {
  const chat = document.querySelector(".ick-chat");
  const at = (selector) => chat.querySelector(selector);
  const field = at("textarea");
  const log = at(".ick-log");
  const said = at("output");
  const page = (name) => at(`[data-page=${name}]`);

  // Art is of more than one line, and needs letters of one width.
  const markArt = (element, text) => element.toggleAttribute("data-art", text.trim().includes("\n"));
  const markField = () => markArt(field, field.value);

  const say = (text) => { said.textContent = text; };
  const nameOf = (item) => item.getAttribute("aria-label") ?? item.alt;

  // An art keeps its line breaks; the ones around it are the markup's.
  const textOf = (item) => item.textContent.replace(/^\n|\n\s*$/g, "");

  function send(content, name) {
    const message = document.createElement("li");
    message.dataset.from = "you";
    message.append(content);
    markArt(message, message.textContent);
    log.append(message);
    log.scrollTop = log.scrollHeight;
    say(`Sent: ${name}`);
  }

  // Newest first. Pictures stand before texts, as the panel has them.
  function use(item) {
    const recent = page("recent");
    const same = [...recent.querySelectorAll("img, [role=img]")].find((other) => other.isEqualNode(item));
    const entry = same?.closest("li") ?? add(item.cloneNode(true));
    const firstText = recent.querySelector("li:has([role=img])");
    recent.insertBefore(entry, item.matches("img") ? recent.firstChild : firstText);
  }

  function pick(item) {
    if (item.matches("img")) {
      send(item.cloneNode(), `${nameOf(item)} sticker`);
    } else {
      field.setRangeText(textOf(item), field.selectionStart, field.selectionEnd, "end");
      markField();
      field.scrollTop = field.scrollHeight;
      say(`Typed: ${nameOf(item)}`);
    }
    // After the click, so that the button pressed on the recent page keeps its focus.
    const focused = document.activeElement;
    use(item);
    if (focused?.isConnected) focused.focus({ preventScroll: true });
  }

  function favourite(item) {
    const list = page("favourites");
    const same = [...list.querySelectorAll("img")].find((other) => other.isEqualNode(item));
    if (same) {
      const hadFocus = same.closest("li").contains(document.activeElement);
      same.closest("li").remove();
      if (hadFocus) at("[value=favourites]").focus({ preventScroll: true });
    } else {
      list.prepend(add(item.cloneNode()));
    }
    say(same ? "No longer a favourite" : "Added to favourites");
  }

  // Makes a button of a picture or a text, in a list item that it gives back.
  function add(item) {
    const place = item.closest("li") ?? document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    place.append(button);
    button.append(item);

    // A long press comes as a timer's end, as a context menu, or as both.
    let held = false;
    let timer;
    const hold = () => {
      clearTimeout(timer);
      if (held) return;
      held = true;
      favourite(item);
    };
    const release = () => clearTimeout(timer);
    if (item.matches("img")) {
      item.draggable = false;
      button.addEventListener("pointerdown", (event) => {
        held = false;
        clearTimeout(timer);
        if (event.button === 0) timer = setTimeout(hold, 500);
      });
      for (const end of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(end, release);
      button.addEventListener("keydown", () => { held = false; });
      button.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        hold();
      });
    }
    button.addEventListener("click", () => {
      if (!held) pick(item);
      held = false;
    });
    return place;
  }

  function backspace() {
    let { selectionStart: start, selectionEnd: end } = field;
    if (start === end) start -= [...field.value.slice(0, start)].at(-1)?.length ?? 0;
    field.setRangeText("", start, end, "end");
    markField();
  }

  for (const item of chat.querySelectorAll(".ick-page img, .ick-page [role=img]")) add(item);
  at("[data-key=abc]").addEventListener("click", () => field.focus());
  at("[data-key=backspace]").addEventListener("click", backspace);
  field.addEventListener("input", markField);
  at("form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!field.value.trim()) return;
    send(field.value, "your message");
    field.value = "";
    markField();
  });
  for (const button of chat.querySelectorAll("button:disabled")) button.disabled = false;
  log.scrollTop = log.scrollHeight;
})();
