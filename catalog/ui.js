'use strict';

const get = id => document.getElementById(id);
const icons = {
    equipment: 'M3 8h13v12H3z M16 11h5v6h-5 M6 8V4h7v4 M6 12v4m4-4v4',
    operations: 'M3 21V10l6 4v-4l6 4V4h5l1 17z M7 17h1m3 0h1m3 0h1',
    knowledge: 'M9 3h6v6H9z M3 15h6v6H3z M15 15h6v6h-6z M12 9v3M6 15v-3h12v3',
    ai: 'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
    integration: 'M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18'
};
const params = new URLSearchParams(location.hash.slice(1));
let en = params.get('lang') === 'en';
let category = params.get('category') || '';
if (!Object.hasOwn(categories, category)) category = '';
const query = get('query'), kind = get('kind');
query.value = params.get('q') || '';
kind.value = ['blueprint', 'example'].includes(params.get('kind')) ? params.get('kind') : '';
const tr = (ko, english) => en ? english : ko;

function button(label, onClick) {
    const el = document.createElement('button');
    el.textContent = label;
    el.onclick = onClick;
    return el;
}

function find(text) {
    query.value = text;
    category = kind.value = '';
    render();
    query.focus();
}

function card(row) {
    const el = get('card').content.firstElementChild.cloneNode(true);
    const field = selector => el.querySelector(selector);
    el.className = row.category + ' ' + row.kind;
    field('.topic').textContent = tr(...categories[row.category]);
    field('.type').textContent = row.kind === 'blueprint' ? 'Blueprint' : tr('실행 예제', 'Example');
    field('.icon').innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' + icons[row.category] + '"/></svg>';
    field('h3').textContent = tr(row.title.ko, row.title.en);
    field('p').textContent = tr(row.description.ko, row.description.en);
    for (const tag of row.tags.filter(t => !en || !/[가-힣]/.test(t)).slice(0, 4)) {
        field('.tags').append(button(tag, () => find(tag)));
    }
    const cmd = command(row);
    field('code').textContent = cmd;
    field('.copy').title = tr('명령 복사', 'Copy command');
    field('.copy').onclick = async () => {
        try {
            await navigator.clipboard.writeText(cmd);
            field('code').textContent = tr('복사 완료', 'Copied');
            setTimeout(() => { field('code').textContent = cmd; }, 1200);
        } catch { window.prompt(tr('명령 복사', 'Copy command'), cmd); }
    };
    field('a').textContent = tr('문서 ↗', 'Guide ↗');
    field('a').href = '../' + row.doc;
    return el;
}

function render() {
    const opts = { query: query.value, kind: kind.value };
    const rows = search(entries, { ...opts, category });
    const hash = new URLSearchParams({ q: query.value, kind: kind.value, category, lang: en ? 'en' : 'ko' });
    history.replaceState(null, '', '#' + hash);
    get('filters').replaceChildren();
    for (const key of ['', ...Object.keys(categories)]) {
        const item = button(key ? tr(...categories[key]) : tr('전체', 'All'), () => {
            category = key;
            render();
            const active = get('filters').querySelector('[aria-pressed=true]');
            active.focus({ preventScroll: true });
            if (innerWidth > 740) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        });
        item.setAttribute('aria-pressed', key === category);
        const num = document.createElement('span');
        num.textContent = search(entries, { ...opts, category: key }).length;
        item.append(num);
        get('filters').append(item);
    }
    get('count').textContent = rows.length ? tr('검색 결과 ' + rows.length + '개', rows.length + (rows.length === 1 ? ' result' : ' results')) :
        tr('일치하는 항목이 없습니다', 'No results');
    get('reset').hidden = !!rows.length;
    get('cards').replaceChildren(...rows.map(card));
}

function localize() {
    document.documentElement.lang = en ? 'en' : 'ko';
    get('lang').textContent = tr('English', '한국어');
    get('title').textContent = tr('Blueprint 카탈로그', 'Blueprint catalog');
    get('intro').textContent = tr('설비와 업무에 맞는 제조 예제를 찾아보세요.', 'Find a manufacturing example for your equipment or workflow.');
    query.placeholder = tr('설비, 업무, 기술 검색', 'Search equipment or tasks');
    query.setAttribute('aria-label', query.placeholder);
    get('topics').textContent = tr('업무 분야', 'Topics');
    get('note').textContent = tr('Node.js 24 이상에서 npm ci로 준비하세요. 명령을 누르면 복사됩니다.',
        'Use Node.js 24+ and run npm ci first. Click a command to copy it.');
    get('quick').replaceChildren(tr('추천 검색', 'Try'), ...[tr('베어링', 'Bearing'), 'MES', 'AAS', 'LLM'].map(s => button(s, () => find(s))));
    kind.setAttribute('aria-label', tr('종류', 'Type'));
    kind.options[0].textContent = tr('모든 종류', 'All types');
    kind.options[2].textContent = tr('실행 예제', 'Examples');
    get('reset').textContent = tr('전체 보기', 'Clear filters');
    render();
}

get('lang').onclick = () => { en = !en; localize(); };
get('reset').onclick = () => find('');
query.oninput = kind.onchange = render;
document.addEventListener('keydown', event => {
    if (event.key === '/' && event.target !== query && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        query.focus();
    }
});
localize();
