// Originally adapted from https://github.com/Stremio/stremio-addon-sdk/blob/v1.6.2/src/landingTemplate.js
import { CustomManifest } from './types';
import { envGet } from './utils';

type ConfigElement = CustomManifest['config'][number];

const STYLESHEET = `
:root {
  --bg: #0b0b14;
  --surface: rgb(255 255 255 / 5%);
  --surface-strong: rgb(255 255 255 / 8%);
  --border: rgb(255 255 255 / 10%);
  --border-strong: rgb(255 255 255 / 18%);
  --text: #f4f4f8;
  --muted: rgb(244 244 248 / 62%);
  --accent: #34d399;
  --accent-2: #10b981;
  --danger: #f87171;
  --radius: 18px;
  color-scheme: dark;
}

* {
  box-sizing: border-box;
}

html {
  background-color: var(--bg);
  background-image:
    radial-gradient(ellipse 60% 50% at 15% 10%, rgb(16 120 87 / 55%) 0%, transparent 70%),
    radial-gradient(ellipse 55% 45% at 85% 20%, rgb(56 189 248 / 35%) 0%, transparent 70%),
    radial-gradient(ellipse 70% 55% at 50% 100%, rgb(16 185 129 / 30%) 0%, transparent 70%),
    linear-gradient(160deg, #0b0b14 0%, #0f1a15 50%, #0a1220 100%);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  background-attachment: fixed;
  min-height: 100%;
}

html.custom-background {
  box-shadow: inset 0 0 0 4000px rgb(0 0 0 / 60%);
}

body {
  margin: 0;
  min-height: 100vh;
  color: var(--text);
  font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 15px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}

a {
  color: var(--accent);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

.page {
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: 48px 32px 64px;
  display: grid;
  grid-template-columns: minmax(300px, 380px) minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 20px 50px rgb(0 0 0 / 25%);
}

/* Hero / summary */
.hero {
  position: sticky;
  top: 32px;
  padding: 28px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 16px;
}

.logo-tile {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  flex-shrink: 0;
  border-radius: 16px;
  background: linear-gradient(135deg, #065f46 0%, #047857 55%, #15803d 100%);
  box-shadow: 0 8px 24px rgb(16 185 129 / 35%);
}

.logo-tile img {
  width: 44px;
  height: 44px;
  /* the default spider web emoji is dark grey: render it as a crisp white glyph */
  filter: brightness(0) invert(1) drop-shadow(0 1px 2px rgb(0 0 0 / 25%));
}

.brand h1 {
  margin: 0;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.15;
  word-break: break-word;
}

.version {
  display: inline-block;
  margin-top: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--accent);
  background: rgb(52 211 153 / 14%);
  border: 1px solid rgb(52 211 153 / 30%);
}

.intro {
  margin: 0;
  color: var(--muted);
}

.types {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.type {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 8px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 14px 20px;
  border-radius: 14px;
  border: 1px solid transparent;
  font: inherit;
  font-weight: 600;
  font-size: 15px;
  color: white;
  cursor: pointer;
  text-decoration: none !important;
  transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.btn-primary {
  background: linear-gradient(135deg, #065f46 0%, #047857 55%, #15803d 100%);
  box-shadow: 0 10px 30px rgb(16 185 129 / 35%);
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 34px rgb(16 185 129 / 45%);
}

.btn-secondary {
  background: var(--surface-strong);
  border-color: var(--border-strong);
}

.btn-secondary:hover {
  background: rgb(255 255 255 / 12%);
}

.btn svg {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}

.apps-hint {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: var(--muted);
  text-align: center;
}

.apps-hint strong {
  color: var(--text);
  font-weight: 600;
}

.extra {
  font-size: 13px;
  color: var(--muted);
}

.extra p {
  margin: 0 0 8px;
}

.notice {
  font-size: 13px;
  color: var(--muted);
  padding: 12px 14px;
  border-radius: 12px;
  background: rgb(255 255 255 / 4%);
  border: 1px solid var(--border);
}

.notice strong {
  color: var(--text);
}

details.supported summary {
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
  list-style: none;
  display: flex;
  align-items: center;
  gap: 6px;
}

details.supported summary::-webkit-details-marker {
  display: none;
}

details.supported summary::before {
  content: '';
  width: 6px;
  height: 6px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(-45deg);
  transition: transform 0.15s ease;
}

details.supported[open] summary::before {
  transform: rotate(45deg);
}

.supported-group {
  margin-top: 14px;
}

.supported-group h4 {
  margin: 0 0 8px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--muted);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  font-size: 12px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--surface-strong);
  border: 1px solid var(--border);
}

.footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  font-size: 13px;
}

/* Settings */
.settings {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.section {
  padding: 24px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 4px;
}

.section h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.section .hint {
  margin: 0 0 18px;
  font-size: 13px;
  color: var(--muted);
}

.count {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  white-space: nowrap;
}

.visually-hidden {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
}

/* Language cards */
.lang-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 10px;
}

.lang {
  position: relative;
  display: block;
  cursor: pointer;
}

.lang-body {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 100%;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgb(255 255 255 / 3%);
  border: 1px solid var(--border);
  transition: background 0.15s ease, border-color 0.15s ease;
}

.lang:hover .lang-body {
  border-color: var(--border-strong);
}

.lang input:checked + .lang-body {
  background: rgb(52 211 153 / 14%);
  border-color: rgb(52 211 153 / 60%);
}

.lang input:focus-visible + .lang-body {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.lang-flag {
  font-size: 22px;
  line-height: 1;
}

.lang-text {
  flex: 1;
  min-width: 0;
}

.lang-name {
  display: block;
  font-weight: 600;
}

.lang-sources {
  display: block;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.check {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 6px;
  border: 1.5px solid var(--border-strong);
  display: grid;
  place-items: center;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.lang input:checked + .lang-body .check {
  background: var(--accent);
  border-color: var(--accent);
}

.lang input:checked + .lang-body .check::after {
  content: '';
  width: 5px;
  height: 10px;
  border-right: 2px solid #052e1f;
  border-bottom: 2px solid #052e1f;
  transform: translateY(-1px) rotate(45deg);
}

/* Inputs */
.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}

.field label {
  display: block;
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted);
}

.field input,
.field select {
  width: 100%;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--border-strong);
  background: rgb(0 0 0 / 25%);
  color: var(--text);
  font: inherit;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.field input:focus,
.field select:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgb(52 211 153 / 25%);
}

/* Switches */
.switch-list {
  display: flex;
  flex-direction: column;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 0;
  border-top: 1px solid var(--border);
  cursor: pointer;
}

.switch-row:first-child {
  border-top: 0;
  padding-top: 0;
}

.switch {
  appearance: none;
  -webkit-appearance: none;
  position: relative;
  flex-shrink: 0;
  width: 44px;
  height: 26px;
  margin: 0;
  border-radius: 999px;
  background: rgb(255 255 255 / 15%);
  cursor: pointer;
  transition: background 0.2s ease;
}

.switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 2px 6px rgb(0 0 0 / 30%);
  transition: transform 0.2s ease;
}

.switch:checked {
  background: linear-gradient(135deg, #065f46, #047857);
}

.switch:checked::after {
  transform: translateX(18px);
}

.switch:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* Chips */
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  position: relative;
  cursor: pointer;
}

.chip span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  background: rgb(255 255 255 / 4%);
  border: 1px solid var(--border);
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.chip:hover span {
  border-color: var(--border-strong);
}

.chip input:checked + span {
  color: var(--danger);
  background: rgb(248 113 113 / 12%);
  border-color: rgb(248 113 113 / 45%);
  text-decoration: line-through;
}

.chip input:focus-visible + span {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* Mobile install bar */
.mobile-bar {
  display: none;
}

.toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translate(-50%, 20px);
  padding: 10px 18px;
  border-radius: 999px;
  background: #1b2621;
  border: 1px solid var(--border-strong);
  font-size: 14px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
  z-index: 20;
}

.toast.show {
  opacity: 1;
  transform: translate(-50%, 0);
}

@media (max-width: 900px) {
  .page {
    grid-template-columns: minmax(0, 1fr);
    padding: 20px 16px 110px;
    gap: 20px;
  }

  .hero {
    position: static;
    padding: 22px;
  }

  .section {
    padding: 20px;
  }

  .lang-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .mobile-bar {
    display: block;
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    background: rgb(11 11 20 / 80%);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-top: 1px solid var(--border);
    transform: translateY(0);
    transition: transform 0.2s ease;
    z-index: 10;
  }

  .mobile-bar.hidden {
    transform: translateY(110%);
  }

  .toast {
    bottom: 96px;
  }
}
`;

