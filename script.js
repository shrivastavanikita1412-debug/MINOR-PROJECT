const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const modal = $("#profileModal");
const dialog = $(".profile-modal", modal);
const steps = $$(".form-step");
const progressFill = $("#progressFill");
const stepLabel = $("#stepLabel");
const progressPercent = $("#progressPercent");
const nextBtn = $("#nextStep");
const backBtn = $("#backStep");
const photoInput = $("#photoInput");
const uploadZone = $("#uploadZone");
const uploadPrompt = $("#uploadPrompt");
const previewWrap = $("#previewWrap");
const photoPreview = $("#photoPreview");
const sidePhotoInput = $("#sidePhotoInput");
const sideUploadZone = $("#sideUploadZone");
const sideUploadPrompt = $("#sideUploadPrompt");
const sidePreviewWrap = $("#sidePreviewWrap");
const sidePhotoPreview = $("#sidePhotoPreview");
const toast = $("#toast");

let currentStep = 0;
let uploadedImageUrl = null;
let uploadedFile = null;
let uploadedSideImageUrl = null;
let uploadedSideFile = null;
let profile = {};
let returnFocusTo = null;
let toastTimer = null;
let analysisTimers = [];

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function openModal() {
  $("#analysisScreen").classList.remove("show");
  $("#analysisScreen").setAttribute("aria-hidden", "true");
  $("#resultsPage").classList.remove("show");
  $("#resultsPage").setAttribute("aria-hidden", "true");
  returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  setStep(0);
  requestAnimationFrame(() => $("#height").focus());
}

function closeModal({ restoreFocus = true } = {}) {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  if (restoreFocus && returnFocusTo?.isConnected) returnFocusTo.focus();
}

$$('[data-start]').forEach(button => button.addEventListener("click", openModal));
$("#closeModal").addEventListener("click", () => closeModal());
modal.addEventListener("click", event => {
  if (event.target === modal) closeModal();
});

