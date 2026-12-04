// Синхронизация GitHub Issue со статьёй базы знаний BookStack (методология KCS)
// События: issues.opened -> создание статьи, issues.edited -> обновление, issues.closed -> фиксация статуса
const { marked } = require('marked');

const BASE = process.env.BOOKSTACK_URL.replace(/\/+$/, '');
const AUTH = `Token ${process.env.BOOKSTACK_API_ID}:${process.env.BOOKSTACK_API_SECRET}`;
const BOOK_ID = Number(process.env.BOOKSTACK_BOOK_ID);

const action = process.env.ISSUE_ACTION; // opened | edited | closed
const title = process.env.ISSUE_TITLE;
const body = process.env.ISSUE_BODY || 'Нет описания';
const url = process.env.ISSUE_URL;

async function api(path, method = 'GET', payload) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      'Authorization': AUTH,
      'Content-Type': 'application/json',
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`BookStack API ${method} ${path} -> ${res.status}: ${text}`);
  }
  return res.json();
}

function buildHtml() {
  const status = action === 'closed'
    ? '<p><strong>Статус:</strong> задача закрыта — знание подтверждено и зафиксировано в базе.</p>'
    : '<p><strong>Статус:</strong> в работе.</p>';
  const link = `<p><strong>Связанная задача (Issue):</strong> <a href="${url}">${url}</a></p>`;
  return `${status}\n${link}\n${marked.parse(body)}`;
}

(async () => {
  const html = buildHtml();

  // Ищем уже существующую статью с таким же названием
  const found = await api(`/pages?filter[name:eq]=${encodeURIComponent(title)}`);

  if (found.data && found.data.length > 0) {
    // edited / closed -> обновляем существующую статью
    const pageId = found.data[0].id;
    await api(`/pages/${pageId}`, 'PUT', { name: title, book_id: BOOK_ID, html });
    console.log(`Статья #${pageId} обновлена (событие: ${action})`);
  } else if (action === 'closed') {
    console.log('Статья не найдена, а задача уже закрыта — новую статью не создаём.');
  } else {
    // opened -> создаём новую статью
    const created = await api('/pages', 'POST', { name: title, book_id: BOOK_ID, html });
    console.log(`Создана статья #${created.id} в книге #${BOOK_ID}`);
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
