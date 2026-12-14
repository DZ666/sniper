Общие правила для кодера:
- Код пишется только в `axiom-original-finder/`. Решения — в `design.md`, поведение — в `specs/original-token-finder/spec.md`, факты об Axiom и pump.fun — в `axiom-original-finder/RECON.md`.
- Никаких npm-зависимостей: в `package.json` нет `dependencies` и `devDependencies`.
- Модули в `src/lib/` не обращаются к `chrome.*` и DOM, кроме `settings.js` и `log.js` (только `chrome.storage`). Экспорт — именованные функции.
- Ни один файл не отправляет транзакции, не обращается к кошелькам и не шлёт запросов на `axiom.trade`. `click()` есть только в `src/content/trade.js` (кнопки сделки Axiom по клику пользователя, design D11).
- Фикстуры в `test/fixtures/` не менять.
- Если задача расходится с тем, что видно на странице или в API, остановись и сообщи, не додумывай.

## 1. Разведка

- [x] 1.1 Axiom Pulse: путь чтения (React-props, D2), ключи props, ссылка `/token/<mint>`, фикстура `test/fixtures/axiom-rows.json`, `RECON.md`.
- [x] 1.2 pump.fun: маршрут `coins/search-unrestricted`, поля, троттлинг; DexScreener отклонён; фикстура `test/fixtures/pumpfun-search.json`, `RECON.md`.
- [x] 1.3 Итоги внесены в спеку, `design.md` и эти задачи.

## 2. Каркас

- [x] 2.1 Создать `axiom-original-finder/manifest.json`:
  - `manifest_version: 3`, `name: "Axiom Original Finder"`, `version: "0.1.0"`;
  - `background: { "service_worker": "src/background/service-worker.js", "type": "module" }`;
  - `permissions: ["storage"]`;
  - `host_permissions: ["https://axiom.trade/*", "https://frontend-api-v3.pump.fun/*", "https://*/*"]` — последнее только для картинок, D6;
  - `content_scripts`:
    - `{ "matches": ["https://axiom.trade/*"], "js": ["src/content/page-hook.js"], "world": "MAIN", "run_at": "document_idle" }`;
    - `{ "matches": ["https://axiom.trade/*"], "js": ["src/content/content.js"], "run_at": "document_idle" }`;
  - `web_accessible_resources: [{ "resources": ["src/lib/*.js", "src/content/overlay.js"], "matches": ["https://axiom.trade/*"] }]`;
  - `options_page: "src/ui/options.html"`, `action: { "default_popup": "src/ui/popup.html" }`.
  
  Создать пустые файлы всех модулей из D10. В каждом JS-модуле пока одна строка `export {};`, кроме `page-hook.js` и `content.js` (там пусто).
  - Проверка: «Загрузить распакованное» в `chrome://extensions` проходит без ошибок манифеста (делает Данил или сессия в его Chrome).
- [x] 2.2 Создать `axiom-original-finder/package.json`: `{"name":"axiom-original-finder","private":true,"type":"module","scripts":{"test":"node --test \"test/*.test.js\""}}` (Node 22 не ищет тесты в папке, нужен glob).
  - Проверка: `npm test` в папке завершается с кодом 0.

## 3. Чистая логика (`src/lib/`, тесты в `test/`)

- [x] 3.1 `src/lib/normalize.js`: `export function normalizeName(s, { ignoreCase = false } = {})` по D5. Не-строка → `''`.
  - Тесты `test/normalize.test.js`, по одному на каждый сценарий требования «Точное совпадение имени», плюс:
    - `'Do​om'` → `'Doom'`;
    - `'Ｄｏｏｍ'` → `'Doom'`;
    - `'Pray for Serbia'` и `'Pray For Serbia'` не равны без `ignoreCase` и равны с ним.
  - Проверка: `npm test` зелёный.
- [x] 3.2 `src/lib/social.js`: `export function normalizeSocial(url)`, `export const GENERIC_HOSTS`, `export function isGenericKey(key)` по D5.
  - Тесты `test/social.test.js`:
    - `https://x.com/user/status/123?s=20` и `https://twitter.com/User/status/123/` → `x:status:123`;
    - `https://x.com/i/web/status/123` → `x:status:123`;
    - `https://x.com/i/communities/999/` → `x:community:999`;
    - `https://x.com/i/trending/555` → `x:other:i/trending/555`;
    - `https://www.X.com/Some_User` → `x:user:some_user`;
    - `za-baric.vercel.app/` → `web:za-baric.vercel.app`;
    - `https://www.Site.io/lore/?a=1#x` → `web:site.io/lore`;
    - `https://pump.fun/coin/abc` даёт ключ, для которого `isGenericKey` → `true`;
    - `''`, `null`, `'not a url'` → `null`.
  - Проверка: `npm test` зелёный.
- [x] 3.3 `src/lib/similarity.js`: `export function descriptionSimilarity(a, b)` по D5. Внутренние функции не экспортировать.
  - Тесты:
    - два одинаковых описания из `pumpfun-search.json` (запись `ESmap…` и `N4uH…`) → 1;
    - описание и то же описание с припиской « Join us!» → ≥ 0.8;
    - разные тексты по 8+ слов → < 0.3;
    - `'Launched on discord.gg/uxento'` против самого себя → 0;
    - `'to the moon'` против самого себя → 0;
    - `null` и `''` → 0.
  - Проверка: `npm test` зелёный.
- [x] 3.4 `src/lib/match.js`: `isCandidate`, `loreMatch`, `imageMatch`, `pickOriginal` с сигнатурами и правилами из D5. Токены на входе — `TokenInfo` из D4.
  - Тесты `test/match.test.js` на `pumpfun-search.json` (через `toTokenInfo` из 5.1 — до неё маппинг в тесте вручную по D4). Новый токен — запись `ESmap…`:
    - `N4uH…` (тот же `createdAt`) — не кандидат;
    - `OrigFixture…` — кандидат, `loreMatch.confirmed === true`, причины содержат `tweet` и `website`;
    - `Fh2t…` — кандидат, лор не подтверждён (тот же автор X, другой твит не участвует, сайт другой);
    - `UxentoFixture…` — без `ignoreCase` не кандидат (другой регистр), с `ignoreCase` кандидат, но лор не подтверждён;
    - `8fNY…` («Pray For Serbia», чужой твит) — без `ignoreCase` не кандидат, с `ignoreCase` кандидат без подтверждённого лора;
    - `EmptyFixture…` — кандидат, лор не подтверждён;
    - `pickOriginal` на этих данных → оригинал `OrigFixture…`, `others` пуст.
    
    Плюс по одному тесту на каждый сценарий требований «Подтверждение того же лора» и «Выбор оригинала».
  - Проверка: `npm test` зелёный.
- [x] 3.5 `src/lib/threshold.js`: `export function createThresholdTracker()` с методами:
  - `update(mint, mcUsd, threshold)` → `boolean`, сработал ли сейчас;
  - `recheck(threshold)` → `string[]`, mint, сработавшие при новом пороге;
  - `has(mint)` → `boolean`.
  
  Тесты — четыре сценария требования «Срабатывание по порогу капитализации».
  - Проверка: `npm test` зелёный.
- [x] 3.6 `src/lib/axiom-feed.js`: `export function rowFromProps(tokenProps, metricProps)` → `{ mint, pair, name, ticker, protocol, mcUsd }` или `null`. `null` — если нет строкового `tokenAddress` или `tokenName`. `mcUsd` — `value` первого элемента с `metric === 'marketCap'`, округлённый до целого, иначе `null`.
  - Тесты на `axiom-rows.json`:
    - первая строка → `mcUsd: 9780`, имя `'Pray for Serbia'`;
    - пятая строка → `mcUsd: null`;
    - `rowFromProps({}, [])` → `null`.
  - Проверка: `npm test` зелёный.
- [x] 3.7 `src/lib/rate-limit.js`: `export function createRateLimiter({ max, windowMs, now = Date.now, sleep })` → `{ async acquire() }`. Скользящее окно: `acquire` ждёт, пока в последних `windowMs` меньше `max` выдач.
  - Тест с подменёнными `now` и `sleep`: 21-я выдача в окне ждёт до освобождения.
  - Проверка: `npm test` зелёный.
- [x] 3.8 `src/lib/settings.js`:
  - `export const DEFAULTS = { enabled: true, mcThresholdUsd: 5000, descriptionThreshold: 0.6, ignoreCase: false, checkImage: true, sound: false }`;
  - `export function validate(partial)` → `{ ok, errors }`: `mcThresholdUsd` — число > 0 и ≤ 1e9; `descriptionThreshold` — 0.3–1.0; остальные поля — boolean; неизвестные ключи — ошибка;
  - `export async function load()` и `export async function save(partial)` через `chrome.storage.sync`; `save` при `!ok` не пишет и возвращает `errors`.
  
  Тесты только для `validate` и `DEFAULTS`.
  - Проверка: `npm test` зелёный.
- [x] 3.9 `src/lib/log.js`:
  - `export function pushEntry(entries, entry, max = 100)` → новый массив, новые в начале;
  - `append(entry)`, `readAll()`, `clear()`, `incUnparsed(n)`, `readUnparsed()` через `chrome.storage.local`, ключи `log` и `unparsedRows`.
  
  Запись: `{ at, token: { mint, name, ticker, mcUsd }, status, original: { mint, name } | null, homonyms, ms }`, где `status` ∈ `found`, `not_found`, `no_data`, `source_down`.
  - Тест: `pushEntry` на 100 записях удаляет самую старую.
  - Проверка: `npm test` зелёный.

## 4. Чтение Axiom (MAIN world и изолированный мир)

- [x] 4.1 `src/content/page-hook.js` — обычный скрипт без `import`/`export`, в IIFE. Функцию `rowFromProps` из 3.6 продублировать внутри дословно, с комментарием `// копия src/lib/axiom-feed.js: rowFromProps`.
  - Раз в 1000 мс — обход колонки по D2 шаги 1–3. Ключ fiber — первый ключ элемента, начинающийся с `__reactFiber$`; подъём не глубже 20.
  - Если колонки нет — ничего не отправлять.
  - Отправлять `window.postMessage({ __aof: 1, kind: 'rows', rows, unparsed }, location.origin)`, где `unparsed` — число узлов строк (fiber с `rowTokenAddress`), для которых `rowFromProps` вернул `null` или `mcUsd === null`.
  - Слушать `message` с `data.__aof === 1 && data.kind === 'mark'` и ставить метку по D2: атрибут `data-aof-og="1"`, один `<style id="aof-style">` с `[data-aof-og]{outline:2px solid #f5c542;outline-offset:-2px}`.
  - Никаких сетевых запросов и `click()`.
  - Проверка: на Pulse в консоли страницы `window.addEventListener('message', e => e.data?.__aof && console.log(e.data))` показывает снимки раз в секунду; число строк совпадает с видимыми в New Pairs; `mcUsd` совпадает с «MC» в строке ±1%.
- [x] 4.2 `src/content/content.js` — изолированный мир:
  - динамически импортирует `threshold.js`, `settings.js` и `overlay.js`;
  - на `message` с `kind: 'rows'` от `window` (проверять `e.source === window`): для каждой строки `tracker.update(mint, mcUsd, settings.mcThresholdUsd)`. Сработало и `settings.enabled` — `chrome.runtime.sendMessage({ type: 'trigger', token: row })`;
  - `unparsed > 0` → `chrome.runtime.sendMessage({ type: 'unparsed', n: unparsed })` не чаще раза в 10 с;
  - ответ `{ type: 'result', token, result }` от service worker (через `chrome.runtime.onMessage`): при `status === 'found'` — `overlay.showCard(...)` и `window.postMessage({ __aof: 1, kind: 'mark', mint: token.mint }, location.origin)`;
  - `chrome.storage.onChanged` → перечитать настройки; если изменился порог — `tracker.recheck(...)` и отправить `trigger` по вернувшимся mint (нужен последний снимок строк).
  - Проверка: при пороге 1000 на Pulse в журнале (7.2) появляются записи; при `enabled: false` записей нет.

## 5. Поиск оригинала (service worker)

- [x] 5.1 `src/background/sources/pumpfun.js`:
  - `export function toTokenInfo(raw)` — по D4;
  - `export function createPumpfun({ fetchImpl = fetch, limiter, sleep })` → `{ getToken(mint), searchByName(name) }` по D4: URL и параметры, таймаут 5 с, один повтор через 2 с, `limiter.acquire()` перед каждым запросом;
  - при окончательной ошибке выбрасывает `Error('source_down')`; пустой ответ — не ошибка.
  - Тесты с подменённым `fetchImpl`:
    - `toTokenInfo` на всех записях `pumpfun-search.json` (`description: null` → `''`);
    - `searchByName` делает 2 запроса, если первая DESC-страница короче 50, и 3, если ровно 50;
    - ошибка, затем успех → результат;
    - две ошибки → `source_down`.
  - Проверка: `npm test` зелёный.