document.addEventListener("keydown", event => {
  if (!modal.classList.contains("open")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeModal();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = $$('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])', dialog)
    .filter(element => element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

function setStep(index) {
  currentStep = index;
  steps.forEach((step, i) => {
    const active = i === index;
    step.classList.toggle("active", active);
    step.setAttribute("aria-hidden", String(!active));
  });
  const percent = ((index + 1) / steps.length) * 100;
  progressFill.style.width = `${percent}%`;
  progressFill.parentElement.setAttribute("aria-valuenow", String(Math.round(percent)));
  stepLabel.textContent = `STEP ${String(index + 1).padStart(2, "0")} OF 04`;
  progressPercent.textContent = `${percent}%`;
  backBtn.disabled = index === 0;
  nextBtn.innerHTML = index === steps.length - 1 ? 'Analyze my style <span>↗</span>' : 'Continue <span>→</span>';
  requestAnimationFrame(() => $("h2", steps[index])?.focus());
}

function validateNumericField(id, min, max, label, { required = false, integer = false } = {}) {
  const input = document.getElementById(id);
  let error = input.closest(".field").querySelector(".error");
  if (!error) {
    error = document.createElement("small");
    error.className = "error";
    input.closest(".field").append(error);
  }
  const raw = input.value.trim();
  const value = raw === "" ? null : Number(raw);
  let message = "";
  if (value === null && required) message = `${label} is required.`;
  else if (value !== null && (!Number.isFinite(value) || value < min || value > max)) message = `${label} must be between ${min} and ${max}.`;
  else if (value !== null && integer && !Number.isInteger(value)) message = `${label} must be a whole number.`;
  error.textContent = message;
  input.setAttribute("aria-invalid", String(Boolean(message)));
  if (message) input.focus();
  return !message;
}

function validateStep() {
  if (currentStep === 0) {
    const heightOk = validateNumericField("height", 100, 250, "Height", { required: true, integer: true });
    if (!heightOk) return false;
    const weightOk = validateNumericField("weight", 30, 250, "Weight", { required: true });
    if (!weightOk) return false;
    const age = $("#age").value.trim();
    if (age && !validateNumericField("age", 13, 100, "Age", { integer: true })) return false;
  }
  if (currentStep === 1 && !$('input[name="bodyType"]:checked')) {
    showToast("Choose a body-shape description or select Not sure.");
    return false;
  }
  if (currentStep === 2) {
    for (const [id, min, max, label] of [["chest", 40, 180, "Chest / bust"], ["waist", 40, 180, "Waist"], ["hips", 40, 200, "Hips"]]) {
      const value = document.getElementById(id).value.trim();
      if (value && !validateNumericField(id, min, max, label)) return false;
    }
  }
  return true;
}

function collectProfile() {
  const value = id => document.getElementById(id).value.trim();
  profile = {
    height: value("height"), weight: value("weight"), age: value("age"),
    gender: value("gender"), bodyType: $('input[name="bodyType"]:checked')?.value || "Not sure",
    chest: value("chest"), waist: value("waist"), hips: value("hips")
  };
}

$("#styleForm").addEventListener("submit", event => event.preventDefault());

["height", "weight", "age", "chest", "waist", "hips"].forEach(id => {
  const input = document.getElementById(id);
  input.addEventListener("input", () => {
    const error = input.closest(".field")?.querySelector(".error");
    if (error) error.textContent = "";
    input.removeAttribute("aria-invalid");
  });
});

nextBtn.addEventListener("click", () => {
  if (!validateStep()) return;
  if (currentStep < steps.length - 1) {
    setStep(currentStep + 1);
  } else {
    collectProfile();
    closeModal({ restoreFocus: false });
    submitProfileToBackend();
  }
});
backBtn.addEventListener("click", () => {
  if (currentStep > 0) setStep(currentStep - 1);
});

$$('input[name="bodyType"]').forEach(input => {
  input.addEventListener("change", () => {
    $$(".body-option").forEach(card => card.classList.toggle("selected", $("input", card).checked));
  });
});

function setupUploadZone({ input, zone, prompt, previewWrap: wrap, previewImg, browseBtn, removeBtn, nameEl, sizeEl, onFileChange }) {
  let objectUrl = null;

  function clear() {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    input.value = "";
    previewImg.removeAttribute("src");
    wrap.classList.add("hidden");
    prompt.classList.remove("hidden");
    onFileChange(null, null);
  }

  function handle(file) {
    if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      input.value = "";
      showToast("Please choose a JPG, PNG or WEBP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      input.value = "";
      showToast("Your image must be smaller than 5 MB.");
      return;
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    previewImg.src = objectUrl;
    nameEl.textContent = file.name;
    sizeEl.textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
    prompt.classList.add("hidden");
    wrap.classList.remove("hidden");
    onFileChange(file, objectUrl);
  }

  browseBtn.addEventListener("click", event => {
    event.stopPropagation();
    input.click();
  });
  zone.addEventListener("click", event => {
    if (event.target.closest("button")) return;
    if (event.target === zone || event.target.closest(`#${prompt.id}`)) input.click();
  });
  input.addEventListener("change", () => handle(input.files[0]));
  ["dragenter", "dragover"].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    zone.classList.add("dragover");
  }));
  ["dragleave", "drop"].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    zone.classList.remove("dragover");
  }));
  zone.addEventListener("drop", event => handle(event.dataTransfer?.files?.[0]));
  removeBtn.addEventListener("click", clear);

  return clear;
}

const clearFrontPhoto = setupUploadZone({
  input: photoInput,
  zone: uploadZone,
  prompt: uploadPrompt,
  previewWrap,
  previewImg: photoPreview,
  browseBtn: $("#browsePhoto"),
  removeBtn: $("#removePhoto"),
  nameEl: $("#photoName"),
  sizeEl: $("#photoSize"),
  onFileChange: (file, url) => {
    uploadedFile = file;
    uploadedImageUrl = url;
  }
});

const clearSidePhoto = setupUploadZone({
  input: sidePhotoInput,
  zone: sideUploadZone,
  prompt: sideUploadPrompt,
  previewWrap: sidePreviewWrap,
  previewImg: sidePhotoPreview,
  browseBtn: $("#sideBrowsePhoto"),
  removeBtn: $("#removeSidePhoto"),
  nameEl: $("#sidePhotoName"),
  sizeEl: $("#sidePhotoSize"),
  onFileChange: (file, url) => {
    uploadedSideFile = file;
    uploadedSideImageUrl = url;
  }
});

function clearUploadedPhoto() {
  clearFrontPhoto();
  clearSidePhoto();
}