const ICON_DOWNLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';
const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const checkedAttr = (elem: ConfigElement): string => elem.default === 'checked' ? ' checked' : '';

const renderLanguage = (elem: ConfigElement): string => {
  const title = elem.title ?? elem.key;
  const match = title.match(/^(.+?) (\S+) \((.*)\)$/);
  const [name, flag, sources] = match ? [match[1], match[2], match[3]] : [title, '', ''];

  return `
    <label class="lang" title="${escapeHtml(sources ?? '')}">
      <input type="checkbox" class="visually-hidden" id="${elem.key}" name="${elem.key}"${checkedAttr(elem)}>
      <span class="lang-body">
        ${flag ? `<span class="lang-flag">${flag}</span>` : ''}
        <span class="lang-text">
          <span class="lang-name">${name}</span>
          ${sources ? `<span class="lang-sources">${sources}</span>` : ''}
        </span>
        <span class="check"></span>
      </span>
    </label>`;
};

const renderSwitch = (elem: ConfigElement): string => `
    <label class="switch-row" for="${elem.key}">
      <span>${elem.title}</span>
      <input type="checkbox" class="switch" id="${elem.key}" name="${elem.key}"${checkedAttr(elem)}>
    </label>`;

const renderChip = (elem: ConfigElement, label: string): string => `
    <label class="chip">
      <input type="checkbox" class="visually-hidden" id="${elem.key}" name="${elem.key}"${checkedAttr(elem)}>
      <span>${label}</span>
    </label>`;

