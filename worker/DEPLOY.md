# Развёртывание API ТММ через Cloudflare Dashboard

Этот API разворачивается отдельно от опубликованного интерфейса. Текущий сайт `sparkling-hill-1285.probkazxc.workers.dev` останется без изменений.

## 1. Создать базу D1

1. В Cloudflare открой **Storage & databases → D1 SQL Database** (название пункта может немного отличаться).
2. Нажми **Create database**.
3. Имя: `tmm-db`.
4. После создания открой базу и вкладку **Console**.
5. Скопируй и выполни весь SQL из `database/schema.sql`.

## 2. Создать API Worker

1. Открой **Workers & Pages → Create application → Create Worker**.
2. Имя Worker: `tmm-api`.
3. После создания открой **Edit code**.
4. Замени стартовый код полным содержимым файла `worker/src/index.js`.
5. Нажми **Deploy**.

## 3. Привязать базу к Worker

1. Открой Worker `tmm-api`.
2. Перейди в **Settings → Bindings**.
3. Добавь binding типа **D1 database**.
4. Variable name: `DB`.
5. Database: `tmm-db`.
6. Сохрани изменения и повторно нажми **Deploy**, если Cloudflare попросит.

## 4. Проверить API

Открой:

`https://tmm-api.probkazxc.workers.dev/api/health`

Ожидаемый ответ:

`{"ok":true,"service":"tmm-api"}`

Если адрес не открывается, проверь, что для Worker `tmm-api` включён его адрес `workers.dev`.

## Важно

- Не включай Cloudflare Access для API.
- Не публикуй и не отправляй никому токены сессий.
- Пока API не подключён к интерфейсу, регистрация на сайте всё ещё будет показывать старое сообщение-заглушку.
- После успешной проверки API следующий шаг — подключить форму регистрации/входа и безопасное локальное хранение сессии.
- Пароль в базе хранится в виде PBKDF2-хеша с индивидуальной солью, не в открытом виде.