const COLOR_HEX_MAP = {
  "Coral": "#FF7F50", "Warm Peach": "#FFDAB9", "Turquoise": "#40E0D0", "Cream": "#FFFDD0",
  "Camel": "#C19A6B", "Mint Green": "#98FF98", "Stark Black": "#000000", "Icy Blue": "#D6F1FF",
  "Dark Charcoal": "#36454F", "Olive Green": "#556B2F", "Mustard": "#E1AD01", "Rust": "#B7410E",
  "Terracotta": "#E2725B", "Warm Brown": "#8B5A2B", "Teal": "#008080", "Pastel Pink": "#FFD1DC",
  "Neon Blue": "#1F51FF", "Pure White": "#FFFFFF", "Lavender": "#B57EDC", "Powder Blue": "#B0E0E6",
  "Dusty Rose": "#DCAE96", "Soft Navy": "#2C3E50", "Cool Gray": "#8C92AC", "Orange": "#FFA500",
  "Mustard Yellow": "#E1AD01", "Emerald Green": "#50C878", "Royal Blue": "#4169E1", "Burgundy": "#800020",
  "True Black": "#111111", "Beige": "#F5F5DC", "Earthy Olive": "#6B8E23", "Jade Green": "#00A86B",
  "Dusty Pink": "#D8A1A6", "Soft White": "#F8F8FF", "Navy": "#000080", "Taupe": "#483C32",
  "Overly Neon Yellow": "#DFFF00", "Harsh Fluorescent Orange": "#FF5F1F"
};

