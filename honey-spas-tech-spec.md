# Медовый Спас — техническая спецификация

Запуск 14.08.2026. Фронт готов: `honey-pot-prototype-v9.html` (мок-API с этим же контрактом).
Нужен бэкенд: 3 таблицы, 5 ручек, 2 пула кодов.

---

## Таблицы

```sql
pots
  pot_id           varchar primary key   -- slug для ссылки
  owner_user_id    bigint null
  owner_device_id  varchar
  spoons           smallint default 0
  sealed_at        timestamp null
  created_at       timestamp

spoons
  id               bigserial primary key
  pot_id           varchar
  guest_key        varchar               -- fs_device_id
  guest_user_id    bigint null
  ip_hash          varchar
  created_at       timestamp
  UNIQUE (pot_id, guest_key)

prizes
  id               bigserial primary key
  pot_id           varchar
  threshold        smallint              -- 3 | 7 | 10
  prize_type       varchar               -- fortune | task | trial | discount | cert
  unlocked_at      timestamp
  claimed_at       timestamp null
  payload_code     varchar null
  UNIQUE (pot_id, threshold)

promo_codes            (code pk, prize_type, assigned_user_id null, assigned_at null)
shop_certificates      (code pk, nominal, assigned_user_id null, assigned_at null)
```

Индексы: `spoons(pot_id)`, `pots(owner_user_id)`, `pots(owner_device_id)`, `promo_codes(assigned_at) where assigned_at is null`.

---

## Ручки

**`GET /api/honey/me`**
```json
{ "pot_id": "a7k2m", "segment": "anon|user|premium", "has_own_pot": true }
```
Создаёт горшочек при первом заходе.

**`GET /api/honey/pot/:pot_id`**
```json
{ "pot_id":"a7k2m", "spoons":4, "sealed":false,
  "is_owner":false, "viewer_has_own_pot":true,
  "can_add":true, "campaign_active":true,
  "prizes":[ { "threshold":3, "unlocked":true, "claimed":true,
               "prize_type":"fortune", "title":"…", "payload":"…" } ] }
```
`404 { "error":"not_found" }`
`title` и `payload` — только для `claimed:true`.

**`POST /api/honey/pot/:pot_id/spoon`**
```json
{ "ok":true, "spoons":5 }
{ "ok":false, "reason":"already_added|self|full|finished" }
```
Атомарный инкремент, идемпотентно по `guest_key`.

**`POST /api/honey/pot/:pot_id/prize/:threshold/claim`**
```json
{ "ok":true, "title":"Скидка на Premium", "payload":"MEDOVYI-4821" }
```
`401 { "error":"auth_required", "prize_type":"trial" }`
Код берётся из пула и привязывается к `user_id`.

**`POST /api/honey/pot/:pot_id/merge`**
После логина: `owner_user_id = current_user`. Если горшочков два — оставляем тот, где больше ложек.

---

## Правила

1. Максимум 10 ложек.
2. Один `guest_key` = одна ложка в конкретный горшочек.
3. Владелец не наполняет свой горшочек → `reason: "self"`.
4. Ложку кладёт любой, включая неавторизованных.
5. `prize_type` пишется при переходе через порог и **не меняется** при смене сегмента.
6. Призы: 3 → `fortune`, 7 → `task`, 10 → `trial` (аноним) / `discount` (юзер) / `cert` (premium).
7. Призы 3 и 7 забирает любой; 10 — только авторизованный (`401` анониму).
8. `trial` и `discount` — из `promo_codes`, `cert` — из `shop_certificates`.
9. После `campaign_active: false` ложки не принимаются, выданные коды продолжают действовать.
10. Rate limit `POST /spoon`: 20 запросов в минуту с IP. `ip_hash` пишем, но не блокируем.

---

## Уведомления

Пуш или письмо владельцу при новой ложке: «Твой горшочек пополнили, осталось N до подарка».
Не чаще раза в 3 часа, с агрегацией за период.

---

## Фронт

Подключение: заменить объект `MockAPI` в прототипе на `fetch`, остальной код не трогается.

Ассеты в `/assets`: `Background.png`, `HoneyOFF_pot_cut_img.png`, `HoneyOn_pot_cut_img.png`, `Intersect.png` + `Intersect-1…9.png`, `Bow_pot_img.png`, `Honey_honeycomb_img.png`, `Honey_pot_img.png`, `Gift2_img.png`, `Check_img.png`, `fonts/Gilroy`.

Поллинг `GET /pot/:id` — 15 секунд при активной вкладке + рефреш на `visibilitychange`.

Реализованные состояния (все в dev-панели прототипа): свой горшочек 0–10 · горшочек друга · ложка уже положена · у гостя есть свой горшочек · переход по своей ссылке · горшочек полон · не найден · акция завершена · подсказка анониму после 3-й ложки · ошибка сети.

---

## Аналитика (Jitsu, `events.fitstars.ru`)

Общие свойства: `platform`, `screen`, `segment`, `spoons`, `pot_id`, `friend_id`, UTM, `ts`.

События: `honey-open` · `honey-friend-open` · `honey-share-click` · `honey-share-success` · `honey-share-cancel` · `honey-spoon-add` · `honey-prize-unlock` · `honey-prize-claim-click` · `honey-prize-modal-open` · `honey-prize-claimed` · `honey-promo-copy` · `honey-auth-required` · `honey-auth-click` · `honey-create-own-click` · `honey-go-own-click` · `honey-premium-click` · `honey-rules-click` · `honey-error`

Виральные ссылки: `?friend=<id>&utm_source=honey&utm_medium=viral&utm_campaign=medovyi_spas`

От Лёши: прод-ключ Jitsu + включение `honey-*` в ClickHouse.

---

## Приёмка

- [ ] A создал горшочек, B по ссылке положил ложку — у A счётчик вырос за 15 сек
- [ ] B обновился и нажал снова — не засчиталось
- [ ] A по своей ссылке — кнопка заблокирована
- [ ] Призы 3 и 7 забираются
- [ ] 10 у анонима → вход; после логина горшочек на месте, тип приза прежний
- [ ] Промокод уникальный, повторный claim не выдаёт второй
- [ ] Сертификат — из другого пула
- [ ] Битый `pot_id` → «не найден»
- [ ] После отсечки → экран завершения
- [ ] 375 / 768 / 1440 — вёрстка не едет
- [ ] События в ClickHouse
- [ ] Превью ссылки в Telegram

---

## Нужно от команды

| Что | Кто |
|---|---|
| Слот на бэкенд до 12.08 | Лёша |
| Пул промокодов: количество, размер скидки, срок | Лёша + маркетинг |
| Сертификаты в шоп: выдача и погашение | Лёша |
| Merge горшочка после логина | Лёша |
| Прод-ключ Jitsu, `honey-*` в ClickHouse | Лёша |
| Баннер под хэдером в продукте | фронт продукта |
| Финальные тексты призов | маркетинг |
| Правила акции | юристы |
| Домен и дата отсечки | Женя |
| Рассылка на старте | маркетинг |