const renderField = (elem: ConfigElement): string => {
  if (elem.type === 'select') {
    const selections = elem.options || [];
    const defaultValue = elem.default || selections[0];
    const options = selections
      .map(option => `<option value="${escapeHtml(option)}"${option === defaultValue ? ' selected' : ''}>${option}</option>`)
      .join('');

    return `
    <div class="field">
      <label for="${elem.key}">${elem.title}</label>
      <select id="${elem.key}" name="${elem.key}">${options}</select>
    </div>`;
  }

  const placeholder = elem.type === 'text' ? ' placeholder="https://mediaflow.example.com"' : '';

  return `
    <div class="field">
      <label for="${elem.key}">${elem.title}</label>
      <input type="${elem.type}" id="${elem.key}" name="${elem.key}" value="${escapeHtml(elem.default ?? '')}"${placeholder}${elem.required ? ' required' : ''} autocomplete="off">
    </div>`;
};

const renderSection = (id: string, title: string, hint: string, body: string, countLabel?: string): string => `
  <section class="card section" id="${id}">
    <div class="section-head">
      <h2>${title}</h2>
      ${countLabel ? `<span class="count" data-count-label="${countLabel}"></span>` : ''}
    </div>
    <p class="hint">${hint}</p>
    ${body}
  </section>`;