- [x] 5.2 `src/background/finder.js`: `export function createFinder({ source, hashImage, now = Date.now })` → `{ findOriginal(row, settings) }`. Шаги:
  1. кэш (10 мин, по `normalizeName(name, {ignoreCase: true})`) или `source.searchByName(row.name)`;
  2. новый токен — запись с `mint === row.mint` из выдачи, иначе `source.getToken(row.mint)`; нет → `no_data`;
  3. `isCandidate`, `loreMatch`;
  4. если `settings.checkImage` и есть подтверждённые — `hashImage` для нового и подтверждённых, `imageMatch`;
  5. `pickOriginal`.
  
  Возвращает `{ status, original, others, homonyms, ms }`, где `homonyms` — число кандидатов без подтверждённого лора. `source_down` из источника превращается в такой же `status`. Очередь — не больше 3 одновременных `findOriginal`.
  - Тесты с подменёнными `source` и `hashImage` на `pumpfun-search.json`:
    - найден `OrigFixture…`;
    - без `OrigFixture…` → `not_found`, `homonyms: 2` (`Fh2t…` и `EmptyFixture…`: при `ignoreCase: false` записи с «Pray For Serbia» не кандидаты, `N4uH…` того же времени тоже);
    - `getToken` вернул `null` → `no_data`;
    - источник бросил `source_down` → `source_down`;
    - повторный вызов с тем же именем в течение 10 мин не зовёт `searchByName`;
    - 5 одновременных вызовов — не больше 3 активных.
  - Проверка: `npm test` зелёный.
- [x] 5.3 `src/background/image-hash.js`:
  - `export function dhashFromPixels(rgba, w, h)` → `BigInt | null` (чистая; вход 9×8 RGBA);
  - `export async function dhash(url)` → `BigInt | null` по D6, кэш по URL.
  
  Тесты только для `dhashFromPixels`: одинаковые массивы → расстояние 0; горизонтально отражённый градиент → больше 10; однотонный → `null`.
  - Проверка: `npm test` зелёный.
- [x] 5.4 `src/background/service-worker.js`:
  - собирает `createPumpfun` с `createRateLimiter({ max: 20, windowMs: 60000 })` и `createFinder({ source, hashImage: dhash })`;
  - на `{ type: 'trigger', token }`: `settings.load()`, `findOriginal`, `log.append(...)`, затем `chrome.tabs.sendMessage(sender.tab.id, { type: 'result', token, result })`;
  - на `{ type: 'unparsed', n }`: `log.incUnparsed(n)`.
  - Проверка: вручную — см. 5.5.
- [x] 5.5 Первая живая проверка (сессия в Chrome Данила, расширение загружено распакованным):
  - Pulse при пороге 1000, 10 минут;
  - в журнале есть записи со статусами `found` / `not_found` / `no_data`, а не только `source_down`;
  - в DevTools service worker запросы к `frontend-api-v3.pump.fun` возвращают 200.
  
  Если всё `source_down` из-за 403 или Cloudflare — остановиться и сообщить Данилу (варианты в design.md → Risks).
  - Проверка: результат записан в `RECON.md`, раздел «Приёмка».

## 6. Интерфейс

- [ ] 6.1 `src/content/overlay.js`:
  - `export function mount()` — один контейнер `<div id="aof-root">` в `document.body` с `attachShadow({ mode: 'closed' })` и своими стилями;
  - `export function showCard(token, result, settings)` — карточка по требованию «Подсветка оригинала»:
    - картинка `result.original.imageUrl`, имя, тикер;
    - возраст: `Xd`, если ≥ 1 дня, иначе `Xh`, иначе `Xm`;
    - капитализация `$…K`;
    - причины: из `reasons` плюс картинка `same` → «картинка: такая же», `similar` → «похожая», `unknown` → «не проверена»;
    - ссылки по D8;
    - кнопка «Копировать адрес» (`navigator.clipboard.writeText(mint)`, затем текст кнопки «Скопировано» на 1.5 с);
    - блок «ещё совпадения» (имя, возраст, ссылка Axiom);
    - кнопка «×»;
  - новые карточки сверху, не больше 10 на экране — старшие удаляются;
  - звук при `settings.sound`: `AudioContext`, 880 Гц, 120 мс.
  - Проверка: вручную на Pulse при пороге 1000 — карточки появляются, ссылки открываются в новых вкладках, адрес копируется, вёрстка Axiom не меняется.
- [ ] 6.2 Ручная проверка связки с Blizz (Данил): открыть из карточки оригинал в Axiom и убедиться, что окно Blizz показывает именно этот токен. Покупку не делать.
  - Проверка: результат записан в `RECON.md`, раздел «Blizz».

## 7. Настройки и журнал

- [ ] 7.1 `src/ui/options.html` и `options.js`: поля из требования «Настройки», «Сохранить» → `settings.save`; ошибки `validate` выводятся рядом с полем, прежнее значение остаётся.
  - Проверка: вручную — порог 8000 сохраняется после перезапуска Chrome; «-5» отклоняется с сообщением.
- [ ] 7.2 `src/ui/popup.html` и `popup.js`:
  - таблица журнала, новые сверху: время, токен, капа, статус, оригинал со ссылкой на Axiom, `ms`;
  - счётчик нераспознанных строк;
  - кнопка «Очистить»;
  - ссылка на настройки.
  - Проверка: вручную — записи из 5.5 видны, «Очистить» опустошает журнал.

## 8. Приёмка

- [x] 8.1 `npm test` в `axiom-original-finder/` — все тесты зелёные, вывод приложен к отчёту.
- [ ] 8.2 Живая проверка на Pulse (Данил, 30 минут, порог 3000):
  - каждая карточка показывает оригинал с причинами;
  - выборочно 5 карточек проверить глазами на «то же имя, тот же лор»;
  - время поиска ≤ 3000 мс у ≥ 90% записей со статусом `found`.
  
  Итог — в `RECON.md`, раздел «Приёмка».
- [x] 8.3 `openspec validate add-original-token-finder --strict` проходит.

## 9. Правки по ревью (круг 1)

Решения уже внесены в `design.md` (D5, D6, D7, D9) и в спеку. Каждая правка — с тестом там, где задача его называет.

- [x] 9.1 `src/lib/log.js`: все записи в `chrome.storage.local` (`append`, `clear`, запись `unparsedRows`) идут через одну цепочку промисов модуля (`let queue = Promise.resolve(); queue = queue.then(fn, fn)`), чтобы одновременные вызовы не терялись. Заменить `incUnparsed(n)` на `setUnparsed(n)`: пишет `unparsedRows = { n, at: Date.now() }`. `readUnparsed()` возвращает `{ n, at }` или `{ n: 0, at: null }`. `clear()` удаляет и `log`, и `unparsedRows`.
  - Тест `test/log.test.js`: подменённый асинхронный `chrome.storage.local` (`globalThis.chrome`), 3 одновременных `append` → в хранилище 3 записи; `setUnparsed(5)` дважды → `n === 5`; `clear()` → `readAll()` пуст и `readUnparsed().n === 0`.
  - Проверка: `npm test` зелёный.
- [x] 9.2 `src/content/page-hook.js`: `unparsed` — только узлы строк, где `rowFromProps` вернул `null`. Строки с `mcUsd === null` не отправляются и не считаются. Обработчик `mark` начинается с `if (e.source !== window) return;`.
  `src/content/content.js`: отправлять `{ type: 'unparsed', n }` не чаще раза в 10 с **всегда** (в том числе `n === 0`, чтобы журнал показывал актуальное число).
  `src/background/service-worker.js`: на `unparsed` вызывать `log.setUnparsed(n)`.
  `src/ui/popup.js`: показывать «Нераспознанных строк: n (снимок в ЧЧ:ММ:СС)»; при `at === null` — «Нераспознанных строк: нет данных».
  - Проверка: `node --check` для `page-hook.js`; `npm test` зелёный.
- [x] 9.3 `src/background/finder.js`: кэш хранит промис `searchByName` сразу при запуске поиска (ключ и срок 10 мин — прежние); при отказе промиса запись удаляется.
  - Тест `test/finder.test.js`: два одновременных `findOriginal` с одним именем → `searchByName` вызван 1 раз; если первый поиск упал (`source_down`), следующий вызов снова зовёт `searchByName`.
  - Проверка: `npm test` зелёный.
- [x] 9.4 `src/background/service-worker.js`: счётчик `pending` незавершённых срабатываний. При переходе 0 → 1 — `setInterval(() => chrome.runtime.getPlatformInfo(), 20000)`; при возврате в 0 — `clearInterval`. Счётчик уменьшается в `finally`.
  - Проверка: `node --check`; ручная — в 5.5 (волна срабатываний не теряет записи в журнале).
- [x] 9.5 `src/lib/social.js`:
  - ветка `/i/`: `parts[1] === 'status' && parts[2]` → `x:status:<parts[2]>` (вместе с уже существующей `/i/web/status/<id>`);
  - `isGenericKey(key)`: хост ключа `web:` совпадает с элементом `GENERIC_HOSTS` или оканчивается на `'.' + элемент`.
  - Тесты `test/social.test.js`: `https://x.com/i/status/123` → `x:status:123`; `isGenericKey(normalizeSocial('https://m.youtube.com/watch?v=A')) === true`; `isGenericKey(normalizeSocial('https://notyoutube.com/a')) === false`.
  - Проверка: `npm test` зелёный.
- [x] 9.6 `src/background/image-hash.js`: в `dhash(url)` до `fetch` — разобрать URL; не `https:` или хост `axiom.trade` / `*.axiom.trade` → вернуть `null` без запроса. `fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal })`. Вынести проверку в экспортируемую чистую `isFetchableImageUrl(url)`.
  `src/content/overlay.js`: у `<img>` карточки `referrerPolicy = 'no-referrer'`.
  - Тест `test/image-hash.test.js`: `isFetchableImageUrl` — `https://ipfs.io/ipfs/x` → `true`; `http://ipfs.io/x`, `https://axiom.trade/a.png`, `https://cdn.axiom.trade/a.png`, `'junk'` → `false`.
  - Проверка: `npm test` зелёный.
- [x] 9.7 `src/background/sources/pumpfun.js`: ответ 200, тело которого не массив, считается ошибкой запроса (идёт в повтор, затем `source_down`), а не пустой выдачей.
  - Тест `test/pumpfun.test.js`: два ответа `{ error: 'x' }` подряд → `source_down`.
  - Проверка: `npm test` зелёный.
- [x] 9.8 Мелочи:
  - `src/lib/normalize.js`: невидимые символы в регулярке записать escape-последовательностями (`\u00AD`, `\uFE00-\uFE0F`), без сырых символов;
  - `src/lib/settings.js`: тексты ошибок `validate` — по-русски («Порог — число больше 0 и не больше 1 000 000 000», «Похожесть — от 0.3 до 1.0», «Должно быть да или нет», «Неизвестная настройка»). Если тесты сверяют текст — поправить тесты.
  - Проверка: `npm test` зелёный.


## 10. Правки по ревью (круг 2)

- [x] 10.1 Перенести `isFetchableImageUrl(url)` из `src/background/image-hash.js` в новый `src/lib/url-guard.js` (чистая функция, без изменений логики). `image-hash.js` импортирует её оттуда. `src/content/overlay.js` импортирует её через `import(chrome.runtime.getURL('src/lib/url-guard.js'))` или тем же способом, каким уже грузит модули из `src/lib`, и ставит `img.src` только если URL проходит проверку; иначе картинку не показывает (место под неё пустое).
  - Тест: перенести тест `isFetchableImageUrl` из `test/image-hash.test.js` в `test/url-guard.test.js`, добавить случай `https://axiom.trade.evil.com/a.png` → `true` и `https://AXIOM.trade/a.png` → `false`.
  - Проверка: `npm test` зелёный, `node --check` для `overlay.js`.
- [x] 10.2 `src/background/image-hash.js`: в опции `fetch` добавить `redirect: 'error'`. Картинка за редиректом даёт `null` (в карточке «не проверена») — это принято.
  - Проверка: `npm test` зелёный.

Известное и принятое без правки: «Очистить» в popup не сериализуется с записью из service worker (разные JS-контексты), запись, закончившаяся в тот же момент, может вернуть старые строки. Косметика.

## 11. Правки по ревью (круг 3): картинка карточки через service worker

Решение — в `design.md` D6. Вкладка Axiom больше не загружает картинки по внешним адресам.

- [x] 11.1 `src/lib/url-guard.js`: в `isFetchableImageUrl` перед сравнением убрать у хоста одну завершающую точку (`host.replace(/\.$/, '')`).
  - Тест `test/url-guard.test.js`: `https://axiom.trade./a.png` → `false`; `https://cdn.axiom.trade./a.png` → `false`.
  - Проверка: `npm test` зелёный.
