const DEFAULTS = {
  enabled: true,
  fontMode: "default",
  customFont: ""
};

const enabledToggle = document.getElementById("enabledToggle");
const statusBadge = document.getElementById("statusBadge");
const segButtons = Array.from(document.querySelectorAll(".seg-btn"));
const customFontWrap = document.getElementById("customFontWrap");
const customFontInput = document.getElementById("customFontInput");
const applyFontBtn = document.getElementById("applyFontBtn");
const saveNote = document.getElementById("saveNote");

function renderState(state) {
  enabledToggle.checked = Boolean(state.enabled);
  statusBadge.textContent = state.enabled ? "ON" : "OFF";
  statusBadge.classList.toggle("off", !state.enabled);

  segButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.font === state.fontMode);
  });

  customFontWrap.classList.toggle("visible", state.fontMode === "custom");
  if (document.activeElement !== customFontInput) {
    customFontInput.value = state.customFont || "";
  }
}

function flashSaved(msg) {
  saveNote.textContent = msg;
  setTimeout(() => {
    saveNote.textContent = "Changes sync automatically to all open tabs.";
  }, 1500);
}

function savePartial(patch, msg) {
  chrome.storage.sync.set(patch, () => {
    chrome.storage.sync.get(DEFAULTS, (stored) => {
      renderState({ ...DEFAULTS, ...stored });
      if (msg) flashSaved(msg);
    });
  });
}

chrome.storage.sync.get(DEFAULTS, (stored) => {
  renderState({ ...DEFAULTS, ...stored });
});

enabledToggle.addEventListener("change", () => {
  savePartial(
    { enabled: enabledToggle.checked },
    enabledToggle.checked ? "Pitch Black Glass enabled." : "Light mode restored."
  );
});

segButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.font;
    savePartial({ fontMode: mode }, `Font set to ${mode}.`);
    if (mode === "custom") {
      customFontInput.focus();
    }
  });
});

applyFontBtn.addEventListener("click", () => {
  savePartial(
    { fontMode: "custom", customFont: customFontInput.value.trim() },
    "Custom font applied."
  );
});

customFontInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    applyFontBtn.click();
  }
});
