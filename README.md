# Blitz Statistics

Pet-project по статистике WoT Blitz (Angular 18 + Firebase/Firestore + Cloud Functions).

## Быстрый старт

1. Установить зависимости:
   `npm install`
2. Запустить локально:
   `npm run start`
3. Сборка:
   `npm run build`

## Ручное обновление танков

Источник свежего списка танков:
- `https://www.blitzstars.com/bs-tankopedia.json`

Рабочие файлы:
- основной: `public/assets/tankList.json`
- вход для свежего json: `public/assets/lastTankList.json`
- бэкап: `public/assets/tankList.backup.json`
- результат merge: `public/assets/tankList.merged.json`

Скрипт:
- `scripts/merge-tank-lists.mjs`

### Порядок обновления

1. Сохранить текущий `tankList.json` в бэкап:
   `cp public/assets/tankList.json public/assets/tankList.backup.json`
2. Положить свежий json из BlitzStars в:
   `public/assets/lastTankList.json`
3. Запустить merge:
   `node scripts/merge-tank-lists.mjs`
4. Проверить `public/assets/tankList.merged.json`.
5. Если всё корректно, заменить основной файл:
   `cp public/assets/tankList.merged.json public/assets/tankList.json`
6. Добавить локальные картинки в:
   `public/images/tanks`
   и при необходимости поправить пути в `tankList.json`.
7. Проверить локально:
   `npm run start`

### Важно по кэшу

В `TanksDataService.hasTankListChanged()` уже учитываются изменения:
- `name`
- `nation`
- `tier`
- `type`
- `images.normal`
- `images.preview`

Это значит, что при смене пути картинки у существующего танка `jsonTanks` должен обновиться автоматически без ручной чистки IndexedDB/Firestore.

## Ручное обновление кланов

Обновление кланов тяжёлое и делается вручную (обычно раз в пару месяцев).

Ключевая цепочка:
1. `ClanService.getAllClansData()` -> сохраняет `allClansData` и `largeClansIds`
2. `ClanService.getTopClansIds()` -> считает топ ID
3. `ClanService.getTopClansDetails()` -> загружает и сохраняет детали топа

### Как запускать через UI

Временно раскомментировать кнопки в:
- `src/app/components/features/clans/clan-list/clan-list.component.html`

Кнопки:
- `getAllClansData`
- `getTopClansIds`

После этого:
1. Открыть страницу `/clans`.
2. Нажать `getAllClansData`, дождаться завершения.
3. Нажать `getTopClansIds`, дождаться завершения.
4. Обновить страницу/переоткрыть `/clans`, чтобы подтянулось `getTopClansDetails()`.

После обновления вернуть кнопки обратно в комментарий.

### Важно

- Не менять `delay`/`batchSize` в клановых сервисах без необходимости.
- При частичных сбоях повторить шаги в том же порядке.

## Cloud Functions (ожидаемые данные для WN8)

Функции в `functions/src/index.ts` обновляют `jsonData/latest` (expected values).

Команды:
- сборка функций: `npm --prefix functions run build`
- деплой функций: `npm --prefix functions run deploy`