- [x] 11.2 `src/background/image-hash.js`:
  - экспортировать чистую `bytesToDataUrl(bytes, mime)` → `data:<mime>;base64,<...>`; `bytes` — `Uint8Array`; base64 через `btoa` по кускам не больше `0x8000` байт;
  - внутренняя `loadImage(url)` → `{ hash, thumb } | null`: проверка `isFetchableImageUrl`, один `fetch` с прежними опциями (`credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, `redirect: 'error'`, таймаут 3 с), `createImageBitmap`; `hash` — как сейчас (может быть `null`); `thumb` — `OffscreenCanvas` 80×80, `drawImage(bitmap, 0, 0, 80, 80)`, `convertToBlob({ type: 'image/png' })`, `bytesToDataUrl(new Uint8Array(await blob.arrayBuffer()), 'image/png')`. Любая ошибка → `null`. Кэш по URL хранит результат `{ hash, thumb }` (только успешные загрузки), заменяет прежний кэш хэшей;
  - `export async function dhash(url)` → `(await loadImage(url))?.hash ?? null` (поведение для `finder.js` прежнее);
  - `export async function thumbnail(url)` → `(await loadImage(url))?.thumb ?? null`.
  - Тест `test/image-hash.test.js`: `bytesToDataUrl(new Uint8Array([104, 105]), 'image/png') === 'data:image/png;base64,aGk='`; массив 100 000 байт кодируется без исключения и декодируется (`Buffer.from(..., 'base64')`) в тот же массив.
  - Проверка: `npm test` зелёный.
- [x] 11.3 `src/background/service-worker.js`: в `runTrigger` после `findOriginal` и до `log.append`, если `result.original` есть: `result.original.thumb = await thumbnail(result.original.imageUrl)` (ошибка → `null`). Делается всегда, независимо от `checkImage`. В журнал `thumb` не пишется.
  - Проверка: `node --check`.
- [x] 11.4 `src/content/overlay.js`: убрать импорт `url-guard.js`. `img.src` ставится только если `typeof original.thumb === 'string' && original.thumb.startsWith('data:image/png;base64,')`; иначе слот пустой. `original.imageUrl` в DOM не попадает нигде. `referrerPolicy` оставить.
  - Проверка: `node --check`; `Select-String -Path src\content\*.js -Pattern 'imageUrl'` не находит присваиваний в `src`/`href`.

## 12. Журнал на странице Axiom

Поведение — спека, требования «Настройки» и «Журнал срабатываний». Решения — `design.md`, D9 (последний абзац). Поиск, сравнение, service worker и `page-hook.js` не трогать.

- [x] 12.1 Новый `src/lib/log-format.js` (чистый, без DOM и `chrome.*`):
  - `export const STATUS_LABELS` — перенести из `src/ui/popup.js` без изменений;
  - `export function statusText(entry)` — перенести из `popup.js` без изменений;
  - `export function formatTime(ms)` → `new Date(ms).toLocaleTimeString('ru-RU')`;
  - `export function unparsedText(u)` → при `u.at === null` строка `нет данных`, иначе `<n> (снимок в <formatTime(u.at)>)`;
  - `export function entryCells(entry)` → массив из 6 объектов `{ text, href? }` в порядке колонок «Время, Токен, Капа, Статус, Оригинал, ms»:
    - время — `formatTime(entry.at)`;
    - токен — `<name> ($<ticker>)`, как сейчас;
    - капа — `$<mcUsd>` или `''`;
    - статус — `statusText`;
    - оригинал — `{ text: name || mint, href: 'https://axiom.trade/token/' + encodeURIComponent(mint) }` или `{ text: '' }`;
    - ms — строка или `''`.
  - Тест `test/log-format.test.js`:
    - `entryCells` на записи `found`: 6 ячеек, у пятой `href` с закодированным mint;
    - `entryCells` на записи `not_found` с `homonyms: 3`: статус «оригинал не найден, однофамильцев: 3», у пятой нет `href`;
    - `unparsedText({ n: 0, at: null })` → `нет данных`.
  - Проверка: `npm test` зелёный.
- [x] 12.2 `src/ui/popup.js`: использовать `entryCells` и `unparsedText` из `log-format.js`. Локальные `STATUS_LABELS`, `statusText` и `originalCell` удалить. Ячейка с `href` становится `<a target="_blank" rel="noopener">`.
  - В `popup.html` в `.bar` добавить `<label><input type="checkbox" id="logOnPage"> Журнал на странице</label>`.
  - `popup.js` ставит `checked` из `settings.load()` и по `change` вызывает `settings.save({ logOnPage })`.
  - Проверка: `node --check src/ui/popup.js`.
- [x] 12.3 Настройка `logOnPage`:
  - `src/lib/settings.js`: `DEFAULTS.logOnPage = true`, `'logOnPage'` в `BOOLEAN_KEYS`;
  - `src/ui/options.js`: `'logOnPage'` в `BOOLEAN_FIELDS`;
  - `src/ui/options.html`: чекбокс «Журнал на странице» (`name="logOnPage"`) после «Звук», по образцу соседних полей.
  - Тест `test/settings.test.js`: `DEFAULTS.logOnPage === true`; `validate({ logOnPage: 'x' }).ok === false`.
  - Проверка: `npm test` зелёный.
- [x] 12.4 `src/content/overlay.js` — панель журнала в том же Shadow DOM:
  - `mount()` создаёт рядом со `.stack` контейнер `.log`, изначально скрытый: `position: fixed; left: 16px; bottom: 16px`, `z-index` как у стопки, ширина 560px, `max-height: 50vh`, прокрутка таблицы внутри.
  - `export function renderLog(entries, unparsed, { visible, collapsed, onToggle, onClear })`:
    - `visible === false` → панель скрыта, больше ничего;
    - `collapsed === true` → видна только плашка-кнопка `Журнал (N)`, где N = `entries.length`; клик → `onToggle()`;
    - иначе — шапка:
      - заголовок «Журнал»;
      - «Нераспознанных строк: » + `unparsedText(unparsed)`;
      - кнопка «Очистить» → `onClear()`;
      - кнопка «Свернуть» → `onToggle()`;
    - под шапкой таблица с теми же 6 колонками из `entryCells` (ссылки `target="_blank" rel="noopener"`); при пустом журнале — «Записей нет»;
    - весь текст через `textContent`, никакого `innerHTML`;
    - каждый вызов перестраивает содержимое панели целиком.
  - `log-format.js` импортировать статическим относительным `import`, как раньше был импортирован `url-guard.js`.
  - Стили в тон карточкам: фон `#16181d`, рамка `#333`, текст `#eee`, ссылки `#6cb4ff`.
  - Проверка: `node --check src/content/overlay.js`.
- [x] 12.5 `src/content/content.js`:
  - дополнительно импортировать `src/lib/log.js` тем же способом, что остальные модули;
  - добавить функцию `refreshLog()`:
    - читает `log.readAll()`, `log.readUnparsed()` и `chrome.storage.local.get({ logPanelCollapsed: false })`;
    - вызывает `overlay.renderLog(entries, unparsed, { visible: settings.logOnPage, collapsed, onToggle, onClear })`;
    - `onToggle` пишет `logPanelCollapsed: !collapsed` в `chrome.storage.local`, `onClear` вызывает `log.clear()`;
  - вызвать `refreshLog()` один раз после загрузки настроек;
  - в `chrome.storage.onChanged`:
    - для `area === 'local'` и изменений `log`, `unparsedRows` или `logPanelCollapsed` — `refreshLog()`;
    - для `area === 'sync'` — `refreshLog()` после перечитывания настроек; остальная логика обработчика без изменений;
  - ошибки `refreshLog` ловить и игнорировать: контекст расширения может быть недействителен после его перезагрузки.
  - Проверка: `node --check src/content/content.js`.
- [x] 12.7 Мельче текст и перенос панели мышью (D9, последний абзац; спека — сценарий «Перенос панели»):
  - `src/lib/panel-pos.js` (новый, чистый): `export function clampPos(pos, size, viewport, margin = 8)` → `{ left, top }`, где `pos = { left, top }`, `size = { width, height }`, `viewport = { width, height }`. `left` ограничен отрезком `[margin, viewport.width - size.width - margin]`, `top` — отрезком `[margin, viewport.height - size.height - margin]`. Если панель шире или выше окна — `margin`. Нечисловые `left`/`top` → `null`.
    - Тест `test/panel-pos.test.js`: позиция внутри окна не меняется; уехавшая вправо и вниз прижимается к краю; отрицательная → `margin`; панель шире окна → `left === margin`; `{ left: 'x', top: 1 }` → `null`.
  - `src/content/overlay.js`:
    - шрифт панели `.log` — 11px, ячейки `padding: 2px 4px`; карточки не менять;
    - `renderLog(..., { ..., pos, onMove })`: если `pos` не `null`, панель ставится через `left`/`top` (`right`/`bottom` = `auto`) с прижатием `clampPos` к `window.innerWidth`/`innerHeight` и текущему размеру панели; если `null` — по умолчанию слева внизу, как сейчас;
    - перетаскивание за шапку развёрнутой панели и за плашку свёрнутой: `pointerdown` (только основная кнопка, не по кнопкам и ссылкам внутри шапки) → `setPointerCapture`, `pointermove` двигает панель, `pointerup` вызывает `onMove({ left, top })` с прижатой позицией. Плашка: если указатель сдвинулся меньше чем на 4px — это клик (`onToggle()`), иначе перенос без сворачивания-разворачивания. Курсор шапки и плашки — `move`. `user-select: none` на время переноса;
    - на `resize` окна текущая позиция панели прижимается заново (без записи в хранилище).
  - `src/content/content.js`: `refreshLog()` дополнительно читает `logPanelPos` (по умолчанию `null`) из `chrome.storage.local` и передаёт `pos`; `onMove(pos)` пишет `logPanelPos` в `chrome.storage.local`. Изменение `logPanelPos` в `onChanged` перерисовку не вызывает (панель уже на месте).
  - Проверка: `npm test` зелёный; `node --check` для `overlay.js` и `content.js`.
- [x] 12.8 Правки по ревью панели (круг 1). Причина всех трёх: панель перестраивается целиком на каждое изменение `unparsedRows`, а это раз в 10 с, и перестройка ломает то, что пользователь делает в этот момент.
  - `src/content/overlay.js`:
    - **страницу Axiom не трогать:** удалить запись `document.documentElement.style.userSelect` и её восстановление; вместо этого в стилях Shadow DOM — статическое `user-select: none` на `.log-head` и `.log-pill`;
    - **перенос не прерывается:**
      - флаг модуля `dragActive`; пока он стоит, `renderLog` сохраняет свои последние аргументы в `pendingRender` и сразу возвращается;
      - `finish` переноса (`pointerup`, `pointercancel` и новый `lostpointercapture`, обработка ровно один раз) снимает флаг и, если есть `pendingRender`, вызывает `renderLog` с ним;
    - **устаревшая позиция:** модуль хранит `droppedPos` — позицию последнего переноса. Пока `droppedPos` не `null`, `renderLog` ставит панель по нему, а не по пришедшему `pos`. Как только пришедший `pos` совпал с `droppedPos` по `left` и `top`, `droppedPos` сбрасывается в `null`;
    - **прокрутка таблицы:** перед `replaceChildren()` запомнить `scrollTop` старого `.log-body` и выставить его новому после вставки;
    - **новая функция** `export function updateUnparsed(unparsed)` меняет только текст счётчика «Нераспознанных строк: …» (через `unparsedText`), если панель развёрнута; иначе ничего не делает.
  - `src/content/content.js`: в `onChanged` для `area === 'local'`:
    - изменились `log` или `logPanelCollapsed` → `refreshLog()`, как сейчас;
    - изменился только `unparsedRows` → `overlay.updateUnparsed(changes.unparsedRows.newValue ...)` в форме `readUnparsed` (`{ n, at }`, при отсутствии — `{ n: 0, at: null }`), без перестройки панели. Ошибки ловить, как в `refreshLog`.
  - Проверка: `npm test` зелёный; `node --check` для `overlay.js` и `content.js`; `Select-String -Path src\content\overlay.js,src\content\content.js -Pattern 'documentElement'` ничего не находит (в `page-hook.js` `documentElement` — вставка стиля метки строки, по D2, к выделению текста не относится).
- [ ] 12.6 Живая проверка на Pulse (сессия в Chrome Данила):
  - держать панель за шапку дольше 10 с и отпустить — панель остаётся там, где отпустили, текст на странице Axiom после этого выделяется мышью;
  - прокрутить длинный журнал вниз и подождать 15 с — прокрутка не сбрасывается;
  - панель видна слева внизу, текст мельче карточек, новые записи появляются сами;
  - панель переносится за шапку, после перезагрузки страницы остаётся на новом месте; свёрнутая плашка тоже переносится, а короткий клик по ней разворачивает панель;
  - «Свернуть» → плашка «Журнал (N)»; после перезагрузки страницы панель остаётся свёрнутой;
  - снятие «Журнал на странице» в меню расширения убирает панель без перезагрузки;
  - «Очистить» на панели опустошает и панель, и журнал в меню расширения.
  - Проверка: итог дописан в `RECON.md`, раздел «Приёмка».

## 13. Меньше шума: возраст оригинала, оплаченный Dex, одно срабатывание, тихий журнал

Причина (живая проверка 2026-12-12): один токен срабатывает в каждой вкладке Axiom и после каждой перезагрузки, волны забивают ограничитель pump.fun (50–130 с, «источник недоступен»); в «ещё совпадения» попадают клоны возрастом в часы; журнал и стопка карточек переполнены. Спека: «Поиск кандидатов», «Выбор оригинала», «Подсветка оригинала», «Оригинал не найден», «Настройки», «Журнал срабатываний», «Надёжность». Design: D4, D5, D7, D8, D9.

- [x] 13.1 Настройки `minOriginalAgeDays` и `logShowAll`:
  - `src/lib/settings.js`: `DEFAULTS` + `minOriginalAgeDays: 7`, `logShowAll: false`; `logShowAll` в `BOOLEAN_KEYS`; в `validate` ветка `minOriginalAgeDays`: `Number.isInteger(value) && value >= 0 && value <= 365`, иначе ошибка `'Возраст оригинала — целое число дней от 0 до 365'`.
  - `src/ui/options.html`: после поля «Похожесть описания» поле `<input type="number" name="minOriginalAgeDays" step="1" min="0" max="365">` с подписью «Возраст оригинала, дней (0–365)» и `<div class="error" data-error="minOriginalAgeDays">`; после «Журнал на странице» чекбокс `logShowAll` «Показывать в журнале всё» с `data-error`. Разметка как у соседних полей.
  - `src/ui/options.js`: `'logShowAll'` в `BOOLEAN_FIELDS`, `'minOriginalAgeDays'` в `NUMBER_FIELDS`.
  - Тест `test/settings.test.js`: дефолты (обновить сравнение всего `DEFAULTS`); `minOriginalAgeDays` 0, 7, 365 проходят; -1, 366, 1.5, `'7'` отклоняются; `logShowAll: 'x'` отклоняется.
- [x] 13.2 Сбонженность в pump.fun: `src/background/sources/pumpfun.js`, `toTokenInfo` добавляет `complete: raw.complete === true`. Тест в `test/pumpfun.test.js`: `complete: true` → `true`; поле отсутствует → `false`.
- [x] 13.3 Новый `src/background/sources/dexscreener.js`:
  - `export function parsePaid(body)` (чистая): `orders = Array.isArray(body) ? body : body && Array.isArray(body.orders) ? body.orders : null`; `orders === null` → `null`; иначе `orders.some((o) => o && o.type === 'tokenProfile' && o.status === 'approved')`.
  - `export function createDexscreener({ fetchImpl = fetch, limiter, now = Date.now } = {})` → `{ isProfilePaid(mint) }`. URL `https://api.dexscreener.com/orders/v1/solana/${encodeURIComponent(mint)}`; перед запросом `await limiter.acquire()` (если передан); `fetchImpl(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })`, таймаут 5000 мс через `AbortController`; без повтора. `!res.ok`, исключение, таймаут → `null`. Результат (включая `null`) — в кэш `Map` по mint на 10 минут; при размере больше 500 удаляется самая старая запись (как в `image-hash.js`). Одновременные вызовы с одним mint делят один промис.
  - Тест `test/dexscreener.test.js`: `parsePaid` для `{orders:[{type:'tokenProfile',status:'approved'}],boosts:[]}` → `true`; `{orders:[],boosts:[]}` → `false`; заказ `status:'processing'` → `false`; массив старого вида с approved → `true`; `{}` и `null` → `null`. `isProfilePaid`: HTTP 500 → `null`; повторный вызов в течение 10 минут не вызывает `fetchImpl`; через 10 минут (подменённый `now`) вызывает снова; два одновременных вызова — один `fetchImpl`.
- [x] 13.4 Отбор и ранжирование, `src/lib/match.js`:
  - `export function isOldEnough(newTok, cand, { minAgeDays = 7 } = {})`: `cand.complete === true || newTok.createdAt - cand.createdAt >= minAgeDays * 86400000`.
  - `pickOriginal`: сортировка подтверждённых по ключам по очереди: `dexPaid === true` выше; `complete === true` выше; `createdAt` по возрастанию; `IMAGE_RANK` как сейчас. `others: confirmed.slice(1, 3)`. Комментарий над функцией обновить.
  - Тесты `test/match.test.js`: сценарии спеки «Свежий клон отсеян» (10 часов, 7 дней → `false`), «Молодой, но сбонженный» (2 дня, `complete: true` → `true`), граница ровно 7 дней → `true`, `minAgeDays: 0` пропускает любой более ранний; «Приоритет оплаченного Dex» (60 и 8 дней, `dexPaid` у 8-дневного → оригинал 8-дневный); сбонженный выше несбонженного более старого; «Не больше двух „ещё совпадений“» (5 подтверждённых → `others.length === 2`). Существующий тест «several confirmed candidates» обновить под сценарий спеки 60/30/8 дней.
- [x] 13.5 Finder, `src/background/finder.js`:
  - `createFinder({ source, hashImage, dex, now })`; `dex` необязателен (`{ isProfilePaid(mint) }`).
  - В `run` после `isCandidate` добавить фильтр `isOldEnough(newTok, cand, { minAgeDays: settings.minOriginalAgeDays ?? 7 })` — до `loreMatch`, поэтому `homonyms` считает только прошедших фильтр.
  - Перед `pickOriginal`: если `dex` есть и `confirmed.length`, взять до 6 подтверждённых с наименьшим `createdAt` и параллельно выставить им `c.dexPaid = await safePaid(c.mint)` (обёртка: исключение → `null`); остальным подтверждённым `dexPaid = null`. Без `dex` у всех `dexPaid = null`.
  - Кэш неудачи: в `searchCached` при ошибке запись не удаляется, а получает `entry.ttl = FAIL_TTL_MS` (60 000) и `entry.at = now()`; проверка свежести — `now() - hit.at < (hit.ttl ?? CACHE_TTL_MS)`. Промис остаётся отклонённым, поэтому повтор в течение 60 с сразу даёт `source_down`. Чтобы не было «unhandled rejection» у кэшированного промиса, к нему добавить пустой `.catch(() => {})` отдельной цепочкой (сам `entry.promise` остаётся отклонённым).
  - Тесты `test/finder.test.js`: тест «a failed search is not cached» заменить на «a failed search is cached for 60 s»: второй вызов сразу → `source_down` и `calls === 1`; после сдвига `now` на 61 с → `found` и `calls === 2`. Новые: клон моложе 7 дней не становится оригиналом и не считается однофамильцем; `dex` с `dexPaid` у более молодого подтверждённого делает его оригиналом; `dex`, бросающий исключение, не ломает поиск. Существующие тесты, которые ломаются только из-за возраста фикстур, чинить передачей `minOriginalAgeDays: 0` в их настройки, не меняя фикстуры.
- [x] 13.6 Service worker, `src/background/service-worker.js`:
  - `const dex = createDexscreener({ limiter: createRateLimiter({ max: 50, windowMs: 60000 }) });` и `createFinder({ source, hashImage: dhash, dex })`.
  - Общий список отработанных mint (D7): модульная `fired: Map<mint, at> | null` и `firedLoad` (промис загрузки из `chrome.storage.session.get({ firedMints: {} })`, один на жизнь worker). `async function claim(mint)`: дождаться загрузки; если `fired.has(mint)` → `false`; иначе `fired.set(mint, Date.now())`, при `fired.size > 2000` удалить самый старый ключ, записать `chrome.storage.session.set({ firedMints: Object.fromEntries(fired) })` без ожидания (ошибку игнорировать) и вернуть `true`. Проверка и `set` идут без `await` между ними.
  - В обработчике `trigger`: `handleTrigger` сначала вызывает `claim(token.mint)`; `false` → выход без поиска, журнала и ответа вкладке.
  - `runTrigger`: `const [result, dexPaid] = await Promise.all([finder.findOriginal(token, current), dex.isProfilePaid(token.mint).catch(() => null)])`; в запись журнала добавить `dexPaid`; во вкладку слать `{ type: 'result', token, result: { ...result, dexPaid } }`. Миниатюра — как сейчас, только для оригинала.
  - Проверка: `node --check`; `manifest.json` не менять (`https://*/*` уже покрывает DexScreener).
- [x] 13.7 Журнал, `src/lib/log-format.js`, `src/ui/popup.*`, `src/content/overlay.js`, `src/content/content.js`:
  - `log-format.js`: `export function visibleEntries(entries, showAll)` → `showAll ? entries : entries.filter((e) => e && (e.status === 'found' || e.dexPaid === true))`; `statusText` добавляет `', Dex оплачен'` при `entry.dexPaid === true` (после текста статуса и однофамильцев). Комментарий формата записи в `src/lib/log.js` дополнить полем `dexPaid`.
  - `popup.html`: в `.bar` после «Журнал на странице» чекбокс `<label><input type="checkbox" id="logShowAll"> Показывать всё</label>`. `popup.js`: таблица строится из `visibleEntries(entries, s.logShowAll)` (настройки читать в `render`), `empty` по видимым записям; чекбокс заполняется из настроек, на `change` → `settings.save({ logShowAll })` и `render()`.
  - `overlay.js`: `renderLog` строит таблицу и плашку «Журнал (N)» из `visibleEntries(entries, opts.showAll)`; N — число видимых.
  - `content.js`: `refreshLog` передаёт `showAll: settings.logShowAll`.
  - Тесты `test/log-format.test.js`: `visibleEntries` с `showAll` `false` и `true` на записях found / not_found / source_down / not_found+dexPaid; `statusText` с `dexPaid: true`.
- [x] 13.8 Карточки, `src/content/overlay.js` и `src/content/content.js`:
  - Стили карточек: `.stack` ширина 280px и шрифт 11px; `.card` `padding: 8px`; `.head img` 32×32; `.name` 12px; `.reasons` и `.links` `margin: 4px 0`; `.stack` `gap: 6px`. Стили панели журнала не трогать.
  - `MAX_CARDS = 5`.
  - В карточке оригинала при `original.dexPaid === true` первой причиной идёт «Dex оплачен».
  - Новая `export function showDexCard(token, settings)`: карточка нового токена из данных строки Axiom (`token.name`, `token.ticker`, `token.mcUsd`, `token.mint`): пустой слот картинки, имя, мета `$<ticker> · <капа>`, строка `.reasons` «Dex оплачен, оригинал не найден», те же четыре ссылки и «Копировать адрес» для `token.mint`, кнопка закрытия, тот же лимит стопки и звук. Общие куски с `showCard` вынести в локальную функцию, а не копировать.
  - `content.js`: в обработчике `result`: `found` → как сейчас (`showCard` и метка строки); иначе при `msg.result.dexPaid === true` → `overlay.showDexCard(msg.token, settings)` без метки строки.
  - Проверка: `npm test` зелёный; `node --check` всех `src/**/*.js`; `innerHTML` в `src` нет.
- [ ] 13.9 Живая проверка на Pulse (Данил, вручную):
  - две вкладки Pulse: токен срабатывает один раз, одна карточка, одна запись; после F5 повторов нет;
  - журнал по умолчанию показывает только «оригинал найден» и записи с «Dex оплачен»; «Показывать всё» возвращает остальные;
  - «ещё совпадения» — не больше двух, без клонов моложе 7 дней;
  - карточки мельче, не больше пяти;
  - «источник недоступен» и время поиска больше 30 с — редкость.
  - Проверка: итог дописан в `RECON.md`, раздел «Приёмка».

## 14. Кэш 2 минуты

- [x] 14.1 Срок кэша 10 → 2 минуты (спека «Надёжность», design D4, D7):
  - `src/background/finder.js`: `CACHE_TTL_MS = 2 * 60 * 1000`. `FAIL_TTL_MS` (60 с) не менять.
  - `src/background/sources/dexscreener.js`: `CACHE_TTL_MS = 2 * 60 * 1000`.
  - `test/finder.test.js`, тест «second call with the same name within 10 minutes uses the cache»: переименовать в «within 2 minutes»; первый сдвиг времени — 1 минута (кэш работает), второй — до 3 минут от начала (новый запрос).
  - `test/dexscreener.test.js`, тест «cached for 10 minutes»: переименовать в «cached for 2 minutes»; сдвиг внутри срока — 1 минута (без запроса), за сроком — больше 2 минут от первого запроса (новый запрос).
  - Больше ничего не трогать.
  - Проверка: `npm test` зелёный; `node --check` обоих файлов `src`.

## 15. Кнопки сделки: купить суммами SOL, продать процентами (design D11)

Решение Данила 2026-12-13: вариант «B, с защитой»; кнопки и в карточках справа, и в строках журнала (панель слева и меню расширения); покупка — суммы SOL из настроек (по умолчанию пусто), продажа — проценты из настроек (по умолчанию 25, 50, 100); цель — тот токен, что в карточке/строке. Не трогать: поиск, сравнение, лимиты, page-hook.js, перетаскивание панели. Никакой сделки без клика пользователя; никаких нажатий предустановок Axiom; `click()` — только в `src/content/trade.js`.

- [x] 15.1 `src/lib/settings.js`: в `DEFAULTS` добавить `buyAmountsSol: []` и `sellPercents: [25, 50, 100]`. В `validate`:
  - `buyAmountsSol` — массив длиной 0–5, каждый элемент `typeof === 'number'`, конечный, `> 0` и `<= 100`; иначе ошибка «Суммы покупки — до 5 чисел больше 0 и не больше 100»;
  - `sellPercents` — массив длиной 1–5, каждый элемент целое от 1 до 100; иначе «Проценты продажи — от 1 до 5 целых чисел от 1 до 100».
  Тесты в `test/settings.test.js`: значения по умолчанию; `[]` и `[0.1, 0.3]` проходят; `[0]`, `[101]`, `['0.3']`, шесть чисел, не массив — ошибка; `sellPercents: []`, `[0]`, `[50.5]`, `[101]` — ошибка, `[25, 50, 100]` проходит.

- [x] 15.2 Новый `src/lib/trade.js` (чистый, без DOM и `chrome.*`), экспорт:
  - `parseList(text)`: строку обрезать; пустая → `[]`; разделить по `/[\s,;]+/`; каждый кусок должен совпасть с `/^\d+(\.\d+)?$/`, иначе вернуть `null`; вернуть массив `Number`. Десятичный разделитель — точка.
  - `sameTicker(a, b)`: `false`, если любой не строка; у каждой убрать пробелы по краям и один ведущий `$`, привести к нижнему регистру; `true`, только если обе непустые и равны.
  - `validateTrade(msg, settings)` → `{ ok: true, order: { side, mint, ticker, amount } }` или `{ ok: false, reason }`. Проверки: `side` — `'buy'` или `'sell'`; `mint` — строка, `/^[1-9A-HJ-NP-Za-km-z]{32,44}$/`; `ticker` — строка, после `trim()` совпадает с `/^\S{1,20}$/` (в `order` — обрезанная); `amount` — число; для `buy` — `settings.buyAmountsSol` (массив) содержит `amount`, для `sell` — `settings.sellPercents` содержит `amount`.
  - `tradeTarget(x)`: если `x.status === 'found'` и у `x.original` есть строки `mint` и непустой `symbol` → `{ mint: x.original.mint, ticker: x.original.symbol }`; иначе если `x.dexPaid === true` и у `x.token` есть строки `mint` и непустой `ticker` → `{ mint: x.token.mint, ticker: x.token.ticker }`; иначе `null`. Подходит и для записи журнала, и для `{ ...result, token }`.
  - `amountText(side, amount)`: `buy` → `` `${amount} SOL` ``, `sell` → `` `${amount}%` ``.
  Тесты в новом `test/trade.test.js` на каждую функцию, включая: `parseList('0.1, 0.3')` → `[0.1, 0.3]`, `parseList('')` → `[]`, `parseList('0,3abc')` → `null`, `parseList('-1')` → `null`; `sameTicker('$MCAT', 'mcat')` → `true`, `sameTicker('$', '')` → `false`; сумма не из настроек → отказ; тикер с пробелом → отказ; `tradeTarget` для found без `symbol` → `null`, для not_found с `dexPaid: true` → новый токен, для not_found без Dex → `null`.

- [x] 15.3 `src/background/service-worker.js`, `log.append`: в `original` записи добавить `symbol: result.original.symbol`. Больше в `runTrigger` ничего не менять.

- [x] 15.4 `src/background/service-worker.js`: импорт `validateTrade` из `../lib/trade.js`. Добавить `const TRADE_TTL_MS = 60000; const pendingTrades = new Map(); // tabId -> { order, at }`. В слушателе `onMessage` (сейчас он первым делом проверяет `msg`):
  - в самом начале: `if (sender.id !== chrome.runtime.id) return false;`
  - `msg.type === 'trade'` → `startTrade(msg).catch((err) => console.error('[aof] trade failed', err));` где `async function startTrade(msg)`: `const v = validateTrade(msg, await settings.load()); if (!v.ok) { console.warn('[aof] trade rejected', v.reason); return; }` затем `const tab = await chrome.tabs.create({ url: 'https://axiom.trade/token/' + encodeURIComponent(v.order.mint), active: true });` удалить из `pendingTrades` записи старше `TRADE_TTL_MS`, затем `pendingTrades.set(tab.id, { order: v.order, at: Date.now() })`;
  - `msg.type === 'trade-poll'` → `const id = sender.tab?.id; const p = typeof id === 'number' ? pendingTrades.get(id) : undefined; if (p) pendingTrades.delete(id); sendResponse(p && Date.now() - p.at < TRADE_TTL_MS ? p.order : null); return false;` (слушателю добавить третий параметр `sendResponse`).
  Остальные ветки слушателя не менять.

- [x] 15.5 Новый `src/content/trade.js` (ES-модуль для контент-скрипта; импорт `sameTicker`, `amountText` через `import ... from '../lib/trade.js'`). Экспорт `async function executeTrade(order, notify)`; `notify(text, ok)` — показ сообщения. Вспомогательные (не экспортировать): `text(el)` = `(el.innerText || '').trim().replace(/\s+/g, ' ')`; `visible(el)` = ширина и высота `getBoundingClientRect()` больше 0; `sleep(ms)`. Алгоритм, всё в `try/catch` (исключение → `notify('Сделка отменена: ошибка ' + err.message, false)`):
  1. `want = order.side === 'buy' ? 'Buy' : 'Sell'`, `other` — противоположное; `deadline = Date.now() + 20000`.
  2. `scan()` возвращает `{ submit }` или `{ reason }`: путь `location.pathname` должен равняться `'/token/' + order.mint` (иначе reason «не та страница: адрес не совпал»); кнопки сделки — видимые `button`, текст которых совпадает с `/^(Buy|Sell) (\S+)$/` и тикер `sameTicker(m[2], order.ticker)`; ноль → «не нашёл кнопку сделки для <ticker>», больше одной → «кнопок сделки несколько».
  3. Повторять `scan()` раз в 500 мс до `deadline`, пока не будет `submit`; по истечении — `notify('Сделка отменена: ' + reason, false)` и выход.
  4. Если текст `submit` начинается с `other + ' '`: найти видимые `button` с текстом ровно `want`; если их не ровно одна — отказ «не нашёл вкладку <want>»; иначе один `click()` по ней, затем раз в 200 мс до 2 с повторять `scan()`, пока текст кнопки не начнётся с `want + ' '`; не дождались — отказ «не переключилось на <want>».
  5. Поле: видимые `input[placeholder="0.0"]`, должно быть ровно одно, иначе отказ «поле суммы не найдено». Единицы: элемент на 2 уровня выше поля (`input.parentElement?.parentElement`), его видимые листовые потомки (`children.length === 0`) с текстом ровно `%`; для `sell` нужен хотя бы один (иначе отказ «поле не в процентах»), для `buy` — ни одного (иначе отказ «поле в процентах, а нужна сумма SOL»).
  6. Вписать: `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(order.amount)); input.dispatchEvent(new Event('input', { bubbles: true }));` подождать 300 мс; если `Number(input.value) !== order.amount` — отказ «сумма не вписалась».
  7. Повторить `scan()`; должен вернуть ту же кнопку (`=== submit`), её текст начинается с `want + ' '`, иначе отказ «страница изменилась». Затем ровно один `submit.click()` и `notify('Нажал ' + text(submit) + ' на ' + amountText(order.side, order.amount), true)`.
  Никаких других кликов, повторов и предустановок Axiom. Все тексты отказа начинаются с «Сделка отменена: ».

- [x] 15.6 `src/content/overlay.js`:
  - импорт `tradeTarget` из `../lib/trade.js`;
  - новая внутренняя `tradeButtons(target, buyAmounts, sellPercents, onTrade)`: если `!target || typeof onTrade !== 'function'` → `null`; иначе `div.trade`, в нём для каждой суммы из `buyAmounts` кнопка `button.buy` с текстом `String(a)`, при пустом `buyAmounts` — `span.meta` «суммы покупки — в настройках»; затем для каждого процента кнопка `button.sell` с текстом `` `${p}%` ``. Обработчик клика: `if (!e.isTrusted) return;` все кнопки этого `div` → `disabled = true` и через 5000 мс обратно `false`; вызвать `onTrade({ side, mint: target.mint, ticker: target.ticker, amount })`. Для `buy`/`sell` в заголовке `title` — `amountText`;
  - `showCard(token, result, settings, onTrade)` и `showDexCard(token, settings, onTrade)`: перед `pushCard` добавить в карточку `tradeButtons(tradeTarget({ ...result, token }), settings.buyAmountsSol, settings.sellPercents, onTrade)` (для Dex-карточки — `tradeTarget({ status: 'not_found', original: null, dexPaid: true, token })`), если не `null`; место — после кнопки «Копировать адрес» (до блока «ещё совпадения»);
  - `renderLog`: из `opts` брать ещё `buyAmounts`, `sellPercents`, `onTrade`; в шапку таблицы добавить последний столбец «Сделка»; в каждой строке последняя ячейка — `tradeButtons(tradeTarget(entry), buyAmounts, sellPercents, onTrade)` или пустая;
  - новая экспортируемая `showNotice(text, ok)`: `mount()`; `div` с классами `card notice ok|err`, текст через `textContent`; `stack.prepend`; урезать стопку до `MAX_CARDS`; удалить через 8000 мс; звук не играть;
  - CSS: `.log` ширина 680px; добавить `.trade { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }`, `.trade button { padding: 1px 6px; }`, `.trade .buy { border-color: #2e7d32; color: #7ee787; }`, `.trade .sell { border-color: #c62828; color: #ff7b72; }`, `button:disabled { opacity: .5; cursor: default; }`, `.notice.ok { border-color: #2e7d32; }`, `.notice.err { border-color: #c62828; }`.
  Перетаскивание и прочее в `renderLog` не трогать. `makeDraggable` уже пропускает `pointerdown` на `button` — так и оставить.

- [x] 15.7 `src/content/content.js`:
  - `function onTrade(o) { send({ type: 'trade', ...o }); }`;
  - `overlay.showCard(msg.token, msg.result, settings, onTrade)`, `overlay.showDexCard(msg.token, settings, onTrade)`;
  - в `renderLog` опции добавить `buyAmounts: settings.buyAmountsSol, sellPercents: settings.sellPercents, onTrade`;
  - после первого `refreshLog()` — один запрос поручения:
    ```js
    try {
      chrome.runtime.sendMessage({ type: 'trade-poll' }).then(async (order) => {
        if (!order || typeof order !== 'object' || !order.mint) return;
        const { executeTrade } = await import(chrome.runtime.getURL('src/content/trade.js'));
        await executeTrade(order, overlay.showNotice);
      }).catch(() => {});
    } catch {
      // extension context may be invalidated after reload
    }
    ```
  Больше ничего не менять.

- [x] 15.8 `manifest.json`: в `web_accessible_resources[0].resources` добавить `"src/content/trade.js"`. Разрешения не добавлять.

- [x] 15.9 `src/ui/popup.html` и `popup.js`: в шапку таблицы последний столбец «Сделка»; в `render()` для каждой видимой записи последняя ячейка — кнопки как в 15.6 (`tradeTarget(entry)`, суммы и проценты из `s.buyAmountsSol`, `s.sellPercents`, подсказка при пустых суммах, `isTrusted`, блок на 5 с), клик → `chrome.runtime.sendMessage({ type: 'trade', side, mint, ticker, amount }).catch(() => {})`. Стили кнопок `.buy`/`.sell` — те же цвета в `<style>` popup.html. DOM строит popup.js сам (общий только `src/lib/trade.js`).

- [x] 15.10 `src/ui/options.html` и `options.js`: два текстовых поля `buyAmountsSol` («Суммы покупки, SOL (через запятую, до 5)») и `sellPercents` («Проценты продажи (через запятую, 1–5 чисел)») с `div.error`. `render`: `value = s[key].join(', ')`. Отправка: `const parsed = parseList(raw); partial[key] = parsed === null ? raw : parsed;` (строка не пройдёт `validate` и покажет ошибку). Импорт `parseList` из `../lib/trade.js`.

- [x] 15.11 Проверки (кодер): `npm test` зелёный; `node --check` на все файлы `src/**/*.js`; `grep -rn "innerHTML" src` пусто; `grep -rn "\.click()" src` — только `src/content/trade.js` (вкладка режима и кнопка сделки); `openspec validate add-original-token-finder --strict`.

- [ ] 15.12 Живая проверка (Данил, вручную, с маленькой суммой; Claude сделки не делает): перезагрузить расширение и F5 вкладки Axiom; в настройках суммы, например `0.01`; из карточки и из журнала нажать сумму — открылась вкладка оригинала, в поле вписано 0.01, нажата «Buy <тикер>», сообщение «Нажал …»; затем «100%» — продажа. Проверить отказ: в Axiom открыть другой токен в той же вкладке до загрузки — сообщение «Сделка отменена». Итог — в `RECON.md`.

## 16. Правки по ревью раздела 15 (круг 1)

Не трогать ничего, кроме названного. `click()` по-прежнему только в `src/content/trade.js`.

- [x] 16.1 `src/lib/trade.js`, `tradeTarget`: при `x?.status === 'found'` вернуть оригинал (как сейчас, если есть `mint` и непустой `symbol`), а иначе сразу `null` — к ветке Dex не переходить. Ветка Dex — только когда статус не `'found'`. Обновить комментарий функции. Тест в `test/trade.test.js`: `{ status: 'found', original: { mint: 'ORIG', name: 'x' }, dexPaid: true, token: { mint: 'NEW', ticker: 'CLONE' } }` → `null`; то же с `symbol: ''` → `null`.

- [x] 16.2 `src/background/service-worker.js`:
  - константы `const TRADE_DROP_MS = 10 * 60000;` и `const tradeKey = (id) => 'trade:' + id;`, переменная `let pollQueue = Promise.resolve();`. `chrome.storage.session.setAccessLevel` не вызывать (контент-скрипты не должны читать поручения).
  - `startTrade(msg)` теперь возвращает ответ: при отказе `validateTrade` — `{ ok: false, reason: v.reason }` (без `console.warn`); после `tabs.create`: `const rec = { order: v.order, at: Date.now() }; pendingTrades.set(tab.id, rec); await chrome.storage.session.set({ [tradeKey(tab.id)]: rec }).catch(() => {}); dropOldTrades().catch(() => {}); return { ok: true };`. Старую чистку `pendingTrades` в `startTrade` убрать.
  - новая `async function dropOldTrades()`: из `pendingTrades` удалить записи с `Date.now() - at > TRADE_DROP_MS`; `const all = await chrome.storage.session.get(null);` ключи, начинающиеся с `'trade:'`, у которых `!(v && typeof v.at === 'number') || Date.now() - v.at > TRADE_DROP_MS`, удалить одним `chrome.storage.session.remove(keys)` (если список не пуст).
  - новая `async function takeTrade(id)`: `const key = tradeKey(id); let rec = pendingTrades.get(id); pendingTrades.delete(id); if (!rec) { const got = await chrome.storage.session.get(key).catch(() => ({})); rec = got[key]; } await chrome.storage.session.remove(key).catch(() => {}); if (!rec || !rec.order) return null; if (Date.now() - rec.at >= TRADE_TTL_MS) return { expired: true }; return { order: rec.order };`
  - в слушателе ветка `trade`: `startTrade(msg).then(sendResponse, (err) => { console.error('[aof] trade failed', err); sendResponse({ ok: false, reason: 'ошибка: ' + err.message }); }); return true;`
  - ветка `trade-poll`: `const id = sender.tab?.id; if (typeof id !== 'number') { sendResponse(null); return false; } const run = pollQueue.then(() => takeTrade(id)); pollQueue = run.catch(() => {}); run.then(sendResponse, () => sendResponse(null)); return true;`
  Проверку `sender.id` в начале слушателя и ветки `trigger`/`unparsed` не менять.

- [x] 16.3 `src/content/content.js`:
  - `onTrade(o)`: `try { chrome.runtime.sendMessage({ type: 'trade', ...o }).then((r) => { if (r && r.ok === false) overlay.showNotice('Сделка отменена: ' + r.reason, false); }).catch(() => {}); } catch { /* extension context may be invalidated after reload */ }`
  - обработка ответа `trade-poll`: `(r) => { if (r && r.expired === true) { overlay.showNotice('Сделка отменена: поручение устарело', false); return; } const order = r && r.order; if (!order || typeof order !== 'object' || !order.mint) return; ...import и executeTrade(order, overlay.showNotice) как сейчас }`.

- [x] 16.4 `src/content/overlay.js`: модульная `const tradeLock = new Map(); // mint -> until`. В `tradeButtons`: по клику (после проверки `isTrusted`) `tradeLock.set(target.mint, Date.now() + 5000)`, остальное как сейчас; после построения кнопок — если `tradeLock.get(target.mint) > Date.now()`, все кнопки блока `disabled = true` и `setTimeout` снимает блок через оставшееся время. Так блок держится и после перестройки журнала, и между карточкой и строкой одного токена.

- [x] 16.5 `src/ui/popup.html` и `popup.js`:
  - стили: `.buy { border-color: #2e7d32; color: #2e7d32; }`, `.sell { border-color: #c62828; color: #c62828; }`, `.buy, .sell { margin: 0 4px 2px 0; }`, `#tradeStatus { color: #c62828; }`;
  - под `.bar` — `<div id="tradeStatus"></div>` и `<div id="buyHint" hidden>Суммы покупки не заданы — впишите их в настройках.</div>`;
  - `tradeCell` больше не пишет подсказку в строку; `render()` показывает `#buyHint`, когда `s.buyAmountsSol` пуст и есть хотя бы одна запись с целью (`tradeTarget(e) !== null`);
  - клик: `chrome.runtime.sendMessage(...).then((r) => { document.getElementById('tradeStatus').textContent = r && r.ok === false ? 'Сделка отменена: ' + r.reason : ''; }).catch(() => {});`

- [x] 16.6 `src/ui/options.html` и `options.js`: подпись поля сумм — «Суммы покупки, SOL (через запятую, до 5; дробная часть через точку)»; после успешного сохранения вызвать `render()`, чтобы поля показали сохранённые списки.

- [x] 16.7 Проверки (кодер): те же, что в 15.11. Дополнительно `node -e` с импортом `tradeTarget` на примере из 16.1 → `null`.

- [x] 16.8 (основная сессия, по замечанию A ревью круга 2) `src/content/overlay.js`, обработчик клика в `tradeButtons`: после проверки `isTrusted` — `if ((tradeLock.get(target.mint) || 0) > Date.now()) return;`, чтобы блок 5 секунд держался и на уже показанных кнопках того же токена. Спека: уточнены подсказка в меню и блок повторного клика.

## 17. Капитализация из текста метрики (Axiom убрал `value` из props)

Разведка 2026-12-13: на Pulse у props `{ metric: 'marketCap' }` больше нет `value` (вместо него `live: {...}`), число есть только в тексте хост-узла метрики, например «MC$11.4K». Из-за этого `page-hook.js` отдаёт 0 строк, а счётчик нераспознанных показывает 0. Не трогать: поиск, сделки, overlay, журнал.

- [x] 17.1 `src/lib/axiom-feed.js`: новая экспортируемая `parseMcText(text)`: если не строка → `null`; `s = text.replace(/\s+/g, '').replace(/^MC/i, '').replace(/,/g, '')`; `m = /^\$?(\d+(?:\.\d+)?)([KMB])?$/i.exec(s)`; нет совпадения → `null`; иначе `Math.round(Number(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1))`. `rowFromProps` не менять.
  Тесты в `test/axiom-feed.test.js`: `'MC$12.6K'` → 12600, `'$8.73K'` → 8730, `'MC $1.02M'` → 1020000, `'$950'` → 950, `'$1,234'` → 1234, `'$1.2B'` → 1200000000, `'MC$12.6k'` → 12600, `'MC'` → `null`, `'MC$—'` → `null`, `''` → `null`, `null` → `null`. Фикстуры не менять.

- [x] 17.2 `src/content/page-hook.js`:
  - рядом с копией `rowFromProps` добавить копию `parseMcText` (тот же код, комментарий `// копия src/lib/axiom-feed.js: parseMcText`);
  - новая `hostText(fiber)`: `let host = fiber.child; while (host && typeof host.type !== 'string') host = host.child; return host && host.stateNode ? host.stateNode.textContent : null;`
  - `isMetricProps(p)` → `p && typeof p === 'object' && typeof p.metric === 'string'`;
  - в `scan()` при `isMetricProps(props)` класть в `metrics` не сами props, а `{ metric: props.metric, value: typeof props.value === 'number' ? props.value : parseMcText(hostText(fiber)) }` (если `value` получилось `null`, всё равно класть — `rowFromProps` его отбросит);
  - нераспознанные: `if (!parsed.get(mint) || parsed.get(mint).mcUsd === null) unparsed++;`
  Больше ничего не менять (поиск колонки, метка, интервал).

- [x] 17.3 Проверки (кодер): `npm test` зелёный; `node --check src/content/page-hook.js`; сверить, что код `parseMcText` в `page-hook.js` совпадает с `axiom-feed.js` (diff тел функций); `openspec validate add-original-token-finder --strict`.

- [x] 17.4 Живая проверка (основная сессия, только чтение): на открытой Pulse перехватить `postMessage` `rows` — строк больше 0, у них `mcUsd` совпадает с «MC$…» на экране; журнал расширения начинает заполняться.
  Итог 17.4 (2026-12-13, основная сессия): код `scan()` из нового `page-hook.js` выполнен один раз на открытой Pulse без отправки сообщений: 11 строк из 11, `mcUsd` совпадает с текстом («MC$18.4K» → 18400, «MC$5.92K» → 5920), нераспознанных 0, ни у одной строки первая метрика `marketCap` не пустая. Сам контент-скрипт в Chrome Данила не перезагружен — заполнение журнала проверит Данил после перезагрузки расширения.

- [x] 17.5 (основная сессия, по замечанию 1 ревью круга 1) `src/content/page-hook.js`, `scan()`: метрика попадает в `metrics` только с числовым значением (`if (typeof value === 'number') metrics.push(...)`), чтобы нечитаемая метрика не закрыла читаемую в той же строке. Замечание 2 (иконка перед числом в `hostText`) на живой странице не подтвердилось (17.4: 11 из 11) — не меняется.

## 18. Только Solana; суммы покупки по умолчанию; мелкие кнопки в два ряда

Решение Данила 2026-12-13: «поиск только соланы и больше никаких других токенов», «должна быть и продажа и покупка, кнопки меньшие, сверху в карточке покупка, снизу продажа», суммы по умолчанию как пресеты Axiom. Не трогать: поиск, сделку (`src/content/trade.js`, service worker), перетаскивание.

- [x] 18.1 `src/lib/axiom-feed.js`: `rowFromProps` возвращает ещё `chain: tokenProps.chain` (как есть, может быть `undefined`). Новая экспортируемая `isSolanaRow(row)`: `false`, если `!row` или `typeof row.mint !== 'string'`; если `row.chain` — строка → `row.chain === 'sol'`; иначе (`chain` нет) → `/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(row.mint)`. В `src/content/page-hook.js` копию `rowFromProps` изменить так же (тела должны совпасть). Тесты в `test/axiom-feed.test.js`: `chain: 'sol'` → `true`; `chain: 'base'` с base58-адресом → `false`; без `chain` с адресом `0x` + 40 hex → `false`; без `chain` с адресом из фикстуры → `true`; `null` → `false`. Существующие тесты не ломать (`assert.equal` по отдельным полям).

- [x] 18.2 `src/content/content.js`: импортировать `src/lib/axiom-feed.js` в тот же `Promise.all` (`chrome.runtime.getURL('src/lib/axiom-feed.js')`); в обработчике `rows` перед `tracker.update` пропускать строки, для которых `!isSolanaRow(row)`; `lastRows` хранить только Solana-строки. Больше ничего не менять.

- [x] 18.3 `src/lib/settings.js`: `DEFAULTS.buyAmountsSol = [0.01, 0.3, 0.5, 10]`. Тест значения по умолчанию в `test/settings.test.js` обновить.

- [x] 18.4 `src/content/overlay.js`, `tradeButtons`: вместо одного ряда — `div.trade`, внутри два ряда `div.trade-row`: первый — кнопки покупки (или подсказка «суммы покупки — в настройках»), второй — кнопки продажи. Логика клика, `isTrusted`, `tradeLock` — без изменений (блокируются все кнопки обоих рядов). В `buildCard`-карточках (`showCard`, `showDexCard`) блок кнопок вставлять сразу после `.head` (под именем и строкой `meta`), а не после «Копировать адрес». CSS: `.trade { display: flex; flex-direction: column; gap: 2px; margin: 4px 0; }`, `.trade-row { display: flex; flex-wrap: wrap; gap: 3px; }`, `.trade button { font-size: 10px; line-height: 1.2; padding: 0 4px; }`. Остальные правила `.trade .buy/.sell` оставить.

- [x] 18.5 `src/ui/popup.js` (`tradeCell`) и `src/ui/popup.html`: кнопки в ячейке тоже двумя рядами: `div` с кнопками покупки, под ним `div` с кнопками продажи; стиль `.buy, .sell { font-size: 10px; padding: 0 4px; margin: 0 3px 2px 0; }` (заменить прежнее правило отступов). Логику не менять.

- [x] 18.6 Проверки (кодер): `npm test` зелёный; `node --check` на изменённые js; тела `rowFromProps` в `page-hook.js` и `axiom-feed.js` совпадают; `grep -rn "\.click()" src` — только `src/content/trade.js`; `openspec validate add-original-token-finder --strict`.

## 19. Ссылки в журнале; карточки из журнала на всех вкладках

Решение Данила 2026-12-13 («оба пункта»): (1) в журнале имя токена — ссылка на Axiom и кнопка копирования адреса токена и оригинала; (2) карточки видны на всех вкладках Axiom и после перезагрузки (спека «Подсветка оригинала», «Журнал срабатываний»; design D8 «Карточки из журнала»). Не трогать: поиск (`finder.js`, `match.js`, источники), сделку (`src/content/trade.js`, `src/lib/trade.js`, торговые ветки service worker), `tradeButtons` кроме вызовов, перетаскивание панели, `page-hook.js`.

- [x] 19.1 `src/background/service-worker.js`, `runTrigger`, объект `log.append`: `original` пишется как `{ mint, name, symbol, createdAt, marketCapUsd, reasons, image, dexPaid, thumb }` из `result.original` (как есть, без преобразований); добавить поле `others: (result.others || []).slice(0, 2).map((o) => ({ mint: o.mint, name: o.name, createdAt: o.createdAt }))`. Обновить комментарий формата записи в `src/lib/log.js` (только комментарий).

- [x] 19.2 `src/lib/log-format.js`:
  - `entryCells`: ячейка токена — `{ text, href: 'https://axiom.trade/token/' + encodeURIComponent(token.mint), copy: token.mint }` (href и copy только если `token.mint` — непустая строка); ячейка оригинала при наличии `original.mint` получает ещё `copy: original.mint`. Остальные ячейки без изменений.
  - Новые экспорты: `CARD_MAX_AGE_MS = 3600000`; `cardKey(entry)` → `` `${entry.at}:${entry.token && entry.token.mint}` ``; `needsCard(entry)` → `!!entry && ((entry.status === 'found' && !!(entry.original && entry.original.mint)) || (entry.status !== 'found' && entry.dexPaid === true && !!(entry.token && entry.token.mint)))`; `cardEntries(entries, now, dismissed)` → из массива (новые первыми, как в журнале) записи с `needsCard`, `now - entry.at <= CARD_MAX_AGE_MS`, `!dismissed.includes(cardKey(entry))`; первые 5. `dismissed` не массив → считать пустым.
  - Тесты в `test/log-format.test.js`: обновить два теста `entryCells` (href/copy у токена; copy у оригинала; у not_found оригинал без href и copy); новые — `cardEntries` отбирает found и dexPaid, отбрасывает not_found без Dex, старше 60 мин, закрытые, оставляет не больше 5 в исходном порядке.

- [x] 19.3 `src/content/overlay.js`:
  - `buildCard` принимает ещё `onClose` (функция или undefined): крестик удаляет карточку и вызывает `onClose()`, если она задана.
  - `showCard` → `buildFoundCard(token, result, settings, onTrade, onClose)`, `showDexCard` → `buildDexCard(token, settings, onTrade, onClose)`: строят и возвращают карточку (или null), не вставляют её и не играют звук. В мета-строке возраст только при `typeof createdAt === 'number'`. Остальная сборка без изменений.
  - `pushCard` удалить. Новый экспорт `syncCards(entries, { settings, onTrade, onDismiss, rebuild })`: `mount()`; при `rebuild === true` очистить `.stack`; для каждой записи по порядку взять уже построенную карточку с `dataset.key === cardKey(entry)` или построить новую (found → `buildFoundCard(entry.token, { status: entry.status, original: entry.original, others: entry.others || [], dexPaid: entry.dexPaid }, ...)`, иначе `buildDexCard(entry.token, ...)`), `onClose = () => onDismiss(key)`, записать `dataset.key`; `stack.append` в порядке записей; карточки, ключей которых нет в записях, удалить. Импорт `cardKey` из `../lib/log-format.js`.
  - Новый экспорт `playSound(settings)`: `if (settings && settings.sound) beep()`.
  - `renderLog`: ячейка с `c.copy` получает после ссылки или текста кнопку `button.copy` с текстом «⧉» и `title` «Копировать адрес»; клик — `navigator.clipboard.writeText(c.copy)`, текст на 1,5 с меняется на «✓», ошибки глотаются. CSS: `.copy { font-size: 10px; padding: 0 3px; margin-left: 3px; line-height: 1.2; }`.

- [x] 19.4 `src/content/content.js`:
  - Новая `refreshCards(rebuild)`: читает `log.readAll()` и `chrome.storage.local.get({ dismissedCards: [] })`, вызывает `overlay.syncCards(cardEntries(entries, Date.now(), dismissedCards), { settings, onTrade, onDismiss, rebuild })`; ошибки глотаются, как в `refreshLog`. `cardEntries` импортировать из `src/lib/log-format.js` в том же `Promise.all`.
  - `onDismiss(key)`: прочитать `dismissedCards`, добавить ключ, оставить последние 50, записать; всё в try/catch.
  - Вызовы: `refreshCards(false)` при старте рядом с `refreshLog()`; в `storage.onChanged` (area `local`) при изменении `log` или `dismissedCards`; `setInterval(() => refreshCards(false), 60000)`; при изменении настроек (area `sync`) — `refreshCards(true)`.
  - Обработчик `result`: вместо `overlay.showCard`/`overlay.showDexCard` — `overlay.playSound(settings)` в тех же двух ветках; `postMessage` метки для found оставить.

- [x] 19.5 `src/ui/popup.js` и `src/ui/popup.html`: `cell` при `copy` добавляет такую же кнопку «⧉» (`className = 'copy'`, `title` «Копировать адрес», `navigator.clipboard.writeText`, «✓» на 1,5 с); в `popup.html` правило `.copy { font-size: 10px; padding: 0 3px; margin-left: 3px; }`.

- [x] 19.6 Проверки (кодер): `npm test` зелёный; `node --check` на изменённые js; `grep -rn "\.click()" src` — только `src/content/trade.js`; `grep -rn "innerHTML" src` — пусто; `openspec validate add-original-token-finder --strict`.

Ревью раздела 19, круг 1 (changes requested) — правки:

- [x] 19.7 `src/content/overlay.js`, `syncCards`: не переставлять карточку, которая уже на своём месте (иначе клик по кнопке теряется, если журнал обновился между нажатием и отпусканием). Для записи с индексом `i`: `const at = [...stack.children].filter((c) => c.dataset.key)[i]`; если `at === card` — ничего не делать; иначе `stack.insertBefore(card, at || null)`. Удаление лишних карточек — до этой расстановки. Порядок «новые сверху» сохраняется; уведомления без `dataset.key` не трогаются.

- [x] 19.8 `src/content/overlay.js`, `showNotice`: убрать обрезку стопки по `MAX_CARDS` (строку с `lastElementChild.remove()`) и константу `MAX_CARDS`, если она больше нигде не используется. Число карточек уже ограничено `cardEntries` (5), стопка прокручивается (`max-height`, `overflow-y: auto`).

- [x] 19.9 `src/content/content.js`, `onDismiss`: хранить последние 100 ключей вместо 50 (размер журнала); вызовы `onDismiss` выполнять по одной через цепочку промисов (`dismissQueue = dismissQueue.then(fn, fn)`, как `enqueue` в `src/lib/log.js`), чтобы два закрытия подряд не потеряли ключ. В `design.md` уже сказано «последние 50» — основная сессия исправит сама.

- [x] 19.10 Проверки (кодер): `npm test`; `node --check` на изменённые js; `grep -rn "\.click()" src` — только `src/content/trade.js`; `grep -rn "MAX_CARDS" src` — пусто.

## 20. Сбонженный однофамилец — оригинал без совпадения лора; кандидаты только Solana

Решение Данила 2026-12-13 («бонженный тож надо находить», «да, делай»). Пример: для «Claude Buddies» (новый 2fZs…TzHo) выбран 23Xr…VG6pump (не сбонжен, совпал сайт), а правильный 5uDr…woeBpump (сбонжен, создан раньше, твит и сайт другие). Спека «Поиск кандидатов в оригиналы», «Подтверждение того же лора»; design D5. Не трогать: `pickOriginal` (порядок уже: Dex → сбонжен → раньше → картинка), `finder.js`, источники, всё остальное.

- [x] 20.1 `src/lib/match.js`:
  - `isCandidate`: первой проверкой после `!newTok || !cand` — `if (typeof cand.mint !== 'string' || /^0x[0-9a-fA-F]{40}$/.test(cand.mint)) return false;`. (Исправлено после остановки кодера: проверка base58 отвергала мint фикстуры `OrigFixtureMint…` и тестовые `'OLD'`; отсекаем только адреса EVM, этого достаточно для выдачи pump.fun.)
  - `loreMatch`: в конце, перед расчётом тикера или сразу после него (до `return`), `if (cand.complete === true) { reasons.push('bonded'); confirmed = true; }`. Остальные условия без изменений.
  - Обновить комментарии/шапку функции, если в них перечислены причины.

- [x] 20.2 `src/content/overlay.js`: в `REASON_LABELS` добавить `bonded: 'сбонжен'`. Больше ничего.

- [x] 20.3 Тесты:
  - `test/match.test.js`: `isCandidate` — кандидат с mint `0x` + 40 hex и тем же именем, созданный раньше → `false`; `loreMatch` — кандидат `complete: true` без общих ссылок и описаний → `confirmed: true`, `reasons` содержит `bonded`; кандидат `complete: false` с тем же набором → `confirmed: false`. Существующие тесты и фикстуры не менять.
  - `test/finder.test.js`: новый тест — источник отдаёт новый токен (сайт `https://github.com/a/b`) и двух старших однофамильцев: A — создан 60 дней назад, `complete: true`, свои твит и сайт; B — 30 дней назад, `complete: false`, сайт `https://github.com/a/b`; dex отсутствует → `status: 'found'`, `original.mint === A`, в `original.reasons` есть `bonded`, `others[0].mint === B`.
  - Если существующий тест падает из-за того, что однофамилец в фикстуре `complete: true` и теперь подтверждается, — остановиться и сообщить, фикстуры не менять.

- [x] 20.4 Проверки (кодер): `npm test`; `node --check` на изменённые js; `openspec validate add-original-token-finder --strict`.

  Итог живой проверки (2026-12-13, основная сессия): настоящий `finder` на живом pump.fun и DexScreener для «Claude Buddies» (новый 2fZs…TzHo, настройки Данила: возраст 7, описание 0.6) — `found`, оригинал 5uDr…woeBpump, причины `ticker, bonded`, сбонжен, Dex оплачен; однофамильцев без подтверждения 47; 1737 ms.

Ревью раздела 20, круг 1 (changes requested) — правки `src/background/finder.js` (разрешено только для этих задач):

- [x] 20.5 Выбор кандидатов для DexScreener: вместо «6 самых ранних подтверждённых» — `lore` = подтверждённые, у которых в `reasons` есть причина, кроме `'bonded'` и `'ticker'`, по `createdAt`, первые 6; `bondedOnly` = остальные подтверждённые по `createdAt`, первые 6; проверять `[...lore, ...bondedOnly]`. Константу `MAX_DEX_CHECKS` (6) использовать для каждой из двух частей; обновить комментарий над блоком. Тест в `test/finder.test.js`: 7 сбонженных однофамильцев без общего лора (созданы 400…394 дня назад) и один сбонженный 20 дней назад с оплаченным Dex (фейковый `dex.isProfilePaid` возвращает `true` только для него) → оригинал — он, `dexPaid: true`. Второй тест: 6 сбонженных без лора и несбонженный 20 дней назад с тем же твитом и оплаченным Dex → оригинал — он.

- [x] 20.6 Картинки: проверка DexScreener выполняется до сравнения картинок. Сравнение картинок (`settings.checkImage`) — только для первых 6 подтверждённых в порядке выбора без учёта картинки (оплаченный Dex → сбонжен → раньше создан; та же сортировка, что в `pickOriginal`, без последнего ключа); остальные остаются с `image: 'unknown'`. Новая константа `MAX_IMAGE_CHECKS = 6`. Тест: 10 сбонженных однофамильцев, `checkImage: true`, фейковый `hashImage` считает вызовы → вызовов не больше 7 (новый токен + 6).

- [x] 20.7 Проверки (кодер): `npm test`; `node --check` на изменённые js; `openspec validate add-original-token-finder --strict`.

  Примечание основной сессии к 20.5: в первом тесте у оплаченного 20-дневного токена общий твит с новым (иначе он попадает в `bondedOnly` седьмым и не проверяется). Принятое ограничение: среди подтверждённых только бондом Dex проверяется у 6 самых ранних.

## 21. Три порога возраста: лор 7, сбонжен без лора 14, только имя 30 дней

Решение Данила 2026-12-13 («три порога сразу», вариант: совпал лор → 7 дней, только бонд → 14, только имя → месяц и больше, включительно). Заменяет правило 20.1 «сбонженный без лора — любого возраста» (ревью 20, находка 2: свежий сбонженный клон становился оригиналом). Спека «Поиск кандидатов в оригиналы», «Подтверждение того же лора», «Выбор оригинала», «Настройки»; design D5 и D9. Не трогать: источники, кэш и ограничители `finder.js`, сделку, карточки, журнал.

- [x] 21.1 `src/lib/match.js`:
  - `loreMatch`: убрать строку с `bonded` (добавленную в 20.1), функция снова только про лор.
  - Новая экспортируемая `judgeCandidate(newTok, cand, { descriptionThreshold, minOriginalAgeDays = 7, minAgeBondedDays = 14, minAgeNameDays = 30 } = {})` → `{ confirmed, lore, reasons }` строго по правилу design D5 («Три порога возраста»): `const DAY = 86400000; const age = newTok.createdAt - cand.createdAt; const lm = loreMatch(newTok, cand, { descriptionThreshold });` затем три ветки; `reasons` — копия `lm.reasons` плюс `'bonded'` (если `cand.complete === true` в ветках лора и бонда) или `'name-only'`. Не подтверждён → `{ confirmed: false, lore: false, reasons: lm.reasons }`.
  - `pickOriginal`: после ключа `complete` добавить `const lore = (b.lore === true) - (a.lore === true); if (lore !== 0) return lore;`. Обновить комментарий порядка.
  - `isOldEnough` оставить как есть (используется только в тестах).

- [x] 21.2 `src/background/finder.js`, `run`:
  - вместо `.filter(isOldEnough…)` и `loreMatch` — `.map((cand) => ({ ...cand, ...judgeCandidate(newTok, cand, { descriptionThreshold: settings.descriptionThreshold, minOriginalAgeDays: settings.minOriginalAgeDays ?? 7, minAgeBondedDays: settings.minAgeBondedDays ?? 14, minAgeNameDays: settings.minAgeNameDays ?? 30 }), image: 'unknown' }))`; импорт `judgeCandidate` вместо `isOldEnough` и `loreMatch`, если они больше не нужны.
  - выбор для DexScreener (20.5): `lore` = подтверждённые с `s.lore === true`; `bondedOnly` → «остальные подтверждённые» (сюда же попадают `name-only`); имена переменных можно оставить.
  - сортировка для картинок (20.6): та же, что в `pickOriginal` без картинки — добавить ключ `lore` после `complete`.
  - `homonyms` = число неподтверждённых из `scored`, у которых `complete === true` или `newTok.createdAt - createdAt >= (settings.minOriginalAgeDays ?? 7) * 86400000`.

- [x] 21.3 Настройки: `src/lib/settings.js` — `DEFAULTS.minAgeBondedDays = 14`, `DEFAULTS.minAgeNameDays = 30`; проверка обоих как у `minOriginalAgeDays` (целое 0–365), тексты ошибок «Возраст сбонженного без лора — целое число дней от 0 до 365» и «Возраст при совпадении только имени — целое число дней от 0 до 365». `src/ui/options.html`: подпись поля `minOriginalAgeDays` → «Возраст при совпавшем лоре, дней (0–365)»; под ним два таких же поля `minAgeBondedDays` «Возраст сбонженного без лора, дней (0–365)» и `minAgeNameDays` «Возраст при совпадении только имени, дней (0–365)» с `div.error`. `src/ui/options.js`: оба ключа в `NUMBER_FIELDS`. `src/content/overlay.js`: `REASON_LABELS['name-only'] = 'только имя'`.

- [x] 21.4 Тесты:
  - `test/match.test.js`: тесты 20.3 про `loreMatch` с `bonded` переписать на `judgeCandidate` (сбонженный без лора 60 дней → подтверждён, `bonded`, `lore: false`; несбонженный без лора 20 дней → не подтверждён). Новые: сбонженный без лора 1 минута → не подтверждён; 14 дней ровно → подтверждён (включительно); только имя 30 дней ровно → подтверждён, `name-only`; 29 дней → нет; лор 10 часов, не сбонжен → нет; лор 2 дня, сбонжен → подтверждён, `lore: true`; `pickOriginal`: лор 10 дней против только имени 300 дней (оба не сбонжены, без Dex) → лор.
  - `test/finder.test.js`: существующие тесты не должны менять ожиданий. Если тест падает потому, что однофамилец фикстуры теперь проходит порог «только имя» или «бонд», — разрешено только добавить в настройки этого теста `minAgeNameDays`/`minAgeBondedDays` с большим значением (например `100000`), чтобы сохранить исходный смысл; каждое такое изменение перечислить в отчёте. Фикстуры не менять. Тест 20.3 «bonded homonym without shared lore beats a younger one with the same website» должен проходить без изменений (A 60 дней ≥ 14).
  - `test/settings.test.js`: значения по умолчанию и проверки двух новых ключей.

- [x] 21.5 Проверки (кодер): `npm test`; `node --check` на изменённые js; `openspec validate add-original-token-finder --strict`.

  Живая проверка после 21 (основная сессия): «Claude Buddies» → `found`, оригинал 5uDr…pump (`ticker, bonded`), однофамильцев 1, но `dexPaid: null` — Dex у него не спрашивался: во вторую группу проверок Dex теперь попадают старые токены «только имя» (март 2026), они раньше по `createdAt` и вытесняют сбонженных. Нужна правка выбора для Dex.

Ревью раздела 21, круг 1 (changes requested) — правки:

- [x] 21.6 `src/background/finder.js`, выбор для DexScreener: три группы, каждая по возрастанию `createdAt`: `lore` (`c.lore === true`) — первые `MAX_DEX_CHECKS` (6); `bonded` (не `lore`, `complete === true`) — первые 6; `nameOnly` (остальные подтверждённые) — первые `MAX_DEX_NAME_CHECKS = 3` (новая константа); проверять `[...lore, ...bonded, ...nameOnly]`. Обновить комментарий над блоком (как design D4: не больше 15). Тест в `test/finder.test.js`: шесть несбонженных однофамильцев без лора 400–395 дней, сбонженный `BONDEDOLD` 100 дней без Dex, сбонженный `BONDEDPAID` 60 дней, фейковый `dex.isProfilePaid` → `true` только для `BONDEDPAID`, настройки по умолчанию → оригинал `BONDEDPAID`, `dexPaid: true`.

- [x] 21.7 `src/lib/match.js`, `judgeCandidate`: в ветках «сбонжен» и «только имя» возвращать `lore: lm.confirmed`; `'name-only'` добавлять только при `!lm.confirmed` (иначе ветка «только имя» подтверждает без этой причины). Тест в `test/match.test.js`: `minOriginalAgeDays: 7, minAgeNameDays: 0`, несбонженный с тем же твитом 2 дня → подтверждён, `lore: true`, без `name-only`.

- [x] 21.8 `src/content/overlay.js`, сборка причин карточки оригинала (`['имя', ...]`): если среди `original.reasons` есть `'name-only'`, не добавлять префикс `'имя'`. Больше ничего.

- [x] 21.9 Проверки (кодер): `npm test`; `node --check` на изменённые js; `openspec validate add-original-token-finder --strict`.

  Живая проверка после 21.6 (основная сессия): «Claude Buddies» → `found`, оригинал 5uDr…pump (`ticker, bonded`), сбонжен, `dexPaid: true`; 2406 ms.

## 22. Срабатывание по fees вместо капитализации; голубая рамка на строке

Решение Данила 2026-12-14 по просьбе тестера («ищет не по капитализации, а по fees»; «подсвечивает квадратом новую пару, когда fees больше заданного»). Спека: «Наблюдение за колонкой New Pairs», «Срабатывание по порогу fees», «Рамка новой пары по fees», «Настройки»; design D2, D3, D7. Разведка живой страницы 2026-12-14: числа fees в props нет; компонент метрики «F» имеет props `{ chain, className, isLargeText, isMigrating, metricColors, size, source }`, `source = { chain, pulseTable, pairAddress }`, текст первого хост-узла — «F6.96», «F2.56», «F13.45»; от хост-узла до props токена 13 уровней.

Не трогать: поиск оригинала (`finder.js`, `match.js`, источники), service worker, сделки (`trade.js`, `src/lib/trade.js`), карточки и журнал (`overlay.js`, `log.js`, `log-format.js`), `popup.*`, `manifest.json`, фикстуры `test/fixtures/*`. `mcUsd` по-прежнему считывается и передаётся как раньше — только для показа.

- [x] 22.1 `src/lib/axiom-feed.js`:
  - `rowFromProps`: после расчёта `mcUsd` — `let feesSol = null; const fees = metrics.find((m) => m && m.metric === 'fees'); if (fees && typeof fees.value === 'number' && Number.isFinite(fees.value) && fees.value >= 0) feesSol = fees.value;` В возвращаемый объект после `mcUsd` добавить `feesSol`. Значение не округлять.
  - Новая экспортируемая `parseFeesText(text)`: не строка → `null`; `const s = text.replace(/\s+/g, '').replace(/,/g, '');` если `s` не начинается с заглавной `F` → `null`; остаток после `F` разобрать `/^(\d+(?:\.\d+)?)([KM])?$/i`; нет совпадения → `null`; иначе `Number(m[1]) * ({ K: 1e3, M: 1e6 }[(m[2] || '').toUpperCase()] || 1)`. Комментарий: `// Parses pair fees text from the row, e.g. "F6.96" -> 6.96 SOL (design D2).`
  - Обновить комментарий над `rowFromProps`, если он перечисляет поля.

- [x] 22.2 `src/content/page-hook.js`:
  - Копия `rowFromProps` — привести к тексту из 22.1 один в один. Добавить копию `parseFeesText` с комментарием `// копия src/lib/axiom-feed.js: parseFeesText`.
  - Новая функция `isFeesProps(p)`: `return p && typeof p === 'object' && p.source && typeof p.source === 'object' && typeof p.source.pairAddress === 'string';`
  - `scan`, внутри `if (!tokenProps) { ... }`: блок `if (isMetricProps(props)) { ... }` оставить как есть и продолжить его веткой `else if (isFeesProps(props)) { const fees = parseFeesText(hostText(fiber)); if (typeof fees === 'number') metrics.push({ metric: 'fees', value: fees }); }`. Строку `if (isTokenProps(props)) tokenProps = props;` не трогать.
  - `scan`: в ветке `if (typeof props.rowTokenAddress === 'string')` перед `break` запомнить хост-узел строки: `const host = firstHost(fiber); if (host && !rowHosts.has(host)) rowHosts.set(host, props.rowTokenAddress);` где `rowHosts = new Map()` создаётся в начале `scan` (DOM-узел → mint), а `firstHost(fiber)` — новая функция: `let host = fiber.child; while (host && typeof host.type !== 'string') host = host.child; return host && host.stateNode && host.stateNode.setAttribute ? host.stateNode : null;`
  - `scan`: `rows.push` — только при `row && row.feesSol !== null` (вместо `mcUsd`); счёт `unparsed` — `!parsed.get(mint) || parsed.get(mint).feesSol === null`.
  - Метки. Удалить функцию `mark(mint)`. Добавить на уровне модуля: `const MAX_OG_MARKS = 500; const ogMarks = new Set(); let feesMarks = new Set(); let lastRowHosts = new Map();` и функцию `applyMarks()`: `ensureStyle();` затем для каждой пары `[node, mint]` из `lastRowHosts`: `data-aof-og` = `'1'` если `ogMarks.has(mint)`, иначе `removeAttribute`; `data-aof-fees` — так же по `feesMarks`; затем со всех элементов `document.querySelectorAll('[data-aof-og],[data-aof-fees]')`, которых нет среди ключей `lastRowHosts`, снять оба атрибута. В конце `scan` (после `postMessage`): `lastRowHosts = rowHosts; applyMarks();`
  - Обработчик `message`: `kind === 'mark'` и `typeof data.mint === 'string'` → `ogMarks.delete(data.mint); ogMarks.add(data.mint); if (ogMarks.size > MAX_OG_MARKS) ogMarks.delete(ogMarks.values().next().value); applyMarks();`. Новый `kind === 'feesMarks'` и `Array.isArray(data.mints)` → `feesMarks = new Set(data.mints.filter((m) => typeof m === 'string')); applyMarks();`. Проверку `e.source !== window` и `data.__aof === 1` оставить.
  - `ensureStyle`: текст стиля — `'[data-aof-fees]{outline:2px solid #4fc3f7;outline-offset:-2px}[data-aof-og]{outline:2px solid #f5c542;outline-offset:-2px}'` (порядок важен: `og` перекрывает `fees`).
  - Сетевых запросов и кликов в файле по-прежнему нет.

- [x] 22.3 `src/lib/threshold.js`: поведение не менять. Переименовать параметр `mcUsd` → `value` и поле записи `mc` → `value` (во всех местах файла); комментарий-шапка: `// Threshold tracker (pair fees, SOL): fires once per mint (design D7).`

- [x] 22.4 `src/lib/settings.js`: в `DEFAULTS` заменить `mcThresholdUsd: 5000` на `feesThresholdSol: 1` (на том же месте). В `validate` ветку `mcThresholdUsd` заменить веткой `feesThresholdSol`: ошибка, если `typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 10000`; текст `'Порог fees — число больше 0 и не больше 10 000 SOL'`.

- [x] 22.5 Страница настроек: `src/ui/options.html` — поле `mcThresholdUsd` заменить на `<label>Порог fees, SOL <input type="number" name="feesThresholdSol" step="any"></label>` и `<div class="error" data-error="feesThresholdSol"></div>`. `src/ui/options.js` — в `NUMBER_FIELDS` `'mcThresholdUsd'` → `'feesThresholdSol'`.

- [x] 22.6 `src/content/content.js`:
  - Новая функция рядом с `trigger`: `function postFeesMarks() { const mints = settings.enabled ? lastRows.filter((r) => typeof r.feesSol === 'number' && r.feesSol >= settings.feesThresholdSol).map((r) => r.mint) : []; window.postMessage({ __aof: 1, kind: 'feesMarks', mints }, location.origin); }`
  - Обработчик снимка: `tracker.update(row.mint, row.feesSol, settings.feesThresholdSol)` вместо `mcUsd`/`mcThresholdUsd`; после цикла `for` вызвать `postFeesMarks();`.
  - `chrome.storage.onChanged`, ветка `sync`: `prevThreshold = settings.feesThresholdSol`; сразу после `settings = await settingsMod.load();` вызвать `postFeesMarks();`; сравнение и `tracker.recheck` — по `settings.feesThresholdSol`. Остальное в ветке без изменений.

- [x] 22.7 Тесты:
  - `test/axiom-feed.test.js`: `parseFeesText` — `'F6.96'` → 6.96; `'F 2.559'` → 2.559; `'F1.2K'` → 1200; `'F13'` → 13; `'F'` → `null`; `'TX12'` → `null`; `'MC$5K'` → `null`; `'f6.96'` → `null`; `null` → `null`. `rowFromProps` с метриками `[{ metric: 'marketCap', value: 9780 }, { metric: 'fees', value: 2.559 }]` → `feesSol === 2.559`, `mcUsd === 9780`; без метрики `fees` → `feesSol === null`; `fees` с `NaN` → `null`. Существующие тесты не менять.
  - `test/settings.test.js`: в ожидаемых значениях по умолчанию `mcThresholdUsd: 5000` → `feesThresholdSol: 1`; проверки `mcThresholdUsd` переписать на `feesThresholdSol`: `-5`, `0`, `10001`, `NaN`, `'2'` → не `ok` (для `-5` есть `errors.feesThresholdSol`); `2.5` и `10000` → `ok`; `validate({ mcThresholdUsd: 5000 }).ok === false`.
  - `test/threshold.test.js` не менять, должен проходить.
  - Если в тестах есть проверка, что копии в `page-hook.js` совпадают с `src/lib/axiom-feed.js`, она должна проходить без правки самой проверки.

- [x] 22.8 Проверки (кодер): `npm test`; `node --check` на каждый изменённый js; `grep -rn "mcThresholdUsd" src` — пусто (в `test` остаётся только проверка из 22.7, что старый ключ отклоняется); `grep -rn "fetch(\|\.click()" src/content/page-hook.js` — пусто; `openspec validate add-original-token-finder --strict` (из корня `Crypto`).