async function submitProfileToBackend() {
  const frontFile = uploadedFile || photoInput.files[0];
  const sideFile = uploadedSideFile || sidePhotoInput.files[0];
  if (!frontFile || !sideFile) {
    showToast("Please upload both a front photo and a 90° side photo for analysis.");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    setStep(3);
    return;
  }

  // Show loading screen
  const screen = $("#analysisScreen");
  screen.classList.add("show");
  screen.setAttribute("aria-hidden", "false");
  const bar = $("#loadingBar");
  const label = $("#loadingText");
  const stages = ["Uploading photos...", "Detecting pose & silhouette...", "Calculating measurements...", "Finalizing style & colour insights..."];
  let progress = 0;
  let stage = 0;
  bar.style.width = "0%";
  label.textContent = stages[0];
  const interval = setInterval(() => {
    progress = Math.min(progress + 25, 95);
    bar.style.width = `${progress}%`;
    stage = Math.min(Math.floor(progress / 25), stages.length - 1);
    label.textContent = stages[stage];
  }, 400);

  // Build FormData for backend API (do not set Content-Type manually)
  const formData = new FormData();
  formData.append("front_image", frontFile);
  formData.append("side_image", sideFile);
  formData.append("height_cm", Number(profile.height));
  formData.append("weight_kg", Number(profile.weight));
  const mappedGender = profile.gender === "Women" ? "female" : "male";
  formData.append("gender", mappedGender);

  try {
    const response = await fetch("http://127.0.0.1:8001/analyze", {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const detail = Array.isArray(err.detail)
        ? err.detail.map(d => d.msg || JSON.stringify(d)).join("; ")
        : err.detail;
      throw new Error(detail || `Backend error (${response.status})`);
    }
    const data = await response.json();
    bar.style.width = "100%";
    screen.classList.remove("show");
    screen.setAttribute("aria-hidden", "true");
    renderBackendResults(data);
  } catch (e) {
    screen.classList.remove("show");
    screen.setAttribute("aria-hidden", "true");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    setStep(3);
    showToast(`Backend error: ${e.message}`);
    console.error(e);
  } finally {
    clearInterval(interval);
  }
}

function renderBackendResults(data) {
  const results = $("#resultsPage");
  results.classList.add("show");
  results.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  results.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: "auto" });

  // Update header / banner to reflect live backend results & pose warnings
  const titleEyebrow = $(".results-title .eyebrow", results);
  const titleDesc = $(".results-title > p:last-child", results);
  const banner = $(".demo-banner", results);
  if (titleEyebrow) titleEyebrow.textContent = "YOUR STYLE IQ PROFILE / LIVE ANALYSIS";
  if (titleDesc) titleDesc.textContent = "Approximate body measurements, weight-calibrated sizing, silhouette styling, and CIELAB colour insights generated from your photos.";
  const frontWarnings = Array.isArray(data.pose_warnings?.front) ? data.pose_warnings.front : [];
  const sideWarnings = Array.isArray(data.pose_warnings?.side) ? data.pose_warnings.side : [];
  const allPoseWarnings = [
    ...frontWarnings.map(w => `Front photo: ${w}`),
    ...sideWarnings.map(w => `Side photo: ${w}`)
  ];
  if (banner) {
    if (allPoseWarnings.length) {
      banner.classList.remove("hidden");
      banner.innerHTML = `
        <span>⚠</span>
        <div>
          <b>Photo pose / framing warnings</b>
          <p>${allPoseWarnings.map(w => escapeHTML(w)).join("<br>")}</p>
          <button type="button" class="btn btn-outline btn-small" id="retakePhotos" style="margin-top:10px">Retake / Replace Photos</button>
        </div>
      `;
      $("#retakePhotos", banner)?.addEventListener("click", () => {
        results.classList.remove("show");
        results.setAttribute("aria-hidden", "true");
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("modal-open");
        setStep(3);
      });
    } else {
      banner.classList.add("hidden");
    }
  }

  const tags = [
    profile.height ? `${profile.height} cm` : null,
    profile.weight ? `${profile.weight} kg` : null,
    data.bmi != null ? `BMI ${data.bmi}` : null,
    data.style?.body_shape || (profile.bodyType && profile.bodyType !== "Not sure" ? profile.bodyType : null),
  ].filter(Boolean);
  $("#summaryTags").innerHTML = tags.map(t => `<span>${escapeHTML(t)}</span>`).join("");
  $("#resultName").textContent = profile.age ? `Your style profile · age ${profile.age}` : "Your style profile";

  const resultImg = $("#resultPhoto");
  const placeholder = $("#photoPlaceholder");
  if (uploadedImageUrl) {
    resultImg.src = uploadedImageUrl;
    resultImg.classList.add("visible");
    placeholder.classList.add("hidden");
  } else {
    resultImg.removeAttribute("src");
    resultImg.classList.remove("visible");
    placeholder.classList.remove("hidden");
  }

  // 01 / Visual Profile (CIELAB & Skin Tone)
  const color = data.color_analysis || {};
  const appearanceGrid = $(".appearance-grid", results);
  if (appearanceGrid && !color.error) {
    const lab = color.cielab ? `L* ${color.cielab.L} · a* ${color.cielab.a} · b* ${color.cielab.b}` : "";
    appearanceGrid.innerHTML = `
      <article class="appearance-card"><span class="mini-label">SKIN DEPTH & UNDERTONE</span><div class="skin-swatch"></div><h3>${escapeHTML(color.depth || "—")} · ${escapeHTML(color.undertone || "—")}</h3><p>${escapeHTML(lab || "CIELAB facial skin sampling")}</p></article>
      <article class="appearance-card"><span class="mini-label">COLOUR SEASON</span><div class="eye-swatch">✳</div><h3>${escapeHTML(color.season || "—")}</h3><p>Derived from white-balanced CIELAB skin-tone coordinates.</p></article>
      <article class="appearance-card"><span class="mini-label">SHADES TO AVOID</span><div class="hair-swatch"></div><h3>${escapeHTML((color.avoid_colors || []).join(", ") || "None")}</h3><p>Colours that may wash out or clash with your detected undertone.</p></article>
    `;
  }

  // 02 / Colour Exploration
  const paletteEl = $(".colour-palette", results);
  if (paletteEl && Array.isArray(color.best_colors)) {
    paletteEl.innerHTML = color.best_colors.map(name => {
      const hex = COLOR_HEX_MAP[name] || "#9A7C65";
      return `<div class="colour-chip"><i style="background:${hex}"></i><b>${escapeHTML(name)}</b><small>${escapeHTML(hex)}</small></div>`;
    }).join("");
  }

  // 03 / Silhouette Ideas
  const recs = Array.isArray(data.style?.recommended_styles) ? data.style.recommended_styles : null;
  if (recs && recs.length) {
    $("#stylingIdeas").innerHTML = recs.map((text, i) => `
      <article class="idea-card"><span>STYLE IDEA 0${i + 1}</span><h3>${escapeHTML(data.style.body_shape || "Tailored fit")}</h3><p>${escapeHTML(text)}</p></article>
    `).join("");
  } else {
    const ideas = getStylingIdeas(profile.bodyType);
    $("#stylingIdeas").innerHTML = ideas.map((idea, i) => `
      <article class="idea-card"><span>STYLE IDEA 0${i + 1}</span><h3>${escapeHTML(idea.title)}</h3><p>${escapeHTML(idea.text)}</p></article>
    `).join("");
  }

  // 04 / Fit Guidance & Measurements (Calibrated + Raw)
  const sizing = data.sizing || {};
  const meas = data.measurements || {};
  const rawMeas = data.raw_measurements || {};
  const alerts = Array.isArray(data.alerts) ? data.alerts : [];
  const fitPanel = $(".fit-panel", results);
  if (fitPanel) {
    const measRows = Object.entries(meas).map(([part, v]) => {
      const rawVal = rawMeas[part]?.circumference_cm ?? v.raw_circumference_cm;
      const rawNote = rawVal != null && rawVal !== v.circumference_cm ? ` (raw: ${rawVal} cm)` : "";
      return `<li><b>${escapeHTML(part.charAt(0).toUpperCase() + part.slice(1))}:</b> ${escapeHTML(v.circumference_cm)} cm (${escapeHTML(v.circumference_in)} in)${escapeHTML(rawNote)}</li>`;
    }).join("");
    const notes = Array.isArray(sizing.fit_notes) ? sizing.fit_notes.join(" ") : "";
    const alertsHtml = alerts.length
      ? `<p style="margin-top:10px;color:#8d5b3c"><b>Calibration alert:</b> ${escapeHTML(alerts.join(" "))}</p>`
      : "";
    fitPanel.innerHTML = `
      <div class="fit-symbol">↔</div>
      <div>
        <h3>Approximate Size — Top: ${escapeHTML(sizing.top_size || "—")} · Bottom: ${escapeHTML(sizing.bottom_size || "—")}</h3>
        <ul style="margin:8px 0 0;padding-left:18px;font-size:12px;line-height:1.8">${measRows}</ul>
        ${notes ? `<p style="margin-top:10px">${escapeHTML(notes)}</p>` : ""}
        ${alertsHtml}
        <p style="margin-top:8px;font-size:11px;opacity:.78">Note: Sizes are approximate estimates derived from your silhouette measurements and weight calibration, not guaranteed brand-specific tailoring.</p>
      </div>
    `;
  }

  // Update section status pills to LIVE
  $$(".status-pill", results).forEach(pill => {
    pill.textContent = "LIVE AI";
  });

  updateFavouriteButtons();
}

