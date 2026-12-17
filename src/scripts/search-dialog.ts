// 検索は Worker の /api/search で行い、ここでは結果を表示するだけ
type SearchResult = {
  title: string;
  url: string;
  excerpt: string;
  terms: string[];
};

const DEBOUNCE_MS = 100;

const btn = document.getElementById('searchButton') as HTMLButtonElement | null;
const dialog = document.getElementById(
  'searchDialog',
) as HTMLDialogElement | null;
const input = document.getElementById('searchInput') as HTMLInputElement | null;
const resultsEl = document.getElementById(
  'searchResults',
) as HTMLElement | null;
const form = document.getElementById('searchForm') as HTMLFormElement | null;
const closeBtn = document.getElementById(
  'searchClose',
) as HTMLButtonElement | null;

let selectedIndex = -1;
let currentResults: SearchResult[] = [];
let debounceTimer: ReturnType<typeof setTimeout> | undefined;
let inflight: AbortController | undefined;

async function search(query: string): Promise<SearchResult[] | undefined> {
  inflight?.abort();
  const controller = new AbortController();
  inflight = controller;
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data: { results: SearchResult[] } = await res.json();
    return data.results;
  } catch (e) {
    // 新しい入力で打ち切ったリクエストは無視する
    if (e instanceof DOMException && e.name === 'AbortError') return undefined;
    return [];
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlight(text: string, terms: string[]): string {
  if (!terms.length) return escapeHtml(text);
  const pattern = terms
    .filter((t) => t.length > 0)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  if (!pattern) return escapeHtml(text);
  const re = new RegExp(`(${pattern})`, 'gi');
  return escapeHtml(text).replace(re, '<mark>$1</mark>');
}

function updateSelectedResult() {
  if (!resultsEl) return;
  const items = resultsEl.querySelectorAll('.result-item');
  items.forEach((item, idx) => {
    if (idx === selectedIndex) {
      item.classList.add('selected');
      // Scroll the selected item into view
      item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else {
      item.classList.remove('selected');
    }
  });
}

function navigateToSelectedResult() {
  if (selectedIndex < 0 || selectedIndex >= currentResults.length) return;
  window.location.href = currentResults[selectedIndex].url;
}

function renderResults(items: SearchResult[]) {
  if (!resultsEl) return;
  currentResults = items;
  selectedIndex = -1; // Reset selection when results change
  if (!items?.length) {
    resultsEl.innerHTML = '';
    resultsEl.style.display = 'none';
    return;
  }
  const html = items
    .map((it, idx) => {
      const titleHtml = highlight(it.title, it.terms);
      const excerptHtml = highlight(it.excerpt, it.terms);
      return `
        <li>
          <a class="result-item" href="${escapeHtml(it.url)}" rel="noopener noreferrer" data-index="${idx}">
            <div class="result-title">${titleHtml}</div>
            <div class="result-desc">${excerptHtml}</div>
          </a>
        </li>
      `;
    })
    .join('');
  resultsEl.innerHTML = html;
  resultsEl.style.display = 'block';
}

function openDialog() {
  // 入力を待つ間に Worker に索引を読み込ませておく
  fetch('/api/search').catch(() => {});
  if (dialog && !dialog.open) dialog.showModal();
  input?.focus();
  selectedIndex = -1;
  if (resultsEl) {
    resultsEl.innerHTML = '';
    resultsEl.style.display = 'none';
  }
}

function closeDialog() {
  clearTimeout(debounceTimer);
  inflight?.abort();
  dialog?.close();
  if (input) input.value = '';
  selectedIndex = -1;
  if (resultsEl) {
    resultsEl.innerHTML = '';
    resultsEl.style.display = 'none';
  }
}

btn?.addEventListener('click', openDialog);

form?.addEventListener('submit', (e) => {
  // Enter でフォームを閉じないようにする (検索継続のため)
  e.preventDefault();
});

closeBtn?.addEventListener('click', () => {
  closeDialog();
});

input?.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  const q = (input?.value || '').trim();
  if (!q) {
    inflight?.abort();
    renderResults([]);
    return;
  }
  debounceTimer = setTimeout(async () => {
    const items = await search(q);
    if (items) renderResults(items);
  }, DEBOUNCE_MS);
});

input?.addEventListener('keydown', (e) => {
  if (!currentResults.length) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    selectedIndex = Math.min(selectedIndex + 1, currentResults.length - 1);
    updateSelectedResult();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    selectedIndex = Math.max(selectedIndex - 1, -1);
    updateSelectedResult();
  } else if (e.key === 'Enter' && selectedIndex >= 0) {
    e.preventDefault();
    navigateToSelectedResult();
  }
});

dialog?.addEventListener('cancel', () => closeDialog());
dialog?.addEventListener('click', (event) => {
  if (event.target === dialog) closeDialog();
});