export function landingTemplate(manifest: CustomManifest) {
  const logo = manifest.logo || 'https://dl.strem.io/addon-logo.png';
  const htmlBackgroundAttributes = manifest.background
    ? ` class="custom-background" style="background-image: url(${manifest.background});"`
    : '';

  // Description: first paragraph is the intro, "Label: a, b, c" paragraphs become tag groups.
  const [intro = '', ...descriptionParts] = manifest.description.split(/\n\n/);
  const supportedGroups = descriptionParts
    .map((part) => {
      const match = part.match(/^([^:]+):\s*(.*)$/s);
      if (!match) {
        return `<p class="extra">${part.replace(/\n/g, '<br>')}</p>`;
      }
      const items = (match[2] as string).split(',').map(item => item.trim()).filter(Boolean);

      return `
        <div class="supported-group">
          <h4>${(match[1] as string).replace(/^Supported /, '')} (${items.length})</h4>
          <div class="tags">${items.map(item => `<span class="tag">${item}</span>`).join('')}</div>
        </div>`;
    })
    .join('');

  const stylizedTypes = manifest.types
    .map(type => type.charAt(0).toUpperCase() + type.slice(1) + (type !== 'series' ? 's' : ''));

  const languages: string[] = [];
  const switches: string[] = [];
  const fields: string[] = [];
  const resolutions: string[] = [];
  const extractors: string[] = [];

  (manifest.config || []).forEach((elem) => {
    if (elem.key.startsWith('excludeResolution_') && elem.type === 'checkbox') {
      resolutions.push(renderChip(elem, (elem.title ?? elem.key).replace(/^Exclude resolution /, '')));
    } else if (elem.key.startsWith('disableExtractor_') && elem.type === 'checkbox') {
      extractors.push(renderChip(elem, (elem.title ?? elem.key).replace(/^Disable extractor /, '')));
    } else if (['showErrors', 'includeExternalUrls'].includes(elem.key) && elem.type === 'checkbox') {
      switches.push(renderSwitch(elem));
    } else if (elem.type === 'checkbox') {
      languages.push(renderLanguage(elem));
    } else if (['text', 'number', 'password', 'select'].includes(elem.type)) {
      fields.push(renderField(elem));
    }
  });

  const sections = [
    languages.length
      ? renderSection('languages', 'Languages', 'Pick the languages you want streams for. Each language queries the sources listed under it.', `<div class="lang-grid">${languages.join('')}</div>`, 'selected')
      : '',
    fields.length
      ? renderSection('proxy', 'MediaFlow Proxy', 'Optional. Adding a MediaFlow proxy unlocks additional URLs that need proxying.', `<div class="fields">${fields.join('')}</div>`)
      : '',
    switches.length
      ? renderSection('options', 'Options', 'Fine-tune what appears in the stream list.', `<div class="switch-list">${switches.join('')}</div>`)
      : '',
    resolutions.length
      ? renderSection('resolutions', 'Exclude resolutions', 'Tap a resolution to hide streams of that quality.', `<div class="chips">${resolutions.join('')}</div>`, 'excluded')
      : '',
    extractors.length
      ? renderSection('extractors', 'Disable extractors', 'Tap an extractor to stop using it, e.g. if a host is slow or broken for you.', `<div class="chips">${extractors.join('')}</div>`, 'disabled')
      : '',
  ].join('');

  const hasForm = sections.length > 0;

  const contactHTML = manifest.contactEmail
    ? `<a href="mailto:${manifest.contactEmail}">Contact</a>`
    : '';

  return `<!DOCTYPE html>
<html${htmlBackgroundAttributes} lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#0b0b14">
  <title>${manifest.name} - Stremio &amp; Nuvio Addon</title>
  <link rel="shortcut icon" href="${logo}" type="image/x-icon">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${STYLESHEET}</style>
</head>
<body>
  <main class="page">
    <aside class="card hero">
      <div class="brand">
        <span class="logo-tile"><img src="${logo}" alt=""></span>
        <div>
          <h1>${manifest.name}</h1>
          <span class="version">v${manifest.version || '0.0.0'}</span>
        </div>
      </div>

      <p class="intro">${intro.replace(/\n/g, '<br>')}</p>

      <div class="types">${stylizedTypes.map(type => `<span class="type">${type}</span>`).join('')}</div>

      <div class="actions" id="heroActions">
        <a id="installLink" class="btn btn-primary js-install" href="#">${ICON_DOWNLOAD} Install in Stremio</a>
        <button type="button" class="btn btn-secondary js-copy">${ICON_COPY} Copy manifest URL</button>
        <p class="apps-hint">Works with <strong>Stremio</strong> and <strong>Nuvio</strong>. On Nuvio, copy the manifest URL and paste it into the app's add-ons settings.</p>
      </div>

      ${envGet('CONFIGURATION_DESCRIPTION') ? `<div class="extra">${envGet('CONFIGURATION_DESCRIPTION')}</div>` : ''}

      <div class="notice">
        HTTP streams have limitations. For a better experience, use a Debrid service and WebStreamr as fallback.
        <a href="https://torbox.app/subscription?referral=3c97fcae-1f83-45c3-95e1-f7880bb18294" target="_blank" rel="noopener"><strong>TorBox</strong></a> is working very well.
      </div>

      ${supportedGroups ? `<details class="supported"><summary>Supported languages, sources &amp; extractors</summary>${supportedGroups}</details>` : ''}

      <div class="footer-links">
        <a href="https://github.com/hjelev/webstreamr" target="_blank" rel="noopener">Source on GitHub</a>
        ${contactHTML}
      </div>
    </aside>

    ${hasForm ? `<form class="settings" id="mainForm" onsubmit="return false">${sections}</form>` : ''}
  </main>

  <div class="mobile-bar" id="mobileBar">
    <a class="btn btn-primary js-install" href="#">${ICON_DOWNLOAD} Install in Stremio</a>
  </div>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>

  <script>
    (function () {
      var mainForm = document.getElementById('mainForm');
      var installLinks = Array.prototype.slice.call(document.querySelectorAll('.js-install'));
      var manifestPath = '/manifest.json';

      function buildPath() {
        if (!mainForm) {
          return manifestPath;
        }
        var config = Object.fromEntries(new FormData(mainForm));
        if (typeof config.mediaFlowProxyUrl === 'string') {
          config.mediaFlowProxyUrl = config.mediaFlowProxyUrl.replace(/^https?.\\/\\//, '');
        }
        return '/' + encodeURIComponent(JSON.stringify(config)) + manifestPath;
      }

      function updateLink() {
        var href = 'stremio://' + window.location.host + buildPath();
        installLinks.forEach(function (link) { link.href = href; });
        updateCounts();
      }

      function updateCounts() {
        document.querySelectorAll('[data-count-label]').forEach(function (el) {
          var section = el.closest('section');
          var checked = section.querySelectorAll('input[type=checkbox]:checked').length;
          el.textContent = checked + ' ' + el.getAttribute('data-count-label');
        });
      }

      function showToast(message) {
        var toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(function () { toast.classList.remove('show'); }, 2200);
      }

      function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
          return navigator.clipboard.writeText(text);
        }
        return new Promise(function (resolve, reject) {
          var textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.setAttribute('readonly', '');
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          var ok = false;
          try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
          document.body.removeChild(textarea);
          ok ? resolve() : reject();
        });
      }

      installLinks.forEach(function (link) {
        link.addEventListener('click', function (event) {
          if (mainForm && !mainForm.reportValidity()) {
            event.preventDefault();
          }
        });
      });

      document.querySelectorAll('.js-copy').forEach(function (button) {
        button.addEventListener('click', function () {
          if (mainForm && !mainForm.reportValidity()) {
            return;
          }
          var url = window.location.protocol + '//' + window.location.host + buildPath();
          copyText(url).then(function () {
            showToast('Manifest URL copied');
          }, function () {
            window.prompt('Copy the manifest URL:', url);
          });
        });
      });

      if (mainForm) {
        mainForm.addEventListener('change', updateLink);
        mainForm.addEventListener('input', updateLink);
      }

      var mobileBar = document.getElementById('mobileBar');
      var heroActions = document.getElementById('heroActions');
      if ('IntersectionObserver' in window && mobileBar && heroActions) {
        new IntersectionObserver(function (entries) {
          mobileBar.classList.toggle('hidden', entries[0].isIntersecting);
        }).observe(heroActions);
      }

      updateLink();
    })();
  </script>
</body>
</html>`;
}