function renderResults() {
  const results = $("#resultsPage");
  results.classList.add("show");
  results.setAttribute("aria-hidden", "false");
  window.scrollTo({ top: 0, behavior: "auto" });
  const tags = [
    profile.height ? `${profile.height} cm` : null,
    profile.weight ? `${profile.weight} kg` : null,
    profile.bodyType && profile.bodyType !== "Not sure" ? profile.bodyType : null
  ].filter(Boolean);
  $("#summaryTags").innerHTML = tags.map(tag => `<span>${escapeHTML(tag)}</span>`).join("");
  $("#resultName").textContent = profile.age ? `Your style profile · age ${profile.age}` : "Your style profile";
  const resultImg = $("#resultPhoto");
  const placeholder = $("#photoPlaceholder");
  if (uploadedImageUrl) {
    resultImg.src = uploadedImageUrl;
    resultImg.classList.add("visible");
    placeholder.classList.add("hidden");
  } else {
    resultImg.removeAttribute("src");
    resultImg.classList.remove("visible");
    placeholder.classList.remove("hidden");
  }
  const ideas = getStylingIdeas(profile.bodyType);
  $("#stylingIdeas").innerHTML = ideas.map((idea, i) => `
    <article class="idea-card"><span>STYLE IDEA 0${i + 1}</span><h3>${escapeHTML(idea.title)}</h3><p>${escapeHTML(idea.text)}</p></article>
  `).join("");
  updateFavouriteButtons();
}

function getStylingIdeas(type) {
  const base = {
    "Rectangle": [
      { title: "Play with layers", text: "Try layering open shirts, jackets or textured pieces if you enjoy adding dimension." },
      { title: "Explore waist details", text: "Belts, tucked tops and varied rises are options for experimenting with proportions." },
      { title: "Mix garment shapes", text: "Try pairing a relaxed top with a more structured bottom, or vice versa." }
    ],
    "Pear": [
      { title: "Explore shoulder details", text: "Structured shoulders, interesting necklines or statement sleeves can create a different visual balance." },
      { title: "Try varied trouser cuts", text: "Straight-leg, wide-leg and relaxed trousers offer different silhouettes to explore." },
      { title: "Play with colour placement", text: "Experiment with colour, texture and prints wherever you enjoy wearing them." }
    ],
    "Apple": [
      { title: "Try open layers", text: "Open shirts, lightweight jackets and longline layers can create a relaxed vertical line." },
      { title: "Explore different rises", text: "Compare mid-rise and high-rise bottoms to find the comfort and fit you prefer." },
      { title: "Choose comfort first", text: "Soft fabrics and adjustable details can help you feel at ease throughout the day." }
    ],
    "Hourglass": [
      { title: "Explore shaped pieces", text: "Wrap details, defined seams and tailored pieces are options to try if you like a shaped fit." },
      { title: "Try balanced separates", text: "Pair fitted or relaxed tops with bottoms in different cuts to find your preferred balance." },
      { title: "Experiment with belts", text: "A belt can add a styling detail, but it is entirely optional." }
    ],
    "Inverted triangle": [
      { title: "Explore relaxed bottoms", text: "Wide-leg, straight-leg and pleated bottoms offer different ways to play with silhouette." },
      { title: "Try simple upper layers", text: "Minimal tops or softer shoulder details may create a look you enjoy." },
      { title: "Play with proportions", text: "Experiment with different top lengths and bottom shapes to find your preferred combination." }
    ]
  };
  return base[type] || [
    { title: "Start with comfort", text: "Notice which fabrics, fits and shapes feel comfortable for your everyday routine." },
    { title: "Experiment with layers", text: "Try open shirts, light jackets or cardigans to add variety to an outfit." },
    { title: "Make it your own", text: "Use colour, accessories and proportions as creative options—not rules." }
  ];
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));
}

function getFavourites() {
  try {
    const parsed = JSON.parse(localStorage.getItem("styleIQFavourites") || "[]");
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string") : [];
  } catch {
    return [];
  }
}
function setFavourites(items) {
  try {
    localStorage.setItem("styleIQFavourites", JSON.stringify(items));
    return true;
  } catch {
    showToast("Your browser could not save favourites. Try allowing site storage.");
    return false;
  }
}
function updateFavouriteButtons() {
  const favourites = getFavourites();
  $$(".favourite-btn").forEach(button => {
    const saved = favourites.includes(button.dataset.fav);
    button.classList.toggle("saved", saved);
    button.setAttribute("aria-pressed", String(saved));
    button.textContent = saved ? "♥ Saved" : "♡ Save look";
  });
}

$$(".favourite-btn").forEach(button => button.addEventListener("click", () => {
  const name = button.dataset.fav;
  const favourites = getFavourites();
  const index = favourites.indexOf(name);
  if (index >= 0) favourites.splice(index, 1);
  else favourites.push(name);
  if (!setFavourites(favourites)) return;
  updateFavouriteButtons();
  showToast(index < 0 ? "Look saved to your favourites." : "Removed from favourites.");
}));

$("#editProfile").addEventListener("click", () => {
  $("#resultsPage").classList.remove("show");
  $("#resultsPage").setAttribute("aria-hidden", "true");
  returnFocusTo = $("#editProfile");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  setStep(0);
  requestAnimationFrame(() => $("#height").focus());
});
$("#startAgain").addEventListener("click", () => {
  resetProject();
});
$("#backHome").addEventListener("click", () => {
  $("#resultsPage").classList.remove("show");
  $("#resultsPage").setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
  window.scrollTo({ top: 0, behavior: "smooth" });
});
function resetProject() {
  $("#styleForm").reset();
  $$(".body-option").forEach(card => card.classList.remove("selected"));
  $$(".error").forEach(error => { error.textContent = ""; });
  $$('input[aria-invalid="true"]').forEach(input => input.removeAttribute("aria-invalid"));
  clearUploadedPhoto();
  profile = {};
  openModal();
}
$("#menuToggle").addEventListener("click", () => {
  const nav = $("#mainNav");
  nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(nav.classList.contains("open")));
});
$$(".main-nav a").forEach(link => link.addEventListener("click", () => {
  $("#mainNav").classList.remove("open");
  $("#menuToggle").setAttribute("aria-expanded", "false");
}));

window.addEventListener("beforeunload", () => {
  if (uploadedImageUrl) URL.revokeObjectURL(uploadedImageUrl);
  if (uploadedSideImageUrl) URL.revokeObjectURL(uploadedSideImageUrl);
});
