/* FLOQR help title/body locales (ru, nl, fr, de, es, it, pt, el, pl, ar) for patron / venueAdmin / serviceMember. */
(function (global) {
  "use strict";

  const VERSION = "s3.3.102";
  const packs = {
    "ru": {
      "help-smartvisuals-create": {
        title: "Создать / изменить SMARTvisuals",
        body: "Создайте или измените черновик SMARTstencil или SMARTbackground. Название обязательно. SMARTstencils только SVG. SMARTbackgrounds: SVG, JPEG, PNG или WebP. Файлы очищаются на сервере. Черновики не видны гостям до проверенной публикации. Это иллюстрация FLOQR, не фото и не официальный знак места или Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification Mingl Room",
        body: "Компактное приглашение Mingl Room может появиться в Search, когда вы задали расписание room BOT DEE или друг Mingl пригласил вас. Хост видит свою запланированную room на Search без демо-запроса Cancun. Смотреть приглашение открывает Room SMARTview. Join Now ведёт в BOT DEE, не в Mingl chat. Не сейчас скрывает карточку в этой вкладке; Inbox сохраняет Review BOT DEE invite. Демо-запрос Cancun — только Studio. Картинка — иллюстрация, не фото. Rooms Join Now без расписания не появляются в Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview и SMARTvisuals",
        body: "Room SMARTview показывает приглашение Mingl: расписание, RSVP или эфир и Join Now. Join Now в Search открывает BOT DEE (не Mingl chat) с room= и t=. SMARTstencils и SMARTbackgrounds следуют разрешённому названию — Cancun Trip даёт travel-иллюстрацию, не настоящее фото Cancun. Личный чат BOT DEE не выбирает картинку. Подписанный Ad снизу — образец из этих тегов. Пусто для личного чата или инъекции; это не живой рекламодатель."
      },
      "help-scheduling-schedule-for": {
        title: "Расписание персонала",
        body: "Планируйте смены и букинги и уведомляйте каждого через Inbox, Email, SMS или WhatsApp. В разделе «Расписание для» выберите, с чьим календарём вы работаете: «Моё расписание DJ» — ваш собственный календарь, «Клуб» — клубы, которыми вы управляете, «Промо-компания» — компании, для которых вы промоутер. У каждого календаря своя подписка за 20 $ в месяц. Смены, назначенные вам, появляются в разделе «Мои назначения», где их можно подтвердить или отклонить."
      },
      "help-staff-marketing-consent": {
        title: "Согласие персонала на маркетинг",
        body: "Присоединяясь к команде заведения или мероприятия, вы должны отметить согласие на маркетинг. Оно позволяет этому заведению или организатору, а также его администраторам и менеджерам, использовать ваше имя в FLOQR, роль и опубликованные фото и видео на своих сайтах, флаерах и в соцсетях (Instagram, Facebook, TikTok, YouTube и похожих) без повторного запроса для каждого использования. Публиковать ваш телефон или email они не могут. Отозвать согласие можно в любой момент в разделе «Мой профиль», вкладка «Сервисы и участники сервиса». Это прекращает новый маркетинг; уже напечатанные или опубликованные материалы изымать не обязательно. Club Admins видят статус согласия каждого сотрудника в «Сети сотрудников и персонала» и в «Избранном персонале»."
      },
      "help-botdee-privacy-session": {
        title: "Конфиденциальность и сессия BOT DEE",
        body: "Пауза в пять минут завершает живую сессию BOT DEE. Она не удаляет этот чат для вошедшего пользователя, воспоминания или рабочие процессы. Копии в «Мой профиль» → «Функции и заказы» → My BOT DEE тоже остаются. Гости остаются эфемерными. Чаты Mingl сюда не копируются. Enter отправляет сообщение; Shift+Enter начинает новую строку. Имя и тон задаются в «Мой профиль» → My BOT DEE, не кнопкой в чате."
      },
      "help-botdee-place-search": {
        title: "Спросить BOT DEE про площадки FLOQR",
        body: "Спросите простыми словами — суши-рестораны в Washington DC, клубы в DC или конкретный клуб. BOT DEE ищет только onboarded площадки FLOQR, не Google и не Yelp. Совпадения открывают компактный Place SMARTview (название, краткий текст, рейтинги, ссылка на публичную страницу) с SMARTbackground — не фото-лунку. Hey и Hi — приветствия, без поиска площадок. Miami или let’s talk Miami всё равно прикрепляют Miami Place SMARTview, даже если клубы уже в списке. Название города вместе с VIP reserV (reservations in Miami) всё равно прикрепляет Place SMARTview рядом с картой VIP. Фото посетителей и питчи ShoutOut не показываются, если вы об этом не просили. Если площадки ещё нет — BOT DEE так и скажет. Place SMARTview — текст сценария, опубликованный SMARTbackground и теги места/темы. Резерв стола в клубе в Milan на Milan Fashion Week запускает VIP reserV. Если намерения нет — сначала карточка, потом обычная фраза (не внутренние подписи продукта). Вставка собственной Place-фразы BOT DEE — это не ShoutOut и не VIP reserV. Если просто поговорить — Don Papi the founder said humans like talking to bots. Вкладки «Чем заняться», «Безопасность» и «Поездки» показывают только то, что FLOQR уже опубликовал для площадки или города — вечера, возраст и дресс-код, адрес — и пусты, если ничего не опубликовано. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Общайтесь с BOT DEE на странице BOT DEE простыми словами: события и клубы, ShoutOut, Mingl, RydR, BartR, FloqCAST, ваш профиль, расписания персонала или инструменты Club Admin. Нажмите Enter, чтобы отправить сообщение; Shift+Enter начинает новую строку. BOT DEE общается как человек (попробуйте How are you?) и ищет только когда вы спрашиваете, как сделать что-то в FLOQR. Если вы вошли в аккаунт, BOT DEE сохраняет этот чат при обновлении страницы или на другом телефоне, а после паузы может продолжить сохранённую историю. Пауза не удаляет чат. Ответы учитывают классификацию вашего аккаунта. После входа BOT DEE видит те же публичные добровольные данные профиля, что и вы (музыка, еда, путешествия, хобби и остальные пункты Privacy datapoint sharing) — никогда email, телефон, данные карты или GPS. Нажмите «Настройки» под полем чата для сохранённых чатов и воспоминаний. Нажмите фото в чате, чтобы открыть его в отдельном окне. Закройте крестиком или «Закрыть», чтобы снова увидеть чат. Знак + справа вверху открывает сохранённые чаты и не удаляет их."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Устранение неполадок SMARTview",
        body: "Пустая карточка: поля скрыты или вы в блоке. Ошибка сохранения: войдите — переводы на сервере. Ожидание или сбой: исходный язык с меткой. Правит только владелец. SMARTviews Master Admin — mock; Places и Yelp выключены. Тема следует Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "SMARTsummary остаётся синхронным",
        body: "Правите SMARTsummary на языке профиля. Сохранение сразу. Открытые карточки и SMARTview обновляются из той же записи. Переводы идут в фоне и не затирают более новую правку. Если скрыть профиль, заблокировать человека или удалить аккаунт, карточки исчезают. Gemini не перезаписывает ваш текст."
      },
      "help-botdee-smartcard-search": {
        title: "Спросить BOT DEE, кто это",
        body: "«Who am I?» открывает ваш SMARTview. «Who is …», «What do you know of …» или «What about …» плюс имя, фамилия, display name, хендл Mingl или FloqR либо соцсеть (Instagram, TikTok, X). Совпадение только по этим полям личности — не по био, лайкам, напиткам или жанрам. Один результат — карточка People SMARTview в чате, не markdown и не сетка фото. Несколько — компактные SMARTcard. Приватные, заблокированные и неопубликованные не показываются — BOT DEE не подтверждает, что аккаунт существует."
      },
      "help-botdee-smartcard": {
        title: "SMARTcard людей",
        body: "Если подходит несколько публичных профилей FLOQR, BOT DEE показывает компактные карточки в чате: сначала фото на всю ширину, затем имя и хендл, затем сжатый SMARTsummary без пустой рамки. Нажмите карточку, чтобы открыть полный SMARTview — та же укладка. Это тот же публичный профиль и SMARTsummary. Открытие не вызывает Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Введите Ver, Vers или Version — регистр не важен. BOT DEE показывает карточку версии. Более длинный вопрос вроде «какая у тебя версия?» тоже показывает эту карточку."
      },
      "help-botdee-version-smartview-status": {
        title: "Статус Version SMARTview — живая проверка",
        body: "Состояние службы проверяется на этом запросе Version: Functions и пакет доступны и Gemini настроен → Работает; Functions и пакет есть, Gemini не настроен → Ограничено; Functions нет в этом запросе → Недоступно. Никогда не статическая метка Не проверено. Модель ИИ показывает настроенный id Gemini этого развёртывания, даже если этот ход не генерировал. Штампы фронтенда и бэкенда могут различаться; оба подписаны. Master Admin видит доп. диагностику в технических сведениях — гости нет."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Вкладки Version SMARTview",
        body: "Обзор описывает BOT DEE и открывает технические сведения, не покидая чат. Что нового показывает только проверенные изменения BOT DEE и Gemini — не Master Admin, не инструменты бета-тестеров и не другие заметки продуктов FLOQR. Справка повторяет команду Ver / Vers / Version. Смена вкладки или раскрытие сохраняет неотправленный черновик и прокрутку. Карточка берёт ваш Site Chrome — второй темы нет."
      },
      "help-botdee-session-popout": {
        title: "Окно Room и Place",
        body: "Когда BOT DEE открывает Room SMARTview, карточка заполняет экран и сохраняет свои элементы, включая Войти сейчас, Пригласить и маршрут. Закрыть только возвращает вас в этот чат BOT DEE. Поле ввода остаётся внизу той же сессии, с теми же сообщениями. Place SMARTview, People SMARTview и Version SMARTview остаются в ленте и прокручиваются вместе с ней. Нажмите Place SMARTview, чтобы карточка со своими элементами заполнила экран, прочитайте её, затем Закрыть. Закрыть возвращает эти SMARTviews в ленту."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "В чате BOT DEE скажите Open Room SMARTview, Start a group chat или простыми словами запланируйте поездку в Cancun. Дальше: Войти сейчас или Задать расписание. Войти сейчас открывает сессию друзей Mingl сразу и не ставит карточку на Search. Задать расписание — старт room BOT DEE, не Shared Itinerary, и включает Search SMARTnotification для вас и приглашённых друзей Mingl. Приглашайте только друзей Mingl — хост плюс 7 гостей. Гости тоже могут приглашать. Вход — не платёж и не общий счёт. BOT DEE никогда не берёт номера карт. Личные сообщения остаются личными. Site Chrome следует Appearance. Живая room открыта, пока хост не нажмёт End Room, около четырёх часов после открытия, или если все отсутствуют около 15 минут. Пауза личного чата BOT DEE отдельно."
      },
      "help-botdee-room-smartview-invite": {
        title: "Пригласить друзей Mingl",
        body: "После Confirm (Join Now или Set a schedule) кнопка Invite показывает только друзей Mingl. Нажмите друга или напишите Invite lorna — Inbox получит Review BOT DEE invite. После Invite sent оставайтесь в этой комнате BOT DEE и пишите там — это групповой чат. Они открывают Inbox Review BOT DEE invite или Search Join Now (botdee.html?room=, не Mingl chat). Фишка остаётся серой с Invite sent — повторное нажатие не шлёт второе приглашение. Это команда Room SMARTview, не VIP reserV и не People SMARTview Invite. Это не публичная ссылка. Лимит: хост плюс 7. Гости могут приглашать, пока хост не отключит это. Вход не списывает деньги. Если фишка — это вы или человек уже в сессии, она помечена «Это вы» или «Уже в этой сессии» и не шлёт второе приглашение."
      },
      "help-botdee-room-smartview-join": {
        title: "Войти в сессию BOT DEE",
        body: "Откройте приглашение Inbox (Review BOT DEE invite) или Search Join Now, войдя как друг Mingl, которому оно отправлено. Join Now открывает BOT DEE (botdee.html?room=, не Mingl chat). Пишите в этой комнате BOT DEE — это групповой чат Room SMARTview. Вы и приглашённые друзья Mingl делите его; имена видят участники. Чужой аккаунт, срок и отзыв отказывают. Вход в room — не вход в общий счёт и не согласие на оплату. BOT DEE никогда не берёт номера карт."
      },
      "help-botdee-room-smartview-end": {
        title: "Завершить Room SMARTview",
        body: "Только хост может завершить room. Завершение никого не списывает и не стирает чужие личные чаты. Неоплаченный общий счёт нужно оплатить или аннулировать сначала. Живая room открыта до End Room, около четырёх часов после открытия, или если все отсутствуют около 15 минут. Пауза личного чата BOT DEE — не выход из room. Гость, который уходит, не завершает room, пока хост на месте."
      },
      "help-botdee-room-smartview-tab": {
        title: "Общий счёт Room SMARTview",
        body: "Сначала opt-in. Затем добавьте строку. Закройте одним плательщиком или раздельно. Списывают только подтвердившие uid через FloqR Stripe. Вход в room — не вход в счёт. BOT DEE никогда не берёт номера карт. Club POS позже."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Кто платит",
        body: "Спросите Who’s paying в Room SMARTview, чтобы увидеть opt-in. Никого не списывают потому, что кто-то сказал купить. Последние четыре карты остаются на квитанции плательщика."
      },
      "help-botdee-room-smartview-kick": {
        title: "Удалить из Room SMARTview",
        body: "Только хост может удалить гостя. Удалённый друг не читает дальнейшие сообщения room. Ответ модели никого не исключает."
      },
      "help-botdee-room-smartview-share": {
        title: "Поделиться в Room SMARTview",
        body: "Share this conversation никогда не копирует ваш личный тред BOT DEE. BOT DEE показывает предпросмотр выбранных фактов из этого сообщения, помеченных как предварительные. Можно править или убрать факты. Профили и SMARTsummary остаются вне room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Войти сейчас или задать расписание",
        body: "После настройки Room SMARTview выберите Войти сейчас или Задать расписание. Войти сейчас открывает сессию BOT DEE сразу и не ставит карточку на Search. Задать расписание — старт room BOT DEE, не Shared Itinerary. Будущее время включает Search SMARTnotification только для вас и приглашённых друзей Mingl. Гости RSVP, пока room не в эфире; затем Join Now открывает BOT DEE (не Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Общий headless-заказ в Room SMARTview",
        body: "В Room SMARTview выбор хоста по VIP reserV или ShoutOut виден всем в сессии. Участники голосуют Да или Нет. Hold it и оплата остаются у хоста — вход и голос не платёж. BOT DEE никогда не берёт номера карт. Stripe открывается во всплывающем окне."
      },
      "help-botdee-room-elect-host": {
        title: "Выбор хоста Room SMARTview",
        body: "Любой в сессии может быть хостом. Номинируйте себя или другого участника. Кандидат становится хостом при 60% текущих участников (округление вверх). Если хост уходит, остальные выбирают нового — room остаётся открытым. Kick и End остаются у избранного хоста."
      },
      "help-botdee-smartview-review": {
        title: "Проверить и исправить SMARTsummary",
        body: "Gemini составляет черновик только из публичных полей FLOQR — не при каждом просмотре. Неверный факт: скройте поле или правьте описание. Ваш текст не перезаписывается. Конфликт профиля просит проверку. Сообщите о неверной карточке в оверлее."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview и Site Chrome",
        body: "People SMARTview берёт Site Chrome FLOQR зрителя (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Второго темы нет. Смена chrome обновляет карточку, черновик чата сохраняется."
      },
      "help-botdee-smartview-categories": {
        title: "Категории SMARTview",
        body: "Четыре вкладки: Социальное, Знакомства, Еда, Будущие поездки. Социальное открывается на Музыке, затем Nightlife, Спорт, События. Теги только из того, чем вы поделились — без повторных заголовков и выдуманных поездок или оценок."
      },
      "help-botdee-smartview-media": {
        title: "Фото и видео SMARTview",
        body: "Компактная карточка использует то же главное фото, что и публичная страница FLOQR — первый элемент Profile Media (8 фото + 2 видео). Нажмите, чтобы открыть эти публичные фото и видео. Смахните или стрелки, затем X (или Escape) — тот же чат и черновик."
      },
      "help-botdee-smartview-privacy": {
        title: "Конфиденциальность SMARTview",
        body: "SMARTview показывает только уже публичные в FLOQR поля. Это не веб-поиск. Знакомства только с явным согласием. Скройте поле в профиле — оно уйдёт. Заблокированные не видят карточку. Сообщите о неверном описании в оверлее."
      },
      "help-botdee-smartview-translation": {
        title: "Перевод SMARTview",
        body: "SMARTsummary хранится на языке профиля — это источник, даже если это не английский. После сохранения FLOQR ставит перевод на каждый другой язык, включая английский. Англоязычный зритель видит английский SMARTsummary, когда работа завершена. Пока перевод ждёт или сбой, зрители видят исходный язык с пометкой — не устаревший перевод как актуальный."
      },
      "help-botdee-smartview-edit": {
        title: "Изменить SMARTsummary",
        body: "Только вы правите SMARTsummary на языке профиля. Сохранение сразу. Переводы идут в фоне. Gemini не перезаписывает ваш текст. Если публичный профиль изменился, FLOQR просит проверить, а не подменяет."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Аккаунт FloqR для Spatial Studio",
        body: "Spatial Studio на FloqMedia использует ваш существующий аккаунт FloqR. Отдельной регистрации FloqMedia нет. Гостевые черновики остаются в браузере FloqMedia, пока вы не подтвердите привязку к этому аккаунту FloqR. FloqR выдаёт одноразовый код авторизации (PKCE). Токены доступа не хранятся в файле spatial-проекта."
      },
      "help-sinema-virtual-set": {
        title: "Виртуальный сет Si-nema",
        body: "Si-nema загружает выданный проект FloqMedia Spatial Studio как виртуальный сет. FloqR хранит только id проекта и закреплённую ревизию — фото, позы, меши и семантическая геометрия остаются в FloqMedia. Первое сохранение сцены FloqR запускает 48 часов от этой серверной метки; следующие сохранения её не сбрасывают. После 48 часов нужна отдельная авторизация. Видеомодель не может точно сохранить эту геометрию."
      },
      "help-sinema-stencils": {
        title: "Стенсилы Si-nema",
        body: "Стенсил Si-nema — это место, которое вы измерили в Spatial Studio и сохранили с именованными камерами, например apt_bedroom.cam_bedside. Опубликуйте разрешение Si-nema для проекта, затем выберите «Сохранить как стенсил Si-nema» на вкладке FloqR. Si-nema хранит только тег стенсила, имена камер и закреплённую ревизию. План, фото и 3D остаются в Spatial Studio. Комната с оценочным размером остаётся помеченной как оценочная, пока вы не добавите замеры. Si-nema в бета-версии."
      },
      "help-sinema-cast-profile": {
        title: "Ваш профиль актёра Si-nema",
        body: "Профиль актёра — это ваш собственный образ для ваших фильмов Si-nema. Создать его можете только вы. На эталонных фото должна быть облегающая одежда. Фото без одежды или в нижнем белье отклоняются. Укажите рост и любые мерки тела, примите согласие на использование образа и подтвердите, что вам 18 лет или больше. Профиль можно снимать только после проверки возраста по документу. Вы можете отозвать согласие в любой момент, и профиль перестанет использоваться."
      },
      "help-sinema-ads-placements": {
        title: "Рекламные паузы и продакт-плейсмент в Si-nema",
        body: "Рекламные паузы ставятся только там, где заканчивается сцена. В кадре могут быть места для продакт-плейсмента, например рекламный щит, мимо которого вы проходите. Вы решаете для каждого места, может ли там появиться платный бренд. Отклонённое или непроданное место показывает вымышленный бренд. В эпизодах с платным размещением показывается пометка в начале и после каждой паузы."
      },
      "help-sinema-ad-screens": {
        title: "Экраны в вашем фильме Si-nema",
        body: "Билборды, LED-грузовики, кофейные трейлеры, WindowAds, экраны ShoutOut и LED-постеры в стенсиле Si-nema — это поверхности экранов. Когда вы разрешаете платный бренд на экране, утверждённое видео или изображение бренда накладывается на этот экран после съёмки кадра, поэтому оно выглядит точно так, как утвердил бренд. Цифровой билборд может чередовать до трёх брендов в сцене. Остальные экраны показывают один бренд на сцену. Отклонённый или непроданный экран показывает вымышленный бренд."
      },
      "help-botdee-privacy-assistant": {
        title: "Помощник конфиденциальности BOT DEE",
        body: "Меняйте видимость в «Моём профиле» — BOT DEE не добавляет второй публичный переключатель. Неверную веб-привязку можно оспорить, не меняя профиль. BOT DEE не обещает удаление на стороннем сайте."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Каждая рекомендация может показать доказательства, дату проверки, персонализацию и спонсорство. Можно попросить BOT DEE не персонализировать этот поиск."
      },
      "help-botdee-research-library": {
        title: "Библиотека исследований BOT DEE",
        body: "Сохраняйте места и карточки, о которых вы спрашивали BOT DEE. Place ID Google — не копия фото или отзывов. Можно обновить или удалить. Лицензионные кэши выключены, пока провайдер не одобрен."
      },
      "help-botdee-smartview": {
        title: "Мой SMARTview",
        body: "«Мой SMARTview» показывает вашу карточку человека из публичных полей FLOQR, с теми же Profile Media, что и публичная страница, — не макеты клубов или ресторанов. «Изменить мой SMART Summary» меняет текст на языке профиля. Макеты клубов и ресторанов живут в Master Admin → Features → BOT DEE → SMARTviews. Нет живых Places или Yelp."
      },
      "help-botdee-memory": {
        title: "Сохранённые чаты BOT DEE",
        body: "Откройте Функции и заказы → Мой BOT DEE, чтобы сохранять чаты после паузы, экспортировать или удалять историю. Пятиминутная пауза завершает живую сессию. При согласии BOT DEE сохраняет чат. Гости не сохраняются. Mingl остаётся в Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Что BOT DEE знает обо мне",
        body: "Факты с вашего согласия — в разделе Функции и заказы → Мой BOT DEE. Список пуст, если память выключена или фактов нет. Экспорт или удаление здесь. BOT DEE не сохраняет IP. Mingl не копируется."
      },
      "help-search-settings-appearance": {
        title: "Settings на Search",
        body: "На экране Home Search нажмите Settings, чтобы открыть Profile & Settings на вкладке Appearance — там Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Плитка Settings использует тот же набор chrome-иконок, что и другие метки Search."
      },
      "help-club-website-feed": {
        title: "Фид для сайта клуба",
        body: "Показывайте опубликованную страницу клуба FLOQR на своём сайте. Нажмите «Создать ключ и ссылки», затем вставьте код iframe на сайт или передайте веб-администратору ссылку JSON или RSS. Фид показывает ближайшие события, избранных диджеев, избранный персонал, галерею и контакты с учётом настроек публичной страницы. Фото персонала появляются, только если согласие на фото подтверждено. Новый ключ отключает старые ссылки, включая ссылки на расписание персонала."
      },
      "help-featured-staff": {
        title: "Избранный персонал",
        body: "Отметьте сотрудников для публичной страницы клуба. Для каждого нажмите на одно из его фото в FLOQR или выберите «Загрузить с компьютера». Роль под именем можно изменить. Нажмите «Save Public Profile», чтобы опубликовать. Перед публикацией фото получите согласие каждого человека и отметьте поле согласия на фото."
      },
      "help-shoutout-recommendations": {
        title: "Рекомендации ShoutOut",
        body: "Выберите стиль и тип события, затем нажмите «Improve My ShoutOut», чтобы получить идеи под ваш шаблон и размер экрана. Нажмите на идею, чтобы вставить её в сообщение, и при желании отредактируйте. «Use Past ShoutOut» возвращает одно из ваших прежних сообщений."
      },
      "help-ai-recommendations": {
        title: "Рекомендации ИИ",
        body: "Идеи, составленные для вас с учётом заведения, типа события, вашего черновика и профиля. Каждая идея уже укладывается в число строк и символов выбранного экрана. Нажмите на идею, чтобы использовать её."
      },
      "help-trending-shoutouts": {
        title: "Популярные ShoutOuts",
        body: "Популярные ShoutOuts, одобренные FLOQR; сначала — подходящие под музыку этого заведения. Нажмите, чтобы использовать."
      },
      "help-generic-shoutouts": {
        title: "Общие ShoutOuts",
        body: "Готовые идеи для обычных поводов — дней рождения и праздников. Нажмите, чтобы использовать, и измените под себя."
      },
      "help-beta-tester": {
        title: "Бета-тестирование",
        body: "Иногда FLOQR приглашает посетителей попробовать новые функции раньше других. Если вы открыли ссылку из письма, войдите один раз в FLOQR — вы вернётесь сюда с приглашением. Приглашение приходит во «Входящие»; откройте его, войдя в тот же аккаунт. Прочитайте Соглашение о бета-тесте FloqR (QA / UAT ещё не завершён, «как есть»), отметьте оба обязательных флажка (Соглашение и отказ от ответственности по транзакциям) и нажмите «Я соглашаюсь и присоединяюсь к бете». Вы увидите подтверждение вступления и записи согласия. В поиске с меткой «Бета» появятся только выбранные для вас функции. Во время тестирования они могут меняться или отключаться. Приглашение действует 7 дней и только для аккаунта, на который отправлено."
      },
      "help-beta-booking-disclaimer": {
        title: "Отказ от ответственности по транзакциям бронирования",
        body: "Как бета-тестер FloqR вы принимаете, что отменить платежи в бета-фазе сложно. Продажи билетов, бронирование столов, VIP-вход и другие платежи по бета-функциям окончательны и не подлежат возврату FloqMedia. Вы участвуете на свой риск. Споры о входе или оплате решаются с заведением или платёжным процессором (например, Stripe, Papi или Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox хранит System Messages и внутренние сообщения поддержки. Список загружается первым, чтобы письма появлялись быстро. Нажмите плавающую кнопку New Message, чтобы написать — введите имя или @username, чтобы найти разрешённого получателя (Club Admin, CSR или одобренный персонал). Переписка patron–patron остаётся в Mingl после взаимного Mingl. Открытие приглашения на смену не подтверждает её — просмотрите и нажмите Approve selected в Work Calendar."
      },
      "help-location-search": {
        title: "Поиск с учётом местоположения",
        body: "FLOQR сначала показывает ближайшие к вам события и клубы, затем — по названию. Если вы разрешите доступ, используется местоположение телефона или браузера (GPS); иначе город определяется примерно по вашему интернет-подключению (IP). Укажите место, например «Клубы в Монако», чтобы искать в другом городе — там результаты тоже начинаются с ближайших к вам. Доступ к местоположению можно отключить в настройках браузера или телефона."
      },
      "help-welcome": {
        title: "Добро пожаловать в FLOQR",
        body: "Войдите через Google, Microsoft, Facebook или с помощью одноразового пароля (OTP). OTP — это короткий код, который FLOQR отправляет на вашу почту, в WhatsApp (по всему миру) или по SMS (только номера США и Канады). Введите код в течение нескольких минут, чтобы войти, — пароль запоминать не нужно. Каждый код действует только один раз. Никому не сообщайте свой код."
      },
      "help-ad-campaigns": {
        title: "Рекламные кампании",
        body: "Публикуйте изображение флаера или видео до 30 секунд от имени своего бизнеса, клуба, промо-группы или услуги (DJ, фотограф, промоутер, FloqQ). Выберите Inline ($45 / 7 дней — экран загрузки поиска и экраны функций) или Mingl Gist ($25 / 7 дней — лента историй), срок показа и аудиторию (возраст, пол, города, интересы). Оплата картой или ежемесячной подпиской; одобренные аккаунты могут платить по счёту. FLOQR проверяет каждое оплаченное объявление перед показом, за отклонённые деньги возвращаются. В разделе «Мои объявления» видны статус, показы, клики и счёт."
      },
      "help-completed-shoutouts": {
        title: "Завершённые ShoutOuts",
        body: "Завершённые ShoutOuts — одобренные клубом (и законченные) ShoutOuts для ваших записей. Архив переносит ShoutOut из Завершённых в Archive со сжатым текстом и медиа (если оно было). Повторное использование открывает Search с тем же текстом. Сохранить как шаблон доступно только если фон шаблона изменяем (IsModifiable). Оплаченные квитанции остаются в FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "Архивные ShoutOuts",
        body: "Архив хранит сжатую копию текста и медиа завершённого ShoutOut (если медиа было) в недорогом Firebase Storage и убирает его из Завершённых. Откройте Archive в любое время. Повторное использование работает и из Archive."
      },
      "botdee-ask-floqr": {
        title: "Спросите FloqR через BOT DEE",
        body: "Спросите FloqR через BOT DEE — нажмите анимированный знак или дождитесь подсказки, затем опишите, что нужно, простыми словами. Продукты: Mingl, RydR, BartR, ShoutOut, FloqCAST (superstar), клубы. Цели: скажите «я хочу уметь…» (например, стать Club Admin) или «make me a superstar» — получите шаги и ссылки."
      },
      "help-soccer-jersey": {
        title: "ShoutOut в футбольной майке",
        body: "Ищите Soccer, Jersey или страну/клуб (Tanzania, Chelsea). Каждая карточка фото-кита — это спина LED, которую вы увидите в ShoutOut — Soccer · Jersey · Country или Club. Размеры 96×48, 64×48, 64×32. Имя и 2-символьная метка накладываются на кит; номера остаются по центру."
      },
      "help-floqcast": {
        title: "Сделать меня FloqCAST / superstar",
        body: "Выберите площадку → приватный превью камеры → оплата $20 (окно Stripe) → Club Admin одобряет в очереди FloqCAST → Go live на доске FloqCAST. Как ShoutOut, но с живым видео. Ссылки превью используют секретные токены — их нельзя угадать по URL клуба."
      },
      "help-floqcast-choose-venue": {
        title: "Выберите площадку FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "ShoutOut SMARTpreview",
        body: "Когда вы бросаете ShoutOut в чате BOT DEE, бот берёт список полей этого шаблона. Контекст чата заполняет площадку, текст shoutout, имена и номера. BOT DEE спрашивает только недостающие обязательные поля по одному — без волшебной фразы. Traditional нужны площадка и текст shoutout. Когда список готов, ShoutOut SMARTpreview готов; ответьте throw it (или skip extras). @handle на Traditional необязателен. Фото, джерси, Football Intro, Heist name-only и Baller's Alert имеют свои обязательные поля; фото-борды по-прежнему через compose. One-shot FloqR или третьей стороны по-прежнему передаёт площадку, текст вывески и опции в одном запросе."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV из чата BOT DEE",
        body: "Скажите VIP reserV или hold a VIP table at Aurelia в BOT DEE. Назовите клуб, вечер и стол или зону. Mezzanine — зона: BOT DEE перечислит V1–V4 и AURELIA SUITE, затем hold it, I agree к Terms и оплата, если нужен депозит. BOT DEE никогда не берёт номера карт. Вход в Room SMARTview — не платёж."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview — каталог продуктов BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema и Si-tube. Откройте Обзор, Что нового, Путь функции, Все функции, Скоро или Прошлое/Retired. Статус остаётся Production, Testing, Beta, or In development, пока нет доказательств доступности. «Что нового» пусто, пока рецензент не одобрит проверенный релиз. Это не Room SMARTview и не Version SMARTview. Планы никогда не считаются выпущенными. Страница каталога открывается без входа через Поиск. Close закрывает карточку продукта."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview показывает Production, Testing, Beta, or In development, если живые флаги, выкладка Pages или даты доступности для patron не проверялись. Merged on — время слияния pull request, не Available since. Released только при доказательстве деплоя или доступности. Строки SAMPLE и слова из разговора не доказывают живой релиз."
      },
      "help-features-smartview-botdee": {
        title: "Спросить BOT DEE о продукте",
        body: "В BOT DEE скажите What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema или When was VIP reserV implemented. BOT DEE отвечает из каталога Features со ссылками. Он признаёт Production, Testing, Beta, or In development и не считает план выпущенным. Введите Ver для Version SMARTview. Введите Open Room SMARTview для общей комнаты. Это другие карточки."
      },
      "help-vip-book-table": {
        title: "Забронировать VIP-стол (VIP reserV)",
        body: "VIP reserV позволяет изучить план зала и забронировать стол. Откройте VIP reserV из Поиска, выберите Decades или Lima Twist Club и вечер, нажмите зелёный стол, удержите 30 минут, примите условия и оплатите депозит через FloqR Stripe. Бары и DJ не бронируются. Бренд VIP reserV не переводится. В Aurelia откройте Explore 3D walk-through для интерактивного зала (бронирование остаётся на 2D-карте)."
      },
      "help-vip-choose-venue": {
        title: "Выберите клуб VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. У Decades, Lima Twist Club и Aurelia есть опубликованный 2D-план; у Aurelia также есть Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Стать Club Admin",
        body: "Запросите доступ Club Admin, затем получите одобрение площадки."
      },
      "help-become-dj": {
        title: "Стать DJ",
        body: "Выберите роль DJ и привяжитесь к клубам."
      },
      "help-become-promoter": {
        title: "Стать Promoter",
        body: "Запросите доступ Promoter для гостевых списков и кампаний."
      },
      "help-role-profiles": {
        title: "Обзор ролей",
        body: "Как работают роли Club Admin, DJ, Promoter и hospitality."
      },
      "help-staff-scheduling": {
        title: "Календарь и планировщик",
        body: "Календарь Club Admin показывает Draft (фиолетовый), Pending (янтарный), Confirmed (зелёный) и Open/незаполненные карточки — у каждой есть текстовый статус, не только цвет. Scheduler — сетка люди × дни для черновиков и публикации. Website ingest / publicVenueCalendar отдаёт только Confirmed назначения. Зелёная метка Paid this month видна Club Admins, когда staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Подписки клуба на SMS и WhatsApp уведомления",
        body: "Club Admin → Notifications: Send test alert использует сейчас отмеченные каналы. In-app (и Push) пишет System Message в FloqR Inbox. Email идёт на адреса админов клуба. SMS и WhatsApp требуют оплаченную подписку и телефон оповещения в E.164. Зелёная метка = подписка Firebase 1 (предоплаченный пакет $10); красная = 0. Если Send test alert возвращает Authentication Error - invalid username, секрет Firebase TWILIO_ACCOUNT_SID должен быть Account SID, начинающийся с AC (34 символа) из console.twilio.com — не Auth Token и не API Key (SK)."
      },
      "help-club-sms-notification": {
        title: "Подписка на SMS уведомления",
        body: "Метка SMS зелёная, когда Firebase smsSubscribed = 1 (предоплаченный пакет $10, 466 кредитов, не месяц и не год). Красная/мигающая = 0 — откройте ? и нажмите Subscribe $10. Остаток кредитов и дата последней оплаты — в этой справке. Снимите SMS и Save, чтобы приостановить оповещения, не теряя оплаченный пакет."
      },
      "help-club-whatsapp-notification": {
        title: "Подписка на WhatsApp уведомления",
        body: "Метка WhatsApp зелёная, когда Firebase whatsappSubscribed = 1 (предоплаченный пакет $10, 233 кредита, не месяц и не год). Красная/мигающая = 0 — откройте ? и нажмите Subscribe $10. Остаток кредитов и дата последней оплаты — в этой справке. Снимите WhatsApp и Save, чтобы приостановить оповещения, не теряя оплаченный пакет."
      },
      "help-schedule-message-templates": {
        title: "Шаблоны сообщений расписания",
        body: "Club Admin → Notifications → Message templates. Это System Messages (Inbox / Email / SMS / WhatsApp), не ShoutOuts. Редактируйте заголовок и текст для New shift needs confirmation, Schedule update, Shift confirmed и Shift declined. Плейсхолдеры: {club} {role} {when} {link} {worker}. В inbox работника — Review & confirm shift, никогда не Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Подтверждение назначенных смен",
        body: "Ссылки Inbox / Email / SMS открывают Work Calendar. Просмотрите каждое ожидание, отметьте его (или Select all), затем Approve selected. Открытие ссылки само по себе не подтверждает. Подтвердить может только назначенный service member — Club Admin не может сделать это за него."
      },
      "help-template-catalog-report": {
        title: "Отчёт каталога шаблонов",
        body: "Список всех типов шаблонов ShoutOut и поддерживаемых размеров LED (Is96x48, Is64x48, Is64x32). Площадка предлагает шаблон только если хотя бы один флаг = 1 и соответствующий VenueSupports* = 1. Birthday / split-media шаблоны = 1 на 96×48, 64×48 и 64×32. 96×48 — 3 строки рядом; 64×48 и 64×32 чередуют фото и 3-строчный shoutout с карточкой FLOQR + handle."
      },
      "help-club-display-screens": {
        title: "Экраны FLOQR",
        body: "В Firebase clubLocations хранятся VenueSupports96x48, VenueSupports64x48 и VenueSupports64x32 как 0 или 1. В templates — Is96x48, Is64x48 и Is64x32 так же. Площадка показывает шаблон, только если хотя бы одна пара = 1. URL Xibo остаются display.html?location=id и display2.html?location=id — размер экрана не в URL. Birthday доступен на всех трёх размерах (3 строки рядом на 96×48; цикл фото/shoutout на 64×48 и 64×32). Primary — display.html. Secondary — display2.html."
      },
      "help-donpapi-led-wall": {
        title: "LED-стена DonPapi ShoutOut",
        body: "VIP ShoutOuts несут busboys на ручной LED-стене DonPapi — держат в воздухе перед гостями с сообщением на центральном экране (название клуба сверху, светящаяся белая фестонная рамка). Настольные LED (64×32) и портретные стены (960×1900) остаются для других форматов."
      },
      "help-staff-week-calendar": {
        title: "Планировщик",
        body: "Планировщик Club Admin — недельная сетка люди × дни. Save shift закрывает редактор с сообщением Schedule card successfully saved. Создавайте черновики, Publish schedule чтобы работники подтвердили pending→confirmed, Select shifts для множественного удаления и Website ingest для публикации смен на сайте клуба. Окно смены по умолчанию = открытие клуба − 2 часа до закрытия + 1 час."
      },
      "help-staff-schedule-user-guide": {
        title: "Руководство по расписанию персонала",
        body: "Откройте ? рядом с Scheduler в Club Admin Scheduling. Создайте черновики смен, Publish schedule чтобы работники подтвердили pending→confirmed, затем Select shifts чтобы удалить несколько сразу. Пример: все черновики среды плюс подтверждённый чип четверга."
      },
      "help-create-publish-schedule": {
        title: "Создать и опубликовать расписание персонала",
        body: "Добавьте черновики на сетке люди × дни, проверьте чипы, затем Publish schedule. Работники должны подтвердить смену, прежде чем она станет confirmed. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Удалить несколько запланированных или черновых смен",
        body: "Select shifts, комбинируйте заголовки дней и чипы, затем Delete selected. Пример: все черновики среды плюс одна подтверждённая смена четверга."
      },
      "help-staff-worksheet": {
        title: "Work Sheet — недельный календарь персонала",
        body: "Выбранные service members открывают Work Calendar в Settings. Ссылки подтверждения Inbox / Email / SMS ведут сюда. Просмотрите ожидающие назначения, отметьте каждую смену (или Select all), затем Approve selected — открытие сообщения не подтверждает. Недельная сетка показывает опубликованные смены коллег. Черновики остаются в Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Все начинают как patron FLOQR. В My Profile & Settings нажмите Elect to become a service member, выберите роль и клубы, отправьте внизу страницы.\n\nГид по шаблонам профиля — социальные профили patron остаются в Публичных медиа.\n\nУтверждение Club Admin — Club Admin → Employee/Workers → Pending Worker Requests или Проверить и выбрать на этой вкладке."
      },
      "help-venue-website-ingest": {
        title: "Ингест сайта клуба (API, RSS, iframe)",
        body: "Club Admin → Scheduling → Website ingest. Сгенерируйте секрет (показывается один раз; хранится только хеш). Тяните опубликованные смены на официальный сайт клуба через JSON (?format=json&dataset=schedule|hours|profile|all), RSS или iframe. Черновики, email и телефон работника никогда не включаются. Смените секрет при утечке."
      },
      "help-venue-hours-calendar": {
        title: "Часы работы площадки",
        body: "В Club Public Profile задайте стандартные часы открытия/закрытия на неделю, затем добавьте period overrides для особых недель, не теряя стандарт. Публичная страница клуба показывает сетку вс–сб с диапазоном дат (например Sun 9 – Sat 15, Aug 2026) и календарной раскраской. Ближайшие праздники показывают часы и отмечают отличие от обычного дня недели. Staff Scheduling использует открытие − 2ч до закрытия + 1ч. Guest List может предлагать открытые вечера."
      },
      "help-club-admin-affiliation": {
        title: "Назначение Club Admin на площадку",
        body: "Club Admins открывают Venue Command Center только для назначенного клуба. Открытие admin.html без площадки больше не ведёт по умолчанию на Zebbies. Демо-аккаунты temp_clubadmin_N@floqr-demo.com соответствуют temp-democlub-N. Неназначенные админы запрашивают назначение у Master Admin."
      },
      "help-venue-command-center": {
        title: "Центр управления площадкой",
        body: "Одобряйте ShoutOuts, смотрите показатели площадки и сверяйте активность аккаунта для этой локации."
      },
      "help-general-notifications": {
        title: "Общие уведомления",
        body: "SOS2FA и другие системные сообщения FloqR следуют этим флагам в записи пользователя патрона. Площадкам или независимым service members нужна подписка на платные SMS/WhatsApp сервисы Twilio."
      },
      "help-do-not-sell": {
        title: "Не продавать и не передавать",
        body: "Включите, чтобы отказаться от персонализации по тегам профиля. Реклама для всех / house может остаться. Global Privacy Control (GPC) включает этот флаг автоматически. Политика конфиденциальности — детали CCPA / CPRA."
      },
      "help-app-language": {
        title: "Язык приложения",
        body: "Новый посетитель с испанским интернет-адресом начинает FloqR на испанском, и Preferred Language становится Spanish. Другие страны с привязкой работают так же (французский IP — французский). После первого визита побеждают этот параметр и сохранённый язык профиля. Меняйте в любой момент в My Profile → Language Settings. Неподдерживаемые языки остаются английскими. Чтобы исправить формулировки для всех, Master Admin использует Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Тема сайта",
        body: "Бета: переключайте весь сайт FLOQR между Nightlife (неон), Traditional (уголь/белый), Black Tiffany (чёрный + Tiffany), White/Black, Purple & White (фиолетовый/коралл) и Black & Dark Green (чёрный + лесной зелёный). Меняются цвета, карточки, логотип FloqR и оформление. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Переключатель — в My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Профиль и настройки",
        body: "Управляйте профилем, My Privacy, уведомлениями AI, шаблонами ShoutOut, публичными медиа, ShoutOuts, списками гостей, FloqR Inbox и Mingl. Откройте Профиль и настройки для ролей, инструментов продавца и параметров аккаунта."
      },
      "help-profile-account-type": {
        title: "Тип аккаунта",
        body: "Личный — стандартный FloqR-аккаунт посетителя. Выберите Бизнес только если нужны рекламные кампании (объявления Inline или Mingl Gist, которые утверждает Master Admin). Вы остаётесь patron в любом случае. Бизнес показывает поле названия компании и вкладку Рекламные кампании."
      },
      "help-profile-height": {
        title: "Рост",
        body: "Сначала выберите ft или m, затем введите рост в этой единице. Футы: 6'0\". Метры: 1.78. Смешивать нельзя — 1.78 нельзя сохранить как ft, а 6'0\" нельзя сохранить как m. США по умолчанию ft. Все остальные страны и интернет-место вне США — m. Единицу всё равно можно переключить."
      },
      "help-profile-country": {
        title: "Страна",
        body: "Выберите страну из списка. Сначала США, затем Канада, затем основные рынки и остальные страны. Список встроен в страницу, чтобы профиль открывался быстро. Страна задаёт код мобильного (для США +1), единицы роста и ZIP или почтовый индекс для адреса подачи такси."
      },
      "help-profile-mobile": {
        title: "Мобильный",
        body: "Мобильный обязателен. FLOQR узнаёт вас по этому номеру — один мобильный означает один аккаунт. Страна подставляет код, например (+1) для США. Введите остальную часть номера. Мы сохраняем его в международном формате (E.164), чтобы доходили SMS и WhatsApp. Если номер уже на другом входе FLOQR, вас попросят использовать тот аккаунт, а не создавать второй."
      },
      "help-taxi-pickup-address": {
        title: "Адрес подачи такси",
        body: "Для RydR нужны номер дома, улица, город, штат или провинция (для стран из списка) и ZIP или почтовый индекс. Жители США вводят ZIP (12345 или 12345-6789). Канада и другие страны, либо интернет-место вне США, используют почтовый индекс. FLOQR подставляет подпись из страны профиля и IP. Адрес остаётся частным — это не публичный пункт Mingl."
      },
      "help-floqr-handle": {
        title: "Ник FloqR / Mingl",
        body: "Ник FloqR / Mingl: только буквы, цифры, подчёркивания (_) и дефисы (-). Без пробелов, эмодзи и других символов. На публичных профилях показывается как @your_handle."
      },
      "help-prior-travels": {
        title: "Прошлые поездки (город или страна)",
        body: "Перечислите уже посещённые города или страны через запятую (Барселона, Майами, Испания). Настоящие топонимы — FLOQR предлагает написание из каталога, затем Google AI Studio (Gemini), если вы вошли. Это публичная точка Mingl о путешествиях, если вы включили её в разделе Конфиденциальность."
      },
      "help-future-travel": {
        title: "Будущее направление (город или страна)",
        body: "Перечислите города или страны, куда хотите поехать, через запятую (Лиссабон, Япония). Город или страна, не клуб и не район. FLOQR предлагает стандартное написание. Если путешествия открыты в Конфиденциальности, BOT DEE может использовать эти направления так же, как прошлые поездки."
      },
      "help-onboarding": {
        title: "Онбординг",
        body: "Онбординг патрона / service member — запросите доступ Club Admin, DJ, Promoter или hospitality. Master Admins также могут онбордить площадки."
      },
      "help-mingl-search": {
        title: "О поиске Mingl",
        body: "Ищите публичные профили по общим интересам, стилю жизни, музыке, путешествиям, еде, событиям, авто, городу, username или по тому, кого хотите встретить."
      },
      "help-default-template": {
        title: "Шаблон по умолчанию",
        body: "Бесплатный классический чёрно-белый Traditional. Карточка показывает настоящее LED-превью в основном размере экрана площадки (имя и размер сверху; описание и теги снизу). Нажмите «Использовать», чтобы открыть редактор. Ищите выше публичные, клубные и личные шаблоны по имени, описанию, тегам или популярности."
      },
      "help-botdee-template-search": {
        title: "Поиск шаблонов",
        body: "Используйте поле с лупой (тот же дизайн, что у Search), чтобы найти шаблоны по имени, описанию, тегам, спорту, VIP, медиа или популярности. В результатах — официальные шаблоны FLOQR, клубные фоны и ваши личные. Каждая карточка — настоящее LED-превью основного размера; «Использовать» — единственное действие."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Стадионное интро на 20 секунд для четырёх игроков за $30 — в Zebbies Garden DC, Heist Washington DC и Aurelia. Введите в поиске «Football Intro», выберите одну из этих площадок и загрузите четыре фото, на которые у вас есть разрешение. Только для экранов 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Эксклюзив Heist Washington DC за $30. Ваше сообщение 5 секунд идёт на фоне хранилища; затем дверь сейфа взрывается, и 10 секунд купюры по $100 разлетаются за вашим текстом. В конце экран показывает логотип HEIST над надписью Washington DC, и всё повторяется. Введите в поиске «Tengo muchos dólares», затем укажите только имя или выберите @ник Instagram / Mingl (до 14 символов). Экран покажет имя и по буквам напечатает «Tengo muchos dólares... I just did a heist!». Только для экранов 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Эксклюзив Aurelia за $30. Кошка Shiloh сидит в левой части экрана, а ваш ShoutOut светится белым на тёмной стороне рядом с ней. Эмодзи приветствуются. Введите в поиске «Shiloh», напишите до трёх коротких строк и при желании добавьте свой @ник. Показывается на экранах тех размеров, которые есть в Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — металлическая карта Baller's Express BUSINESS с лицом под шлемом. Загрузите или сделайте фото. Gemini выделяет человека (грубые края); затем зум/позиция. Шлем, кайма и чип остаются. Компания необязательна (макс. 18, ВЕРХНИЙ РЕГИСТР; preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween за $15 — в любом клубе. Классическое трёхстрочное табло ShoutOut на фоне кладбища под луной с тыквами-фонарями; эмодзи приветствуются. В конце каждого цикла белые призраки вылетают из могилы и мчатся на зрителей, а Смерть с косой поднимается и кружат летучие мыши. Введите в поиске «Halloween», напишите до трёх коротких строк и при желании добавьте свой @ник. Показывается на экранах 96×48, 64×48 и 64×32."
      },
      "help-club-template-repository": {
        title: "Шаблоны вашего клуба",
        body: "Шаблоны, созданные только для вашего клуба, идут первыми с пометкой «Эксклюзивно в» и названием площадки. Назначенные шаблоны — те, что посетители могут выбрать в вашем клубе; меняйте это кнопками назначения и удаления шаблона. Поиск находит шаблон даже без диакритики или с небольшой опечаткой."
      },
      "help-employee-network": {
        title: "Сеть сотрудников и персонала",
        body: "Показаны только люди, связанные с этим клубом: персонал, назначенный или одобренный здесь, администраторы клуба и персонал, привязанный к этому клубу. Чтобы дать человеку роль, введите имя, имя пользователя или email в поле «Назначить посетителя на роль», нажмите «Выбрать» рядом с нужным человеком, выберите роль, затем нажмите «Назначить выбранного посетителя на роль» и подтвердите. Сначала человеку нужен аккаунт посетителя FLOQR. Официантов, официанток и bottle girls из списка можно сделать представителями службы поддержки (CSR)."
      },
      "help-template-tags": {
        title: "Теги шаблонов",
        body: "Добавьте слова, которые гости могут ввести при поиске шаблона на вашей площадке, например вечер матча или день рождения. Менеджеры шаблонов могут добавлять теги. Администраторы шаблонов и Club Admin могут также удалять теги. Club Admin назначает эти роли в разделе Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Предпросмотр шаблона",
        body: "Нажмите «Предпросмотр» на карточке шаблона, чтобы увидеть его на примерном экране с выдуманным текстом и картинками. Переключайтесь между размерами экранов этой площадки. Ваш ShoutOut покажет ваши слова и фото."
      },
      "help-display-idle-default": {
        title: "Экран ожидания: Use ShoutOut @ площадка",
        body: "Когда ShoutOut не показывается, Display 1 показывает «Use ShoutOut @» и название вашей площадки. Каждый одобренный ShoutOut идёт 10 минут, затем экран сам возвращается к этому сообщению. Сброс экрана по умолчанию в Club Admin делает это сразу."
      },
      "help-mingl-requests": {
        title: "О запросах Mingl",
        body: "Отправленные и полученные Friend или Mingl Requests появляются здесь. Запросы остаются на главной странице Mingl; принятые разговоры открываются в Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "Журналы доставки SMS и WhatsApp",
        body: "Club Admin → Marketing → Журналы SMS и WhatsApp показывает Twilio SMS и WhatsApp для площадки (тест marketing, алерты клуба). Те же строки в Master Admin → Twilio. Dry-run: не хватало secrets или From — доставки и списания не было. Телефоны скрыты."
      },
      "help-club-messaging-credit": {
        title: "Кредит SMS и WhatsApp",
        body: "Каждый пакет $10 покрывает $7,00 ёмкости Twilio; FloqR оставляет $3,00 платформенной маржи. SMS-пакет → 466 сообщений (≈ $0,015 SMS США). WhatsApp-пакет → 233 сообщения (≈ $0,030 Twilio + Meta marketing). При нуле купите новый пакет перед отправкой. Ops SMS unlock ($10) даёт SMS-пакет. WhatsApp service ($10) даёт WhatsApp-пакет. Расчёт: $10 → 466 SMS или 233 WhatsApp ($7,00 Twilio / $3,00 FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Маркетинговые кампании",
        body: "Выберите отраслевой шаблон, загрузите фон и доп. изображения, отредактируйте текст, сохраните или отправьте. Отправка списывает кредиты SMS или WhatsApp из раздела кредита сообщений."
      },
      "help-club-in-app-marketing": {
        title: "In-app маркетинг",
        body: "Публикуйте флаер или видео до 30 секунд от имени клуба. После оплаты и одобрения FLOQR реклама показывается на экране загрузки поиска, в Mingl, RydR и на других экранах FLOQR. В разделе «Публикаторы рекламы клуба» можно разрешить сотруднику публиковать рекламу (роль Club Ad Poster). SMS-кредиты не нужны."
      },
      "help-public-media-sharing": {
        title: "Публичные медиа и обмен данными",
        body: "Выберите несколько изображений или коротких видео сразу, затем задайте их порядок в публичном профиле. Профили поддерживают до 8 изображений и 2 коротких видео."
      },
      "help-vip-terms-consent": {
        title: "Условия VIP reserV",
        body: "После удержания стола откройте страницу условий, прочитайте текст и примите один раз (маркетинг отдельно). Согласие сохраняется до FloqR Stripe Checkout — как у платного ShoutOut, затем квитанция и пропуск."
      },
      "help-vip-door-pass": {
        title: "Пропуск VIP reserV",
        body: "После подтверждения депозита откройте Мой профиль → Бронирования и нажмите Show pass для одноразового QR. Возьмите ID 21+. Персонал двери использует VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Check-in у двери VIP reserV",
        body: "VIP Manager открывает VIP reserV Door на сегодня. Сканируйте или вставьте токен, подтвердите ID 21+, затем check-in. No-show только после grace. Ссылка notify не меняет статус."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS чеков VIP и редакция счетов",
        body: "SMS чеков идут только через залогированный Twilio Messages API. Номера FLOQR-YYYYMMDD-… и VR-… остаются читаемыми в логах (не маскируются как OTP)."
      },
      "help-vip-payment-collector": {
        title: "Сборщик оплаты VIP reserV и Club POS",
        body: "Предпочтительно для живых клубов с Toast/SpotOn: Club POS — FLOQR бронирует/держит/карту; POS владеет депозитом, счётом и тратами. Альтернативы: Club Stripe, FloqMedia Stripe (FloqR) или движок VIP + CSV. Aurelia (Demo Club) по умолчанию FloqMedia Stripe — спросите BOT DEE шаги Master и Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Статус isBooked VIP-столов в Firestore",
        body: "У каждого VIP-клуба есть документ Firestore на номер стола и вечер: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Id = печатный номер (напр. T1, B3). После завершения бронирования: isBooked \"1\", isBookedYes \"yes\". Свободные: \"0\" / \"no\". Hold не меняет isBooked. Отмена → \"0\". getVipAvailability берёт isBooked как статус брони. Отмена всегда → isBooked \"0\"; FloqMedia/Club Stripe может вернуть депозит по политике клуба."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Настроить FloqMedia Stripe для Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) по умолчанию использует FloqMedia Stripe (FloqR Checkout) для VIP-депозита — гости платят на платформенном Stripe FloqR, затем стол считается забронированным.\n\nШаги Master Admin:\n1) Откройте Master Admin → Features Mgmt → VIP reserV Payments.\n2) Убедитесь, что VIP Reservations включён в сети.\n3) Seed / refresh POS-провайдеров только если позже нужен Club POS — для FloqMedia Stripe не требуется.\n4) Оставьте Aurelia на FloqMedia Stripe, если не нужны Club POS или Club Stripe.\n5) После депозитов откройте Network VIP billing.\n\nШаги Club Admin (Aurelia):\n1) Войдите как temp_clubadmin_1@floqr-demo.com (Email OTP на главной) или Club Admin Aurelia.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) В Payment collector выберите FloqMedia Stripe (FloqR).\n4) Оставьте Require deposit before table is marked booked.\n5) Сохраните Save payment collector.\n6) Тест: vip.html?location=temp-democlub-1 → удержать стол → Условия → Оплатить депозит (тест-карта 4242…).\n7) Door / биллинг: Open Door; Refresh billing.\n\nНе выбирайте Club POS для демо Aurelia без sandbox Toast/SpotOn. FloqMedia, Stripe, ShoutOut и VIP reserV — непереводимые бренды."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio — библиотека Master Admin для SMARTstencils и SMARTbackgrounds. Сохранённые карточки Place SMARTview справа — нажмите для назначения или контента Place (алиасы, дела, безопасность). Черновики: имя, санитайзер, SOS2FA и причина перед ревью. Публикация: выберите черновик в очереди и Publish (SOS2FA + причина). SMARTbackgrounds: SVG, JPEG, PNG или WebP; SMARTstencils только SVG."
      },
      "help-smartview-place-content": {
        title: "Контент Place SMARTview",
        body: "Редактируйте smartViewPlaces для канонического города. Алиасы — по одному в строке: Monaco и Monte Carlo — один id; Washington DC — DC, D.C., District of Columbia. Дела (3–5 строк) для вкладки Things BOT DEE; текст Security для вкладки Security. Сохранение и публикация с SOS2FA + причиной. После публикации BOT DEE показывает Things и Security при запросе только города."
      }
    },
    "nl": {
      "help-smartvisuals-create": {
        title: "SMARTvisuals maken / bewerken",
        body: "Maak of bewerk een SMARTstencil- of SMARTbackground-concept. Naam is verplicht. SMARTstencils moeten SVG zijn. SMARTbackgrounds accepteren SVG, JPEG, PNG of WebP. Bestanden worden op de server schoongemaakt. Concepten bereiken gasten pas na een gecontroleerde publicatie. De scene is FLOQR-illustratie, geen foto en geen officieel bestemming- of Fashion Week-merkteken."
      },
      "help-smartvisuals-notification": {
        title: "Mingl Room SMARTnotification",
        body: "Een compacte Mingl Room-uitnodiging kan op Search verschijnen als jij een schema zet voor een BOT DEE-room, of als een Mingl-vriend je uitnodigde. De host ziet de eigen geplande room op Search zonder de Cancun-demovraag. Uitnodiging bekijken opent Room SMARTview. Join Now gaat naar BOT DEE, niet Mingl-chat. Niet nu verbergt de kaart in dit tabblad; Inbox houdt Review BOT DEE invite. De Cancun-demovraag is alleen Studio. Kunst is illustratie, geen foto. Join Now-rooms zonder plan verschijnen niet op Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview met SMARTvisuals",
        body: "Room SMARTview toont de Mingl-uitnodiging: plan, RSVP of live-status, en Join Now. Join Now op Search opent BOT DEE (niet Mingl-chat) met room= en t=. SMARTstencils en SMARTbackgrounds volgen de geautoriseerde roomtitel — Cancun Trip gebruikt reisillustratie, geen echte Cancun-foto. Privé-BOT DEE-chat kiest nooit de kunst. Een gelabelde Ad eronder is een sample van die tags. Leeg bij privéchat of injectie; geen live adverteerder."
      },
      "help-scheduling-schedule-for": {
        title: "Personeelsplanning",
        body: "Plan diensten en boekingen en laat iedereen het weten via Inbox, Email, SMS of WhatsApp. Kies onder 'Planning voor' aan welke agenda je werkt: 'Mijn DJ-planning' is je eigen agenda, 'Club' toont de clubs die je beheert en 'Promotiebedrijf' de bedrijven waarvoor je promoot. Elke agenda heeft een eigen abonnement van $ 20 per maand. Diensten die aan jou zijn toegewezen verschijnen onder 'Mijn toewijzingen', waar je ze bevestigt of weigert."
      },
      "help-staff-marketing-consent": {
        title: "Marketingtoestemming voor personeel",
        body: "Wanneer je bij het team van een locatie of evenement aansluit, moet je het vakje voor marketingtoestemming aanvinken. Daarmee mogen die locatie of organisator en hun beheerders en managers je FLOQR-naam, je rol en je gepubliceerde foto’s en video’s gebruiken op hun websites, flyers en sociale media (Instagram, Facebook, TikTok, YouTube en vergelijkbare) zonder je voor elk gebruik opnieuw te vragen. Ze mogen je telefoonnummer of e-mailadres niet publiceren. Je kunt op elk moment intrekken in Mijn profiel, tabblad Services en servicemedewerkers. Dat stopt nieuwe marketing; materiaal dat al gedrukt of geplaatst is, hoeft niet te worden teruggehaald. Club Admins zien de toestemmingsstatus van elke medewerker in het Netwerk van medewerkers en personeel en bij Uitgelicht personeel."
      },
      "help-botdee-privacy-session": {
        title: "BOT DEE privacy en sessie",
        body: "De pauze van vijf minuten beëindigt de live BOT DEE-sessie. Ze verwijdert deze ingelogde chat, herinneringen of workflows niet. Optionele kopieën in Mijn profiel → Functies en bestellingen → My BOT DEE blijven ook. Gasten blijven tijdelijk. Mingl-chats worden hier nooit gekopieerd. Enter verstuurt; Shift+Enter begint een nieuwe regel. Naam en toon staan in Mijn profiel → My BOT DEE, niet als knop in de chat."
      },
      "help-botdee-place-search": {
        title: "Vraag BOT DEE naar FLOQR-venues",
        body: "Vraag in gewone taal — sushi restaurants in Washington DC, clubs in DC of een clubnaam. BOT DEE zoekt alleen onboarded FLOQR-venues, niet Google of Yelp. Treffers openen een compacte Place SMARTview (naam, korte blurb, ratings, publiekspagina) met een SMARTbackground — geen fotobak. Hey en Hi zijn begroetingen — geen venuesearch. Miami of let’s talk Miami koppelt Miami Place SMARTview, ook als clubs in de lijst staan. Een stad noemen bij VIP reserV (reservations in Miami) koppelt nog steeds Place SMARTview naast de VIP-kaart. Patronfoto’s en ShoutOut-pitches blijven weg tenzij u daarnaar vroeg. Als er nog niets onboarded is, zegt BOT DEE dat. Place SMARTview = workflowtekst, gepubliceerde SMARTbackground en tags. Een tafel reserveren in een club in Milan tijdens Milan Fashion Week start VIP reserV. Zonder intent: eerst de kaart, daarna gewone taal (geen interne productlabels). BOT DEE’s eigen Place-tekst plakken is geen ShoutOut of VIP reserV. Alleen praten: Don Papi the founder said humans like talking to bots. De tabbladen Dingen om te doen, Veiligheid en Woon-werk tonen alleen wat FLOQR al publiceerde voor die club of stad — avonden, leeftijd en kleding, en adres — en blijven leeg als er niets is gepubliceerd. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Chat met BOT DEE op de BOT DEE-pagina in gewone taal: evenementen en clubs, ShoutOut, Mingl, RydR, BartR, FloqCAST, je profiel, personeelsroosters of Club Admin-tools. Druk op Enter om te versturen; Shift+Enter start een nieuwe regel. BOT DEE praat als een persoon (probeer How are you?) en zoekt alleen als je vraagt hoe je iets in FLOQR doet. Als je bent ingelogd, bewaart BOT DEE deze chat als je vernieuwt of een andere telefoon opent, en na de pauze verdergaan met de opgeslagen geschiedenis. De pauze verwijdert de chat niet. Antwoorden gebruiken de classificatie van jouw account. Ingelogd ziet BOT DEE dezelfde openbaar gedeelde profieldatapoints als jij (muziek, eten, reizen, hobby’s en de rest van Privacy datapoint sharing) — nooit e-mail, telefoon, kaartgegevens of GPS. Tik op Instellingen onder het chatvak voor opgeslagen chats en herinneringen. Tik in de chat op een foto om die in een apart venster te openen. Sluit met X of Sluiten om de chat weer te zien. De + rechtsboven opent opgeslagen chats en verwijdert ze niet."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "SMARTview-problemen",
        body: "Lege kaart: velden verborgen of geblokkeerd. Opslaan mislukt: meld u aan — vertalingen staan op de server. Wachtend of mislukt: brontaal met label. Alleen de eigenaar bewerkt. Master Admin SMARTviews blijft de mock-catalogus; Places en Yelp blijven uit. Thema volgt Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "SMARTsummary blijft synchroon",
        body: "Bewerk uw SMARTsummary in de standaard profieltaal. Opslaan is direct. Open kaarten en SMARTview werken bij vanaf hetzelfde record. Vertalingen lopen op de achtergrond en overschrijven geen nieuwere bewerking. Als u het profiel verbergt, iemand blokkeert of het account verwijdert, verdwijnen die kaarten. Gemini overschrijft uw tekst niet."
      },
      "help-botdee-smartcard-search": {
        title: "BOT DEE vragen wie iemand is",
        body: "“Who am I?” opent uw SMARTview. “Who is …”, “What do you know of …” of “What about …” plus voornaam, achternaam, weergavenaam, Mingl- of FloqR-handle, of een social handle (Instagram, TikTok, X). Alleen die identiteitsvelden tellen — geen bio’s, likes, drankjes of genres. Eén match opent een People SMARTview-kaart in de chat — geen markdownlijst of fotogrid. Meer matches tonen compacte SMARTcards. Privé, geblokkeerd of niet-gepubliceerd wordt niet getoond — BOT DEE bevestigt niet of dat account bestaat."
      },
      "help-botdee-smartcard": {
        title: "Mensen-SMARTcards",
        body: "Als meer dan één openbaar FLOQR-profiel past, toont BOT DEE compacte mensen-SMARTcards in de chat: eerst een foto over de volle breedte, dan naam en handle, dan een compacte SMARTsummary zonder opgevulde box. Tik om de volledige SMARTview te openen — dezelfde stapeling. Kaarten gebruiken hetzelfde openbare profiel en dezelfde SMARTsummary. Openen roept Gemini niet aan."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Typ Ver, Vers of Version — hoofdletters maken niet uit. BOT DEE toont de versiekaart. Een langere vraag zoals “wat is je versie?” toont ook die kaart."
      },
      "help-botdee-version-smartview-status": {
        title: "Version SMARTview-status is een live peiling",
        body: "Servicestatus wordt bij dit Version-verzoek gepeild: Functions en package bereikbaar met Gemini geconfigureerd → Operationeel; Functions en package oké maar Gemini niet geconfigureerd → Verminderd; Functions niet in dit verzoek → Niet beschikbaar. Nooit een statisch Niet gecontroleerd. Het AI-model toont het geconfigureerde Gemini-model-id van deze deployment ook als deze beurt niet genereerde. Frontend- en backendstempels kunnen verschillen; beide zijn gelabeld. Master Admin kan extra diagnostiek zien onder Technische details — patrons niet."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Version SMARTview-tabbladen",
        body: "Overzicht beschrijft BOT DEE en opent Technische details zonder de chat te verlaten. Nieuw toont alleen geverifieerde BOT DEE- en Gemini-wijzigingen — geen Master Admin, bèta-testertools of andere FLOQR-productnotities. Help herhaalt het commando Ver / Vers / Version. Tab wisselen of uitklappen bewaart je onverzonden concept en scroll. De kaart gebruikt jouw Site Chrome — er is geen tweede thema."
      },
      "help-botdee-session-popout": {
        title: "Room- en Place-venster",
        body: "Als BOT DEE een Room SMARTview opent, vult de kaart het scherm en houdt ze haar eigen knoppen, waaronder Nu deelnemen, Uitnodigen en de reislijst. Sluiten brengt u alleen terug naar deze BOT DEE-chat. De composer blijft onderaan dezelfde sessie, met dezelfde berichten. Place SMARTview, People SMARTview en Version SMARTview blijven in de draad en scrollen mee. Tik een Place SMARTview om het scherm te vullen met die kaart en haar knoppen, lees ze, en dan Sluiten. Sluiten zet die SMARTviews terug in de draad."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "Zeg in de BOT DEE-chat Open Room SMARTview, Start a group chat, of plan een Cancun-reis in gewone woorden. Daarna: Nu deelnemen of Plan instellen. Nu deelnemen opent nu een Mingl-vrienden-sessie en zet geen kaart op Search. Plan instellen is wanneer de BOT DEE-room start — niet Shared Itinerary — en zet Search SMARTnotification aan voor jou en uitgenodigde Mingl-vrienden. Nodig alleen Mingl-vrienden uit — host plus 7 gasten. Gasten kunnen ook uitnodigen. Deelnemen is geen betaling en opent geen gedeelde rekening. BOT DEE neemt nooit kaartnummers. Privé-BOT DEE-berichten blijven privé. Site Chrome volgt Appearance. Een live room blijft open tot End Room, tot ongeveer vier uur na opening, of tot iedereen zo’n 15 minuten weg is. De pauze van privé-BOT DEE-chat is apart."
      },
      "help-botdee-room-smartview-invite": {
        title: "Mingl-vrienden uitnodigen",
        body: "Na Confirm (Join Now of Set a schedule) toont Invite alleen je Mingl-vrienden. Tik een vriend of typ Invite lorna — Inbox krijgt Review BOT DEE invite. Na Invite sent blijf je in deze BOT DEE-ruimte typen — dat is de groepschat. Zij tikken Inbox Review BOT DEE invite of Search Join Now (botdee.html?room=, nooit Mingl chat). De chip blijft grijs met Invite sent — opnieuw tikken stuurt geen tweede uitnodiging. Dat is een Room SMARTview-commando, geen VIP reserV en geen People SMARTview Invite. Geen openbare join-link. Cap is host plus 7. Gasten kunnen meer Mingl-vrienden uitnodigen tot de host dat uitzet. Deelnemen is geen betaling. Als een chip jij bent of iemand die al in de sessie zit, staat That’s you of Already in this session en wordt er geen tweede uitnodiging gestuurd."
      },
      "help-botdee-room-smartview-join": {
        title: "Deelnemen aan een BOT DEE-sessie",
        body: "Open de Inbox-uitnodiging (Review BOT DEE invite) of Search Join Now terwijl je bent aangemeld als de Mingl-vriend aan wie die is gestuurd. Join Now opent BOT DEE (botdee.html?room=, niet Mingl chat). Typ in die BOT DEE-ruimte — dat is de Room SMARTview-groepschat. Jij en uitgenodigde Mingl-vrienden delen die; namen zijn zichtbaar voor leden. Verkeerd account, verlopen of ingetrokken weigert. Deelnemen aan de room is niet deelnemen aan een tab en keurt geen betaling goed. BOT DEE neemt nooit kaartnummers."
      },
      "help-botdee-room-smartview-end": {
        title: "Room SMARTview beëindigen",
        body: "Alleen de host kan een room beëindigen. Beëindigen belast niemand en wist geen privéchats van anderen. Een onbetaalde gedeelde rekening moet eerst betaald of geannuleerd. Een live room blijft open tot End Room, tot ongeveer vier uur na opening, of tot iedereen zo’n 15 minuten weg is. De pauze van privé-BOT DEE-chat is geen room-logout. Een gast die weggaat beëindigt de room niet zolang de host er is."
      },
      "help-botdee-room-smartview-tab": {
        title: "Gedeelde tab Room SMARTview",
        body: "Eerst opt-in. Voeg dan een regel toe. Sluit als één betaler of splits. Alleen bevestigende uids worden belast via FloqR Stripe. Deelnemen aan de room is niet deelnemen aan een tab. BOT DEE neemt nooit kaartnummers. Club POS komt later."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Wie betaalt",
        body: "Vraag Who’s paying in een Room SMARTview om opt-in te zien. Niemand wordt belast omdat iemand buy zei. De laatste vier van de kaart blijven op het ontvangstbewijs van de betaler."
      },
      "help-botdee-room-smartview-kick": {
        title: "Iemand uit Room SMARTview verwijderen",
        body: "Alleen de host kan een gast verwijderen. Een verwijderde vriend leest geen verdere roomberichten. Een modelantwoord kan niemand kicken."
      },
      "help-botdee-room-smartview-share": {
        title: "Delen in Room SMARTview",
        body: "Share this conversation kopieert nooit je privé BOT DEE-thread. BOT DEE toont een voorbeeld van geselecteerde deelbare feiten uit dit bericht, gemarkeerd als voorlopig. Je kunt feiten bewerken of weglaten. Profielen en SMARTsummary blijven buiten de room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Nu deelnemen of plan instellen",
        body: "Na Room SMARTview-setup kies je Nu deelnemen of Plan instellen. Nu deelnemen opent de BOT DEE-sessie nu en zet geen kaart op Search. Plan instellen is wanneer de BOT DEE-room start — niet Shared Itinerary. Een toekomstig tijdstip zet Search SMARTnotification alleen aan voor jou en uitgenodigde Mingl-vrienden. Gasten RSVP tot de room live is; daarna opent Join Now BOT DEE (niet Mingl-chat)."
      },
      "help-botdee-room-collab": {
        title: "Deel een headless boeking in Room SMARTview",
        body: "In een Room SMARTview zien alle leden de VIP reserV- of ShoutOut-keuzes van de host. Leden stemmen Ja of Nee. Hold it en betalen blijven bij de host — meedoen en stemmen is geen betaling. BOT DEE neemt nooit kaartnummers. Stripe opent in een pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Kies een Room SMARTview-host",
        body: "Iedereen in de sessie kan host zijn. Nomineer jezelf of een ander lid. Een kandidaat wordt host bij 60% van de huidige leden (naar boven afgerond). Als de host vertrekt, kiezen de overgebleven leden een nieuwe — de room blijft open. Kick en End blijven bij de gekozen host."
      },
      "help-botdee-smartview-review": {
        title: "SMARTsummary controleren en corrigeren",
        body: "Gemini stelt alleen op uit openbare FLOQR-velden — niet bij elke weergave. Verkeerd feit: veld verbergen of samenvatting zelf bewerken. Uw tekst wordt niet overschreven. Profielconflicten vragen om controle. Meld een foute kaart in de overlay."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview en Site Chrome",
        body: "People SMARTview gebruikt de FLOQR Site Chrome van de kijker (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Geen tweede thema. Chrome wisselen werkt de kaart bij zonder het chatconcept te verliezen."
      },
      "help-botdee-smartview-categories": {
        title: "SMARTview-categorieën",
        body: "Vier tabbladen: Sociaal, Daten, Dineren, Toekomstige reizen. Sociaal opent op Muziek, daarna Nightlife, Sport, Events. Tags zijn alleen wat u deelde — geen dubbele koppen, geen verzonnen reizen of scores. Toekomstige reizen alleen openbaar gemaakte bestemmingen."
      },
      "help-botdee-smartview-media": {
        title: "SMARTview-foto’s en video’s",
        body: "De compacte kaart gebruikt dezelfde hero als uw openbare FLOQR-profiel — het eerste Profile Media-item (8 foto’s + 2 video’s). Tik voor Foto’s en Video’s uit die openbare slots. Veeg of pijlen, dan X (of Escape) terug naar dezelfde chatscroll en concept."
      },
      "help-botdee-smartview-privacy": {
        title: "SMARTview-privacy",
        body: "SMARTview toont alleen velden die u al openbaar maakte in FLOQR. Geen webzoeken. Daten alleen met opt-in. Verberg een veld in Mijn profiel en het verdwijnt. Geblokkeerden zien de kaart niet. Meld een onjuiste samenvatting in de overlay."
      },
      "help-botdee-smartview-translation": {
        title: "SMARTview-vertaling",
        body: "Uw SMARTsummary wordt opgeslagen in de standaard profieltaal — dat is de bron, ook als het geen Engels is. Na opslaan zet FLOQR een vertaling klaar voor elke andere taal, inclusief Engels. Een Engelstalige kijker ziet de Engelse SMARTsummary zodra die job klaar is. Bij wachten of fout ziet de kijker de brontaal met label — nooit een verouderde vertaling als actueel."
      },
      "help-botdee-smartview-edit": {
        title: "Uw SMARTsummary bewerken",
        body: "Alleen u bewerkt uw SMARTsummary in de standaard profieltaal. Opslaan is direct. Vertalingen lopen op de achtergrond. Gemini overschrijft uw tekst niet. Als het openbare profiel wijzigt, vraagt FLOQR u te controleren in plaats van te vervangen."
      },
      "help-floqr-oidc-floqmedia": {
        title: "FloqR-account voor Spatial Studio",
        body: "Spatial Studio op FloqMedia gebruikt uw bestaande FloqR-account. Er is geen FloqMedia-aanmelding. Gastconcepten blijven in de FloqMedia-browser tot u bevestigt ze aan dit FloqR-account te koppelen. FloqR geeft een eenmalige autorisatiecode (PKCE). Toegangstokens staan niet in het spatial-projectbestand."
      },
      "help-sinema-virtual-set": {
        title: "Si-nema virtuele set",
        body: "Si-nema laadt een toegekend FloqMedia Spatial Studio-project als virtuele set. FloqR bewaart alleen project-id en vastgezette revisie — foto’s, poses, meshes en semantische geometrie blijven op FloqMedia. De eerste FloqR-scène-opslag start 48 uur vanaf die servertijdstempel; latere opslagen resetten die niet. Daarna is aparte autorisatie nodig. Een videomodel kan deze geometrie niet exact bewaren."
      },
      "help-sinema-stencils": {
        title: "Si-nema-stencils",
        body: "Een Si-nema-stencil is een plek die je in Spatial Studio hebt opgemeten, opgeslagen met benoemde camera’s zoals apt_bedroom.cam_bedside. Publiceer een Si-nema-toestemming voor het project en kies daarna ‘Opslaan als Si-nema-stencil’ op het tabblad FloqR. Si-nema bewaart alleen de stenciltag, de cameranamen en de vastgezette revisie. Je plattegrond, foto’s en 3D blijven in Spatial Studio. Een ruimte met een geschatte maat blijft als geschat gemarkeerd tot je afmetingen toevoegt. Si-nema is in bèta."
      },
      "help-sinema-cast-profile": {
        title: "Je Si-nema-castprofiel",
        body: "Een castprofiel is je eigen beeltenis voor je Si-nema-films. Alleen jij kunt het jouwe maken. Referentiefoto’s moeten nauwsluitende kleding tonen. Naakt- of ondergoedfoto’s worden geweigerd. Vul je lengte en de lichaamsmaten die je wilt in, accepteer de toestemming voor gebruik van je beeltenis en bevestig dat je 18 jaar of ouder bent. Je profiel kan pas worden gefilmd na een leeftijdscontrole met een identiteitsbewijs. Je kunt je toestemming altijd intrekken en dan wordt het profiel niet meer gebruikt."
      },
      "help-sinema-ads-placements": {
        title: "Reclameonderbrekingen en productplaatsing in Si-nema",
        body: "Reclameonderbrekingen komen alleen waar een scène eindigt. Een shot kan plekken voor productplaatsing hebben, zoals een billboard waar je langs loopt. Je kiest per plek of een betaald merk mag verschijnen. Een plek die je weigert of die niet verkocht is, toont een fictief merk. Afleveringen met betaalde plaatsing tonen een melding aan het begin en na elke onderbreking."
      },
      "help-sinema-ad-screens": {
        title: "Schermen in je Si-nema-film",
        body: "Billboards, LED-trucks, koffietrailers, WindowAds, ShoutOut-schermen en LED-posters in een Si-nema-stencil zijn schermoppervlakken. Als je een betaald merk op een scherm toestaat, wordt de goedgekeurde video of afbeelding van het merk na het opnemen van het shot op dat scherm gezet, zodat het er precies zo uitziet als het merk heeft goedgekeurd. Een digitaal billboard kan tot drie merken per scène afwisselen. Andere schermen tonen één merk per scène. Een scherm dat je weigert of dat niet verkocht is, toont een fictief merk."
      },
      "help-botdee-privacy-assistant": {
        title: "BOT DEE Privacy Assistant",
        body: "Wijzig in Mijn profiel wat andere FLOQR-gebruikers zien — BOT DEE voegt geen tweede openbare schakelaar toe. Verkeerde webkoppeling kunt u betwisten zonder uw profiel te wijzigen. BOT DEE belooft geen verwijdering op sites van derden."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Elke aanbeveling kan bewijs, controledatum, personalisatie en sponsoring tonen. U kunt BOT DEE vragen deze zoekopdracht niet te personaliseren."
      },
      "help-botdee-research-library": {
        title: "BOT DEE Research Library",
        body: "Bewaar plaatsen en kaarten die u BOT DEE vroeg. Een Google Place-ID is geen kopie van foto’s of reviews. U kunt vernieuwen of wissen. Gelicentieerde caches blijven uit tot de provider is goedgekeurd."
      },
      "help-botdee-smartview": {
        title: "Mijn SMARTview bekijken",
        body: "Mijn SMARTview toont uw Person-kaart uit openbare FLOQR-velden, met dezelfde Profile Media als uw openbare pagina — geen club- of restaurantmocks. Mijn SMART Summary bewerken wijzigt de samenvatting in uw profieltaal. Gelabelde mock-kaarten staan in Master Admin → Features → BOT DEE → SMARTviews. Geen live Places of Yelp."
      },
      "help-botdee-memory": {
        title: "Opgeslagen BOT DEE-chats",
        body: "Open Functies & bestellingen → Mijn BOT DEE om chats na de pauze op te slaan, te exporteren of geschiedenis te wissen. De pauze van vijf minuten beëindigt de live sessie. Met opt-in bewaart BOT DEE de chat. Gasten worden niet bewaard. Mingl blijft Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Wat BOT DEE van mij weet",
        body: "Feiten met uw toestemming staan onder Functies & bestellingen → Mijn BOT DEE. De lijst is leeg als geheugen uit staat of er niets is opgeslagen. Exporteer of wis hier. BOT DEE slaat geen IP-adres op. Mingl wordt niet gekopieerd."
      },
      "help-search-settings-appearance": {
        title: "Settings op Search",
        body: "Tik op Search op Settings om Profile & Settings te openen op het tabblad Appearance — daar staat Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). De Settings-tegel gebruikt hetzelfde chrome-iconenpakket als de andere Search-merken."
      },
      "help-club-website-feed": {
        title: "Feed voor de clubwebsite",
        body: "Toon je gepubliceerde FLOQR-clubpagina op je eigen website. Tik op ‘Sleutel en links aanmaken’ en plak de iframe-code in je website, of geef je webbeheerder de JSON- of RSS-link. De feed toont komende evenementen, uitgelichte dj’s, uitgelicht personeel, de galerij en contactgegevens, volgens je instellingen voor de openbare pagina. Foto’s van personeel verschijnen alleen als de fototoestemming is bevestigd. Een nieuwe sleutel schakelt de oude links uit, ook de links van het personeelsrooster."
      },
      "help-featured-staff": {
        title: "Uitgelicht servicepersoneel",
        body: "Vink het personeel aan dat op de openbare clubpagina moet staan. Tik voor elke persoon op een van hun FLOQR-foto’s of kies ‘Uploaden vanaf computer’. Je kunt de rol onder hun naam aanpassen. Tik op ‘Save Public Profile’ om te publiceren. Vraag vóór het publiceren van foto’s ieders toestemming en vink het vakje voor fototoestemming aan."
      },
      "help-shoutout-recommendations": {
        title: "ShoutOut-aanbevelingen",
        body: "Kies een stijl en een soort evenement en tik op 'Improve My ShoutOut' voor ideeën die passen bij je sjabloon en schermformaat. Tik op een idee om het in je bericht te zetten en pas het aan als je wilt. 'Use Past ShoutOut' haalt een van je eerdere berichten terug."
      },
      "help-ai-recommendations": {
        title: "AI-aanbevelingen",
        body: "Ideeën die voor jou zijn geschreven op basis van de locatie, het soort evenement, je concept en je profiel. Elk idee past al binnen de regels en tekens van het gekozen scherm. Tik op een idee om het te gebruiken."
      },
      "help-trending-shoutouts": {
        title: "Populaire ShoutOuts",
        body: "Populaire ShoutOuts die door FLOQR zijn goedgekeurd, eerst de ideeën die bij de muziek van deze locatie passen. Tik op een ShoutOut om hem te gebruiken."
      },
      "help-generic-shoutouts": {
        title: "Algemene ShoutOuts",
        body: "Kant-en-klare ideeën voor veelvoorkomende momenten zoals verjaardagen en feestjes. Tik op een idee om het te gebruiken en maak het daarna persoonlijk."
      },
      "help-beta-tester": {
        title: "Bètatesten",
        body: "Soms nodigt FLOQR bezoekers uit om nieuwe functies eerder te proberen. Als je de link vanuit e-mail opende, log één keer in bij FLOQR — je keert hier terug met de uitnodiging. De uitnodiging komt in je Inbox; open die terwijl je bent ingelogd op hetzelfde account. Lees de FloqR-bètatestovereenkomst (QA / UAT nog niet afgerond, AS IS), vink beide verplichte vakjes aan (bètatestovereenkomst en disclaimer boekingstransacties) en tik Ik ga akkoord en doe mee aan de bèta. Je ziet een duidelijke bevestiging dat je bent toegetreden en dat toestemming is vastgelegd. Bij Zoeken verschijnen alleen de functies die FLOQR voor jou koos met het label Bèta. Ze kunnen tijdens het testen wijzigen of uitgaan. Uitnodigingen verlopen na 7 dagen en werken alleen voor het account waarnaar ze zijn gestuurd."
      },
      "help-beta-booking-disclaimer": {
        title: "Disclaimer boekingstransacties",
        body: "Als FloqR-bètatester accepteer je dat betalingen terugdraaien tijdens de bèta moeilijk is. Ticketverkoop, tafelreserveringen, VIP-toegang en andere betalingen op bètafuncties zijn definitief en niet-restitueerbaar door FloqMedia. Je doet mee op eigen risico. Geschillen over toegang of betaling regel je met de venue of de betaalverwerker (bijv. Stripe, Papi of Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox bevat System Messages en interne supportberichten. De lijst laadt eerst zodat berichten snel verschijnen. Tik op de zwevende knop New Message om te schrijven — typ een naam of @username om een toegestane ontvanger te vinden (Club Admin, CSR of goedgekeurd personeel). Patron-naar-patron chat blijft in Mingl na wederzijds Mingl. Een shift-uitnodiging openen bevestigt niet — bekijk en tik Approve selected op Work Calendar."
      },
      "help-location-search": {
        title: "Zoeken op locatie",
        body: "FLOQR toont evenementen en clubs die het dichtst bij je zijn eerst, daarna op naam. Als je het toestaat, gebruikt FLOQR de locatie van je telefoon of browser (gps); anders wordt je stad geschat op basis van je internetverbinding (IP). Typ een plaats, zoals Clubs in Monaco, om ergens anders te zoeken — ook daar staan de dichtstbijzijnde eerst. Je kunt locatietoegang uitzetten in de instellingen van je browser of telefoon."
      },
      "help-welcome": {
        title: "Welkom bij FLOQR",
        body: "Log in met Google, Microsoft, Facebook of een eenmalig wachtwoord (OTP). Een OTP is een korte code die FLOQR naar je e-mail, via WhatsApp (wereldwijd) of per SMS (alleen nummers uit de VS en Canada) stuurt. Typ de code binnen een paar minuten om in te loggen — geen wachtwoord om te onthouden. Elke code werkt maar één keer. Deel je code nooit met iemand."
      },
      "help-ad-campaigns": {
        title: "Advertentiecampagnes",
        body: "Plaats een flyerafbeelding of een video van maximaal 30 seconden voor je bedrijf, club, promotiegroep of dienst (DJ, fotograaf, promoter, FloqQ). Kies Inline ($45 / 7 dagen — laadscherm van Zoeken en functieschermen) of Mingl Gist ($25 / 7 dagen — storyfeed), de looptijd en wie het moet zien (leeftijd, geslacht, steden, interesses). Betaal per kaart of met een maandabonnement; goedgekeurde accounts kunnen op factuur betalen. FLOQR controleert elke betaalde advertentie voordat ze draait en afgewezen advertenties worden terugbetaald. Mijn advertenties toont de status, weergaven, klikken en je factuur."
      },
      "help-completed-shoutouts": {
        title: "Voltooide ShoutOuts",
        body: "Voltooide ShoutOuts zijn door de club goedgekeurde (en afgeronde) ShoutOuts voor je administratie. Archiveren verplaatst een ShoutOut van Voltooid naar Archive met gecomprimeerde tekst en media (als die er was). Hergebruik opent Search met dezelfde tekst. Opslaan als sjabloon verschijnt alleen als de sjabloonachtergrond wijzigbaar is (IsModifiable). Betaalde bonnen blijven in FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "Gearchiveerde ShoutOuts",
        body: "Archive bewaart een gecomprimeerde kopie van je voltooide ShoutOut-tekst en media (als het origineel media had) in goedkope Firebase-opslag, en haalt het uit Voltooid. Open Archive wanneer je wilt. Hergebruik werkt ook vanuit Archive."
      },
      "botdee-ask-floqr": {
        title: "Vraag FloqR met BOT DEE",
        body: "Vraag FloqR met BOT DEE — tik op het bewegende merkteken of wacht op de prompt, en typ in gewone woorden wat je wilt. Producten: Mingl, RydR, BartR, ShoutOut, FloqCAST (superstar), clubs. Doelen: zeg “ik wil kunnen…” (bijv. Club Admin worden) of “make me a superstar” voor stappen en links."
      },
      "help-soccer-jersey": {
        title: "Voetbalshirt ShoutOut",
        body: "Zoek Soccer, Jersey of een land/club (Tanzania, Chelsea). Elke foto-kitkaart is de LED-rug die je op ShoutOut ziet — Soccer · Jersey · Country of Club. Formaten 96×48, 64×48, 64×32. Naam en 2-tekenmarkering liggen over de kit; nummers blijven gecentreerd."
      },
      "help-floqcast": {
        title: "Maak me een FloqCAST / superstar",
        body: "Kies een venue → privé camerapreview → betaal $20 (Stripe-pop-out) → Club Admin keurt goed in de FloqCAST Queue → Go live op het FloqCAST-bord. Als een ShoutOut, maar met live video. Previewlinks gebruiken geheime tokens en zijn niet te raden via een club-URL."
      },
      "help-floqcast-choose-venue": {
        title: "Kies een FloqCAST-venue",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "ShoutOut SMARTpreview",
        body: "Als u in BOT DEE een ShoutOut gooit, gebruikt BOT DEE de patron-invoerlijst van dat sjabloon. Chatcontext vult venue, shoutout-tekst, namen en nummers. BOT DEE vraagt alleen ontbrekende verplichte velden, één voor één — geen toverzinnen. Traditional heeft een venue en shoutout-tekst nodig. Als de lijst compleet is, is ShoutOut SMARTpreview klaar; antwoord throw it (of skip extras). @handle is optioneel op Traditional. Foto, jersey, Football Intro, Heist name-only en Baller's Alert hebben eigen verplichte velden; fotoborden blijven compose. Een FloqR- of derde-party one-shot stuurt venue, bordtekst en optionele extras in één verzoek."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV vanuit BOT DEE-chat",
        body: "Zeg VIP reserV of hold a VIP table at Aurelia in BOT DEE. Noem club, avond en tafel of zone. Mezzanine is een zone — BOT DEE toont V1–V4 en AURELIA SUITE. Daarna hold it, I agree bij Terms, en betalen als er een deposit nodig is. BOT DEE neemt nooit kaartnummers. Deelnemen aan Room SMARTview is geen betaling."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview is de productcatalogus voor BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema en Si-tube. Open Overzicht, Nieuw, Feature-reis, Alle features, Binnenkort of Verleden/Retired. Status blijft Production, Testing, Beta, or In development tot beschikbaarheid is bewezen. Nieuw blijft leeg tot een reviewer een geverifieerde release goedkeurt. Dit is niet Room SMARTview en niet Version SMARTview. Plannen gelden nooit als geleverd. De cataloguspagina opent zonder aanmelden via Zoeken. Close sluit het productdetailblad."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview toont Production, Testing, Beta, or In development wanneer live flags, Pages-uitrol of patron-beschikbaarheidsdata niet zijn gecontroleerd. Merged on is een pull-request-mergetijd, niet Available since. Released verschijnt alleen met deploy- of beschikbaarheidsbewijs. SAMPLE-rijen en gesprekclaims bewijzen geen live release."
      },
      "help-features-smartview-botdee": {
        title: "BOT DEE over een product vragen",
        body: "Zeg in BOT DEE What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema of When was VIP reserV implemented. BOT DEE antwoordt uit de Features-catalogus met citaten. Het geeft Production, Testing, Beta, or In development toe en behandelt een plan niet als geleverd. Typ Ver voor Version SMARTview. Typ Open Room SMARTview voor een gedeelde ruimte. Dat zijn andere kaarten."
      },
      "help-vip-book-table": {
        title: "VIP-tafel boeken (VIP reserV)",
        body: "VIP reserV toont de plattegrond en boekt tafels. Open VIP reserV via Zoeken, kies Decades of Lima Twist Club en een avond, tik een groene tafel, houd 30 minuten, accepteer voorwaarden en betaal de borg met FloqR Stripe. Bars en DJ niet boekbaar. Bij Aurelia gebruikt u Explore 3D walk-through voor de interactieve ruimte (boeken blijft op de 2D-kaart)."
      },
      "help-vip-choose-venue": {
        title: "Kies een VIP reserV-venue",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club en Aurelia hebben elk een gepubliceerd 2D-plan; Aurelia biedt ook Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Word Club Admin",
        body: "Vraag Club Admin-toegang aan en krijg goedkeuring van de venue."
      },
      "help-become-dj": {
        title: "Word DJ",
        body: "Kies DJ als service-rol en koppel je aan clubs."
      },
      "help-become-promoter": {
        title: "Word Promoter",
        body: "Vraag Promoter-toegang aan voor gastenlijsten en campagnes."
      },
      "help-role-profiles": {
        title: "Overzicht rolprofielen",
        body: "Bekijk hoe Club Admin, DJ, Promoter en hospitality-rollen werken."
      },
      "help-staff-scheduling": {
        title: "Agenda & Planner",
        body: "Club Admin Calendar toont Draft (paars), Pending (amber), Confirmed (groen) en Open/onbezette kaarten — elk met een tekststatus, niet alleen kleur. Scheduler is het raster mensen × dagen voor concept/publicatie. Website ingest / publicVenueCalendar geeft alleen Confirmed toewijzingen. Een groene Paid this month-pill verschijnt voor Club Admins wanneer staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Club SMS- en WhatsApp-notificatieabonnementen",
        body: "Club Admin → Notifications: Send test alert gebruikt de momenteel aangevinkte kanalen. In-app (en Push) schrijft een System Message in FloqR Inbox. Email gebruikt clubadmin-adressen. SMS en WhatsApp vereisen een betaald abonnement plus een E.164-alerttelefoon. Groene pill = Firebase-abonnement 1 (vooruitbetaald $10-pakket); rood = 0. Als Send test alert Authentication Error - invalid username teruggeeft, moet Firebase-secret TWILIO_ACCOUNT_SID de Account SID zijn die met AC begint (34 tekens) van console.twilio.com — niet de Auth Token en niet een API Key (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS-notificatieabonnement",
        body: "De SMS-pill is groen wanneer Firebase smsSubscribed 1 is (vooruitbetaald $10-pakket, 466 credits, niet maandelijks of jaarlijks). Rood/knipperend betekent 0 — open ? en tik Subscribe $10. Resterende credits en laatste betaaldatum staan in deze hulp. Vink SMS uit en Save om alerts te pauzeren zonder het betaalde pakket te verliezen."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp-notificatieabonnement",
        body: "De WhatsApp-pill is groen wanneer Firebase whatsappSubscribed 1 is (vooruitbetaald $10-pakket, 233 credits, niet maandelijks of jaarlijks). Rood/knipperend betekent 0 — open ? en tik Subscribe $10. Resterende credits en laatste betaaldatum staan in deze hulp. Vink WhatsApp uit en Save om alerts te pauzeren zonder het betaalde pakket te verliezen."
      },
      "help-schedule-message-templates": {
        title: "Berichtensjablonen voor roosters",
        body: "Club Admin → Notifications → Message templates. Dit zijn System Messages (Inbox / Email / SMS / WhatsApp), geen ShoutOuts. Bewerk titel en tekst voor New shift needs confirmation, Schedule update, Shift confirmed en Shift declined. Placeholders: {club} {role} {when} {link} {worker}. Worker-inbox gebruikt Review & confirm shift — nooit Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Toegewezen diensten bevestigen",
        body: "Inbox- / Email- / SMS-links openen Work Calendar. Bekijk elke pending toewijzing, vink aan (of Select all), en dan Approve selected. De link openen bevestigt niet. Alleen het toegewezen service member kan goedkeuren — Club Admin kan dat niet namens hen doen."
      },
      "help-template-catalog-report": {
        title: "Rapport sjablooncatalogus",
        body: "Lijst van elk ShoutOut-sjabloontype en welke LED-formaten het ondersteunt (Is96x48, Is64x48, Is64x32). Een venue biedt een sjabloon alleen aan als minstens één van die vlaggen 1 is en de bijpassende VenueSupports*-vlag 1 is. Birthday- / split-media-sjablonen zijn 1 op 96×48, 64×48 en 64×32. 96×48 is 3 regels naast elkaar; 64×48 en 64×32 wisselen foto en 3-regelige shoutout met een FLOQR + handle-kaart."
      },
      "help-club-display-screens": {
        title: "FLOQR-displayschermen",
        body: "Firebase clubLocations bewaart VenueSupports96x48, VenueSupports64x48 en VenueSupports64x32 als 0 of 1. templates bewaart Is96x48, Is64x48 en Is64x32 op dezelfde manier. Een venue toont een sjabloon alleen als minstens één paar 1 is. Xibo-URL’s blijven display.html?location=id en display2.html?location=id — schermgrootte zit niet in de URL. Birthday is beschikbaar op alle drie formaten (3 regels naast elkaar op 96×48; foto/shoutout-lus op 64×48 en 64×32). Primary is display.html. Secondary is display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut LED-wand",
        body: "VIP ShoutOuts worden door busboys gedragen op de handheld DonPapi LED-wand — in de lucht gehouden voor gasten met het shoutout-bericht op het midden-scherm (clubnaam bovenaan, gloeiende witte festonrand). Tafel-LED’s (64×32) en portretwanden (960×1900) blijven voor andere formaten."
      },
      "help-staff-week-calendar": {
        title: "Planner",
        body: "Club Admin Scheduler is een weekraster mensen × dagen. Save shift sluit de editor met Schedule card successfully saved. Maak concepten, Publish schedule zodat medewerkers pending bevestigen tot confirmed, Select shifts om meerdere te verwijderen, en Website ingest om gepubliceerde diensten op de clubsites te zetten. Standaard dienstvenster = club open − 2 uur tot sluiting + 1 uur."
      },
      "help-staff-schedule-user-guide": {
        title: "Gebruikersgids personeelsplanning",
        body: "Open de ? naast Scheduler op Club Admin Scheduling. Maak conceptdiensten, Publish schedule zodat medewerkers pending→confirmed bevestigen, daarna Select shifts om er meerdere tegelijk te verwijderen. Voorbeeld: alle woensdagconcepten plus een donderdag confirmed-chip."
      },
      "help-create-publish-schedule": {
        title: "Personeelsrooster maken en publiceren",
        body: "Voeg conceptdiensten toe op het raster mensen × dagen, controleer chips, en Publish schedule. Medewerkers moeten bevestigen voordat een dienst confirmed wordt. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Meerdere geplande of conceptdiensten verwijderen",
        body: "Select shifts, combineer dagkoppen en chips, daarna Delete selected. Voorbeeld: alle woensdagconcepten plus één donderdag confirmed dienst."
      },
      "help-staff-worksheet": {
        title: "Work Sheet — wekelijkse personeelskalender",
        body: "Gekozen service members openen Work Calendar in Settings. Inbox- / Email- / SMS-bevestigingslinks landen hier. Bekijk pending toewijzingen, vink elke dienst aan (of Select all), daarna Approve selected — het bericht openen bevestigt niet. Het weekraster toont gepubliceerde diensten van collega’s. Concepten blijven in Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Iedereen start als FLOQR-patron. Tik Elect to become a service member, kies servicerol en clubs, en dien onderaan in.\n\nProfielsjabloon-gids — patron-sociale profielen blijven onder Openbare media.\n\nClub Admin-goedkeuring — Club Admin → Employee/Workers → Pending Worker Requests, of Beoordelen en kiezen op dit tabblad."
      },
      "help-venue-website-ingest": {
        title: "Clubwebsite-ingest (API, RSS, iframe)",
        body: "Club Admin → Scheduling → Website ingest. Genereer een secret (eenmalig zichtbaar; alleen een hash wordt bewaard). Haal gepubliceerde diensten naar de officiële clubsites met JSON (?format=json&dataset=schedule|hours|profile|all), RSS of een iframe-snippet. Concepten, e-mail en telefoon van medewerkers zitten er nooit in. Roteer het secret bij lek."
      },
      "help-venue-hours-calendar": {
        title: "Openingstijden van de venue",
        body: "Op Club Public Profile stel je de standaard wekelijkse open/gesloten uren in, en voeg period overrides toe voor speciale weken zonder de standaard te verliezen. De openbare clubpagina toont een zo–za weekraster met datumbereik (bijv. Sun 9 – Sat 15, Aug 2026) en kalenderkleuren. Aankomende feestdagen tonen open/sluituren en markeren afwijkingen van de gebruikelijke weekdag. Staff Scheduling gebruikt open − 2u tot sluit + 1u. Guest List kan open avonden voorstellen."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin-venue toewijzing",
        body: "Club Admins openen het Venue Command Center alleen voor een club waaraan ze zijn toegewezen. admin.html zonder venue opent niet langer standaard Zebbies. Demo-accounts temp_clubadmin_N@floqr-demo.com horen bij temp-democlub-N. Niet-toegewezen admins vragen toewijzing aan bij Master Admin."
      },
      "help-venue-command-center": {
        title: "Venue Command Center",
        body: "Keur ShoutOuts goed, bekijk venue-prestaties en stem accountactiviteit af voor deze locatie."
      },
      "help-general-notifications": {
        title: "Algemene meldingen",
        body: "SOS2FA en andere FloqR-systeemberichten volgen deze vlaggen in het gebruikersrecord van een patron. Venues of onafhankelijke service members moeten zich abonneren op betaalde SMS/WhatsApp Twilio-diensten."
      },
      "help-do-not-sell": {
        title: "Niet verkopen of delen",
        body: "Zet dit aan om personalisatie op basis van profieltags uit te schakelen. House- en alle-publiek-creatives kunnen blijven. Global Privacy Control (GPC) zet dit automatisch aan. Zie het Privacybeleid voor CCPA / CPRA."
      },
      "help-app-language": {
        title: "App-taal",
        body: "Een nieuwe bezoeker met een Spaanse internetlocatie start FloqR in het Spaans, en Preferred Language wordt Spanish. Andere gekoppelde landen volgen dezelfde regel (een Frans IP start in het Frans). Na het eerste bezoek winnen deze instelling en je opgeslagen profieltaal. Wijzig het altijd onder My Profile → Language Settings. Niet-ondersteunde talen blijven Engels. Om teksten voor iedereen te corrigeren gebruikt Master Admin Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Sitethema",
        body: "Beta: wissel de hele FLOQR-site tussen Nightlife (neon), Traditional (antraciet/wit), Black Tiffany (zwart + Tiffany), White/Black, Purple & White (violet/koraal) en Black & Dark Green (zwart + bosgroen). Kleuren, kaarten, FloqR-woordmerk en chrome veranderen samen. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Schakelaar in My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Profiel & instellingen",
        body: "Beheer je profiel, My Privacy, AI-meldingen, ShoutOut-templates, openbare media, ShoutOuts, gastenlijsten, FloqR Inbox en Mingl. Open Profiel & instellingen voor rollen, verkoperstools en accountopties."
      },
      "help-profile-account-type": {
        title: "Accounttype",
        body: "Persoonlijk is het standaard FloqR-patronaccount. Kies Zakelijk alleen als u advertentiecampagnes nodig hebt (Inline- of Mingl Gist-advertenties die Master Admin moet goedkeuren). U blijft in beide gevallen patron. Zakelijk toont een bedrijfsnaamveld en het tabblad Advertentiecampagnes."
      },
      "help-profile-height": {
        title: "Lengte",
        body: "Kies eerst ft of m en voer daarna je lengte in die eenheid in. Voet: 6'0\". Meter: 1.78. Mengen is geblokkeerd — 1.78 kan niet als ft, 6'0\" niet als m. De VS starten op ft. Alle andere landen en een niet-Amerikaanse internetlocatie starten op m. Je kunt de eenheid nog wisselen."
      },
      "help-profile-country": {
        title: "Land",
        body: "Kies je land uit de lijst. Eerst de Verenigde Staten, dan Canada, dan de uitgelichte markten en daarna de rest. De lijst staat op deze pagina zodat Profiel snel laadt. Land bepaalt je mobiele landcode (+1 voor de VS), de standaard voor lengte, en ZIP of postcode bij taxi-ophaal."
      },
      "help-profile-mobile": {
        title: "Mobiel",
        body: "Mobiel is verplicht. FLOQR herkent je met dit nummer — één mobiel is één account. Land vult de landcode, bijvoorbeeld (+1) voor de Verenigde Staten. Vul alleen de rest van je nummer in. We slaan het internationaal op (E.164) zodat SMS en WhatsApp aankomen. Staat dit nummer al op een andere FLOQR-aanmelding, dan moet je dat account gebruiken in plaats van een tweede te maken."
      },
      "help-taxi-pickup-address": {
        title: "Taxi-ophaaladres",
        body: "RydR-ophaal heeft een huisnummer, straatnaam, stad, staat of provincie (voor de vermelde landen) en ZIP of postcode nodig. Inwoners van de VS vullen een ZIP in (12345 of 12345-6789). Canada en andere landen, of een niet-Amerikaanse internetlocatie, gebruiken een postcode. FLOQR vult het label uit je profielland en IP. Dit adres blijft privé — het is geen openbaar Mingl-datapunt."
      },
      "help-floqr-handle": {
        title: "FloqR- / Mingl-handle",
        body: "FloqR- / Mingl-handle: alleen letters, cijfers, underscores (_) en streepjes (-). Geen spaties, emoji of andere symbolen. Wordt op openbare profielen getoond als @your_handle."
      },
      "help-prior-travels": {
        title: "Eerdere reizen (stad of land)",
        body: "Lijst steden of landen die u al bezocht, kommagescheiden (Barcelona, Miami, Spanje). Echte plaatsnamen — FLOQR stelt spelling voor uit een catalogus, daarna Google AI Studio (Gemini) als u bent ingelogd. Dit is het openbare Mingl-reisdatapunt als u het onder Privacy inschakelt."
      },
      "help-future-travel": {
        title: "Toekomstige bestemming (stad of land)",
        body: "Lijst steden of landen die u hierna wilt bezoeken, kommagescheiden (Lissabon, Japan). Stad of land, geen club of buurt. FLOQR stelt de standaardspelling voor. Als reizen openbaar is onder Privacy, kan BOT DEE deze bestemmingen gebruiken zoals eerdere reizen."
      },
      "help-onboarding": {
        title: "Onboarding",
        body: "Patron- / service-member-onboarding — vraag Club Admin-, DJ-, Promoter- of hospitality-toegang aan. Master Admins kunnen ook venues onboarden."
      },
      "help-mingl-search": {
        title: "Over Mingl-zoeken",
        body: "Zoek openbare profielen op gedeelde interesses, lifestyle, muziek, reizen, eten, events, auto’s, stad, username of wie je wilt ontmoeten."
      },
      "help-default-template": {
        title: "Standaardsjabloon",
        body: "Gratis Traditional zwart-wit klassiek. De kaart toont een echte LED-voorbeeldweergave op het primaire schermformaat van de locatie (naam en afmeting boven; beschrijving en tags onder). Tik op Gebruiken voor de editor. Zoek hierboven naar openbare, club-goedgekeurde en persoonlijke sjablonen op naam, beschrijving, tags of populariteit."
      },
      "help-botdee-template-search": {
        title: "Sjabloonzoeken",
        body: "Gebruik het zoekveld met lens (zelfde ontwerp als Search) om sjablonen te vinden op naam, beschrijving, tags, sport, VIP, media of populariteit. Resultaten omvatten officiële FLOQR-sjablonen, club-goedgekeurde achtergronden en je persoonlijke. Elke kaart is een echte LED-voorbeeld op het primaire formaat — Gebruiken is de enige actie."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Een stadionintro van 20 seconden voor vier spelers voor $30, bij Zebbies Garden DC, Heist Washington DC en Aurelia. Typ ‘Football Intro’ in Zoeken, kies een van die locaties en upload vier foto’s waarvoor je toestemming hebt. Alleen voor 96×48-schermen."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Exclusief bij Heist Washington DC voor $30. Je bericht speelt 5 seconden voor de kluis; dan vliegt de kluisdeur open en vliegen biljetten van $100 10 seconden lang achter je tekst rond. Daarna toont het scherm het HEIST-logo boven Washington DC en begint alles opnieuw. Typ ‘Tengo muchos dólares’ in Zoeken en vul alleen een naam in of kies een @Instagram- / @Mingl-handle (max. 14). Het scherm toont de naam en typt letter voor letter ‘Tengo muchos dólares... I just did a heist!’. Alleen voor 96×48-schermen."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Exclusief bij Aurelia voor $30. De kat Shiloh zit links op het scherm en je ShoutOut gloeit wit aan de donkere kant naast haar. Emoji zijn welkom. Typ ‘Shiloh’ in Zoeken, schrijf maximaal drie korte regels en voeg desgewenst je @handle toe. Speelt op de schermformaten die Aurelia heeft."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — metalen Baller's Express BUSINESS-kaart met je gezicht onder de helm. Upload of maak een foto. Gemini isoleert de persoon (grove randen); zoom/positie. Helm, rand en chip blijven. Bedrijf optioneel (max 18, HOOFDLETTERS; preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween voor $15, in elke club. Het klassieke ShoutOut-bord met drie regels op een maanverlichte begraafplaats met pompoenlantaarns; emoji zijn welkom. Aan het eind van elke cyclus stijgen witte spoken op uit een graf en stormen op het publiek af, terwijl Magere Hein opdoemt en vleermuizen rondfladderen. Typ “Halloween” in Zoeken, schrijf tot drie korte regels en voeg desgewenst je @handle toe. Speelt op borden van 96×48, 64×48 en 64×32."
      },
      "help-club-template-repository": {
        title: "Sjablonen van je club",
        body: "Sjablonen die alleen voor je club zijn, staan bovenaan met ‘Exclusief bij’ en de naam van je locatie. Toegewezen sjablonen kunnen gasten bij je club kiezen; wijzig dat met Sjabloon toewijzen of Sjabloon verwijderen. Zoeken vindt een sjabloon ook zonder accent of met een kleine typfout."
      },
      "help-employee-network": {
        title: "Netwerk van medewerkers en personeel",
        body: "Alleen mensen die aan deze club gekoppeld zijn staan in de lijst: personeel dat hier is aangewezen of goedgekeurd, clubbeheerders en personeel dat aan deze club verbonden is. Om iemand een rol te geven, typ je naam, gebruikersnaam of e-mail bij Gast aanwijzen voor een rol, tik je op Selecteren naast de juiste persoon, kies je de rol, tik je op Geselecteerde gast aanwijzen voor rol en bevestig je. De persoon heeft eerst een FLOQR-gastaccount nodig. Obers, serveersters en bottle girls op de lijst kun je klantenservicemedewerker (CSR) maken."
      },
      "help-template-tags": {
        title: "Sjabloontags",
        body: "Voeg woorden toe die gasten kunnen typen als ze een sjabloon zoeken bij je locatie, zoals wedstrijdavond of verjaardag. Sjabloonmanagers kunnen tags toevoegen. Sjabloonbeheerders en Club Admins kunnen tags ook verwijderen. Club Admin wijst deze rollen toe onder Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Een sjabloon bekijken",
        body: "Tik op Voorbeeld op een sjabloonkaart om het op een voorbeeldscherm te zien spelen met verzonnen tekst en beelden. Wissel tussen de schermformaten van deze locatie. Je eigen ShoutOut toont jouw woorden en foto’s."
      },
      "help-display-idle-default": {
        title: "Rustscherm: Use ShoutOut @ locatie",
        body: "Als er geen ShoutOut speelt, toont Display 1 ‘Use ShoutOut @’ met de naam van je locatie. Elke goedgekeurde ShoutOut speelt 10 minuten; daarna keert het scherm vanzelf terug naar die tekst. Scherm terugzetten naar standaard in Club Admin doet dat meteen."
      },
      "help-mingl-requests": {
        title: "Over Mingl Requests",
        body: "Verzonden en ontvangen Friend- of Mingl Requests verschijnen hier. Requests blijven op de hoofd-Mingl-pagina; geaccepteerde gesprekken openen in Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "SMS- en WhatsApp-bezorglogboeken",
        body: "Club Admin → Marketing → SMS- en WhatsApp-logboeken toont Twilio SMS en WhatsApp voor deze locatie (marketingtest, clubalerts). Dezelfde rijen onder Master Admin → Twilio. Dry-run: secrets of From ontbraken — niets geleverd, geen tegoed afgeschreven. Telefoons gemaskeerd."
      },
      "help-club-messaging-credit": {
        title: "SMS- en WhatsApp-tegoed",
        body: "Elk pakket van $10 dekt $7,00 Twilio-capaciteit; FloqR houdt $3,00 platformmarge. SMS-pakket → 466 berichten (≈ $0,015 US-SMS). WhatsApp-pakket → 233 berichten (≈ $0,030 Twilio + Meta marketing). Bij saldo 0 eerst een nieuw pakket kopen. Ops SMS-unlock ($10) bevat een SMS-pakket. WhatsApp-service ($10) bevat een WhatsApp-pakket. Rekening: $10 → 466 SMS of 233 WhatsApp ($7,00 Twilio / $3,00 FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Marketingcampagnes",
        body: "Kies een branchesjabloon, laad achtergrond en extra afbeeldingen, bewerk tekst, sla op of verstuur. Verzenden debiteert SMS- of WhatsApp-tegoed via Messagingtegoed."
      },
      "help-club-in-app-marketing": {
        title: "In-app marketing",
        body: "Plaats een flyer of een video van maximaal 30 seconden namens je club. Zodra hij betaald en door FLOQR goedgekeurd is, verschijnt hij op het laadscherm van Zoeken, in Mingl, RydR en op andere FLOQR-schermen. Met Advertentieplaatsers van de club laat je een teamlid advertenties plaatsen (rol Club Ad Poster). Geen sms-tegoed nodig."
      },
      "help-public-media-sharing": {
        title: "Openbare media en gegevensdeling",
        body: "Kies meerdere afbeeldingen of korte video's tegelijk en rangschik daarna hun volgorde op het openbare profiel. Profielen ondersteunen tot 8 afbeeldingen en 2 korte video's."
      },
      "help-vip-terms-consent": {
        title: "VIP reserV voorwaarden",
        body: "Na een tafelhold open je de Voorwaardenpagina, lees de tekst en accepteer één keer (marketing optioneel apart). Toestemming wordt opgeslagen vóór FloqR Stripe Checkout — zoals een betaalde ShoutOut, daarna bon en pass."
      },
      "help-vip-door-pass": {
        title: "VIP reserV deurpass",
        body: "Na bevestigde borg: Mijn profiel → Reserveringen → Toon pass voor een eenmalige QR. Neem ID 21+ mee. Deurstaf gebruikt VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "VIP reserV deur check-in",
        body: "VIP Managers openen VIP reserV Door voor vanavond. Scan of plak de token, bevestig ID 21+, check in. No-show alleen na grace. Een notify-link wijzigt de status niet."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "VIP ontvangst-SMS & factuurredactie",
        body: "Ontvangst-SMS alleen via de gelogde Twilio Messages API. FLOQR-YYYYMMDD-… en VR-… blijven leesbaar in logs."
      },
      "help-vip-payment-collector": {
        title: "VIP reserV-betalingscollector & Club POS",
        body: "Voorkeur voor live clubs met Toast/SpotOn: Club POS — FLOQR boekt/houdt/kaart; POS beheert borg, tab en besteding. Alternatieven: Club Stripe, FloqMedia Stripe (FloqR) of VIP-engine + CSV. Aurelia (Demo Club) standaard FloqMedia Stripe — vraag BOT DEE om Master- en Club Admin-stappen."
      },
      "help-vip-table-isbooked": {
        title: "VIP-tafel isBooked-status in Firestore",
        body: "Elke VIP-onboarded club heeft een Firestore-doc per tafelnummer en nacht: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Doc-id = gedrukt nummer (bijv. T1, B3). Na voltooide boeking: isBooked \"1\", isBookedYes \"yes\". Vrij: \"0\" / \"no\". Holds zetten isBooked niet. Annuleren → \"0\". getVipAvailability gebruikt isBooked als boekingsstatus. Annuleren zet isBooked altijd op \"0\"; FloqMedia/Club Stripe kan de storting terugbetalen per clubbeleid."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "FloqMedia Stripe instellen voor Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) gebruikt FloqMedia Stripe (FloqR Checkout) als standaard VIP-borgcollector — gasten betalen op FloqR’s platform-Stripe; daarna is de tafel geboekt.\n\nMaster Admin-stappen:\n1) Open Master Admin → Features Mgmt → VIP reserV Payments.\n2) Bevestig dat VIP Reservations netwerkbreed aan staat.\n3) Seed / refresh POS-providers alleen als je later Club POS gebruikt — niet nodig voor FloqMedia Stripe.\n4) Laat Aurelia op FloqMedia Stripe staan tenzij Club POS of Club Stripe nodig is.\n5) Na borgbetalingen: Network VIP billing bekijken.\n\nClub Admin-stappen (Aurelia):\n1) Log in als temp_clubadmin_1@floqr-demo.com (e-mail-OTP op home) of Club Admin van Aurelia.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) Onder Payment collector: FloqMedia Stripe (FloqR).\n4) Houd Require deposit before table is marked booked aan.\n5) Save payment collector.\n6) Test: vip.html?location=temp-democlub-1 → tafel vasthouden → Voorwaarden → Borg betalen (testkaart 4242…).\n7) Door / facturatie: Open Door; Refresh billing.\n\nKies geen Club POS voor Aurelia-demo’s tenzij Toast/SpotOn-sandbox bewust. FloqMedia, Stripe, ShoutOut en VIP reserV blijven merknamen."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio is de Master Admin-bibliotheek voor SMARTstencils en SMARTbackgrounds. Opgeslagen Place SMARTview-kaarten staan rechts — klik voor toewijzing of Place-inhoud (aliassen, dingen om te doen, veiligheid). Concepten: naam, sanitizer, SOS2FA en reden vóór review. Publiceren: concept in de wachtrij kiezen en Publish (SOS2FA + reden). SMARTbackgrounds: SVG, JPEG, PNG of WebP; SMARTstencils alleen SVG."
      },
      "help-smartview-place-content": {
        title: "Place SMARTview-inhoud",
        body: "Bewerk smartViewPlaces voor een canonieke stad. Aliassen, één per regel — Monaco en Monte Carlo delen hetzelfde id; Washington DC accepteert DC, D.C. en District of Columbia. Dingen om te doen (3–5 regels) voor het BOT DEE-tabblad Things; Security-tekst voor het tabblad Security. Opslaan en publiceren met SOS2FA + reden. Na publicatie toont BOT DEE Things en Security bij alleen-stad-vragen."
      }
    },
    "fr": {
      "help-smartvisuals-create": {
        title: "Créer / modifier SMARTvisuals",
        body: "Créez ou modifiez un brouillon SMARTstencil ou SMARTbackground. Le nom est requis. Les SMARTstencils doivent être en SVG. Les SMARTbackgrounds acceptent SVG, JPEG, PNG ou WebP. Les fichiers sont nettoyés côté serveur. Les brouillons n’atteignent pas les patrons avant une publication auditée. L’art est une illustration FLOQR, pas une photo ni une marque officielle de destination ou de Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification Mingl Room",
        body: "Une invitation Mingl Room compacte peut apparaître sur Search quand vous définissez un horaire pour une room BOT DEE, ou qu’un ami Mingl vous y a invité. L’hôte voit sa room planifiée sur Search sans la requête démo Cancun. Voir l’invitation ouvre Room SMARTview. Join Now va vers BOT DEE, pas Mingl chat. Pas maintenant masque la carte dans cet onglet ; Inbox garde Review BOT DEE invite. La requête démo Cancun est réservée au Studio. L’art est une illustration, pas une photo. Les rooms Join Now sans horaire n’apparaissent pas sur Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview et SMARTvisuals",
        body: "Room SMARTview montre l’invitation Mingl : horaire, RSVP ou statut en ligne, et Join Now. Join Now sur Search ouvre BOT DEE (pas Mingl chat) avec room= et t=. SMARTstencils et SMARTbackgrounds suivent le titre autorisé — Cancun Trip utilise une illustration voyage, pas une vraie photo de Cancun. Le chat BOT DEE privé ne choisit jamais l’art. Un Ad étiqueté en dessous est un échantillon de ces tags. Vide pour chat privé ou injection ; ce n’est pas un annonceur en direct."
      },
      "help-scheduling-schedule-for": {
        title: "Planification du personnel",
        body: "Planifiez des shifts et des bookings, puis prévenez chaque personne par Inbox, Email, SMS ou WhatsApp. Sous « Planning pour », choisissez le calendrier sur lequel vous travaillez : « Mon planning DJ » est votre propre calendrier, « Club » liste les clubs que vous gérez et « Société de promotion » les sociétés pour lesquelles vous faites la promotion. Chaque calendrier a son propre abonnement à 20 $/mois. Les shifts qui vous sont attribués apparaissent sous « Mes affectations », où vous les confirmez ou les refusez."
      },
      "help-staff-marketing-consent": {
        title: "Consentement marketing du personnel",
        body: "Lorsque vous rejoignez l’équipe d’un lieu ou d’un événement, vous devez cocher la case de consentement marketing. Elle permet à ce lieu ou à cet organisateur, ainsi qu’à ses administrateurs et responsables, d’utiliser votre nom FLOQR, votre rôle et vos photos et vidéos publiées sur leurs sites web, flyers et réseaux sociaux (Instagram, Facebook, TikTok, YouTube et similaires) sans vous redemander votre accord à chaque utilisation. Ils ne peuvent pas publier votre numéro de téléphone ni votre e-mail. Vous pouvez retirer ce consentement à tout moment dans Mon profil, onglet Services et membres de service. Cela met fin aux nouvelles utilisations ; les supports déjà imprimés ou publiés n’ont pas à être retirés. Les Club Admins voient le statut de consentement de chaque membre du personnel dans Réseau des employés et du personnel et dans Personnel mis en avant."
      },
      "help-botdee-privacy-session": {
        title: "Confidentialité et session BOT DEE",
        body: "La pause de cinq minutes termine la session BOT DEE en direct. Elle ne supprime pas ce chat connecté, les souvenirs ni les workflows. Les copies dans Mon profil → Fonctions et commandes → My BOT DEE restent aussi. Les invités restent éphémères. Les discussions Mingl ne sont jamais copiées ici. Entrée envoie ; Maj+Entrée commence une nouvelle ligne. Le nom et le ton se règlent dans Mon profil → My BOT DEE, pas par un bouton dans le chat."
      },
      "help-botdee-place-search": {
        title: "Demander à BOT DEE des lieux FLOQR",
        body: "Demandez en mots simples — restaurants de sushi à Washington DC, clubs à DC, ou un club nommé. BOT DEE ne cherche que les venues FLOQR embarquées, pas Google ni Yelp. Les correspondances ouvrent une Place SMARTview compacte (nom, court texte, notes, lien page publique) avec un SMARTbackground — pas un puits photo. Hey et Hi sont des salutations — pas une recherche de lieux. Miami ou let’s talk Miami attache Miami Place SMARTview même si des clubs sont listés. Nommer une ville avec VIP reserV (reservations in Miami) attache toujours Place SMARTview à côté de la carte VIP. Photos de patrons et pitches ShoutOut restent hors sujet sauf si vous les avez demandés. S’il n’y a encore rien, BOT DEE le dit. Place SMARTview = texte du flux, SMARTbackground publié et tags. Réserver une table dans un club à Milan pendant Milan Fashion Week lance VIP reserV. Sans intention : la carte d’abord, puis une phrase naturelle (pas d’étiquette interne). Coller la copie Place de BOT DEE n’est pas un ShoutOut ni VIP reserV. Juste parler : Don Papi the founder said humans like talking to bots. Les onglets Choses à faire, Sécurité et Trajet n’affichent que ce que FLOQR a déjà publié pour ce lieu ou cette ville — soirées, âge et tenue, et adresse — et restent vides si rien n’est publié. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Discutez avec BOT DEE sur la page BOT DEE en mots simples : événements et clubs, ShoutOut, Mingl, RydR, BartR, FloqCAST, votre profil, les plannings du personnel ou les outils Club Admin. Appuyez sur Entrée pour envoyer ; Maj+Entrée commence une nouvelle ligne. BOT DEE discute comme une personne (essayez How are you?) et ne cherche que lorsque vous demandez comment faire quelque chose dans FLOQR. Si vous êtes connecté, BOT DEE conserve cette discussion si vous actualisez ou ouvrez un autre téléphone, et après la pause il peut reprendre l’historique enregistré. La pause ne supprime pas le chat. Les réponses respectent la classification de votre compte. Connecté, BOT DEE voit les mêmes datapoints publics volontaires que vous (musique, nourriture, voyage, hobbies et le reste de Privacy datapoint sharing) — jamais e-mail, téléphone, données de carte ou GPS. Touchez Réglages sous la zone de chat pour les discussions et souvenirs enregistrés. Touchez une photo du chat pour l’ouvrir dans une fenêtre. Fermez avec X ou Fermer pour revoir le chat. Le + en haut à droite ouvre les chats enregistrés sans les supprimer."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Dépannage SMARTview",
        body: "Carte vide : champs masqués ou blocage. Échec d’enregistrement : reconnectez-vous — les traductions sont sur le serveur. Traduction en attente ou en échec : langue source étiquetée. Seul le titulaire édite. SMARTviews Master Admin reste le catalogue mock ; Places et Yelp restent coupés. Le thème suit Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "Le SMARTsummary reste synchronisé",
        body: "Modifiez votre SMARTsummary dans la langue par défaut du profil. L’enregistrement est immédiat. Les cartes et SMARTview déjà ouverts se mettent à jour depuis le même enregistrement. Les traductions partent en arrière-plan et n’écrasent pas une édition plus récente. Si vous masquez le profil, bloquez quelqu’un ou supprimez le compte, les cartes disparaissent. Gemini n’écrase pas votre texte."
      },
      "help-botdee-smartcard-search": {
        title: "Demander à BOT DEE qui est quelqu’un",
        body: "« Who am I ? » ouvre votre SMARTview. « Who is … », « What do you know of … » ou « What about … » plus prénom, nom, nom d’affichage, identifiant Mingl ou FloqR, ou un identifiant social (Instagram, TikTok, X). La recherche ne porte que sur ces champs d’identité — pas la bio, les likes, les boissons ni les genres. Un résultat ouvre une carte People SMARTview dans le chat — pas une liste markdown ni une grille de photos. Plusieurs résultats montrent des SMARTcards compactes. Les profils privés, bloqués ou non publiés n’apparaissent pas — BOT DEE ne confirme pas l’existence du compte."
      },
      "help-botdee-smartcard": {
        title: "SMARTcards Personnes",
        body: "Quand plusieurs profils publics FLOQR correspondent, BOT DEE affiche des SMARTcards compactes dans le chat : photo pleine largeur d’abord, puis nom et identifiant, puis un SMARTsummary compact sans boîte remplie. Touchez une carte pour ouvrir le SMARTview complet — même empilement. Les cartes utilisent le même profil public et le même SMARTsummary que SMARTview. Ouvrir une carte n’appelle pas Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Saisissez Ver, Vers ou Version — les majuscules ne comptent pas. BOT DEE affiche la carte de version. Une question plus longue comme « quelle est votre version ? » affiche aussi cette carte."
      },
      "help-botdee-version-smartview-status": {
        title: "L’état Version SMARTview est une sonde live",
        body: "L’état du service est sondé sur cette requête Version : Functions et package joignables avec Gemini configuré → Opérationnel ; Functions et package OK mais Gemini non configuré → Dégradé ; Functions absentes de cette requête → Indisponible. Jamais un libellé statique Non vérifié. Le modèle d’IA affiche l’identifiant Gemini configuré pour ce déploiement même si ce tour n’a pas généré. Les tampons frontend et backend peuvent différer ; les deux sont étiquetés. Master Admin peut voir des diagnostics sous Détails techniques — pas les patrons."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Onglets Version SMARTview",
        body: "Aperçu décrit BOT DEE et ouvre les Détails techniques sans quitter le chat. Nouveautés n’affiche que les changements BOT DEE et Gemini vérifiés — pas Master Admin, les outils bêta-testeur, ni les autres notes produit FLOQR. Aide répète la commande Ver / Vers / Version. Changer d’onglet ou déplier garde le brouillon non envoyé et le défilement. La carte utilise votre Site Chrome — pas de second thème."
      },
      "help-botdee-session-popout": {
        title: "Fenêtre Room et Place",
        body: "Quand BOT DEE ouvre un Room SMARTview, la carte remplit l’écran et garde ses propres commandes, dont Rejoindre maintenant, Inviter et l’itinéraire. Fermer vous ramène seulement à ce chat BOT DEE. Le compositeur reste en bas de la même session, avec les mêmes messages. Place SMARTview, People SMARTview et Version SMARTview restent dans le fil et défilent avec lui. Touchez un Place SMARTview pour remplir l’écran avec cette carte et ses commandes, lisez-la, puis Fermer. Fermer remet ces SMARTviews dans le fil."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "Dans le chat BOT DEE, dites Open Room SMARTview, Start a group chat, ou planifiez un voyage à Cancun en mots simples. Ensuite : Rejoindre maintenant ou Définir un horaire. Rejoindre maintenant ouvre une session d’amis Mingl tout de suite et ne met pas de carte sur Search. Définir un horaire, c’est le début de la room BOT DEE — pas Shared Itinerary — et active SMARTnotification Search pour vous et les amis Mingl invités. Invitez seulement des amis Mingl — hôte plus 7 invités. Les invités peuvent aussi inviter. Rejoindre n’est pas un paiement et n’ouvre pas d’addition partagée. BOT DEE ne prend jamais de numéros de carte. Les messages BOT DEE privés restent privés. Site Chrome suit Appearance. Une room en ligne reste ouverte jusqu’à End Room, environ quatre heures après l’ouverture, ou si tout le monde est parti depuis environ 15 minutes. La pause du chat BOT DEE privé est séparée."
      },
      "help-botdee-room-smartview-invite": {
        title: "Inviter des amis Mingl",
        body: "Après Confirm (Join Now ou Set a schedule), Invite n’affiche que vos amis Mingl. Touchez un ami ou tapez Invite lorna — Inbox reçoit Review BOT DEE invite. Après Invite sent, restez dans cette salle BOT DEE et tapez — c’est le chat de groupe. Ils ouvrent Inbox Review BOT DEE invite ou Search Join Now (botdee.html?room=, jamais Mingl chat). La puce reste grisée avec Invite sent — un second tap n’envoie pas une deuxième invitation. C’est une commande Room SMARTview, pas VIP reserV ni People SMARTview Invite. Ce n’est pas un lien public. Capacité : hôte plus 7. Les invités peuvent inviter d’autres amis Mingl sauf si l’hôte désactive cela. Rejoindre n’est pas un paiement. Si une puce est vous ou quelqu’un déjà dans la session, elle reste marquée C’est vous ou Déjà dans cette session et n’envoie pas une deuxième invitation."
      },
      "help-botdee-room-smartview-join": {
        title: "Rejoindre une session BOT DEE",
        body: "Ouvrez l’invitation Inbox (Review BOT DEE invite) ou Search Join Now connecté comme l’ami Mingl destinataire. Join Now ouvre BOT DEE (botdee.html?room=, pas Mingl chat). Tapez dans cette salle BOT DEE — c’est le chat de groupe Room SMARTview. Vous et les amis Mingl invités le partagez ; les noms s’affichent pour les membres. Mauvais compte, expiration ou révocation refuse. Rejoindre la room n’est pas rejoindre une addition et n’approuve pas un paiement. BOT DEE ne prend jamais de numéros de carte."
      },
      "help-botdee-room-smartview-end": {
        title: "Terminer Room SMARTview",
        body: "Seul l’hôte peut terminer une room. Terminer ne facture personne et n’efface pas les chats privés des autres. Une addition partagée impayée doit d’abord être payée ou annulée. Une room en ligne reste ouverte jusqu’à End Room, environ quatre heures après l’ouverture, ou si tout le monde est parti depuis environ 15 minutes. La pause du chat BOT DEE privé n’est pas une déconnexion de room. Un invité qui part ne termine pas la room tant que l’hôte est présent."
      },
      "help-botdee-room-smartview-tab": {
        title: "Addition partagée Room SMARTview",
        body: "D’abord l’opt-in. Puis ajoutez une ligne. Fermez en un payeur ou en partage. Seuls les uid qui confirment sont débités via FloqR Stripe. Rejoindre la room n’est pas rejoindre l’addition. BOT DEE ne prend jamais de numéros de carte. Club POS plus tard."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Qui paie",
        body: "Demandez Who’s paying dans Room SMARTview pour voir l’opt-in. Personne n’est débité parce que quelqu’un a dit buy. Les quatre derniers chiffres restent sur le reçu du payeur."
      },
      "help-botdee-room-smartview-kick": {
        title: "Retirer quelqu’un de Room SMARTview",
        body: "Seul l’hôte peut retirer un invité. Un ami retiré ne lit plus les messages de la room. Une réponse du modèle ne peut exclure personne."
      },
      "help-botdee-room-smartview-share": {
        title: "Partager dans Room SMARTview",
        body: "Share this conversation ne copie jamais votre fil BOT DEE privé. BOT DEE montre un aperçu de faits partageables de ce message, marqués provisoires. Vous pouvez modifier ou retirer des faits. Profils et SMARTsummary restent hors de la room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Rejoindre maintenant ou définir un horaire",
        body: "Après la configuration Room SMARTview, choisissez Rejoindre maintenant ou Définir un horaire. Rejoindre maintenant ouvre la session BOT DEE tout de suite et ne met pas de carte sur Search. Définir un horaire, c’est le début de la room BOT DEE — pas Shared Itinerary. Une heure future active SMARTnotification Search pour vous et les amis Mingl invités seulement. Les invités RSVP jusqu’à ce que la room soit en ligne ; Join Now ouvre alors BOT DEE (pas Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Partager une réservation headless dans Room SMARTview",
        body: "Dans une Room SMARTview, les choix VIP reserV ou ShoutOut de l’hôte apparaissent pour tout le monde. Les membres votent Oui ou Non. Hold it et le paiement restent à l’hôte — rejoindre et voter n’est pas un paiement. BOT DEE ne prend jamais de numéros de carte. Stripe s’ouvre dans un pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Élire un hôte Room SMARTview",
        body: "N’importe qui dans la session peut être hôte. Proposez-vous ou un autre membre. Un candidat devient hôte à 60 % des membres actuellement présents (arrondi supérieur). Si l’hôte part, les autres élisent un nouvel hôte — la room reste ouverte. Kick et End restent à l’hôte élu."
      },
      "help-botdee-smartview-review": {
        title: "Relire et corriger un SMARTsummary",
        body: "Gemini rédige uniquement à partir des champs publics dans FLOQR — jamais à chaque vue. Si un fait est faux, masquez le champ dans la visibilité du profil ou modifiez le résumé. Un texte rédigé par vous n’est pas écrasé. Un conflit de profil demande une relecture. Signalez une carte incorrecte depuis l’overlay."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview et Site Chrome",
        body: "Le SMARTview personne utilise le Site Chrome FLOQR du visiteur (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Pas de second thème. Changer le chrome met à jour la carte sans perdre le brouillon."
      },
      "help-botdee-smartview-categories": {
        title: "Catégories SMARTview",
        body: "Quatre onglets : Social, Rencontre, Cuisine, Voyages à venir. Social s’ouvre sur Musique, puis Nightlife, Sports et Événements. Les tags sont uniquement ce que vous avez partagé — pas de titres en double ni de voyages ou notes inventés. Les voyages à venir n’affichent que les destinations publiques."
      },
      "help-botdee-smartview-media": {
        title: "Photos et vidéos SMARTview",
        body: "La carte compacte utilise le même visuel que votre profil public FLOQR — le premier élément Médias du profil (8 photos + 2 vidéos). Appuyez pour Photos et Vidéos depuis ces emplacements publics. Balayez ou flèches, puis X (ou Échap) pour retrouver le chat et le brouillon."
      },
      "help-botdee-smartview-privacy": {
        title: "Confidentialité SMARTview",
        body: "SMARTview n’affiche que les champs déjà publics dans FLOQR. Ce n’est pas une recherche web. La rencontre n’apparaît qu’avec opt-in. Masquez un champ dans Mon profil et il quitte SMARTview. Les personnes bloquées ne voient pas la carte. Signalez un résumé incorrect depuis l’overlay."
      },
      "help-botdee-smartview-translation": {
        title: "Traduction SMARTview",
        body: "Votre SMARTsummary est enregistré dans la langue par défaut du profil — c’est la source, même si ce n’est pas l’anglais. Après enregistrement, FLOQR met en file une traduction vers chaque autre langue, y compris l’anglais. Un visiteur anglais voit le SMARTsummary en anglais une fois ce travail terminé. En attente ou en échec, les lecteurs voient la langue source clairement indiquée — jamais une traduction périmée comme actuelle."
      },
      "help-botdee-smartview-edit": {
        title: "Modifier votre SMARTsummary",
        body: "Vous seul pouvez modifier votre SMARTsummary, dans la langue par défaut du profil. L’enregistrement est immédiat. Les traductions partent en arrière-plan. Gemini n’écrase pas un texte que vous avez modifié. Si le profil public change, FLOQR vous demande de relire le résumé."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Compte FloqR pour Spatial Studio",
        body: "Spatial Studio sur FloqMedia utilise votre compte FloqR existant. Il n’y a pas d’inscription FloqMedia. Les brouillons invités restent dans le navigateur FloqMedia jusqu’à confirmation de rattachement à ce compte FloqR. FloqR émet un code d’autorisation unique (PKCE). Les jetons d’accès ne sont pas stockés dans le fichier de projet spatial."
      },
      "help-sinema-virtual-set": {
        title: "Plateau virtuel Si-nema",
        body: "Si-nema charge un projet Spatial Studio FloqMedia autorisé comme plateau virtuel. FloqR stocke seulement l’id projet et la révision épinglée — photos, poses, maillages et géométrie sémantique restent sur FloqMedia. Le premier enregistrement de scène FloqR démarre une fenêtre de 48 heures à partir de cet horodatage serveur ; les enregistrements suivants ne la réinitialisent pas. Après 48 heures, une autorisation séparée est requise. Un modèle vidéo ne peut pas préserver cette géométrie exactement."
      },
      "help-sinema-stencils": {
        title: "Stencils Si-nema",
        body: "Un stencil Si-nema est un lieu que vous avez mesuré dans Spatial Studio, enregistré avec des caméras nommées comme apt_bedroom.cam_bedside. Publiez une autorisation Si-nema pour le projet, puis choisissez « Enregistrer comme stencil Si-nema » dans l’onglet FloqR. Si-nema ne garde que le tag du stencil, les noms des caméras et la révision épinglée. Votre plan, vos photos et la 3D restent dans Spatial Studio. Une pièce de taille estimée reste marquée estimée jusqu’à ce que vous ajoutiez des mesures. Si-nema est en bêta."
      },
      "help-sinema-cast-profile": {
        title: "Votre profil de casting Si-nema",
        body: "Un profil de casting est votre propre image pour vos films Si-nema. Vous seul pouvez créer le vôtre. Les photos de référence doivent montrer des vêtements ajustés. Les photos nues ou en sous-vêtements sont refusées. Indiquez votre taille et les mensurations de votre choix, acceptez le consentement d’utilisation de votre image et confirmez que vous avez 18 ans ou plus. Votre profil ne peut être filmé qu’après une vérification d’âge par pièce d’identité. Vous pouvez retirer votre consentement à tout moment, et le profil n’est plus utilisé."
      },
      "help-sinema-ads-placements": {
        title: "Coupures publicitaires et placement de produit dans Si-nema",
        body: "Les coupures publicitaires ne se placent qu’à la fin d’une scène. Un plan peut contenir des emplacements de placement de produit, comme un panneau devant lequel vous passez. Vous choisissez, emplacement par emplacement, si une marque payante peut apparaître. Un emplacement refusé ou non vendu affiche une marque fictive. Les épisodes avec placement payant affichent une mention au début et après chaque coupure."
      },
      "help-sinema-ad-screens": {
        title: "Les écrans de votre film Si-nema",
        body: "Les panneaux, camions LED, remorques à café, WindowAds, écrans ShoutOut et affiches LED d’un stencil Si-nema sont des surfaces d’écran. Quand vous autorisez une marque payante sur un écran, la vidéo ou l’image approuvée de la marque est ajoutée sur cet écran après le tournage du plan, pour qu’elle apparaisse exactement telle que la marque l’a approuvée. Un panneau numérique peut faire tourner jusqu’à trois marques par scène. Les autres écrans affichent une marque par scène. Un écran refusé ou non vendu affiche une marque fictive."
      },
      "help-botdee-privacy-assistant": {
        title: "Assistant confidentialité BOT DEE",
        body: "Changez ce que les autres utilisateurs FLOQR voient dans la visibilité de Mon profil — BOT DEE n’ajoute pas un second interrupteur public. Si la recherche web a lié la mauvaise personne, vous pouvez contester sans changer votre profil. BOT DEE ne promet pas qu’un site tiers supprimera la page d’origine."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Chaque recommandation peut montrer les preuves, la date de vérification, si la personnalisation était active, et si un emplacement est sponsorisé. Vous pouvez demander à BOT DEE de ne pas personnaliser cette recherche."
      },
      "help-botdee-research-library": {
        title: "Bibliothèque de recherche BOT DEE",
        body: "Enregistrez les lieux et cartes demandés à BOT DEE. Un identifiant Google Place n’est pas une copie des photos ou avis Google. Vous pouvez actualiser ou supprimer. Les caches licenciés restent off tant que le fournisseur n’est pas approuvé."
      },
      "help-botdee-smartview": {
        title: "Voir mon SMARTview",
        body: "Voir mon SMARTview affiche votre carte Personne depuis les champs publics FLOQR, avec les mêmes Médias du profil que la page publique — pas des maquettes de club ou restaurant. Modifier mon SMART Summary change le résumé dans la langue du profil. Les maquettes club/restaurant sont dans Master Admin → Features → BOT DEE → SMARTviews. Pas de Places ni Yelp en direct."
      },
      "help-botdee-memory": {
        title: "Chats BOT DEE enregistrés",
        body: "Ouvrez Fonctionnalités et commandes → Mon BOT DEE pour enregistrer les chats après la pause, exporter ou supprimer l’historique. La pause de cinq minutes termine la session en direct. Si vous acceptez, BOT DEE conserve le chat. Les invités ne sont pas enregistrés. Mingl reste dans Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Ce que BOT DEE sait de moi",
        body: "Les faits enregistrés avec votre accord se trouvent dans Fonctionnalités et commandes → Mon BOT DEE. La liste est vide si la mémoire est désactivée ou vide. Exportez ou supprimez ici. BOT DEE n’enregistre jamais votre adresse IP. Mingl n’est pas copié."
      },
      "help-search-settings-appearance": {
        title: "Settings sur Search",
        body: "Sur l’écran Search, touchez Settings pour ouvrir Profile & Settings sur l’onglet Appearance — le Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green) s’y trouve. La tuile Settings utilise le même pack d’icônes chrome que les autres marques Search."
      },
      "help-club-website-feed": {
        title: "Flux pour le site du club",
        body: "Affichez votre page de club FLOQR publiée sur votre propre site. Appuyez sur « Générer la clé et les liens », puis collez le code iframe dans votre site ou donnez le lien JSON ou RSS à votre webmaster. Le flux montre les événements à venir, les DJ et le personnel mis en avant, la galerie et les coordonnées, selon vos réglages de page publique. Les photos du personnel n’apparaissent que si le consentement photo est confirmé. Générer une nouvelle clé désactive les anciens liens, y compris ceux du planning du personnel."
      },
      "help-featured-staff": {
        title: "Personnel mis en avant",
        body: "Cochez les membres du personnel à afficher sur la page publique du club. Pour chaque personne, touchez une de ses photos FLOQR ou choisissez « Importer depuis l’ordinateur ». Vous pouvez modifier le rôle affiché sous son nom. Appuyez sur « Save Public Profile » pour publier. Avant de publier des photos, obtenez l’accord de chaque personne et cochez la case de consentement photo."
      },
      "help-shoutout-recommendations": {
        title: "Recommandations ShoutOut",
        body: "Choisissez un style et un type d'événement, puis touchez « Improve My ShoutOut » pour obtenir des idées adaptées à votre modèle et à la taille de l'écran. Touchez une idée pour la placer dans votre message, puis modifiez-la si vous le souhaitez. « Use Past ShoutOut » reprend l'un de vos anciens messages."
      },
      "help-ai-recommendations": {
        title: "Recommandations IA",
        body: "Des idées écrites pour vous à partir du lieu, du type d'événement, de votre brouillon et de votre profil. Chaque idée respecte déjà le nombre de lignes et de caractères de l'écran choisi. Touchez-en une pour l'utiliser."
      },
      "help-trending-shoutouts": {
        title: "ShoutOuts tendance",
        body: "Des ShoutOuts populaires approuvés par FLOQR, en commençant par ceux qui correspondent à la musique de ce lieu. Touchez-en un pour l'utiliser."
      },
      "help-generic-shoutouts": {
        title: "ShoutOuts génériques",
        body: "Des idées prêtes à l'emploi pour les moments courants comme les anniversaires et les fêtes. Touchez-en une pour l'utiliser, puis personnalisez-la."
      },
      "help-beta-tester": {
        title: "Tests bêta",
        body: "Parfois FLOQR invite des clients à essayer de nouvelles fonctionnalités plus tôt. Si vous avez ouvert le lien depuis un e-mail, connectez-vous une fois sur FLOQR — vous revenez ici avec l’invitation. L’invitation arrive dans la Boîte de réception ; ouvrez-la en étant connecté au même compte. Lisez l’Accord de test bêta FloqR (QA / UAT non terminée, TEL QUEL), cochez les deux cases obligatoires (Accord et avertissement sur les transactions), puis J’accepte et je rejoins la bêta. Vous voyez une confirmation claire d’inscription et d’enregistrement du consentement. Seules les fonctionnalités choisies pour vous apparaissent ensuite dans la recherche avec l’étiquette Bêta. Elles peuvent changer ou être désactivées pendant les tests. Les invitations expirent après 7 jours et ne fonctionnent que pour le compte destinataire."
      },
      "help-beta-booking-disclaimer": {
        title: "Avertissement sur les transactions de réservation",
        body: "En tant que bêta-testeur FloqR, vous acceptez qu’il est difficile d’annuler des paiements pendant la bêta. Billets, réservations de table, entrées VIP et autres paiements sur les fonctions bêta sont définitifs et non remboursables par FloqMedia. Vous participez à vos risques. Les litiges d’entrée ou de paiement se règlent avec le lieu ou le processeur de paiement (p. ex. Stripe, Papi ou Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox contient les System Messages et les messages de support internes. La liste se charge d’abord pour afficher vos messages rapidement. Appuyez sur le bouton flottant New Message pour composer — saisissez un nom ou @username pour trouver un destinataire autorisé (Club Admin, CSR ou personnel approuvé). Le chat patron-à-patron reste dans Mingl après un Mingl mutuel. Ouvrir une invitation de shift ne confirme pas — examinez et Approve selected sur Work Calendar."
      },
      "help-location-search": {
        title: "Recherche selon votre position",
        body: "FLOQR affiche d'abord les événements et clubs les plus proches de vous, puis par nom. Si vous l'autorisez, FLOQR utilise la position de votre téléphone ou navigateur (GPS) ; sinon, votre ville est estimée à partir de votre connexion internet (IP). Saisissez un lieu, par exemple Clubs à Monaco, pour chercher ailleurs — les résultats commencent toujours par les plus proches de vous. Vous pouvez désactiver l'accès à la position dans les réglages de votre navigateur ou téléphone."
      },
      "help-welcome": {
        title: "Bienvenue sur FLOQR",
        body: "Connectez-vous avec Google, Microsoft, Facebook ou un mot de passe à usage unique (OTP). Un OTP est un code court que FLOQR envoie à votre e-mail, sur WhatsApp (monde entier) ou par SMS (numéros américains et canadiens uniquement). Saisissez le code en quelques minutes pour vous connecter — aucun mot de passe à retenir. Chaque code ne fonctionne qu'une fois. Ne partagez jamais votre code."
      },
      "help-ad-campaigns": {
        title: "Campagnes publicitaires",
        body: "Publiez une image de flyer ou une vidéo de 30 secondes maximum pour votre entreprise, votre club, votre groupe de promotion ou votre service (DJ, photographe, promoteur, FloqQ). Choisissez Inline (45 $ / 7 jours — écran de chargement de la recherche et pages des fonctions) ou Mingl Gist (25 $ / 7 jours — fil de stories), la durée et qui doit la voir (âge, genre, villes, centres d'intérêt). Payez par carte ou par abonnement mensuel ; les comptes approuvés peuvent payer sur facture. FLOQR vérifie chaque publicité payée avant diffusion et les publicités refusées sont remboursées. Mes publicités affiche le statut, les vues, les clics et votre facture."
      },
      "help-completed-shoutouts": {
        title: "ShoutOuts terminés",
        body: "Les ShoutOuts terminés sont les ShoutOuts approuvés par le club (et terminés) pour vos archives. Archiver déplace un ShoutOut de Terminés vers Archive avec texte et média compressés (s'il y en avait). Réutiliser ouvre Search avec le même texte. Enregistrer comme modèle apparaît seulement si l'arrière-plan du modèle est modifiable (IsModifiable). Les reçus payés restent dans FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "ShoutOuts archivés",
        body: "Archive stocke une copie compressée du texte et du média de votre ShoutOut terminé (s'il y avait un média) dans un stockage Firebase économique, et le retire de Terminés. Ouvrez Archive à tout moment. Réutiliser fonctionne aussi depuis Archive."
      },
      "botdee-ask-floqr": {
        title: "Demandez FloqR avec BOT DEE",
        body: "Demandez FloqR avec BOT DEE — appuyez sur la marque animée ou attendez l'invite, puis décrivez ce que vous voulez en mots simples. Produits : Mingl, RydR, BartR, ShoutOut, FloqCAST (superstar), clubs. Objectifs : dites « je veux pouvoir… » (par ex. devenir Club Admin) ou « make me a superstar » pour les étapes et les liens."
      },
      "help-soccer-jersey": {
        title: "Maillot de football ShoutOut",
        body: "Recherchez Football, Jersey ou un pays/club (Tanzanie, Chelsea). Chaque carte du kit photo est le dos LED que vous verrez sur ShoutOut — Football · Maillot · Pays ou Club. Tailles 96×48, 64×48, 64×32. Le nom et la marque à 2 caractères superposent le kit ; les nombres restent justifiés au centre."
      },
      "help-floqcast": {
        title: "Fais de moi une FloqCAST / superstar",
        body: "Choisissez un lieu → aperçu par caméra privée → payez 20 $ (Stripe pop-out) → Club Admin approuve dans la file d'attente FloqCAST → Go live sur le tableau FloqCAST. Comme un ShoutOut, mais en vidéo en direct. Les liens de prévisualisation utilisent des jetons secrets afin qu'ils ne puissent pas être devinés à partir de l'URL d'un club."
      },
      "help-floqcast-choose-venue": {
        title: "Choisir un lieu FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "SMARTpreview ShoutOut",
        body: "Quand vous lancez un ShoutOut dans le chat BOT DEE, BOT DEE utilise la liste d'entrées patrons de ce modèle. Le contexte du chat remplit le lieu, le texte du shoutout, les noms et les numéros. BOT DEE ne demande que les champs requis manquants, un à la fois — aucune phrase magique. Traditional a besoin d'un lieu et du texte du shoutout. Quand la liste est complète, ShoutOut SMARTpreview est prêt ; répondez throw it (ou skip extras) pour envoyer. @handle est optionnel sur Traditional. Photo, jersey, Football Intro, Heist name-only et Baller's Alert ont leurs propres champs ; les boards photo passent par compose. Un envoi FloqR ou tiers en une requête envoie encore lieu, texte du panneau et extras optionnels."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV depuis le chat BOT DEE",
        body: "Dites VIP reserV ou hold a VIP table at Aurelia dans BOT DEE. Nommez le club, la soirée et la table ou la zone. Mezzanine est une zone — BOT DEE liste V1–V4 et AURELIA SUITE. Puis hold it, I agree aux Terms, et payez si un dépôt est requis. BOT DEE ne prend jamais de numéros de carte. Rejoindre un Room SMARTview n’est pas un paiement."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview est le catalogue produits de BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema et Si-tube. Ouvrez Aperçu, Nouveautés, Parcours, Toutes les fonctions, Bientôt ou Passé/retiré. Le statut reste Production, Testing, Beta, or In development tant que la disponibilité n’est pas prouvée. Nouveautés reste vide jusqu’à l’approbation d’une version vérifiée. Ce n’est pas Room SMARTview ni Version SMARTview. Les plans ne sont jamais traités comme livrés. La page catalogue s’ouvre sans connexion Recherche. Close ferme la fiche produit."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview affiche Production, Testing, Beta, or In development lorsque les flags live, le déploiement Pages ou les dates de disponibilité patrons n’ont pas été vérifiés. Merged on est une heure de fusion de pull request, pas Available since. Released n’apparaît qu’avec une preuve de déploiement ou de disponibilité. Les lignes SAMPLE et les propos de conversation ne prouvent pas une version live."
      },
      "help-features-smartview-botdee": {
        title: "Demander à BOT DEE un produit",
        body: "Dans BOT DEE dites What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema ou When was VIP reserV implemented. BOT DEE répond depuis le catalogue Features avec des citations. Il admet Production, Testing, Beta, or In development et ne traitera pas un plan comme livré. Tapez Ver pour Version SMARTview. Tapez Open Room SMARTview pour une salle partagée. Ce sont d’autres cartes."
      },
      "help-vip-book-table": {
        title: "Réserver une table VIP (VIP reserV)",
        body: "VIP reserV explore le plan et réserve une table. Ouvrez VIP reserV depuis Recherche, choisissez Decades ou Lima Twist Club et une soirée, touchez une table verte, réservez 30 minutes, acceptez les Conditions et payez l’acompte avec FloqR Stripe. Bars et DJ non réservables. La marque VIP reserV n’est pas traduite. À Aurelia, utilisez Explore 3D walk-through pour la salle interactive (la réservation reste sur le plan 2D)."
      },
      "help-vip-choose-venue": {
        title: "Choisir un lieu VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club et Aurelia ont chacun un plan 2D publié ; Aurelia propose aussi Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Devenez un Club Admin",
        body: "Demandez un accès Club Admin, puis obtenez l'approbation du lieu."
      },
      "help-become-dj": {
        title: "Devenez un DJ",
        body: "Choisissez DJ comme votre rôle de service et associez-vous à des clubs."
      },
      "help-become-promoter": {
        title: "Devenez un Promoter",
        body: "Demandez un accès Promoter aux listes d'invités et aux campagnes."
      },
      "help-role-profiles": {
        title: "Présentation des profils de rôle",
        body: "Découvrez comment fonctionnent les rôles Club Admin, DJ, Promoter et d'accueil."
      },
      "help-staff-scheduling": {
        title: "Calendrier et planificateur",
        body: "Le calendrier Club Admin affiche les cartes Brouillon (violet), En attente (ambre), Confirmé (vert) et Ouvert/non pourvu — chacune avec un statut écrit, pas seulement une couleur. Scheduler est la grille personnes × jours pour brouillon/publication. Website ingest / publicVenueCalendar ne renvoie que les affectations Confirmées. Une pastille verte Paid this month s'affiche pour les Club Admins quand staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Abonnements aux notifications Club SMS et WhatsApp",
        body: "Club Admin → Notifications : Send test alert utilise les cases actuellement cochées. L'application (et Push) écrit un message système en FloqR Inbox. Le courrier électronique utilise les adresses d'administrateur du club. SMS et WhatsApp ont toujours besoin d'un abonnement payant et d'un téléphone d'alerte E.164. Pilule verte = Firebase abonnement 1 (pack prépayé de 10$) ; rouge = 0. Si Send test alert renvoie Authentication Error - invalid username, Firebase secret TWILIO_ACCOUNT_SID doit être le SID du compte commençant par AC (34 caractères) de console.twilio.com — pas le jeton d'authentification ni une clé API (SK)."
      },
      "help-club-sms-notification": {
        title: "Abonnement aux notifications SMS",
        body: "La pastille SMS est verte lorsque Firebase smsSubscribed vaut 1 (pack prépayé 10 $, 466 crédits, ni mensuel ni annuel). Rouge/clignotant signifie 0 — ouvrez ? et appuyez sur Subscribe $10. Les crédits restants et la date du dernier paiement sont dans cette aide. Décochez SMS et Save pour suspendre les alertes sans perdre le pack payé."
      },
      "help-club-whatsapp-notification": {
        title: "Abonnement aux notifications WhatsApp",
        body: "La pastille WhatsApp est verte lorsque Firebase whatsappSubscribed vaut 1 (pack prépayé 10 $, 233 crédits, ni mensuel ni annuel). Rouge/clignotant signifie 0 — ouvrez ? et appuyez sur Subscribe $10. Les crédits restants et la date du dernier paiement sont dans cette aide. Décochez WhatsApp et Save pour suspendre les alertes sans perdre le pack payé."
      },
      "help-schedule-message-templates": {
        title: "Modèles de messages de planning",
        body: "Club Admin → Notifications → Message templates. Ce sont des System Messages (Inbox / Email / SMS / WhatsApp), pas des ShoutOuts. Modifiez le titre et le texte pour New shift needs confirmation, Schedule update, Shift confirmed et Shift declined. Placeholders : {club} {role} {when} {link} {worker}. La boîte Inbox du travailleur utilise Review & confirm shift — jamais Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Confirmer les shifts assignés",
        body: "Les liens Inbox / Email / SMS ouvrent Work Calendar. Examinez chaque affectation en attente, cochez-la (ou Select all), puis Approve selected. Ouvrir le lien ne confirme pas. Seul le service member assigné peut approuver — un Club Admin ne peut pas confirmer à sa place."
      },
      "help-template-catalog-report": {
        title: "Rapport de catalogue de modèles",
        body: "Répertorie chaque ShoutOut type de modèle et les tailles de LED qu'il prend en charge (Is96x48, Is64x48, Is64x32). Un lieu ne propose un modèle que lorsqu'au moins un de ces indicateurs est 1 et que l'indicateur VenueSupports* correspondant est 1. Les modèles d'anniversaire/média partagé sont 1 sur 96×48, 64×48 et 64×32. 96×48 correspond à 3 lignes côte à côte ; 64×48 et 64×32 bouclent la photo puis le cri sur 3 lignes avec une carte FLOQR + poignée."
      },
      "help-club-display-screens": {
        title: "FLOQR écrans d'affichage",
        body: "Firebase clubLocations stocke VenueSupports96x48, VenueSupports64x48 et VenueSupports64x32 sous la forme 0 ou 1. Les modèles stockent Is96x48, Is64x48 et Is64x32 de la même manière. Un lieu ne répertorie un modèle que lorsqu'au moins une paire vaut 1. Les URL Xibo restent display.html?location=id et display2.html?location=id — la taille de l'écran n'est pas dans l'URL. Anniversaire est proposé dans les trois tailles (3 lignes côte à côte sur 96×48 ; boucle photo/cri sur 64×48 et 64×32). Le principal est display.html. Le secondaire est display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut Mur LED",
        body: "Les ShoutOut VIP sont transportés par des busboys sur le mur LED portatif DonPapi — tenus en l'air devant les clients avec le message crié sur l'écran central (nom du club en haut, bordure festonnée blanche brillante). Les LED de table (64×32) et les murs portraits (960×1900) restent pour les autres formats."
      },
      "help-staff-week-calendar": {
        title: "Planificateur",
        body: "Club Admin Scheduler est une grille de personnes × jours par semaine. Save shift ferme l'éditeur avec Schedule card successfully saved. Créez des brouillons, Publish schedule pour que les employés confirment en attente jusqu'à confirmation, Select shifts pour effectuer des suppressions multiples et Website ingest pour mettre les équipes publiées sur le site du club. Fenêtre de changement par défaut = club ouvert − 2 heures jusqu'à la fermeture + 1 heure."
      },
      "help-staff-schedule-user-guide": {
        title: "Guide de l'utilisateur de la planification du personnel",
        body: "Ouvrez le ? à côté de Planificateur dans Club Admin Planification. Créez des brouillons d'équipes, Publish schedule pour que les travailleurs confirment en attente → confirmé, puis Select shifts pour en supprimer plusieurs à la fois. Exemple : toutes les drafts du mercredi plus un jeton confirmé le jeudi."
      },
      "help-create-publish-schedule": {
        title: "Créer et publier un planning du personnel",
        body: "Ajoutez des équipes de brouillon sur la grille personnes × jours, examinez les puces, puis Publish schedule. Les travailleurs doivent confirmer avant qu'un quart de travail soit confirmé. BOT DEE : create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Supprimer plusieurs équipes planifiées ou brouillons",
        body: "Select shifts, mélangez les têtes de jour et les chips, puis Delete selected. Exemple : toutes les ébauches du mercredi plus une équipe confirmée du jeudi."
      },
      "help-staff-worksheet": {
        title: "Feuille de travail - Calendrier hebdomadaire du personnel",
        body: "Les militaires élus ouvrent Work Calendar dans Paramètres. Les liens de confirmation Inbox / Email / SMS atterrissent ici. Vérifiez les missions en attente, cochez chaque équipe (ou Select all), puis Approve selected — l'ouverture du message ne confirme pas. La grille hebdomadaire montre les quarts de travail publiés des collègues. Les brouillons restent en Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Tout le monde commence comme patron FLOQR. Dans My Profile & Settings, appuyez sur Elect to become a service member pour ouvrir cet onglet. Choisissez votre rôle (Waitress, DJ, Promoter, etc.), sélectionnez un ou plusieurs clubs, puis soumettez en bas de page.\n\nGuide des modèles de profil — les profils sociaux patron restent dans Médias publics. Chaque rôle de service a son modèle sur Mon profil (Patron, Promoter, DJ, Waitress, Bus Boys or Security, Venue Manager).\n\nApprobation Club Admin — chaque Club Admin approuve après votre envoi : Club Admin → Employee/Workers → Pending Worker Requests, ou Réviser et élire sur cet onglet."
      },
      "help-venue-website-ingest": {
        title: "Ingestion du site Web du club (API, RSS, iframe)",
        body: "Club Admin → Planification → Website ingest. Générez un secret (affiché une fois ; seul un hachage est stocké). Affichez les équipes publiées sur le site Web officiel du club avec JSON (?format=json&dataset=schedule|hours|profile|all), RSS ou un extrait iframe. Les brouillons, les e-mails et les numéros de téléphone des employés ne sont jamais inclus. Faites pivoter le secret s’il fuit."
      },
      "help-venue-hours-calendar": {
        title: "Horaires d'ouverture du lieu",
        body: "Sur le profil public du club, définissez les heures d'ouverture/fermeture hebdomadaires par défaut, puis ajoutez des remplacements de période pour les semaines spéciales sans perdre la valeur par défaut. La page du club public affiche une grille hebdomadaire du dimanche au samedi avec la plage de dates (par exemple du dimanche 9 au samedi 15 août 2026) et la coloration du calendrier. Les jours fériés à venir répertorient les heures d'ouverture et de fermeture et avertissent lorsqu'elles diffèrent du jour de semaine habituel. Staff Scheduling utilise l'ouverture − 2h jusqu'à la fermeture + 1h. La liste d'invités peut suggérer des soirées portes ouvertes."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin affectation du lieu",
        body: "Les 3 joueurs n'ouvrent le Venue Command Center que pour le club auquel ils sont affectés. L'ouverture de admin.html sans lieu n'est plus par défaut Zebbies. Les comptes de démonstration temp_clubadmin_N@floqr-demo.com correspondent à temp-democlub-N. Les administrateurs non attribués demandent une affectation à Master Admin."
      },
      "help-venue-command-center": {
        title: "Centre de commande du lieu",
        body: "Approuvez les ShoutOuts, suivez les performances du lieu et rapprochez l'activité de ce club."
      },
      "help-general-notifications": {
        title: "Notifications générales",
        body: "SOS2FA et d'autres messages du système FloqR suivent ces indicateurs tels que définis dans l'enregistrement de votre utilisateur. Les sites ou les membres de services indépendants spécifiques doivent s'abonner aux services Twilio payants SMS/WhatsApp"
      },
      "help-do-not-sell": {
        title: "Ne pas vendre ni partager",
        body: "Activez pour refuser la personnalisation par tags de profil. Les creatives house / tous publics peuvent rester. Global Privacy Control (GPC) active ceci automatiquement. Voir la Politique de confidentialite pour CCPA / CPRA."
      },
      "help-app-language": {
        title: "Langue de l'application",
        body: "Un nouveau visiteur dont la localisation internet est l'Espagne démarre FloqR en espagnol, et Preferred Language est défini sur Spanish. Les autres pays mappés suivent la même règle (une IP française démarre en français). Après la première visite, ce réglage et la langue enregistrée du profil l'emportent. Modifiez-le à tout moment dans My Profile → Language Settings. Les langues non prises en charge restent en anglais. Pour corriger les formulations pour tout le monde, Master Admin utilise Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Thème du site",
        body: "Bêta : basculez tout le site FLOQR entre Nightlife (néon), Traditional (charbon / blanc), Black Tiffany (noir + Tiffany), White/Black, Purple & White (violet/corail) et Black & Dark Green (noir + vert forêt). Couleurs, cartes, logo FloqR et chrome changent ensemble. isSiteChrome : 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Interrupteur dans My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Profil et paramètres",
        body: "Gérez votre profil, My Privacy, les notifications AI, les modèles ShoutOut, les médias publics, les ShoutOuts, les listes d’invités, FloqR Inbox et Mingl. Ouvrez Profil et paramètres pour les rôles, les outils vendeur et les options de compte."
      },
      "help-profile-account-type": {
        title: "Type de compte",
        body: "Personnel est le compte patron FloqR par défaut. Choisissez Professionnel seulement si vous avez besoin des campagnes publicitaires (annonces Inline ou Mingl Gist que Master Admin doit approuver). Vous restez un patron dans les deux cas. Professionnel affiche un champ nom d'entreprise et l'onglet Campagnes publicitaires."
      },
      "help-profile-height": {
        title: "Taille",
        body: "Choisissez d'abord ft ou m, puis saisissez votre taille dans cette unité. Pieds : 6'0\". Mètres : 1.78. Le mélange est bloqué — 1.78 ne peut pas être enregistré en ft, ni 6'0\" en m. Les États-Unis : ft par défaut. Tous les autres pays et une localisation internet hors USA : m. Vous pouvez toujours changer l'unité."
      },
      "help-profile-country": {
        title: "Pays",
        body: "Choisissez votre pays dans la liste. Les États-Unis d’abord, puis le Canada, puis les marchés mis en avant, puis les autres pays. La liste est dans la page pour que le profil s’ouvre vite. Le pays fixe l’indicatif mobile (+1 pour les États-Unis), l’unité de taille et ZIP ou code postal pour la prise en charge taxi."
      },
      "help-profile-mobile": {
        title: "Mobile",
        body: "Le mobile est obligatoire. FLOQR vous reconnaît avec ce numéro — un mobile signifie un compte. Le pays remplit l’indicatif, par exemple (+1) pour les États-Unis. Saisissez seulement le reste du numéro. Nous le stockons au format international (E.164) pour SMS et WhatsApp. S’il est déjà sur une autre connexion FLOQR, vous devrez utiliser ce compte au lieu d’en créer un second."
      },
      "help-taxi-pickup-address": {
        title: "Adresse de prise en charge taxi",
        body: "RydR a besoin d’un numéro de rue, d’un nom de rue, d’une ville, d’un État ou d’une province (pour les pays listés) et d’un ZIP ou code postal. Les résidents des États-Unis saisissent un ZIP (12345 ou 12345-6789). Le Canada et les autres pays, ou un lieu internet hors États-Unis, utilisent un code postal. FLOQR remplit le libellé d’après le pays du profil et l’IP. L’adresse reste privée — ce n’est pas un point Mingl public."
      },
      "help-floqr-handle": {
        title: "Identifiant FloqR / Mingl",
        body: "Identifiant FloqR / Mingl : lettres, chiffres, tirets bas (_) et tirets (-) uniquement. Pas d’espaces, d’emoji ni d’autres symboles. Affiché comme @your_handle sur les profils publics."
      },
      "help-prior-travels": {
        title: "Voyages précédents (ville ou pays)",
        body: "Listez les villes ou pays déjà visités, séparés par des virgules (Barcelone, Miami, Espagne). Utilisez de vrais noms de lieux — FLOQR suggère l’orthographe depuis un catalogue, puis Google AI Studio (Gemini) lorsque vous êtes connecté. C’est le datapoint voyage Mingl public si vous l’activez dans Confidentialité."
      },
      "help-future-travel": {
        title: "Destination future (ville ou pays)",
        body: "Listez les villes ou pays que vous voulez visiter ensuite, séparés par des virgules (Lisbonne, Japon). Entrez une ville ou un pays, pas un club ni un quartier. FLOQR suggère l’orthographe standard. Si le voyage est public dans Confidentialité, BOT DEE peut utiliser ces destinations comme les voyages précédents."
      },
      "help-onboarding": {
        title: "Intégration",
        body: "Intégration des clients/membres de service : demandez un accès Club Admin, DJ, Promoter ou un accès d'hospitalité. Les Master Admins peuvent également embarquer sur des sites."
      },
      "help-mingl-search": {
        title: "À propos de la recherche Mingl",
        body: "Recherchez des profils publics par intérêts communs, style de vie, musique, voyages, nourriture, événements, voitures, ville, nom d'utilisateur ou personne que vous souhaitez rencontrer."
      },
      "help-default-template": {
        title: "Modèle par défaut",
        body: "Classique noir et blanc Traditionnel gratuit. La carte montre un vrai aperçu LED à la taille d’écran principale du lieu (nom et dimension en haut ; description et tags en bas). Touchez Utiliser pour ouvrir l’éditeur. Cherchez ci-dessus les modèles publics, approuvés par le club et personnels par nom, description, tags ou popularité."
      },
      "help-botdee-template-search": {
        title: "Recherche de modèles",
        body: "Utilisez le champ loupe (même design que Search) pour trouver des modèles par nom, description, tags, sports, VIP, média ou popularité. Les résultats incluent les modèles FLOQR officiels, les fonds approuvés par le club et vos fonds personnels. Chaque carte est un vrai aperçu LED à la taille principale du lieu — Utiliser est la seule action."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Une intro de stade de 20 secondes pour quatre joueurs, à 30 $, proposée à Zebbies Garden DC, Heist Washington DC et Aurelia. Tapez « Football Intro » dans Recherche, choisissez l’un de ces lieux, puis importez quatre photos que vous avez le droit d’utiliser. Uniquement sur les écrans 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Exclusivité Heist Washington DC à 30 $. Votre message s’affiche 5 secondes devant la chambre forte ; puis la porte du coffre explose et des billets de 100 $ jaillissent derrière votre texte pendant 10 secondes. L’écran se termine sur le logo HEIST au-dessus de Washington DC, puis tout recommence. Tapez « Tengo muchos dólares » dans Recherche, puis saisissez seulement un nom ou choisissez un @pseudo Instagram / Mingl (14 max.). L’écran affiche le nom et tape « Tengo muchos dólares... I just did a heist! » lettre par lettre. Uniquement sur les écrans 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Exclusivité Aurelia à 30 $. Le chat Shiloh est assis à gauche de l’écran et votre ShoutOut brille en blanc sur le côté sombre, juste à côté. Les emoji sont les bienvenus. Tapez « Shiloh » dans Recherche, écrivez jusqu’à trois lignes courtes et ajoutez votre @pseudo si vous le souhaitez. S’affiche sur les tailles d’écran dont dispose Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — carte métal Baller's Express BUSINESS avec votre visage sous le casque. Téléversez ou prenez une photo. Gemini isole le sujet (contours approximatifs); zoomez/placez le visage. Casque, bordure et puce restent. Société optionnelle (max 18, MAJUSCULES; préréglage WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween à $15, dans tous les clubs. Le tableau ShoutOut classique sur trois lignes, dans un cimetière au clair de lune avec des citrouilles d'Halloween — les émojis sont les bienvenus. À la fin de chaque cycle, des fantômes blancs jaillissent d'une tombe et foncent vers le public, pendant que la Faucheuse se dresse et que des chauves-souris tourbillonnent. Tapez « Halloween » dans la recherche, écrivez jusqu'à trois lignes courtes et ajoutez votre @pseudo si vous le souhaitez. S'affiche sur les écrans 96×48, 64×48 et 64×32."
      },
      "help-club-template-repository": {
        title: "Les modèles de votre club",
        body: "Les modèles créés uniquement pour votre club apparaissent en premier avec la mention « Exclusif à » suivie du nom du lieu. Les modèles attribués sont ceux que les clients peuvent choisir dans votre club ; modifiez-les avec Attribuer ou Retirer le modèle. La recherche trouve un modèle même sans accent ou avec une petite faute de frappe."
      },
      "help-employee-network": {
        title: "Réseau des employés et du personnel",
        body: "Seules les personnes liées à ce club sont listées : personnel désigné ou approuvé ici, admins du club et personnel affilié à ce club. Pour donner un rôle à quelqu’un, saisissez son nom, son nom d’utilisateur ou son e-mail sous Attribuer un rôle à un client, appuyez sur Sélectionner à côté de la bonne personne, choisissez le rôle, puis appuyez sur Attribuer le rôle au client sélectionné et confirmez. La personne doit d’abord avoir un compte client FLOQR. Les serveurs, serveuses et bottle girls de la liste peuvent devenir représentants du service client (CSR)."
      },
      "help-template-tags": {
        title: "Tags des modèles",
        body: "Ajoutez des mots que les clients pourraient taper pour trouver un modèle dans votre lieu, comme soirée match ou anniversaire. Les Gestionnaires des modèles peuvent ajouter des tags. Les Administrateurs des modèles et les Club Admins peuvent aussi en retirer. Le Club Admin attribue ces rôles dans Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Aperçu d’un modèle",
        body: "Touchez Aperçu sur une carte de modèle pour le voir jouer sur un écran d’exemple avec du texte et des images inventés. Passez d’une taille d’écran à l’autre parmi celles du lieu. Votre ShoutOut affiche vos propres mots et photos."
      },
      "help-display-idle-default": {
        title: "Écran d’attente : Use ShoutOut @ lieu",
        body: "Quand aucun ShoutOut n’est diffusé, Display 1 affiche « Use ShoutOut @ » suivi du nom de votre lieu. Chaque ShoutOut approuvé passe 10 minutes, puis l’écran revient seul à ce message. La réinitialisation de l’affichage par défaut dans Club Admin le fait immédiatement."
      },
      "help-mingl-requests": {
        title: "Environ Mingl demandes",
        body: "Les demandes d'ami ou Mingl envoyées et reçues apparaissent ici. Les demandes restent sur la page Mingl principale ; conversations acceptées ouvertes dans Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "Journaux de livraison SMS et WhatsApp",
        body: "Club Admin → Marketing → Journaux SMS et WhatsApp affiche Twilio SMS et WhatsApp pour ce lieu (test marketing, alertes club). Les mêmes lignes apparaissent sous Master Admin → Twilio. Dry-run : secrets ou From manquants — rien n’a été livré et aucun crédit débité. Téléphones masqués."
      },
      "help-club-messaging-credit": {
        title: "Crédit SMS et WhatsApp",
        body: "Chaque pack à 10 $ finance 7,00 $ de capacité Twilio ; FloqR conserve 3,00 $ de marge plateforme. Pack SMS → 466 messages (≈ 0,015 $ SMS US tout compris). Pack WhatsApp → 233 messages (≈ 0,030 $ Twilio + Meta marketing). À 0, achetez un nouveau pack avant d’envoyer. Le déblocage SMS ops (10 $) inclut un pack SMS. Le service WhatsApp (10 $) inclut un pack WhatsApp. Calcul : 10 $ → 466 SMS ou 233 WhatsApp (7,00 $ Twilio / 3,00 $ FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Campagnes marketing",
        body: "Choisissez un modèle sectoriel, ajoutez images de fond et extras, modifiez le texte, puis enregistrez ou envoyez. L’envoi débite les crédits SMS ou WhatsApp depuis Crédit messagerie."
      },
      "help-club-in-app-marketing": {
        title: "Marketing in-app",
        body: "Publiez un flyer ou une vidéo de 30 secondes maximum au nom de votre club. Une fois payée et approuvée par FLOQR, elle s'affiche sur l'écran de chargement de la recherche, dans Mingl, RydR et sur d'autres écrans FLOQR. Publicateurs d'annonces du club permet à un membre de l'équipe de publier pour le club (rôle Club Ad Poster). Aucun crédit SMS nécessaire."
      },
      "help-public-media-sharing": {
        title: "Médias publics et partage",
        body: "Choisissez plusieurs images ou courtes vidéos à la fois, puis organisez leur ordre sur le profil public. Les profils acceptent jusqu'à 8 images et 2 courtes vidéos."
      },
      "help-vip-terms-consent": {
        title: "Conditions VIP reserV",
        body: "Après avoir retenu une table, ouvrez la page Conditions, lisez le texte, et acceptez une seule fois (marketing optionnel à part). Le consentement est enregistré avant FloqR Stripe Checkout — même schéma qu’un ShoutOut payant, puis reçu et pass."
      },
      "help-vip-door-pass": {
        title: "Pass porte VIP reserV",
        body: "Après confirmation de l’acompte, Mon profil → Réservations → Afficher le pass pour un jeton QR unique. Apportez une ID 21+. Le personnel utilise VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Enregistrement porte VIP reserV",
        body: "Les VIP Managers ouvrent VIP reserV Door pour ce soir. Scannez ou collez le jeton, confirmez ID 21+, enregistrez. No-show seulement après grâce. Un lien notify ne change pas le statut."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS de reçu VIP et rédaction des factures",
        body: "Les SMS de reçu passent uniquement par l’API Twilio Messages journalisée. Les numéros FLOQR-YYYYMMDD-… et VR-… restent lisibles dans les logs."
      },
      "help-vip-payment-collector": {
        title: "Collecteur de paiement VIP reserV et Club POS",
        body: "Préféré pour les clubs live avec Toast/SpotOn : Club POS — FLOQR réserve/maintient/carte ; le POS gère acompte, addition et dépenses. Alternatives : Club Stripe, FloqMedia Stripe (FloqR), ou moteur VIP + CSV. Aurelia (Demo Club) utilise FloqMedia Stripe par défaut — demandez à BOT DEE les étapes Master Admin et Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Statut isBooked des tables VIP dans Firestore",
        body: "Chaque club VIP onboardé a un doc Firestore par numéro de table et par soirée : clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. L’id du doc est le numéro imprimé (ex. T1, B3). Après réservation complète, isBooked = \"1\" et isBookedYes = \"yes\". Tables libres : \"0\" / \"no\". Les holds ne changent pas isBooked. Annulation → \"0\". getVipAvailability utilise isBooked comme statut de réservation. L’annulation remet toujours isBooked à \"0\" ; FloqMedia/Club Stripe peut rembourser le dépôt selon la politique du club."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Configurer FloqMedia Stripe pour Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) utilise FloqMedia Stripe (FloqR Checkout) comme collecteur d’acompte VIP par défaut — les patrons paient sur le Stripe plateforme FloqR, puis la table passe en réservée.\n\nÉtapes Master Admin :\n1) Ouvrir Master Admin → Features Mgmt → VIP reserV Payments.\n2) Vérifier que VIP Reservations est activé pour le réseau (Features & Services / Release Control si besoin).\n3) Seed / refresh des fournisseurs POS seulement si vous activez Club POS plus tard — inutile pour FloqMedia Stripe.\n4) Laisser Aurelia sur FloqMedia Stripe sauf besoin Club POS ou Club Stripe.\n5) Après les acomptes, ouvrir VIP reserV Payments → Network VIP billing pour les règlements / factures FloqR.\n\nÉtapes Club Admin (Aurelia) :\n1) Se connecter en temp_clubadmin_1@floqr-demo.com (OTP e-mail sur l’accueil) ou compte Club Admin Aurelia.\n2) Ouvrir Club Admin → VIP reserV (location=temp-democlub-1).\n3) Sous Payment collector, choisir FloqMedia Stripe (FloqR).\n4) Garder Require deposit before table is marked booked coché pour les démos.\n5) Enregistrer Save payment collector.\n6) Test : vip.html?location=temp-democlub-1 → retenir une table → Conditions → Payer l’acompte (carte test Stripe 4242…).\n7) Door / facturation : Open Door pour le check-in ; Refresh billing pour les relevés.\n\nNe choisissez pas Club POS pour les démos Aurelia sauf connexion sandbox Toast/SpotOn volontaire. FloqMedia, Stripe, ShoutOut et VIP reserV restent des marques non traduites."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio est la bibliothèque Master Admin pour SMARTstencils et SMARTbackgrounds. Les cartes Place SMARTview enregistrées sont à droite — cliquez pour l’assignation ou le contenu Place (alias, activités, sécurité). Brouillons : nom, assainisseur, SOS2FA et motif avant revue. Publier : sélectionner le brouillon en file, puis Publish (SOS2FA + motif). SMARTbackgrounds : SVG, JPEG, PNG ou WebP ; SMARTstencils en SVG."
      },
      "help-smartview-place-content": {
        title: "Contenu Place SMARTview",
        body: "Éditez smartViewPlaces pour une ville canonique. Alias, une ligne chacun — Monaco et Monte-Carlo partagent le même id ; Washington DC accepte DC, D.C. et District of Columbia. Activités (3–5 lignes) pour l’onglet Things BOT DEE ; texte Sécurité pour l’onglet Security. Enregistrer et publier avec SOS2FA + motif. Après publication, BOT DEE affiche Things et Security sur les requêtes ville seule."
      }
    },
    "de": {
      "help-smartvisuals-create": {
        title: "SMARTvisuals erstellen / bearbeiten",
        body: "Erstellen oder bearbeiten Sie einen SMARTstencil- oder SMARTbackground-Entwurf. Name ist Pflicht. SMARTstencils müssen SVG sein. SMARTbackgrounds akzeptieren SVG, JPEG, PNG oder WebP. Dateien werden serverseitig geprüft. Entwürfe erreichen Gäste erst nach geprüfter Veröffentlichung. Die Szene ist FLOQR-Illustration, kein Foto und kein offizielles Destinations- oder Fashion-Week-Zeichen."
      },
      "help-smartvisuals-notification": {
        title: "Mingl Room SMARTnotification",
        body: "Eine kompakte Mingl-Room-Einladung kann auf Search erscheinen, wenn Sie einen Zeitplan für eine BOT DEE-Room setzen oder ein Mingl-Freund Sie eingeladen hat. Der Host sieht die eigene geplante Room auf Search ohne die Cancun-Demo-Abfrage. Einladung ansehen öffnet Room SMARTview. Join Now geht zu BOT DEE, nicht Mingl-Chat. Nicht jetzt blendet die Karte in diesem Tab aus; Inbox behält Review BOT DEE invite. Die Cancun-Demo-Abfrage ist nur Studio. Kunst ist Illustration, kein Foto. Join-Now-Rooms ohne Zeitplan erscheinen nicht auf Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview mit SMARTvisuals",
        body: "Room SMARTview zeigt die Mingl-Einladung: Zeitplan, RSVP oder Live-Status und Join Now. Join Now auf Search öffnet BOT DEE (nicht Mingl-Chat) mit room= und t=. SMARTstencils und SMARTbackgrounds folgen dem autorisierten Room-Titel — Cancun Trip nutzt Reisekunst, kein echtes Cancun-Foto. Privater BOT DEE-Chat wählt nie die Kunst. Ein beschriftetes Ad darunter ist ein Muster aus diesen Tags. Leer bei privatem Chat oder Injektion; kein Live-Werber."
      },
      "help-scheduling-schedule-for": {
        title: "Mitarbeiterplanung",
        body: "Plane Schichten und Bookings und benachrichtige jede Person per Inbox, Email, SMS oder WhatsApp. Unter „Planen für“ wählst du, wessen Kalender du bearbeitest: „Mein DJ-Plan“ ist dein eigener Kalender, „Club“ zeigt die Clubs, die du verwaltest, und „Promo-Firma“ die Firmen, für die du promotest. Jeder Kalender hat sein eigenes Abo für 20 $/Monat. Schichten für dich erscheinen unter „Meine Einsätze“, wo du sie bestätigst oder ablehnst."
      },
      "help-staff-marketing-consent": {
        title: "Marketing-Einwilligung für Personal",
        body: "Wenn du dem Team einer Location oder eines Events beitrittst, musst du das Feld zur Marketing-Einwilligung anhaken. Damit dürfen diese Location oder dieser Veranstalter sowie deren Admins und Manager deinen FLOQR-Namen, deine Rolle und deine veröffentlichten Fotos und Videos auf ihren Websites, Flyern und in sozialen Medien (Instagram, Facebook, TikTok, YouTube und ähnliche) nutzen, ohne dich für jede Nutzung erneut zu fragen. Deine Telefonnummer und E-Mail dürfen sie nicht veröffentlichen. Du kannst jederzeit in Mein Profil im Tab Services und Service-Mitglieder widerrufen. Das stoppt neues Marketing; bereits gedruckte oder gepostete Materialien müssen nicht zurückgerufen werden. Club Admins sehen den Einwilligungsstatus jeder Person im Mitarbeiter- und Personalnetzwerk und bei Hervorgehobenes Personal."
      },
      "help-botdee-privacy-session": {
        title: "BOT DEE Datenschutz und Sitzung",
        body: "Die fünfminütige Pause beendet die Live-Sitzung. Sie löscht nicht diesen angemeldeten Chat, Erinnerungen oder Workflows. Optionale Kopien unter Mein Profil → Funktionen & Bestellungen → My BOT DEE bleiben. Gäste bleiben flüchtig. Mingl-Chats werden hier nie kopiert. Enter sendet; Umschalt+Enter beginnt eine neue Zeile. Name und Ton stellst du unter Mein Profil → My BOT DEE ein, nicht per Schaltfläche im Chat."
      },
      "help-botdee-place-search": {
        title: "BOT DEE nach FLOQR-Locations fragen",
        body: "Fragen Sie in einfachen Worten — Sushi-Restaurants in Washington DC, Clubs in DC oder einen Clubnamen. BOT DEE sucht nur onboardete FLOQR-Venues, nicht Google oder Yelp. Treffer öffnen eine kompakte Place SMARTview (Name, Kurztext, Bewertungen, Public-Page-Link) mit SMARTbackground — keinen Fotoschacht. Hey und Hi sind Begrüßungen — keine Venue-Suche. Miami oder let’s talk Miami hängt Miami Place SMARTview an, auch wenn Clubs gelistet sind. Eine Stadt mit VIP reserV (reservations in Miami) hängt Place SMARTview weiter neben der VIP-Karte an. Patron-Fotos und ShoutOut-Pitches bleiben weg, außer Sie haben danach gefragt. Ist noch nichts onboardet, sagt BOT DEE das. Place SMARTview = Workflow-Text, veröffentlichtes SMARTbackground und Tags. Tisch in einem Club in Milan während Milan Fashion Week startet VIP reserV. Ohne Absicht: zuerst die Karte, dann eine natürliche Zeile (keine internen Produktlabels). BOT DEE’s eigene Place-Zeile einfügen ist kein ShoutOut und kein VIP reserV. Nur reden: Don Papi the founder said humans like talking to bots. Die Reiter Dinge zu tun, Sicherheit und Pendeln zeigen nur, was FLOQR für den Ort oder die Stadt bereits veröffentlicht hat — Nächte, Alter und Kleidung sowie Adresse — und bleiben leer, wenn nichts veröffentlicht ist. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Chatte mit BOT DEE auf der BOT DEE-Seite in einfachen Worten: Events und Clubs, ShoutOut, Mingl, RydR, BartR, FloqCAST, dein Profil, Mitarbeiterpläne oder Club-Admin-Werkzeuge. Enter sendet die Nachricht; Umschalt+Enter beginnt eine neue Zeile. BOT DEE chattet wie ein Mensch (versuch How are you?) und sucht nur, wenn du fragst, wie man etwas in FLOQR macht. Wenn du angemeldet bist, behält BOT DEE diesen Chat beim Aktualisieren oder auf einem zweiten Handy, und nach der Pause den gespeicherten Verlauf fortsetzen. Die Pause löscht den Chat nicht. Antworten nutzen die Klassifizierung deines Kontos. Angemeldet sieht BOT DEE dieselben freiwillig öffentlichen Profildatenpunkte wie du (Musik, Essen, Reisen, Hobbys und der Rest von Privacy datapoint sharing) — niemals E-Mail, Telefon, Kartendaten oder GPS. Tippe unter dem Chatfeld auf Einstellungen für gespeicherte Chats und Erinnerungen. Tippe im Chat auf ein Foto, um es in einem eigenen Fenster zu öffnen. Schließen mit X oder Schließen, um den Chat wieder zu sehen. Das + oben rechts öffnet gespeicherte Chats und löscht sie nicht."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "SMARTview-Fehlerbehebung",
        body: "Leere Karte: Felder ausgeblendet oder blockiert. Speichern fehlgeschlagen: anmelden — Übersetzungen laufen auf dem Server. Ausstehend/Fehler: Quellsprache mit Label. Nur der Inhaber bearbeitet. Master-Admin-SMARTviews bleibt Mock; Places/Yelp aus. Theme folgt Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "SMARTsummary bleibt synchron",
        body: "Bearbeiten Sie Ihre SMARTsummary in der Standard-Profilsprache. Speichern ist sofort. Offene Karten und SMARTview aktualisieren sich aus demselben Datensatz. Übersetzungen laufen im Hintergrund und überschreiben keine neuere Bearbeitung. Wenn Sie das Profil verbergen, jemanden blockieren oder das Konto löschen, verschwinden die Karten. Gemini überschreibt Ihren Text nicht."
      },
      "help-botdee-smartcard-search": {
        title: "BOT DEE fragen, wer jemand ist",
        body: "„Who am I?“ öffnet Ihre SMARTview. „Who is …“, „What do you know of …“ oder „What about …“ plus Vorname, Nachname, Anzeigename, Mingl- oder FloqR-Handle oder ein Social-Handle (Instagram, TikTok, X). Treffer nur über diese Identitätsfelder — nicht über Bio, Likes, Getränke oder Genres. Ein Treffer öffnet eine People-SMARTview-Karte im Chat — keine Markdown-Liste und kein Fotogitter. Mehrere Treffer zeigen kompakte SMARTcards. Private, blockierte oder unveröffentlichte Profile erscheinen nicht — BOT DEE bestätigt nicht, ob das Konto existiert."
      },
      "help-botdee-smartcard": {
        title: "Personen-SMARTcards",
        body: "Wenn mehrere öffentliche FLOQR-Profile passen, zeigt BOT DEE kompakte Personen-SMARTcards im Chat: zuerst das Foto in voller Breite, dann Name und Handle, dann eine kompakte SMARTsummary ohne gepolsterte Box. Tippen öffnet die volle SMARTview — dasselbe Layout. Karten nutzen dasselbe öffentliche Profil und dieselbe SMARTsummary. Öffnen ruft Gemini nicht auf."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Geben Sie Ver, Vers oder Version ein — Groß- und Kleinschreibung spielt keine Rolle. BOT DEE zeigt die Versionskarte. Eine längere Frage wie „Was ist deine Version?“ zeigt ebenfalls diese Karte."
      },
      "help-botdee-version-smartview-status": {
        title: "Version-SMARTview-Status ist eine Live-Prüfung",
        body: "Der Dienststatus wird bei dieser Version-Anfrage geprüft: Functions und Package erreichbar und Gemini konfiguriert → Betriebsbereit; Functions und Package da, Gemini nicht konfiguriert → Eingeschränkt; Functions nicht in dieser Anfrage → Nicht verfügbar. Nie ein statisches Nicht geprüft. Das KI-Modell zeigt die konfigurierte Gemini-Modell-ID dieses Deployments, auch wenn dieser Zug nicht generiert. Frontend- und Backend-Stempel können sich unterscheiden; beide sind beschriftet. Master Admin sieht extra Diagnosen unter Technische Details — Gäste nicht."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Version-SMARTview-Reiter",
        body: "Übersicht beschreibt BOT DEE und öffnet Technische Details ohne den Chat zu verlassen. Neuigkeiten listet nur geprüfte BOT-DEE- und Gemini-Änderungen — nicht Master Admin, Beta-Tester-Werkzeuge oder andere FLOQR-Produkthinweise. Hilfe wiederholt den Befehl Ver / Vers / Version. Reiterwechsel oder Aufklappen behält den ungesendeten Entwurf und den Scroll. Die Karte nutzt Ihr Site Chrome — kein zweites Thema."
      },
      "help-botdee-session-popout": {
        title: "Room- und Place-Fenster",
        body: "Wenn BOT DEE ein Room SMARTview öffnet, füllt die Karte den Bildschirm und behält ihre eigenen Steuerelemente, darunter Jetzt beitreten, Einladen und den Reiseplan. Schließen bringt Sie nur zu diesem BOT DEE-Chat zurück. Der Composer bleibt unten in derselben Sitzung, mit denselben Nachrichten. Place SMARTview, People SMARTview und Version SMARTview bleiben im Verlauf und scrollen mit. Tippen Sie ein Place SMARTview an, damit diese Karte mit ihren Steuerelementen den Bildschirm füllt, lesen Sie sie, dann Schließen. Schließen setzt diese SMARTviews wieder in den Verlauf."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "Im BOT DEE-Chat sagen Sie Open Room SMARTview, Start a group chat oder planen Sie eine Cancun-Reise in einfachen Worten. Danach: Jetzt beitreten oder Zeitplan festlegen. Jetzt beitreten öffnet eine Mingl-Freunde-Session sofort und legt keine Karte auf Search. Zeitplan festlegen ist der Start der BOT DEE-Room — nicht Shared Itinerary — und schaltet Search SMARTnotification für Sie und eingeladene Mingl-Freunde ein. Nur Mingl-Freunde einladen — Host plus 7 Gäste. Gäste können auch einladen. Beitreten ist keine Zahlung und öffnet keine geteilte Rechnung. BOT DEE nimmt nie Kartennummern. Private BOT DEE-Nachrichten bleiben privat. Site Chrome folgt Appearance. Eine Live-Room bleibt offen, bis der Host End Room tippt, etwa vier Stunden nach dem Öffnen, oder alle etwa 15 Minuten weg sind. Die Pause des privaten BOT DEE-Chats ist getrennt."
      },
      "help-botdee-room-smartview-invite": {
        title: "Mingl-Freunde einladen",
        body: "Nach Confirm (Join Now oder Set a schedule) zeigt Invite nur deine Mingl-Freunde. Tippe einen Freund oder schreibe Invite lorna — Inbox erhält Review BOT DEE invite. Nach Invite sent bleiben Sie in diesem BOT DEE-Raum und schreiben dort — das ist der Gruppenchat. Sie tippen Inbox Review BOT DEE invite oder Search Join Now (botdee.html?room=, nie Mingl chat). Der Chip bleibt grau mit Invite sent — ein zweites Tippen sendet keine zweite Einladung. Das ist ein Room SMARTview-Befehl, kein VIP reserV und kein People SMARTview Invite. Kein öffentlicher Join-Link. Maximum Gastgeber plus 7. Gäste können weitere Mingl-Freunde einladen, bis der Gastgeber das abschaltet. Beitreten ist keine Zahlung. Ist ein Chip du selbst oder schon in der Sitzung, bleibt er mit Das sind Sie oder Schon in dieser Sitzung markiert und sendet keine zweite Einladung."
      },
      "help-botdee-room-smartview-join": {
        title: "Einer BOT DEE-Sitzung beitreten",
        body: "Öffne die Inbox-Einladung (Review BOT DEE invite) oder Search Join Now, angemeldet als der Mingl-Freund, dem sie gilt. Join Now öffnet BOT DEE (botdee.html?room=, nicht Mingl chat). Schreibe in diesem BOT DEE-Raum — das ist der Room SMARTview-Gruppenchat. Du und eingeladene Mingl-Freunde teilt ihn; Namen sehen Mitglieder. Falsches Konto, Ablauf oder Widerruf lehnt ab. Der Room ist nicht der Tab und genehmigt keine Zahlung. BOT DEE nimmt niemals Kartennummern."
      },
      "help-botdee-room-smartview-end": {
        title: "Room SMARTview beenden",
        body: "Nur der Host kann einen Room beenden. Beenden belastet niemanden und löscht keine privaten Chats anderer. Eine unbezahlte geteilte Rechnung muss zuerst bezahlt oder storniert werden. Eine Live-Room bleibt offen bis End Room, etwa vier Stunden nach dem Öffnen, oder bis alle etwa 15 Minuten weg sind. Die Pause des privaten BOT DEE-Chats ist kein Room-Logout. Ein Gast, der geht, beendet die Room nicht, solange der Host da ist."
      },
      "help-botdee-room-smartview-tab": {
        title: "Gemeinsamer Tab Room SMARTview",
        body: "Zuerst zustimmen. Dann eine Zeile hinzufügen. Als ein Zahler oder geteilt schließen. Nur bestätigende uids werden über FloqR Stripe belastet. Dem Room beitreten heißt nicht dem Tab beitreten. BOT DEE nimmt niemals Kartennummern. Club POS kommt später."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Wer zahlt",
        body: "Frage Who’s paying in Room SMARTview, um den Opt-in zu sehen. Niemand wird belastet, weil jemand buy gesagt hat. Die letzten vier der Karte bleiben auf dem Beleg des Zahlers."
      },
      "help-botdee-room-smartview-kick": {
        title: "Jemanden aus Room SMARTview entfernen",
        body: "Nur der Gastgeber kann einen Gast entfernen. Ein entfernter Freund liest keine weiteren Raumnachrichten. Eine Modellantwort kann niemanden kicken."
      },
      "help-botdee-room-smartview-share": {
        title: "In Room SMARTview teilen",
        body: "Share this conversation kopiert niemals deinen privaten BOT DEE-Thread. BOT DEE zeigt eine Vorschau ausgewählter teilbarer Fakten aus dieser Nachricht, als vorläufig markiert. Du kannst Fakten bearbeiten oder streichen. Profile und SMARTsummary bleiben draußen."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Jetzt beitreten oder Zeitplan festlegen",
        body: "Nach dem Room-SMARTview-Setup wählen Sie Jetzt beitreten oder Zeitplan festlegen. Jetzt beitreten öffnet die BOT DEE-Session sofort und legt keine Karte auf Search. Zeitplan festlegen ist der Start der BOT DEE-Room — nicht Shared Itinerary. Ein zukünftiger Zeitpunkt schaltet Search SMARTnotification nur für Sie und eingeladene Mingl-Freunde ein. Gäste sagen zu, bis die Room live ist; dann öffnet Join Now BOT DEE (nicht Mingl-Chat)."
      },
      "help-botdee-room-collab": {
        title: "Headless-Buchung in Room SMARTview teilen",
        body: "In einer Room SMARTview sehen alle die VIP reserV- oder ShoutOut-Auswahl des Gastgebers. Mitglieder stimmen Ja oder Nein. Hold it und Bezahlen bleiben beim Gastgeber — Beitreten und Abstimmen ist keine Zahlung. BOT DEE nimmt niemals Kartennummern. Stripe öffnet in einem Pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Room SMARTview-Gastgeber wählen",
        body: "Jeder in der Session kann Gastgeber sein. Nominiere dich oder ein anderes Mitglied. Ein Kandidat wird Gastgeber bei 60 % der aktuell beigetretenen Mitglieder (aufgerundet). Wenn der Gastgeber geht, wählen die übrigen einen neuen — der Room bleibt offen. Kick und End bleiben beim gewählten Gastgeber."
      },
      "help-botdee-smartview-review": {
        title: "SMARTsummary prüfen und korrigieren",
        body: "Gemini entwirft nur aus öffentlichen FLOQR-Feldern — nie bei jedem Öffnen. Falsche Fakten: Feld in der Profilsichtbarkeit ausblenden oder Summary selbst ändern. Ihr Text wird nicht überschrieben. Profilkonflikte verlangen Prüfung. Falsche Karten im Overlay melden."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview und Site Chrome",
        body: "People SMARTview nutzt das FLOQR Site Chrome des Betrachters (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Kein zweites Theme. Chrome-Wechsel aktualisiert die Karte, der Chat-Entwurf bleibt."
      },
      "help-botdee-smartview-categories": {
        title: "SMARTview-Kategorien",
        body: "Vier Tabs: Social, Dating, Dining, Zukünftige Reisen. Social startet bei Musik, dann Nightlife, Sport, Events. Tags nur Geteiltes — keine doppelten Überschriften, keine erfundenen Reisen oder Bewertungen. Künftige Reisen nur öffentlich markierte Ziele."
      },
      "help-botdee-smartview-media": {
        title: "SMARTview-Fotos und Videos",
        body: "Die Karte nutzt dasselbe Hero-Bild wie Ihre öffentliche FLOQR-Seite — das erste Profile-Media-Element (8 Fotos + 2 Videos). Tippen öffnet Fotos und Videos aus diesen öffentlichen Slots. Wischen oder Pfeile, dann X (oder Escape) zurück zum Chat und Entwurf."
      },
      "help-botdee-smartview-privacy": {
        title: "SMARTview-Datenschutz",
        body: "SMARTview zeigt nur Felder, die in FLOQR schon öffentlich sind. Keine Websuche. Dating nur mit Opt-in. Blenden Sie ein Feld in Mein Profil aus, verschwindet es. Blockierte Personen sehen die Karte nicht. Falsche Summaries im Overlay melden."
      },
      "help-botdee-smartview-translation": {
        title: "SMARTview-Übersetzung",
        body: "Ihre SMARTsummary wird in der Standard-Profilsprache gespeichert — das ist die Quelle, auch wenn es nicht Englisch ist. Nach dem Speichern reiht FLOQR eine Übersetzung für jede andere Sprache ein, einschließlich Englisch. Ein englischsprachiger Betrachter sieht die englische SMARTsummary, sobald der Job fertig ist. Bei ausstehend oder Fehler sehen Betrachter die Quellsprache klar gekennzeichnet — nie eine veraltete Übersetzung als aktuell."
      },
      "help-botdee-smartview-edit": {
        title: "SMARTsummary bearbeiten",
        body: "Nur Sie bearbeiten Ihre SMARTsummary in der Standard-Profilsprache. Speichern ist sofort. Übersetzungen laufen im Hintergrund. Gemini überschreibt Ihren Text nicht. Wenn sich das öffentliche Profil ändert, prüft FLOQR mit Ihnen statt zu ersetzen."
      },
      "help-floqr-oidc-floqmedia": {
        title: "FloqR-Konto für Spatial Studio",
        body: "Spatial Studio auf FloqMedia nutzt Ihr bestehendes FloqR-Konto. Es gibt keine FloqMedia-Anmeldung. Gastentwürfe bleiben im FloqMedia-Browser, bis Sie die Verknüpfung mit diesem FloqR-Konto bestätigen. FloqR stellt einen einmaligen Autorisierungscode (PKCE) aus. Zugriffstoken werden nicht in der Spatial-Projektdatei gespeichert."
      },
      "help-sinema-virtual-set": {
        title: "Si-nema virtuelles Set",
        body: "Si-nema lädt ein gewährtes FloqMedia Spatial Studio-Projekt als virtuelles Set. FloqR speichert nur Projekt-ID und angepinnte Revision — Fotos, Posen, Meshes und semantische Geometrie bleiben bei FloqMedia. Das erste FloqR-Szenenspeichern startet ein 48-Stunden-Fenster ab diesem Serverzeitstempel; spätere Speicherungen setzen ihn nicht zurück. Danach braucht es eine eigene Freigabe. Ein Videomodell kann diese Geometrie nicht exakt bewahren."
      },
      "help-sinema-stencils": {
        title: "Si-nema-Stencils",
        body: "Ein Si-nema-Stencil ist ein Ort, den Sie in Spatial Studio vermessen haben, gespeichert mit benannten Kameras wie apt_bedroom.cam_bedside. Veröffentlichen Sie eine Si-nema-Freigabe für das Projekt und wählen Sie dann im FloqR-Tab „Als Si-nema-Stencil speichern“. Si-nema speichert nur den Stencil-Tag, die Kameranamen und die fixierte Revision. Ihr Plan, Ihre Fotos und das 3D-Modell bleiben in Spatial Studio. Ein Raum mit geschätzter Größe bleibt als geschätzt markiert, bis Sie Maße hinzufügen. Si-nema ist in der Beta."
      },
      "help-sinema-cast-profile": {
        title: "Ihr Si-nema-Castprofil",
        body: "Ein Castprofil ist Ihr eigenes Abbild für Ihre Si-nema-Filme. Nur Sie können Ihres anlegen. Referenzfotos müssen eng anliegende Kleidung zeigen. Nackt- oder Unterwäschefotos werden abgelehnt. Geben Sie Ihre Größe und beliebige Körpermaße an, akzeptieren Sie die Einwilligung zur Nutzung Ihres Abbilds und bestätigen Sie, dass Sie mindestens 18 Jahre alt sind. Ihr Profil kann erst nach einer Altersprüfung mit Ausweis gefilmt werden. Sie können die Einwilligung jederzeit widerrufen; danach wird das Profil nicht mehr verwendet."
      },
      "help-sinema-ads-placements": {
        title: "Werbepausen und Produktplatzierung in Si-nema",
        body: "Werbepausen kommen nur dort, wo eine Szene endet. Eine Einstellung kann Plätze für Produktplatzierung enthalten, etwa eine Werbetafel, an der Sie vorbeigehen. Sie entscheiden für jeden Platz, ob eine bezahlte Marke erscheinen darf. Ein abgelehnter oder nicht verkaufter Platz zeigt eine fiktive Marke. Folgen mit bezahlter Platzierung zeigen einen Hinweis am Anfang und nach jeder Pause."
      },
      "help-sinema-ad-screens": {
        title: "Bildschirme in Ihrem Si-nema-Film",
        body: "Werbetafeln, LED-Trucks, Kaffeeanhänger, WindowAds, ShoutOut-Displays und LED-Poster in einem Si-nema-Stencil sind Bildschirmflächen. Wenn Sie eine bezahlte Marke auf einem Bildschirm erlauben, wird das freigegebene Video oder Bild der Marke nach der Aufnahme auf diesen Bildschirm gelegt, sodass es genau so aussieht, wie die Marke es freigegeben hat. Eine digitale Werbetafel kann bis zu drei Marken pro Szene wechseln. Andere Bildschirme zeigen eine Marke pro Szene. Ein abgelehnter oder nicht verkaufter Bildschirm zeigt eine fiktive Marke."
      },
      "help-botdee-privacy-assistant": {
        title: "BOT DEE Privacy Assistant",
        body: "Ändern Sie in Mein Profil, was andere FLOQR-Nutzer sehen — BOT DEE fügt keinen zweiten Öffentlich-Schalter hinzu. Falsche Web-Zuordnung können Sie widersprechen, ohne das Profil zu ändern. BOT DEE verspricht keine Löschung auf Drittseiten."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Jede Empfehlung kann Belege, Prüfdatum, Personalisierung und Sponsoring zeigen. Sie können BOT DEE bitten, diese Suche nicht zu personalisieren."
      },
      "help-botdee-research-library": {
        title: "BOT DEE Research Library",
        body: "Speichern Sie Orte und Karten, die Sie BOT DEE gefragt haben. Eine Google Place-ID ist keine Kopie von Fotos oder Bewertungen. Sie können aktualisieren oder löschen. Lizenzierte Caches bleiben aus, bis der Anbieter genehmigt ist."
      },
      "help-botdee-smartview": {
        title: "Mein SMARTview anzeigen",
        body: "Mein SMARTview zeigt Ihre Personenkarte aus öffentlichen FLOQR-Feldern, mit denselben Profile Media wie die öffentliche Seite — keine Club- oder Restaurant-Mocks. Meine SMART Summary bearbeiten ändert den Text in Ihrer Profilsprache. Gekennzeichnete Mock-Karten liegen unter Master Admin → Features → BOT DEE → SMARTviews. Kein Live-Places oder Yelp."
      },
      "help-botdee-memory": {
        title: "Gespeicherte BOT DEE-Chats",
        body: "Öffnen Sie Funktionen & Bestellungen → Mein BOT DEE, um Chats nach der Pause zu speichern, zu exportieren oder den Verlauf zu löschen. Die 5-Minuten-Pause beendet die Live-Sitzung. Mit Opt-in behält BOT DEE den Chat. Gäste werden nicht gespeichert. Mingl bleibt Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Was BOT DEE von mir weiß",
        body: "Mit Ihrer Zustimmung gespeicherte Fakten liegen unter Funktionen & Bestellungen → Mein BOT DEE. Die Liste ist leer, wenn die Erinnerung aus ist oder nichts gespeichert ist. Export oder Löschung hier. BOT DEE speichert keine IP-Adresse. Mingl wird nicht kopiert."
      },
      "help-search-settings-appearance": {
        title: "Settings auf Search",
        body: "Tippe auf dem Search-Bildschirm auf Settings, um Profile & Settings auf dem Tab Appearance zu öffnen — dort liegt Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Die Settings-Kachel nutzt dasselbe Chrome-Icon-Paket wie die anderen Search-Marken."
      },
      "help-club-website-feed": {
        title: "Feed für die Club-Website",
        body: "Zeige deine veröffentlichte FLOQR-Clubseite auf deiner eigenen Website. Tippe auf „Schlüssel und Links erzeugen“ und füge den iframe-Code in deine Website ein oder gib deinem Webadmin den JSON- oder RSS-Link. Der Feed zeigt kommende Events, hervorgehobene DJs und hervorgehobenes Personal, die Galerie und Kontaktdaten gemäß deinen Einstellungen für die öffentliche Seite. Fotos des Personals erscheinen nur, wenn die Foto-Einwilligung bestätigt ist. Ein neuer Schlüssel deaktiviert die alten Links, auch die Links zum Mitarbeiterplan."
      },
      "help-featured-staff": {
        title: "Hervorgehobenes Servicepersonal",
        body: "Hake das Personal an, das auf der öffentlichen Clubseite erscheinen soll. Tippe für jede Person auf eines ihrer FLOQR-Fotos oder wähle „Vom Computer hochladen“. Du kannst die Rolle unter dem Namen ändern. Tippe auf „Save Public Profile“, um zu veröffentlichen. Hole vor dem Veröffentlichen von Fotos die Zustimmung jeder Person ein und hake das Feld zur Foto-Einwilligung an."
      },
      "help-shoutout-recommendations": {
        title: "ShoutOut-Empfehlungen",
        body: "Wähle einen Stil und eine Veranstaltungsart und tippe dann auf „Improve My ShoutOut“, um Ideen zu erhalten, die zu deiner Vorlage und Displaygröße passen. Tippe auf eine Idee, um sie in deine Nachricht zu übernehmen, und bearbeite sie bei Bedarf. „Use Past ShoutOut“ holt eine deiner früheren Nachrichten zurück."
      },
      "help-ai-recommendations": {
        title: "KI-Empfehlungen",
        body: "Ideen, die für dich aus dem Veranstaltungsort, der Veranstaltungsart, deinem Entwurf und deinem Profil erstellt werden. Jede Idee passt bereits zu den Zeilen und Zeichen deines gewählten Displays. Tippe auf eine, um sie zu verwenden."
      },
      "help-trending-shoutouts": {
        title: "Angesagte ShoutOuts",
        body: "Beliebte, von FLOQR freigegebene ShoutOuts – zuerst die, die zur Musik dieses Ortes passen. Tippe auf einen, um ihn zu verwenden."
      },
      "help-generic-shoutouts": {
        title: "Allgemeine ShoutOuts",
        body: "Fertige Ideen für typische Anlässe wie Geburtstage und Feiern. Tippe auf eine, um sie zu verwenden, und passe sie dann an."
      },
      "help-beta-tester": {
        title: "Beta-Tests",
        body: "Manchmal lädt FLOQR Gäste ein, neue Funktionen früher zu testen. Wenn du den Link aus einer E-Mail geöffnet hast, melde dich einmal bei FLOQR an — du kehrst mit der Einladung hierher zurück. Die Einladung kommt in den Posteingang; öffne sie, während du mit demselben Konto angemeldet bist. Lies die FloqR-Beta-Testvereinbarung (QA / UAT noch nicht abgeschlossen, WIE BESEHEN), aktiviere beide Pflichtkästchen (Beta-Testvereinbarung und Hinweis zu Buchungstransaktionen) und tippe Ich stimme zu und trete der Beta bei. Du siehst eine klare Bestätigung, dass du beigetreten bist und die Zustimmung gespeichert wurde. In der Suche erscheinen nur die für dich gewählten Funktionen mit dem Label Beta. Sie können sich während des Tests ändern oder abgeschaltet werden. Einladungen laufen nach 7 Tagen ab und gelten nur für das empfangende Konto."
      },
      "help-beta-booking-disclaimer": {
        title: "Hinweis zu Buchungstransaktionen",
        body: "Als FloqR-Betatester akzeptierst du, dass Rückbuchungen in der Beta-Phase schwierig sind. Ticketverkäufe, Tischreservierungen, VIP-Eintritt und andere Zahlungen auf Beta-Funktionen sind endgültig und von FloqMedia nicht erstattungsfähig. Du nimmst auf eigenes Risiko teil. Streitigkeiten zu Eintritt oder Zahlung klärst du mit dem Venue oder dem Zahlungsanbieter (z. B. Stripe, Papi oder Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox enthält System Messages und interne Support-Nachrichten. Die Liste lädt zuerst, damit Nachrichten schnell erscheinen. Tippe auf den schwebenden New Message-Button zum Verfassen — gib einen Namen oder @username ein, um einen erlaubten Empfänger zu finden (Club Admin, CSR oder genehmigtes Personal). Patron-zu-Patron-Chat bleibt in Mingl nach gegenseitigem Mingl. Eine Schicht-Einladung zu öffnen bestätigt nicht — prüfe und tippe Approve selected im Work Calendar."
      },
      "help-location-search": {
        title: "Standortbezogene Suche",
        body: "FLOQR zeigt zuerst die Events und Clubs, die Ihnen am nächsten sind, danach nach Name. Wenn Sie es erlauben, nutzt FLOQR den Standort Ihres Telefons oder Browsers (GPS); sonst wird Ihre Stadt anhand Ihrer Internetverbindung (IP) geschätzt. Geben Sie einen Ort ein, z. B. Clubs in Monaco, um woanders zu suchen — auch dort stehen die nächstgelegenen zuerst. Den Standortzugriff können Sie in den Browser- oder Telefoneinstellungen deaktivieren."
      },
      "help-welcome": {
        title: "Willkommen bei FLOQR",
        body: "Melde dich mit Google, Microsoft, Facebook oder einem Einmalpasswort (OTP) an. Ein OTP ist ein kurzer Code, den FLOQR an deine E-Mail, per WhatsApp (weltweit) oder per SMS (nur Nummern aus den USA und Kanada) sendet. Gib den Code innerhalb weniger Minuten ein, um dich anzumelden — kein Passwort nötig. Jeder Code funktioniert nur einmal. Teile deinen Code niemals mit anderen."
      },
      "help-ad-campaigns": {
        title: "Werbekampagnen",
        body: "Veröffentliche ein Flyer-Bild oder ein Video bis 30 Sekunden für dein Unternehmen, deinen Club, deine Promotion-Gruppe oder deinen Service (DJ, Fotograf, Promoter, FloqQ). Wähle Inline (45 $ / 7 Tage — Ladebildschirm der Suche und Funktionsseiten) oder Mingl Gist (25 $ / 7 Tage — Story-Feed), die Laufzeit und wer die Anzeige sehen soll (Alter, Geschlecht, Städte, Interessen). Bezahle per Karte oder Monatsabo; freigegebene Konten können auf Rechnung zahlen. FLOQR prüft jede bezahlte Anzeige vor dem Start, abgelehnte Anzeigen werden erstattet. Unter Meine Anzeigen siehst du Status, Aufrufe, Klicks und deine Rechnung."
      },
      "help-completed-shoutouts": {
        title: "Abgeschlossene ShoutOuts",
        body: "Abgeschlossene ShoutOuts sind vom Club freigegebene (und beendete) ShoutOuts für Ihre Unterlagen. Archivieren verschiebt einen ShoutOut von Abgeschlossen nach Archive mit komprimiertem Text und Medien (falls vorhanden). Erneut verwenden öffnet Search mit demselben Text. Als Vorlage speichern erscheint nur, wenn der Vorlagenhintergrund änderbar ist (IsModifiable). Bezahlte Belege bleiben in FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "Archivierte ShoutOuts",
        body: "Archive speichert eine komprimierte Kopie Ihres abgeschlossenen ShoutOut-Texts und der Medien (falls vorhanden) in kostengünstigem Firebase-Speicher und entfernt sie aus Abgeschlossen. Öffnen Sie Archive jederzeit. Erneut verwenden funktioniert auch aus Archive."
      },
      "botdee-ask-floqr": {
        title: "Fragen Sie FloqR mit BOT DEE",
        body: "Fragen Sie FloqR mit BOT DEE – tippen Sie auf die animierte Markierung oder warten Sie auf die Aufforderung und geben Sie dann in einfachen Worten ein, was Sie möchten. Produkte: Mingl, RydR, BartR, ShoutOut, FloqCAST (Superstar), Keulen. Ziele: Sagen Sie „Ich möchte in der Lage sein…“ (z. B. ein Club Admin werden) oder „make me a superstar“ für Schritte und Links."
      },
      "help-soccer-jersey": {
        title: "Fußballtrikot ShoutOut",
        body: "Suchen Sie nach Fußball, Trikot oder einem Land/Verein (Tansania, Chelsea). Jede Foto-Kit-Karte ist die LED-Rückseite, die Sie auf ShoutOut sehen – Fußball · Trikot · Land oder Verein. Größen 96×48, 64×48, 64×32. Name und zweistellige Markierung liegen über dem Kit; Zahlen bleiben mittig ausgerichtet."
      },
      "help-floqcast": {
        title: "Mach mich zu einem FloqCAST/Superstar",
        body: "Wählen Sie einen Veranstaltungsort → private Kameravorschau → zahlen Sie 20 $ (5 Pop-out) → Club Admin Genehmigungen in der FloqCAST-Warteschlange → Go live auf der FloqCAST-Tafel. Wie ein ShoutOut, aber Live-Video. Vorschau-Links verwenden geheime Token, sodass sie nicht anhand einer Club-URL erraten werden können."
      },
      "help-floqcast-choose-venue": {
        title: "FloqCAST-Venue wählen",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "ShoutOut SMARTpreview",
        body: "Wenn Sie in BOT DEE einen ShoutOut werfen, nutzt BOT DEE die Patron-Eingabeliste dieser Vorlage. Chat-Kontext füllt Venue, ShoutOut-Text, Namen und Nummern. BOT DEE fragt nur fehlende Pflichtfelder, eines nach dem anderen — kein Zaubersatz. Traditional braucht Venue und ShoutOut-Text. Wenn die Liste voll ist, ist ShoutOut SMARTpreview bereit; antworten Sie throw it (oder skip extras). @handle ist bei Traditional optional. Foto, Jersey, Football Intro, Heist name-only und Baller's Alert haben eigene Pflichtfelder; Fotoboards bleiben Compose. Ein FloqR- oder Drittanbieter-One-Shot sendet Venue, Schildtext und optionale Extras in einer Anfrage."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV aus dem BOT DEE-Chat",
        body: "Sagen Sie VIP reserV oder hold a VIP table at Aurelia in BOT DEE. Nennen Sie Club, Abend und Tisch oder Bereich. Mezzanine ist ein Bereich — BOT DEE listet V1–V4 und AURELIA SUITE. Dann hold it, I agree zu Terms, und zahlen, wenn eine Kaution nötig ist. BOT DEE nimmt nie Kartennummern. Room SMARTview beitreten ist keine Zahlung."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview ist der Produktkatalog für BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema und Si-tube. Öffne Überblick, Neuigkeiten, Feature-Reise, Alle Features, Demnächst oder Vergangen/Retired. Der Status bleibt Production, Testing, Beta, or In development, bis Verfügbarkeit belegt ist. Neuigkeiten bleibt leer, bis ein Reviewer ein geprüftes Release freigibt. Das ist nicht Room SMARTview und nicht Version SMARTview. Pläne gelten nie als ausgeliefert. Die Katalogseite öffnet ohne Suche-Anmeldung. Close schließt das Produktdetail."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview zeigt Production, Testing, Beta, or In development, wenn Live-Flags, Pages-Rollout oder Patron-Verfügbarkeitsdaten nicht geprüft wurden. Merged on ist eine Pull-Request-Merge-Zeit, nicht Available since. Released erscheint nur mit Deploy- oder Verfügbarkeitsbeleg. SAMPLE-Zeilen und Gesprächsbehauptungen beweisen kein Live-Release."
      },
      "help-features-smartview-botdee": {
        title: "BOT DEE zu einem Produkt fragen",
        body: "Sage in BOT DEE What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema oder When was VIP reserV implemented. BOT DEE antwortet aus dem Features-Katalog mit Zitaten. Es gibt Production, Testing, Beta, or In development zu und behandelt einen Plan nicht als ausgeliefert. Tippe Ver für Version SMARTview. Tippe Open Room SMARTview für einen gemeinsamen Raum. Das sind andere Karten."
      },
      "help-vip-book-table": {
        title: "VIP-Tisch buchen (VIP reserV)",
        body: "VIP reserV zeigt den Saalplan und bucht Tische. Öffne VIP reserV aus der Suche, wähle Decades oder Lima Twist Club und einen Abend, tippe einen grünen Tisch, halte 30 Minuten, akzeptiere die AGB und zahle die Anzahlung mit FloqR Stripe. Bars und DJ nie buchbar. Marke VIP reserV wird nicht übersetzt. Bei Aurelia öffnen Sie Explore 3D walk-through für den interaktiven Raum (Buchung bleibt auf dem 2D-Plan)."
      },
      "help-vip-choose-venue": {
        title: "VIP reserV-Venue wählen",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club und Aurelia haben je einen veröffentlichten 2D-Plan; Aurelia bietet auch Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Werde ein Club Admin",
        body: "Fordern Sie Club Admin Zugang an und holen Sie dann die Genehmigung für den Veranstaltungsort ein."
      },
      "help-become-dj": {
        title: "Werde ein DJ",
        body: "Wählen Sie DJ als Ihre Servicerolle und verbinden Sie sich mit Clubs."
      },
      "help-become-promoter": {
        title: "Werde ein Promoter",
        body: "Fordern Sie Promoter Zugang für Gästelisten und Kampagnen an."
      },
      "help-role-profiles": {
        title: "Übersicht über Rollenprofile",
        body: "Sehen Sie, wie die Rollen Club Admin, DJ, Promoter und Gastgewerbe funktionieren."
      },
      "help-staff-scheduling": {
        title: "Kalender und Terminplaner",
        body: "Club Admin Der Kalender zeigt Karten „Entwurf“ (lila), „Ausstehend“ (gelb), „Bestätigt“ (grün) und „Offen/unausgefüllt“ an – jeweils mit einem geschriebenen Status, nicht nur mit Farbe. Der Planer ist das Personen × Tage-Entwurfs-/Veröffentlichungsraster. Website ingest / publicVenueCalendar gibt nur bestätigte Aufgaben zurück. Eine grüne „Diesen Monat bezahlt“-Pille wird für Club Admins angezeigt, wenn staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Benachrichtigungsabonnements für Club SMS und WhatsApp",
        body: "Club Admin → Benachrichtigungen: Send test alert verwendet die aktuell aktivierten Kästchen. In-App (und Push) schreibt eine Systemnachricht in FloqR Inbox. Für E-Mails werden Club-Administratoradressen verwendet. SMS und WhatsApp benötigen weiterhin ein kostenpflichtiges Abonnement sowie ein Alarmierungstelefon für E.164. Grüne Pille = Firebase Abonnement 1 (Prepaid-Paket im Wert von 10 $); rot = 0. Wenn Send test alert Authentication Error - invalid username zurückgibt, muss Firebase Secret TWILIO_ACCOUNT_SID die Konto-SID beginnend mit AC (34 Zeichen) von console.twilio.com sein – nicht das Auth-Token und kein API-Schlüssel (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS Benachrichtigungsabonnement",
        body: "Die SMS-Pille ist grün, wenn Firebase smsSubscribed 1 ist (Prepaid-$10-Packung, 466 Credits, nicht monatlich oder jährlich). Rot/Blinken bedeutet 0 – offen? und tippen Sie auf Subscribe $10. Die verbleibenden Credits und das Datum der letzten Zahlung finden Sie in dieser Hilfe. Deaktivieren Sie SMS und „Speichern“, um Benachrichtigungen anzuhalten, ohne das kostenpflichtige Paket zu verlieren."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp Benachrichtigungsabonnement",
        body: "Die WhatsApp-Pille ist grün, wenn Firebase whatsappSubscribed 1 ist (Prepaid-$10-Packung, 233 Credits, nicht monatlich oder jährlich). Rot/Blinken bedeutet 0 – offen? und tippen Sie auf Subscribe $10. Die verbleibenden Credits und das Datum der letzten Zahlung finden Sie in dieser Hilfe. Deaktivieren Sie WhatsApp und „Speichern“, um Benachrichtigungen anzuhalten, ohne das kostenpflichtige Paket zu verlieren."
      },
      "help-schedule-message-templates": {
        title: "Planen Sie Nachrichtenvorlagen",
        body: "Club Admin → Benachrichtigungen → Message templates. Dies sind Systemnachrichten (Inbox / E-Mail / SMS / WhatsApp), nicht ShoutOuts. Titel und Text für New shift needs confirmation bearbeiten, Zeitplan aktualisieren, Schicht bestätigt und Schicht abgelehnt. Platzhalter: {club} {role} {when} {link} {worker}. Der Posteingang des Mitarbeiters verwendet Review & confirm shift – niemals Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Bestätigen Sie zugewiesene Schichten",
        body: "Inbox / E-Mail / SMS Links öffnen Work Calendar. Schauen Sie sich jede ausstehende Aufgabe an, kreuzen Sie sie an (oder Select all) und dann Approve selected. Das Öffnen des Links führt zu keiner Bestätigung. Nur der zugewiesene Servicemitarbeiter kann genehmigen – Club Admin kann nicht in seinem Namen bestätigen."
      },
      "help-template-catalog-report": {
        title: "Vorlagenkatalogbericht",
        body: "Listet jeden ShoutOut-Vorlagentyp und die unterstützten LED-Größen auf (Is96x48, Is64x48, Is64x32). Ein Veranstaltungsort bietet nur dann eine Vorlage an, wenn mindestens eines dieser Flags 1 ist und das entsprechende VenueSupports*-Flag 1 ist. Geburtstags-/Split-Media-Vorlagen sind 1 auf 96×48, 64×48 und 64×32. 96×48 ist 3-zeilig nebeneinander; 64×48 und 64×32 Schleife des Fotos, dann der 3-zeilige Shoutout mit einer FLOQR + Handle-Karte."
      },
      "help-club-display-screens": {
        title: "FLOQR Anzeigebildschirme",
        body: "Firebase clubLocations speichert VenueSupports96x48, VenueSupports64x48 und VenueSupports64x32 als 0 oder 1. templates speichert Is96x48, Is64x48 und Is64x32 auf die gleiche Weise. Ein Veranstaltungsort listet nur dann eine Vorlage auf, wenn mindestens ein Paar 1 ist. Xibo-URLs bleiben display.html?location=id und display2.html?location=id – die Bildschirmgröße ist nicht in der URL enthalten. „Geburtstag“ wird in allen drei Größen angeboten (dreizeilig nebeneinander auf 96×48; Foto-/Shoutout-Schleife auf 64×48 und 64×32). Primär ist display.html. Sekundär ist display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut LED-Wand",
        body: "VIP-Fans werden von Busboys auf der tragbaren DonPapi-LED-Wand getragen – sie werden vor den Gästen in die Luft gehalten, mit der Shoutout-Botschaft auf dem mittleren Bildschirm (Clubname oben, leuchtend weißer Wellenrand). Für andere Formate bleiben Tisch-LEDs (64×32) und Hochformatwände (960×1900) übrig."
      },
      "help-staff-week-calendar": {
        title: "Planer",
        body: "Club Admin Scheduler ist ein Personen-×-Tage-Wochen-Raster. Save shift schließt den Editor mit Schedule card successfully saved. Erstellen Sie Entwürfe, Publish schedule, damit die Mitarbeiter die ausstehenden Arbeiten bis zur Bestätigung bestätigen, Select shifts, um sie mehrfach zu löschen, und Website ingest, um veröffentlichte Schichten auf der Club-Website zu veröffentlichen. Standardmäßiges Schichtfenster = geöffneter Club – 2 Stunden bis Schließung + 1 Stunde."
      },
      "help-staff-schedule-user-guide": {
        title: "Benutzerhandbuch zur Personalplanung",
        body: "Öffnen Sie das ? neben Scheduler auf Club Admin Scheduling. Erstellen Sie Entwurfsschichten, Publish schedule, damit die Mitarbeiter ausstehend→bestätigt bestätigen, und dann Select shifts, um mehrere auf einmal zu löschen. Beispiel: alle Mittwochs-Drafts plus ein am Donnerstag bestätigter Chip."
      },
      "help-create-publish-schedule": {
        title: "Erstellen und veröffentlichen Sie einen Personalplan",
        body: "Fügen Sie Entwurfsschichten im Raster „Personen × Tage“ hinzu, überprüfen Sie die Chips und dann Publish schedule. Arbeiter müssen bestätigen, bevor eine Schicht bestätigt wird. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Löschen Sie mehrere geplante oder Entwurfsschichten",
        body: "Select shifts, Tagesköpfe und Chips mischen, dann Delete selected. Beispiel: alle Entwürfe am Mittwoch plus eine bestätigte Schicht am Donnerstag."
      },
      "help-staff-worksheet": {
        title: "Arbeitsblatt – Wöchentlicher Personalkalender",
        body: "Ausgewählte Servicemitglieder öffnen Work Calendar in den Einstellungen. Inbox / E-Mail / SMS Bestätigungslinks landen hier. Überprüfen Sie ausstehende Aufgaben, kreuzen Sie jede Schicht an (oder Select all) und dann Approve selected – das Öffnen der Nachricht führt nicht zu einer Bestätigung. Das Wochenraster zeigt veröffentlichte Kollegenschichten. Entwürfe bleiben in Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Alle beginnen als FLOQR-Patron. In My Profile & Settings tippen Sie Elect to become a service member. Wählen Sie Ihre Service-Rolle, Clubs, und senden Sie unten auf der Seite.\n\nProfilvorlagen-Leitfaden — Patron-Sozialprofile bleiben unter Öffentliche Medien. Service-Rollen nutzen eigene Vorlagen auf Mein Profil.\n\nClub-Admin-Genehmigung — Club Admin → Employee/Workers → Pending Worker Requests, oder Prüfen und wählen auf diesem Tab."
      },
      "help-venue-website-ingest": {
        title: "Aufnahme der Club-Website (API, RSS, Iframe)",
        body: "Club Admin → Terminplanung → Website ingest. Generieren Sie ein Geheimnis (wird einmal angezeigt; es wird nur ein Hash gespeichert). Ziehen Sie veröffentlichte Personalschichten mit JSON (?format=json&dataset=schedule|hours|profile|all), RSS oder einem Iframe-Snippet auf die offizielle Club-Website. Entwürfe, E-Mail-Adressen des Mitarbeiters und Telefonnummern sind niemals enthalten. Drehen Sie das Geheimnis, wenn es ausläuft."
      },
      "help-venue-hours-calendar": {
        title: "Öffnungszeiten des Veranstaltungsortes",
        body: "Legen Sie im öffentlichen Profil des Clubs die standardmäßigen wöchentlichen Öffnungs-/Schließzeiten fest und fügen Sie dann Periodenüberschreibungen für besondere Wochen hinzu, ohne die Standardeinstellung zu verlieren. Die öffentliche Clubseite zeigt ein So-Sa-Wochenraster mit dem Datumsbereich (z. B. So, 9. – Sa, 15. August 2026) und Kalenderfarben. Anstehende Feiertage listen die Öffnungs-/Schließzeiten auf und weisen Sie darauf hin, wenn diese vom üblichen Wochentag abweichen. Die Personaleinsatzplanung verwendet Öffnungszeit − 2 Stunden bis Schließungszeit + 1 Stunde. Die Gästeliste kann Ihnen Abende der offenen Tür vorschlagen."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin Veranstaltungsortzuweisung",
        body: "Club Admins öffnen das Venue Command Center nur für einen Club, dem sie zugewiesen sind. Beim Öffnen von admin.html ohne Veranstaltungsort wird nicht mehr standardmäßig Zebbies verwendet. Demokonten temp_clubadmin_N@floqr-demo.com sind temp-democlub-N zugeordnet. Nicht zugewiesene Administratoren beantragen eine Zuweisung ab Master Admin."
      },
      "help-venue-command-center": {
        title: "Venue Command Center",
        body: "ShoutOuts freigeben, Venue-Leistung prüfen und Kontoaktivität für diesen Standort abstimmen."
      },
      "help-general-notifications": {
        title: "Allgemeine Benachrichtigungen",
        body: "SOS2FA und andere FloqR-Systemmeldungen folgen diesen Flags, die in einem Benutzerdatensatz Ihres Benutzers festgelegt sind. Veranstaltungsorte oder bestimmte unabhängige Servicemitglieder müssen kostenpflichtige Twilio-Dienste für SMS/WhatsApp abonnieren"
      },
      "help-do-not-sell": {
        title: "Nicht verkaufen oder teilen",
        body: "Aktivieren Sie dies, um personalisierte Anzeigen anhand von Profil-Tags abzulehnen. House- und All-Audience-Creatives konnen weiterhin erscheinen. Global Privacy Control (GPC) setzt dies automatisch. Details in der Datenschutzrichtlinie (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "App-Sprache",
        body: "Ein neuer Besucher mit spanischem Internetstandort startet FloqR auf Spanisch, und Preferred Language wird auf Spanish gesetzt. Andere zugeordnete Länder folgen derselben Regel (eine französische IP startet auf Französisch). Nach dem ersten Besuch gewinnen diese Einstellung und deine gespeicherte Profilsprache. Ändere sie jederzeit unter My Profile → Language Settings. Nicht unterstützte Sprachen bleiben auf Englisch. Um Formulierungen für alle zu korrigieren, nutzt Master Admin Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Site-Theme",
        body: "Beta: Wechsle die gesamte FLOQR-Site zwischen Nightlife (Neon), Traditional (Anthrazit / Weiß), Black Tiffany (Schwarz + Tiffany), White/Black, Purple & White (Violett/Koralle) und Black & Dark Green (Schwarz + Waldgrün). Farben, Karten, FloqR-Wortmarke und Chrome ändern sich gemeinsam. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Schalter unter My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Profil & Einstellungen",
        body: "Verwalte dein Profil, My Privacy, AI-Benachrichtigungen, ShoutOut-Vorlagen, öffentliche Medien, ShoutOuts, Gästelisten, FloqR Inbox und Mingl. Öffne Profil & Einstellungen für Rollen, Verkäufer-Tools und Kontooptionen."
      },
      "help-profile-account-type": {
        title: "Kontotyp",
        body: "Privat ist das Standard-FloqR-Patron-Konto. Wählen Sie Geschäftlich nur, wenn Sie Werbekampagnen brauchen (Inline- oder Mingl-Gist-Anzeigen, die Master Admin freigeben muss). Sie bleiben in beiden Fällen Patron. Geschäftlich zeigt ein Firmennamensfeld und den Tab Werbekampagnen."
      },
      "help-profile-height": {
        title: "Größe",
        body: "Wählen Sie zuerst ft oder m, dann geben Sie die Größe in dieser Einheit ein. Fuß: 6'0\". Meter: 1.78. Mischen ist gesperrt — 1.78 nicht als ft, 6'0\" nicht als m. Die USA starten mit ft. Alle anderen Länder und ein nicht-US-Internetstandort mit m. Die Einheit lässt sich weiter wechseln."
      },
      "help-profile-country": {
        title: "Land",
        body: "Wählen Sie Ihr Land aus der Liste. Zuerst die Vereinigten Staaten, dann Kanada, dann die hervorgehobenen Märkte, dann alle anderen. Die Liste liegt auf dieser Seite, damit das Profil schnell lädt. Das Land setzt die Mobilvorwahl (+1 für die USA), die Größen-Vorgabe und ZIP oder Postleitzahl für die Taxi-Abholung."
      },
      "help-profile-mobile": {
        title: "Mobil",
        body: "Mobilnummer ist Pflicht. FLOQR erkennt Sie an dieser Nummer — eine Mobilnummer bedeutet ein Konto. Das Land füllt die Vorwahl, zum Beispiel (+1) für die Vereinigten Staaten. Geben Sie nur den Rest der Nummer ein. Wir speichern sie international (E.164), damit SMS und WhatsApp ankommen. Ist die Nummer schon bei einer anderen FLOQR-Anmeldung, müssen Sie dieses Konto nutzen statt ein zweites anzulegen."
      },
      "help-taxi-pickup-address": {
        title: "Taxi-Abholadresse",
        body: "RydR braucht Hausnummer, Straßenname, Stadt, Bundesland oder Provinz (für die genannten Länder) und ZIP oder Postleitzahl. US-Bewohner geben eine ZIP ein (12345 oder 12345-6789). Kanada und andere Länder oder ein nicht-US-Internetstandort nutzen eine Postleitzahl. FLOQR füllt die Beschriftung aus Profilland und IP. Die Adresse bleibt privat — kein öffentlicher Mingl-Datenpunkt."
      },
      "help-floqr-handle": {
        title: "FloqR- / Mingl-Handle",
        body: "FloqR- / Mingl-Handle: nur Buchstaben, Zahlen, Unterstriche (_) und Bindestriche (-). Keine Leerzeichen, Emojis oder andere Zeichen. Auf öffentlichen Profilen als @your_handle angezeigt."
      },
      "help-prior-travels": {
        title: "Frühere Reisen (Stadt oder Land)",
        body: "Listen Sie bereits besuchte Städte oder Länder kommagetrennt (Barcelona, Miami, Spanien). Echte Ortsnamen — FLOQR schlägt Schreibweisen aus einem Katalog vor, dann Google AI Studio (Gemini), wenn Sie angemeldet sind. Das ist der öffentliche Mingl-Reisedatenpunkt, wenn Sie ihn unter Datenschutz freigeben."
      },
      "help-future-travel": {
        title: "Nächstes Reiseziel (Stadt oder Land)",
        body: "Listen Sie Städte oder Länder, die Sie als Nächstes besuchen möchten, kommagetrennt (Lissabon, Japan). Stadt oder Land, kein Club und kein Stadtteil. FLOQR schlägt die Standardschreibweise vor. Wenn Reisen unter Datenschutz öffentlich sind, kann BOT DEE diese Ziele wie frühere Reisen nutzen."
      },
      "help-onboarding": {
        title: "Onboarding",
        body: "Onboarding von Gönnern/Service-Mitgliedern – Fordern Sie Club Admin, DJ, Promoter oder Hospitality-Zugang an. Master Admins können auch Veranstaltungsorte an Bord nehmen."
      },
      "help-mingl-search": {
        title: "Etwa Mingl Suche",
        body: "Durchsuchen Sie öffentliche Profile nach gemeinsamen Interessen, Lebensstil, Musik, Reisen, Essen, Veranstaltungen, Autos, Stadt, Benutzername oder wem Sie treffen möchten."
      },
      "help-default-template": {
        title: "Standardvorlage",
        body: "Kostenloses klassisches Schwarz-Weiß Traditional. Die Karte zeigt eine echte LED-Vorschau in der primären Displaygröße des Ortes (Name und Maß oben; Beschreibung und Tags unten). Tippe auf Verwenden für den Editor. Suche oben nach öffentlichen, club-freigegebenen und persönlichen Vorlagen nach Name, Beschreibung, Tags oder Beliebtheit."
      },
      "help-botdee-template-search": {
        title: "Vorlagensuche",
        body: "Nutze das Suchlinsen-Feld (gleiches Design wie Search), um Vorlagen nach Name, Beschreibung, Tags, Sport, VIP, Medien oder Beliebtheit zu finden. Ergebnisse umfassen offizielle FLOQR-Vorlagen, club-freigegebene Hintergründe und deine persönlichen. Jede Karte ist eine echte LED-Vorschau in der primären Größe — Verwenden ist die einzige Aktion."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Ein 20-sekündiges Stadion-Intro für vier Spieler für 30 $, verfügbar bei Zebbies Garden DC, Heist Washington DC und Aurelia. Gib „Football Intro“ in der Suche ein, wähle eine dieser Locations und lade vier Fotos hoch, für die du die Erlaubnis hast. Nur auf 96×48-Displays."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Exklusiv bei Heist Washington DC für 30 $. Deine Nachricht läuft 5 Sekunden vor dem Tresorraum; dann fliegt die Tresortür auf und 100-$-Scheine wirbeln 10 Sekunden lang hinter deinem Text. Zum Schluss zeigt die Anzeige das HEIST-Logo über Washington DC, dann beginnt alles von vorn. Gib „Tengo muchos dólares“ in der Suche ein und trage nur einen Namen ein oder wähle ein @Instagram- / @Mingl-Handle (max. 14). Die Anzeige zeigt den Namen und tippt „Tengo muchos dólares... I just did a heist!“ Buchstabe für Buchstabe. Nur auf 96×48-Displays."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Exklusiv bei Aurelia für 30 $. Die Katze Shiloh sitzt links auf der Anzeige, und dein ShoutOut leuchtet weiß auf der dunklen Seite neben ihr. Emojis sind willkommen. Gib „Shiloh“ in der Suche ein, schreib bis zu drei kurze Zeilen und füge auf Wunsch dein @Handle hinzu. Läuft auf den Displaygrößen, die Aurelia hat."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — die Baller's Express BUSINESS-Metallkarte mit Ihrem Gesicht unter dem Kriegerhelm. Foto hochladen oder aufnehmen. Gemini trennt Sie vom Hintergrund (grobe Kanten); dann Zoomen/Positionieren. Helm, Rand und Chip bleiben. Firma optional (max. 18 Zeichen, GROSSBUCHSTABEN; Vorgabe WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween für $15, in jedem Club. Die klassische dreizeilige ShoutOut-Anzeige auf einem mondbeschienenen Friedhof mit Kürbislaternen – Emojis sind willkommen. Am Ende jedes Durchlaufs steigen weiße Geister aus einem Grab und stürmen auf das Publikum zu, während der Sensenmann auftaucht und Fledermäuse schwärmen. Gib „Halloween“ in die Suche ein, schreibe bis zu drei kurze Zeilen und füge auf Wunsch dein @Handle hinzu. Läuft auf Anzeigen in 96×48, 64×48 und 64×32."
      },
      "help-club-template-repository": {
        title: "Vorlagen deines Clubs",
        body: "Vorlagen nur für deinen Club stehen ganz oben und sind mit „Exklusiv bei“ und dem Namen deiner Location markiert. Zugewiesene Vorlagen können Gäste in deinem Club wählen; ändere das mit Vorlage zuweisen oder Vorlage entfernen. Die Suche findet eine Vorlage auch ohne Akzent oder mit einem kleinen Tippfehler."
      },
      "help-employee-network": {
        title: "Mitarbeiter- und Personalnetzwerk",
        body: "Nur Personen mit Bezug zu diesem Club werden angezeigt: hier ernanntes oder genehmigtes Personal, Club-Admins und mit diesem Club verbundenes Personal. Um jemandem eine Rolle zu geben, gib unter Gast für eine Rolle ernennen Name, Benutzername oder E-Mail ein, tippe neben der richtigen Person auf Auswählen, wähle die Rolle, tippe dann auf Ausgewählten Gast für die Rolle ernennen und bestätige. Die Person braucht zuerst ein FLOQR-Gastkonto. Kellner, Kellnerinnen und Bottle Girls auf der Liste können zu Kundenservice-Vertretern (CSR) gemacht werden."
      },
      "help-template-tags": {
        title: "Vorlagen-Tags",
        body: "Füge Wörter hinzu, die Gäste eintippen könnten, wenn sie bei deiner Location eine Vorlage suchen, etwa Spieleabend oder Geburtstag. Vorlagen-Manager können Tags hinzufügen. Vorlagen-Administratoren und Club Admins können Tags auch entfernen. Club Admin vergibt diese Rollen unter Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Vorlage ansehen",
        body: "Tippe auf einer Vorlagenkarte auf Vorschau, um sie auf einer Beispielanzeige mit erfundenem Text und Bildern zu sehen. Wechsle zwischen den Anzeigegrößen dieser Location. Dein eigener ShoutOut zeigt deine Worte und Fotos."
      },
      "help-display-idle-default": {
        title: "Ruhebildschirm: Use ShoutOut @ Location",
        body: "Wenn kein ShoutOut läuft, zeigt Display 1 „Use ShoutOut @“ mit dem Namen deiner Location. Jeder freigegebene ShoutOut läuft 10 Minuten, danach kehrt die Anzeige von selbst zu diesem Text zurück. Anzeige auf Standard zurücksetzen in Club Admin macht das sofort."
      },
      "help-mingl-requests": {
        title: "Ungefähr Mingl Anfragen",
        body: "Gesendete und empfangene Freundschafts- oder Mingl-Anfragen werden hier angezeigt. Anfragen bleiben auf der Mingl-Hauptseite; Akzeptierte Konversationen werden im Mingl Chat geöffnet."
      },
      "help-club-messaging-logs": {
        title: "SMS- und WhatsApp-Zustellprotokolle",
        body: "Club Admin → Marketing → SMS- & WhatsApp-Protokolle zeigt Twilio SMS und WhatsApp für diesen Standort (Marketing-Test, Club-Alerts). Dieselben Zeilen unter Master Admin → Twilio. Dry-run: Secrets oder From fehlten — nichts zugestellt, kein Guthaben belastet. Telefonnummern maskiert."
      },
      "help-club-messaging-credit": {
        title: "SMS- & WhatsApp-Guthaben",
        body: "Jedes 10-$-Paket finanziert 7,00 $ Twilio-Kapazität; FloqR behält 3,00 $ Plattformmarge. SMS-Paket → 466 Nachrichten (≈ 0,015 $ US-SMS). WhatsApp-Paket → 233 Nachrichten (≈ 0,030 $ Twilio + Meta Marketing). Bei 0 Guthaben neues 10-$-Paket kaufen. Ops-SMS-Freischaltung (10 $) inkl. SMS-Paket. WhatsApp-Service (10 $) inkl. WhatsApp-Paket. Rechnung: 10 $ → 466 SMS oder 233 WhatsApp (7,00 $ Twilio / 3,00 $ FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Marketingkampagnen",
        body: "Branchenvorlage wählen, Hintergrund- und Zusatzbilder laden, Text anpassen, speichern oder senden. Senden belastet SMS- oder WhatsApp-Guthaben unter Messaging-Guthaben."
      },
      "help-club-in-app-marketing": {
        title: "In-App-Marketing",
        body: "Veröffentliche einen Flyer oder ein Video bis 30 Sekunden im Namen deines Clubs. Sobald die Anzeige bezahlt und von FLOQR freigegeben ist, erscheint sie auf dem Ladebildschirm der Suche, in Mingl, RydR und auf weiteren FLOQR-Seiten. Unter Anzeigen-Poster des Clubs kannst du einem Teammitglied das Veröffentlichen erlauben (Rolle Club Ad Poster). Keine SMS-Guthaben nötig."
      },
      "help-public-media-sharing": {
        title: "Öffentliche Medien und Datenfreigabe",
        body: "Wähle mehrere Bilder oder kurze Videos auf einmal aus und lege dann ihre Reihenfolge im öffentlichen Profil fest. Profile unterstützen bis zu 8 Bilder und 2 kurze Videos."
      },
      "help-vip-terms-consent": {
        title: "VIP reserV AGB",
        body: "Nach dem Tischhalt öffnen Sie die AGB-Seite, lesen den Text und akzeptieren einmal (Marketing optional). Einwilligung wird vor FloqR Stripe Checkout gespeichert — wie bei einem bezahlten ShoutOut, danach Beleg und Pass."
      },
      "help-vip-door-pass": {
        title: "VIP reserV Tür-Pass",
        body: "Nach bestätigter Anzahlung: Mein Profil → Reservierungen → Pass anzeigen für einmaligen QR. Ausweis 21+ mitbringen. Türpersonal nutzt VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "VIP reserV Tür-Check-in",
        body: "VIP Manager öffnen VIP reserV Door für heute. Token scannen/einfügen, ID 21+ prüfen, einchecken. No-Show erst nach Grace. Notify-Links ändern den Status nicht."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "VIP-Beleg-SMS & Rechnungsredaktion",
        body: "Beleg-SMS nur über den geloggten Twilio Messages API-Pfad. FLOQR-YYYYMMDD-… und VR-… bleiben in Logs lesbar (keine OTP-Maskierung)."
      },
      "help-vip-payment-collector": {
        title: "VIP reserV Zahlungskollektor & Club POS",
        body: "Bevorzugt für Live-Clubs mit Toast/SpotOn: Club POS — FLOQR bucht/hält/karte; POS übernimmt Anzahlung, Tab und Umsatz. Alternativen: Club Stripe, FloqMedia Stripe (FloqR) oder VIP-Engine + CSV. Aurelia (Demo Club) standardmäßig FloqMedia Stripe — BOT DEE für Master-/Club-Admin-Schritte fragen."
      },
      "help-vip-table-isbooked": {
        title: "VIP-Tisch isBooked-Status in Firestore",
        body: "Jeder VIP-onboardete Club hat ein Firestore-Dokument pro Tischnummer und Nacht: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Doc-ID = gedruckte Nummer (z. B. T1, B3). Nach abgeschlossener Buchung: isBooked \"1\", isBookedYes \"yes\". Frei: \"0\" / \"no\". Holds setzen isBooked nicht. Storno → \"0\". getVipAvailability nutzt isBooked als Buchungsstatus. Storno setzt isBooked immer auf \"0\"; FloqMedia/Club Stripe kann die Anzahlung laut Club-Policy erstatten."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "FloqMedia Stripe für Aurelia (Demo Club) einrichten",
        body: "Aurelia (temp-democlub-1) nutzt FloqMedia Stripe (FloqR Checkout) als Standard-VIP-Anzahlung — Gäste zahlen auf FloqRs Plattform-Stripe; danach gilt der Tisch als gebucht.\n\nMaster-Admin-Schritte:\n1) Master Admin → Features Mgmt → VIP reserV Payments öffnen.\n2) VIP Reservations netzwerkweit aktivieren (Features & Services / Release Control bei Bedarf).\n3) POS-Anbieter nur seeden, wenn später Club POS genutzt wird — für FloqMedia Stripe nicht nötig.\n4) Aurelia bei FloqMedia Stripe belassen, außer Club POS oder Club Stripe ist gewünscht.\n5) Nach Anzahlungen VIP reserV Payments → Network VIP billing für FloqR-Abrechnungen prüfen.\n\nClub-Admin-Schritte (Aurelia):\n1) Als temp_clubadmin_1@floqr-demo.com (E-Mail-OTP auf der Startseite) oder zugewiesener Club Admin anmelden.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) Unter Payment collector FloqMedia Stripe (FloqR) wählen.\n4) Require deposit before table is marked booked für Demos aktiviert lassen.\n5) Save payment collector tippen.\n6) Test: vip.html?location=temp-democlub-1 → Tisch halten → AGB → Anzahlung (Stripe-Testkarte 4242…).\n7) Door / Abrechnung: Open Door zum Check-in; Refresh billing für Statements.\n\nFür Aurelia-Demos kein Club POS wählen, außer Toast/SpotOn-Sandbox ist beabsichtigt. FloqMedia, Stripe, ShoutOut und VIP reserV bleiben Markennamen."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio ist die Master-Admin-Bibliothek für SMARTstencils und SMARTbackgrounds. Gespeicherte Place-SMARTview-Karten stehen rechts — Klick zum Bearbeiten der Zuweisung oder für Place-SMARTview-Inhalt (Aliase, Aktivitäten, Sicherheit). Entwürfe brauchen Namen, Sanitizer, SOS2FA und einen Grund vor der Prüfung. Veröffentlichen: Entwurf wählen, dann Publish (SOS2FA + Grund). SMARTbackgrounds: SVG, JPEG, PNG oder WebP; SMARTstencils nur SVG."
      },
      "help-smartview-place-content": {
        title: "Place-SMARTview-Inhalt",
        body: "Bearbeiten Sie smartViewPlaces für eine kanonische Stadt. Aliase je Zeile — Monaco und Monte Carlo sind ein Ort; Washington DC akzeptiert DC, D.C. und District of Columbia. Aktivitäten (3–5 Zeilen) für den BOT-DEE-Tab Things; Sicherheitstext für Security. Speichern und Veröffentlichen mit SOS2FA + Grund. Nach Publish sieht BOT DEE die Daten bei reinen Städteanfragen."
      }
    },
    "es": {
      "help-smartvisuals-create": {
        title: "Crear / editar SMARTvisuals",
        body: "Cree o edite un borrador de SMARTstencil o SMARTbackground. El nombre es obligatorio. Los SMARTstencils deben ser SVG. Los SMARTbackgrounds aceptan SVG, JPEG, PNG o WebP. Los archivos se sanitizan en el servidor. Los borradores no llegan a patrons hasta una publicación auditada. El arte es ilustración FLOQR, no fotografía ni una marca oficial de destino o Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification de Mingl Room",
        body: "Una invitación compacta Mingl Room puede aparecer en Search cuando usted fija un horario para una room BOT DEE, o un amigo Mingl lo invitó. El anfitrión ve su room programada en Search sin la consulta demo Cancun. Ver invitación abre Room SMARTview. Join Now va a BOT DEE, no a Mingl chat. Ahora no oculta la tarjeta en esta pestaña; Inbox sigue con Review BOT DEE invite. La consulta demo Cancun es solo Studio. El arte es ilustración, no foto. Las rooms Join Now sin horario no aparecen en Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview con SMARTvisuals",
        body: "Room SMARTview muestra la invitación Mingl: horario, RSVP o estado en vivo, y Join Now. Join Now en Search abre BOT DEE (no Mingl chat) con room= y t=. SMARTstencils y SMARTbackgrounds siguen el título autorizado — Cancun Trip usa arte de viaje, no una foto real de Cancun. El chat privado de BOT DEE nunca elige el arte. Un Ad etiquetado debajo es una muestra de esas etiquetas. Vacío para chat privado o inyección; no es un anunciante en vivo."
      },
      "help-scheduling-schedule-for": {
        title: "Planificación del personal",
        body: "Planifica turnos y contrataciones y avisa a cada persona por Inbox, Email, SMS o WhatsApp. En «Horario de», elige el calendario con el que trabajas: «Mi horario de DJ» es tu propio calendario, «Club» muestra los clubs que administras y «Empresa de promoción» las empresas para las que promocionas. Cada calendario tiene su propia suscripción de 20 $/mes. Los turnos que te asignan aparecen en «Mis asignaciones», donde los confirmas o rechazas."
      },
      "help-staff-marketing-consent": {
        title: "Consentimiento de marketing del personal",
        body: "Cuando te unes al equipo de un local o evento, debes marcar la casilla de consentimiento de marketing. Permite que ese local u organizador, y sus administradores y gerentes, usen tu nombre de FLOQR, tu rol y tus fotos y videos publicados en sus sitios web, flyers y redes sociales (Instagram, Facebook, TikTok, YouTube y similares) sin volver a pedirte permiso para cada uso. No pueden publicar tu teléfono ni tu correo electrónico. Puedes retirarlo en cualquier momento en Mi perfil, pestaña Servicios y miembros de servicio. Esto detiene el nuevo marketing; los materiales ya impresos o publicados no tienen que retirarse. Los Club Admins ven el estado del consentimiento de cada miembro del personal en Red de empleados y personal y en Personal destacado."
      },
      "help-botdee-privacy-session": {
        title: "Privacidad y sesión de BOT DEE",
        body: "La pausa de cinco minutos termina la sesión en vivo. No borra este chat con sesión iniciada, los recuerdos ni los flujos. Las copias en Mi perfil → Funciones y pedidos → My BOT DEE también se quedan. Los invitados siguen siendo efímeros. Los chats de Mingl nunca se copian aquí. Intro envía; Mayús+Intro empieza una línea nueva. Nombre y tono se eligen en Mi perfil → My BOT DEE, no con un botón en el chat."
      },
      "help-botdee-place-search": {
        title: "Preguntar a BOT DEE por locales FLOQR",
        body: "Pregunte en palabras simples — restaurantes de sushi en Washington DC, clubs en DC o un club concreto. BOT DEE busca solo venues FLOQR dadas de alta, no Google ni Yelp. Las coincidencias abren un Place SMARTview compacto (nombre, texto corto, valoraciones, enlace a la página pública) con un SMARTbackground — no un pozo de foto. Hey y Hi son saludos — no buscan venues. Miami o let’s talk Miami adjunta Miami Place SMARTview aunque haya clubs en la lista. Nombrar una ciudad con VIP reserV (reservations in Miami) sigue adjuntando Place SMARTview junto a la tarjeta VIP. Las fotos de patrons y los pitches de ShoutOut no aparecen salvo que los pida. Si aún no hay nada, BOT DEE lo dice. Place SMARTview = texto del flujo, SMARTbackground publicado y etiquetas. Reservar mesa en un club en Milan en Milan Fashion Week inicia VIP reserV. Sin intención: primero la tarjeta, luego una frase natural (sin etiquetas internas). Pegar la copia Place de BOT DEE no es un ShoutOut ni VIP reserV. Solo hablar: Don Papi the founder said humans like talking to bots. Las pestañas Cosas que hacer, Seguridad y Traslado muestran solo lo que FLOQR ya publicó para ese local o ciudad: noches, edad y vestimenta, y dirección. Quedan vacías si no hay nada publicado. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Chatea con BOT DEE en la página BOT DEE con palabras sencillas: eventos y clubs, ShoutOut, Mingl, RydR, BartR, FloqCAST, tu perfil, horarios del personal o herramientas de Club Admin. Pulsa Intro para enviar; Mayús+Intro empieza una línea nueva. BOT DEE habla como una persona (prueba How are you?) y solo busca cuando preguntas cómo hacer algo en FLOQR. Si has iniciado sesión, BOT DEE guarda este chat si actualizas o abres otro teléfono, y después de la pausa puede continuar el historial guardado. La pausa no borra el chat. Las respuestas usan la clasificación de tu cuenta. Si has iniciado sesión, BOT DEE ve los mismos datapoints públicos voluntarios que tú (música, comida, viajes, hobbies y el resto de Privacy datapoint sharing) — nunca email, teléfono, datos de tarjeta ni GPS. Toca Ajustes bajo el cuadro de chat para chats y recuerdos guardados. Toca una foto del chat para abrirla en una ventana. Cierra con X o Cerrar para volver al chat. El + de arriba a la derecha abre chats guardados y no los borra."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Solución de problemas de SMARTview",
        body: "Tarjeta vacía: campos ocultos o bloqueo. Fallo al guardar: inicie sesión — las traducciones van al servidor. Pendiente o error: idioma de origen etiquetado. Solo el titular edita. SMARTviews de Master Admin sigue siendo el catálogo mock; Places y Yelp apagados. El tema sigue Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "SMARTsummary permanece sincronizado",
        body: "Edite su SMARTsummary en el idioma predeterminado del perfil. El guardado es inmediato. Las tarjetas y SMARTview abiertos se actualizan desde el mismo registro. Las traducciones van en segundo plano y no sobrescriben una edición más nueva. Si oculta el perfil, bloquea a alguien o elimina la cuenta, esas tarjetas desaparecen. Gemini no sobrescribe su texto."
      },
      "help-botdee-smartcard-search": {
        title: "Preguntar a BOT DEE quién es alguien",
        body: "«Who am I?» abre su SMARTview. «Who is …», «What do you know of …» o «What about …» más nombre, apellido, nombre para mostrar, identificador Mingl o FloqR, o un identificador social (Instagram, TikTok, X). Solo coinciden esos campos de identidad — no la bio, los likes, las bebidas ni los géneros. Un resultado abre una tarjeta People SMARTview en el chat — no una lista markdown ni una cuadrícula de fotos. Varios muestran SMARTcards compactas. Perfiles privados, bloqueados o no publicados no aparecen — BOT DEE no confirma si esa cuenta existe."
      },
      "help-botdee-smartcard": {
        title: "SMARTcards de personas",
        body: "Si coinciden varios perfiles públicos de FLOQR, BOT DEE muestra SMARTcards compactas en el chat: primero la foto a todo el ancho, luego nombre y @identificador, luego un SMARTsummary compacto sin caja rellena. Toque una tarjeta para abrir el SMARTview completo — el mismo apilado. Las tarjetas usan el mismo perfil público y SMARTsummary. Abrir una tarjeta no llama a Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Escriba Ver, Vers o Version — las mayúsculas no importan. BOT DEE muestra la tarjeta de versión. Una pregunta más larga como “¿cuál es tu versión?” también muestra esa tarjeta."
      },
      "help-botdee-version-smartview-status": {
        title: "El estado de Version SMARTview es una sonda en vivo",
        body: "El estado del servicio se sondea en esta petición Version: Functions y paquete alcanzables con Gemini configurado → Operativo; Functions y paquete bien pero Gemini no configurado → Degradado; Functions no en esta petición → No disponible. Nunca una etiqueta estática Sin comprobar. El modelo de IA muestra el id de Gemini configurado de este despliegue aunque este turno no genere. Los sellos de frontend y backend pueden diferir; ambos se etiquetan. Master Admin puede ver diagnósticos extra en Detalles técnicos — los patrons no."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Pestañas de Version SMARTview",
        body: "Resumen describe BOT DEE y abre Detalles técnicos sin salir del chat. Novedades lista solo cambios verificados de BOT DEE y Gemini — no Master Admin, herramientas de beta testers ni otras notas de producto FLOQR. Ayuda repite el comando Ver / Vers / Version. Cambiar de pestaña o expandir conserva el borrador no enviado y el scroll. La tarjeta usa su Site Chrome — no hay un segundo tema."
      },
      "help-botdee-session-popout": {
        title: "Ventana de Room y Place",
        body: "Cuando BOT DEE abre un Room SMARTview, la tarjeta llena la pantalla y conserva sus propios controles, incluidos Unirse ahora, Invitar y el itinerario. Cerrar solo le devuelve a este chat de BOT DEE. El compositor queda abajo en la misma sesión, con los mismos mensajes. Place SMARTview, People SMARTview y Version SMARTview siguen en el hilo y se desplazan con él. Toque un Place SMARTview para llenar la pantalla con esa tarjeta y sus controles, léala y luego Cerrar. Cerrar devuelve esos SMARTviews al hilo."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "En el chat de BOT DEE, diga Open Room SMARTview, Start a group chat, o planee un viaje a Cancun en palabras simples. Luego: Unirse ahora o Fijar un horario. Unirse ahora abre una sesión de amigos Mingl ya y no pone una tarjeta en Search. Fijar un horario es cuando empieza la room BOT DEE — no Shared Itinerary — y activa SMARTnotification de Search para usted y amigos Mingl invitados. Invite solo amigos Mingl — anfitrión más 7 invitados. Los invitados también pueden invitar. Unirse no es un pago y no abre una cuenta compartida. BOT DEE nunca toma números de tarjeta. Los mensajes privados de BOT DEE siguen privados. Site Chrome sigue Appearance. Una room en vivo sigue abierta hasta End Room, unas cuatro horas después de abrir, o si todos se han ido unos 15 minutos. Pausar el chat privado de BOT DEE es aparte."
      },
      "help-botdee-room-smartview-invite": {
        title: "Invitar amigos Mingl",
        body: "Tras Confirm (Join Now o Set a schedule), Invite muestra solo tus amigos Mingl. Toque un amigo o escriba Invite lorna — Inbox recibe Review BOT DEE invite. Tras Invite sent, quédate en esta sala BOT DEE y escribe — ese es el chat grupal. Abren Inbox Review BOT DEE invite o Search Join Now (botdee.html?room=, nunca Mingl chat). El chip se queda gris con Invite sent — un segundo toque no envía otra invitación. Es un comando de Room SMARTview, no VIP reserV ni People SMARTview Invite. No es un enlace público. Cupo: anfitrión más 7. Los invitados pueden invitar más amigos Mingl salvo que el anfitrión lo desactive. Unirse no es un pago. Si un chip eres tú o alguien ya en la sesión, queda marcado Eres tú o Ya en esta sesión y no envía otra invitación."
      },
      "help-botdee-room-smartview-join": {
        title: "Unirse a una sesión BOT DEE",
        body: "Abre la invitación de Inbox (Review BOT DEE invite) o Search Join Now iniciado sesión como el amigo Mingl destinatario. Join Now abre BOT DEE (botdee.html?room=, no Mingl chat). Escribe en esa sala BOT DEE — ese es el chat de grupo Room SMARTview. Tú y los amigos Mingl invitados lo compartís; los nombres se ven para miembros. Cuenta incorrecta, caducada o revocada se niega. Unirse a la room no es unirse a una cuenta ni aprobar un pago. BOT DEE nunca toma números de tarjeta."
      },
      "help-botdee-room-smartview-end": {
        title: "Terminar Room SMARTview",
        body: "Solo el anfitrión puede terminar una room. Terminar no cobra a nadie ni borra chats privados de otros. Una cuenta compartida impagada debe pagarse o anularse primero. Una room en vivo sigue abierta hasta End Room, unas cuatro horas después de abrir, o si todos se han ido unos 15 minutos. Pausar el chat privado de BOT DEE no es salir de la room. Un invitado que se va no termina la room mientras el anfitrión sigue."
      },
      "help-botdee-room-smartview-tab": {
        title: "Cuenta compartida Room SMARTview",
        body: "Primero el opt-in. Luego añade una línea. Cierra con un pagador o dividido. Solo se cobra a los uid que confirman, vía FloqR Stripe. Unirse a la room no es unirse a la cuenta. BOT DEE nunca toma números de tarjeta. Club POS más adelante."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Quién paga",
        body: "Pregunta Who’s paying en Room SMARTview para ver el opt-in. Nadie se cobra porque alguien dijo buy. Los últimos cuatro de la tarjeta quedan en el recibo del pagador."
      },
      "help-botdee-room-smartview-kick": {
        title: "Quitar a alguien de Room SMARTview",
        body: "Solo el anfitrión puede quitar a un invitado. Un amigo expulsado no lee más mensajes de la room. Una respuesta del modelo no puede expulsar a nadie."
      },
      "help-botdee-room-smartview-share": {
        title: "Compartir en Room SMARTview",
        body: "Share this conversation nunca copia tu hilo privado de BOT DEE. BOT DEE muestra una vista previa de hechos compartibles de este mensaje, marcados como provisionales. Puedes editar o quitar hechos. Perfiles y SMARTsummary quedan fuera de la room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Unirse ahora o fijar un horario",
        body: "Tras configurar Room SMARTview, elija Unirse ahora o Fijar un horario. Unirse ahora abre la sesión BOT DEE ya y no pone una tarjeta en Search. Fijar un horario es cuando empieza la room BOT DEE — no Shared Itinerary. Una hora futura activa SMARTnotification de Search solo para usted y amigos Mingl invitados. Los invitados confirman RSVP hasta que la room esté en vivo; entonces Join Now abre BOT DEE (no Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Compartir una reserva headless en Room SMARTview",
        body: "En una Room SMARTview, las elecciones VIP reserV o ShoutOut del anfitrión aparecen para todos. Los miembros votan Sí o No. Hold it y el pago quedan con el anfitrión — unirse y votar no es un pago. BOT DEE nunca toma números de tarjeta. Stripe se abre en un pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Elegir un anfitrión de Room SMARTview",
        body: "Cualquiera en la sesión puede ser anfitrión. Nómate a ti o a otro miembro. Un candidato se convierte en anfitrión con el 60 % de los miembros actuales (redondeo hacia arriba). Si el anfitrión se va, el resto elige uno nuevo — la room sigue abierta. Kick y End quedan con el anfitrión elegido."
      },
      "help-botdee-smartview-review": {
        title: "Revisar y corregir un SMARTsummary",
        body: "Gemini redacta solo con campos públicos en FLOQR — no en cada vista. Si un dato es falso, oculte el campo o edite el resumen. Su texto no se sobrescribe. Un conflicto de perfil pide revisión. Informe una tarjeta incorrecta desde la superposición."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview y Site Chrome",
        body: "People SMARTview usa el Site Chrome FLOQR del visitante (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). No hay un segundo tema. Cambiar el chrome actualiza la tarjeta sin perder el borrador."
      },
      "help-botdee-smartview-categories": {
        title: "Categorías SMARTview",
        body: "Cuatro pestañas: Social, Citas, Gastronomía y Viajes futuros. Social abre en Música, luego Nightlife, Deportes y Eventos. Las etiquetas son solo lo compartido — sin títulos duplicados ni viajes o notas inventados. Viajes futuros solo destinos públicos."
      },
      "help-botdee-smartview-media": {
        title: "Fotos y vídeos SMARTview",
        body: "La tarjeta compacta usa el mismo hero que tu perfil público FLOQR — el primer elemento de Profile Media (8 fotos + 2 vídeos). Toque para Fotos y Vídeos de esos huecos públicos. Deslice o flechas, luego X (o Escape) vuelve al chat y al borrador."
      },
      "help-botdee-smartview-privacy": {
        title: "Privacidad de SMARTview",
        body: "SMARTview muestra solo campos ya públicos en FLOQR. No es búsqueda web. Citas solo con opt-in. Oculte un campo en Mi perfil y sale de SMARTview. Quien esté bloqueado no ve la tarjeta. Informe un resumen incorrecto desde la superposición."
      },
      "help-botdee-smartview-translation": {
        title: "Traducción de SMARTview",
        body: "Su SMARTsummary se guarda en el idioma predeterminado del perfil — ese es el origen, aunque no sea inglés. Tras guardar, FLOQR encola una traducción a cada otro idioma, incluido el inglés. Un visitante en inglés ve el SMARTsummary en inglés cuando termina ese trabajo. Si está pendiente o falla, se muestra el idioma de origen etiquetado — nunca una traducción antigua como actual."
      },
      "help-botdee-smartview-edit": {
        title: "Editar su SMARTsummary",
        body: "Solo usted edita su SMARTsummary en el idioma predeterminado del perfil. El guardado es inmediato. Las traducciones van en segundo plano. Gemini no sobrescribe su texto. Si el perfil público cambia, FLOQR le pide revisar, no reemplazar."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Cuenta FloqR para Spatial Studio",
        body: "Spatial Studio en FloqMedia usa su cuenta FloqR existente. No hay registro FloqMedia. Los borradores de invitado quedan en el navegador FloqMedia hasta que confirme adjuntarlos a esta cuenta FloqR. FloqR emite un código de autorización de un solo uso (PKCE). Los tokens no se guardan en el archivo del proyecto espacial."
      },
      "help-sinema-virtual-set": {
        title: "Set virtual Si-nema",
        body: "Si-nema carga un proyecto concedido de FloqMedia Spatial Studio como set virtual. FloqR guarda solo el id del proyecto y la revisión anclada — fotos, poses, mallas y geometría semántica se quedan en FloqMedia. El primer guardado de escena FloqR inicia 48 horas desde esa marca de tiempo de servidor; los guardados posteriores no la reinician. Después hace falta otra autorización. Un modelo de vídeo no puede preservar esta geometría exactamente."
      },
      "help-sinema-stencils": {
        title: "Stencils de Si-nema",
        body: "Un stencil de Si-nema es un lugar que mediste en Spatial Studio, guardado con cámaras con nombre como apt_bedroom.cam_bedside. Publica una autorización de Si-nema para el proyecto y luego elige «Guardar como stencil de Si-nema» en la pestaña FloqR. Si-nema solo guarda la etiqueta del stencil, los nombres de las cámaras y la revisión fijada. Tu plano, tus fotos y el 3D se quedan en Spatial Studio. Una sala con tamaño estimado sigue marcada como estimada hasta que añadas medidas. Si-nema está en beta."
      },
      "help-sinema-cast-profile": {
        title: "Tu perfil de reparto de Si-nema",
        body: "Un perfil de reparto es tu propia imagen para tus películas de Si-nema. Solo tú puedes crear el tuyo. Las fotos de referencia deben mostrar ropa ajustada. Se rechazan las fotos desnudas o en ropa interior. Añade tu altura y las medidas corporales que quieras, acepta el consentimiento de uso de tu imagen y confirma que tienes 18 años o más. Tu perfil solo se puede filmar después de una verificación de edad con documento de identidad. Puedes retirar el consentimiento en cualquier momento y el perfil deja de usarse."
      },
      "help-sinema-ads-placements": {
        title: "Pausas publicitarias y colocación de producto en Si-nema",
        body: "Las pausas publicitarias solo van donde termina una escena. Una toma puede tener espacios de colocación de producto, como una valla por la que pasas. Tú decides, espacio por espacio, si puede aparecer una marca de pago. Un espacio que rechazas o que no se vende muestra una marca ficticia. Los episodios con colocación pagada muestran un aviso al inicio y después de cada pausa."
      },
      "help-sinema-ad-screens": {
        title: "Pantallas en tu película de Si-nema",
        body: "Las vallas, camiones LED, remolques de café, WindowAds, pantallas ShoutOut y pósters LED de un stencil de Si-nema son superficies de pantalla. Cuando permites una marca de pago en una pantalla, el video o la imagen aprobados de la marca se añaden a esa pantalla después de hacer la toma, para que se vean exactamente como la marca los aprobó. Una valla digital puede rotar hasta tres marcas por escena. Las demás pantallas muestran una marca por escena. Una pantalla que rechazas o que no se vende muestra una marca ficticia."
      },
      "help-botdee-privacy-assistant": {
        title: "Asistente de privacidad BOT DEE",
        body: "Cambie lo que otros usuarios FLOQR ven en la visibilidad de Mi perfil — BOT DEE no añade un segundo interruptor público. Si la investigación web asoció a la persona equivocada, puede disputarlo sin cambiar su perfil. BOT DEE no promete que un sitio tercero borre la página original."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Cada recomendación puede mostrar evidencias, fecha de comprobación, si hubo personalización y si un espacio es patrocinado. Puede pedir a BOT DEE que no personalice esta búsqueda."
      },
      "help-botdee-research-library": {
        title: "Biblioteca de investigación BOT DEE",
        body: "Guarde lugares y tarjetas que pidió a BOT DEE. Un Place ID de Google no copia fotos ni reseñas. Puede actualizar o borrar. Las cachés con licencia siguen apagadas hasta aprobar al proveedor."
      },
      "help-botdee-smartview": {
        title: "Ver mi SMARTview",
        body: "Ver mi SMARTview muestra tu tarjeta de persona con campos públicos de FLOQR, con los mismos Profile Media que tu página pública — no maquetas de club o restaurante. Editar mi SMART Summary cambia el resumen en el idioma del perfil. Las maquetas de club/restaurante están en Master Admin → Features → BOT DEE → SMARTviews. No hay Places ni Yelp en vivo."
      },
      "help-botdee-memory": {
        title: "Chats BOT DEE guardados",
        body: "Abra Funciones y pedidos → Mi BOT DEE para guardar chats tras la pausa, exportar o borrar historial. La pausa de cinco minutos termina la sesión en vivo. Si acepta, BOT DEE guarda el chat. Los invitados no se guardan. Mingl se queda en Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Lo que BOT DEE sabe de mí",
        body: "Los hechos guardados con su consentimiento están en Funciones y pedidos → Mi BOT DEE. La lista está vacía si la memoria está apagada o no hay datos. Exporte o borre aquí. BOT DEE nunca guarda su dirección IP. Mingl no se copia."
      },
      "help-search-settings-appearance": {
        title: "Settings en Search",
        body: "En la pantalla Search, toca Settings para abrir Profile & Settings en la pestaña Appearance — ahí está Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). La ficha Settings usa el mismo pack de iconos chrome que las demás marcas de Search."
      },
      "help-club-website-feed": {
        title: "Feed para la web del club",
        body: "Muestra tu página de club de FLOQR publicada en tu propia web. Pulsa «Generar clave y enlaces» y pega el código iframe en tu web, o da el enlace JSON o RSS a tu administrador web. El feed muestra próximos eventos, DJ y personal destacados, la galería y los datos de contacto, según los controles de tu página pública. Las fotos del personal solo aparecen si el consentimiento de fotos está confirmado. Generar una clave nueva desactiva los enlaces anteriores, incluidos los del horario del personal."
      },
      "help-featured-staff": {
        title: "Personal destacado",
        body: "Marca el personal que quieres en la página pública del club. Para cada persona, toca una de sus fotos de FLOQR o elige «Subir desde el ordenador». Puedes cambiar el puesto que aparece bajo su nombre. Pulsa «Save Public Profile» para publicar. Antes de publicar fotos, consigue el permiso de cada persona y marca la casilla de consentimiento de fotos."
      },
      "help-shoutout-recommendations": {
        title: "Recomendaciones de ShoutOut",
        body: "Elige un estilo y un tipo de evento y toca «Improve My ShoutOut» para recibir ideas que se ajustan a tu plantilla y al tamaño de la pantalla. Toca una idea para ponerla en tu mensaje y edítala si quieres. «Use Past ShoutOut» recupera uno de tus mensajes anteriores."
      },
      "help-ai-recommendations": {
        title: "Recomendaciones de IA",
        body: "Ideas escritas para ti a partir del local, el tipo de evento, tu borrador y tu perfil. Cada idea ya cabe en las líneas y caracteres de la pantalla elegida. Toca una para usarla."
      },
      "help-trending-shoutouts": {
        title: "ShoutOuts en tendencia",
        body: "ShoutOuts populares aprobados por FLOQR, primero los que encajan con la música de este local. Toca uno para usarlo."
      },
      "help-generic-shoutouts": {
        title: "ShoutOuts genéricos",
        body: "Ideas listas para momentos comunes como cumpleaños y celebraciones. Toca una para usarla y luego hazla tuya."
      },
      "help-beta-tester": {
        title: "Pruebas beta",
        body: "A veces FLOQR invita a los clientes a probar funciones nuevas antes. Si abriste el enlace desde el correo, inicia sesión una vez en FLOQR: vuelves aquí con la invitación. La invitación llega a la Bandeja de entrada; ábrela con la misma cuenta. Lee el Acuerdo de prueba beta de FloqR (QA / UAT aún no completada, TAL CUAL), marca ambas casillas obligatorias (Acuerdo y Aviso de transacciones) y pulsa Acepto y me uno a la beta. Verás una confirmación clara de que te uniste y de que el consentimiento quedó registrado. Solo las funciones que FLOQR eligió para ti aparecen luego en Búsqueda con la etiqueta Beta. Pueden cambiar o desactivarse durante las pruebas. Las invitaciones caducan a los 7 días y solo sirven para la cuenta destinataria."
      },
      "help-beta-booking-disclaimer": {
        title: "Aviso de transacciones de reserva",
        body: "Como beta tester de FloqR, aceptas que revertir pagos es difícil durante la beta. Ventas de entradas, reservas de mesa, entrada VIP y otros pagos en funciones beta son definitivos y no reembolsables por FloqMedia. Participas bajo tu propio riesgo. Las disputas de entrada o pago se resuelven con el local o el procesador de pagos (p. ej., Stripe, Papi o Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox guarda System Messages y mensajes internos de soporte. La lista carga primero para que tus mensajes aparezcan rápido. Pulsa el botón flotante New Message para redactar — escribe un nombre o @username para encontrar un destinatario permitido (Club Admin, CSR o personal aprobado). El chat patron-a-patron sigue en Mingl tras Mingl mutuo. Abrir una invitación de turno no confirma — revisa y Approve selected en Work Calendar."
      },
      "help-location-search": {
        title: "Búsqueda según tu ubicación",
        body: "FLOQR muestra primero los eventos y clubs más cercanos a ti y después por nombre. Si lo permites, usa la ubicación de tu teléfono o navegador (GPS); si no, estima tu ciudad a partir de tu conexión a internet (IP). Escribe un lugar, como Clubs en Mónaco, para buscar en otro sitio: allí los resultados también empiezan por los más cercanos a ti. Puedes desactivar el acceso a la ubicación en los ajustes del navegador o del teléfono."
      },
      "help-welcome": {
        title: "Bienvenido a FLOQR",
        body: "Inicia sesión con Google, Microsoft, Facebook o una contraseña de un solo uso (OTP). Un OTP es un código corto que FLOQR envía a tu correo, por WhatsApp (todo el mundo) o por SMS (solo números de EE. UU. y Canadá). Escribe el código en pocos minutos para iniciar sesión, sin contraseña que recordar. Cada código funciona una sola vez. Nunca compartas tu código."
      },
      "help-ad-campaigns": {
        title: "Campañas publicitarias",
        body: "Publica una imagen de flyer o un video de hasta 30 segundos para tu negocio, club, grupo de promoción o servicio (DJ, fotógrafo, promotor, FloqQ). Elige Inline ($45 / 7 días — pantalla de carga de la búsqueda y pantallas de funciones) o Mingl Gist ($25 / 7 días — historias), la duración y quién debe verlo (edad, género, ciudades, intereses). Paga con tarjeta o suscripción mensual; las cuentas aprobadas pueden pagar con factura. FLOQR revisa cada anuncio pagado antes de publicarlo y los anuncios rechazados se reembolsan. Mis anuncios muestra el estado, las vistas, los clics y tu factura."
      },
      "help-completed-shoutouts": {
        title: "ShoutOuts completados",
        body: "Los ShoutOuts completados son ShoutOuts aprobados por el club (y terminados) para tus registros. Archivar mueve un ShoutOut de Completados a Archive con texto y media comprimidos (si los había). Reutilizar abre Search con el mismo texto. Guardar como plantilla solo aparece cuando el fondo de la plantilla es modificable (IsModifiable). Los recibos pagados permanecen en FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "ShoutOuts archivados",
        body: "Archive guarda una copia comprimida del texto y media de tu ShoutOut completado (si el original tenía media) en almacenamiento Firebase económico, y lo quita de Completados. Abre Archive cuando quieras. Reutilizar también funciona desde Archive."
      },
      "botdee-ask-floqr": {
        title: "Pregunta FloqR con BOT DEE",
        body: "Pregunta FloqR con BOT DEE: toca la marca animada o espera el mensaje y luego escribe lo que quieras en palabras sencillas. Productos: Mingl, RydR, BartR, ShoutOut, FloqCAST (superestrella), palos. Metas: diga “Quiero poder…” (por ejemplo, convertirme en Club Admin) o “make me a superstar” para conocer los pasos y enlaces."
      },
      "help-soccer-jersey": {
        title: "Camiseta de fútbol ShoutOut",
        body: "Busque fútbol, ​​camiseta o un país/club (Tanzania, Chelsea). Cada tarjeta del kit fotográfico es el LED posterior que verás en ShoutOut — Fútbol · Camiseta · País o Club. Medidas 96×48, 64×48, 64×32. El nombre y la marca de 2 caracteres se superponen en el kit; los números permanecen justificados en el centro."
      },
      "help-floqcast": {
        title: "Hazme un FloqCAST / superestrella",
        body: "Elija un lugar → vista previa de cámara privada → pague $20 (Stripe ventana emergente) → Club Admin aprueba en la cola FloqCAST → Go live en el tablero FloqCAST. Como un ShoutOut, pero vídeo en directo. Los enlaces de vista previa utilizan tokens secretos para que no se puedan adivinar a partir de la URL de un club."
      },
      "help-floqcast-choose-venue": {
        title: "Elige un local FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "SMARTpreview de ShoutOut",
        body: "Al lanzar un ShoutOut en el chat de BOT DEE, BOT DEE usa la lista de entradas de patrón de esa plantilla. El contexto del chat rellena local, texto del shoutout, nombres y números. BOT DEE pide solo los campos requeridos que faltan, uno a uno — no hay frase mágica. Traditional necesita local y texto del shoutout. Cuando la lista está completa, ShoutOut SMARTpreview está listo; responda throw it (o skip extras). @handle es opcional en Traditional. Foto, jersey, Football Intro, Heist name-only y Baller's Alert tienen sus propios campos; los tableros con foto siguen en compose. Un envío FloqR o de un tercero en una petición sigue enviando local, texto del cartel y extras opcionales."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV desde el chat de BOT DEE",
        body: "Di VIP reserV o hold a VIP table at Aurelia en BOT DEE. Nombra el club, la noche y la mesa o zona. Mezzanine es una zona: BOT DEE lista V1–V4 y AURELIA SUITE. Luego hold it, I agree a Terms, y paga si hay depósito. BOT DEE nunca pide números de tarjeta. Unirse a Room SMARTview no es un pago."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview es el catálogo de BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema y Si-tube. Abre Resumen, Novedades, Recorrido, Todas las funciones, Próximamente o Pasado/Retired. El estado permanece Production, Testing, Beta, or In development hasta que haya evidencia de disponibilidad. Novedades queda vacío hasta que un revisor apruebe una versión verificada. No es Room SMARTview ni Version SMARTview. Los planes nunca se tratan como entregados. La página del catálogo se abre sin iniciar sesión en Búsqueda. Close cierra la ficha del producto."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview muestra Production, Testing, Beta, or In development cuando no se comprobaron flags en vivo, el despliegue de Pages o las fechas de disponibilidad para patrons. Merged on es la hora de fusión de un pull request, no Available since. Released solo aparece con evidencia de despliegue o disponibilidad. Filas SAMPLE y afirmaciones de conversación no prueban una versión en vivo."
      },
      "help-features-smartview-botdee": {
        title: "Preguntar a BOT DEE por un producto",
        body: "En BOT DEE di What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema o When was VIP reserV implemented. BOT DEE responde desde el catálogo Features con citas. Admite Production, Testing, Beta, or In development y no trata un plan como entregado. Escribe Ver para Version SMARTview. Escribe Open Room SMARTview para una sala compartida. Son otras tarjetas."
      },
      "help-vip-book-table": {
        title: "Reservar mesa VIP (VIP reserV)",
        body: "VIP reserV muestra el mapa y reserva mesas. Abre VIP reserV desde Buscar, elige Decades o Lima Twist Club y una noche, toca una mesa verde, reserva 30 minutos, acepta Términos y paga el depósito con FloqR Stripe. Barras y DJ no reservables. En Aurelia, use Explore 3D walk-through para la sala interactiva (la reserva sigue en el plano 2D)."
      },
      "help-vip-choose-venue": {
        title: "Elegir un local VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club y Aurelia tienen cada uno un plano 2D publicado; Aurelia también ofrece Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Conviértete en un Club Admin",
        body: "Solicite acceso Club Admin y luego obtenga la aprobación del lugar."
      },
      "help-become-dj": {
        title: "Conviértete en un DJ",
        body: "Elija DJ como su función de servicio y asóciese con clubes."
      },
      "help-become-promoter": {
        title: "Conviértete en un Promoter",
        body: "Solicite acceso Promoter para listas de invitados y campañas."
      },
      "help-role-profiles": {
        title: "Descripción general de los perfiles de roles",
        body: "Vea cómo funcionan los roles Club Admin, DJ, Promoter y hospitalidad."
      },
      "help-staff-scheduling": {
        title: "Calendario y programador",
        body: "Club Admin El calendario muestra tarjetas Borrador (morado), Pendiente (ámbar), Confirmado (verde) y Abierto/sin completar, cada una con un estado escrito, no solo con un color. El programador es la cuadrícula de borrador/publicación de personas × días. Website ingest / publicVenueCalendar devuelve solo asignaciones confirmadas. Se muestra que una pastilla verde Pagada este mes es Club Admins cuando staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Suscripciones de notificación del club SMS y WhatsApp",
        body: "Club Admin → Notificaciones: Send test alert usa las casillas actualmente marcadas. In-app (y Push) escribe un mensaje del sistema en FloqR Inbox. El correo electrónico utiliza direcciones de administrador del club. SMS y WhatsApp aún necesitan una suscripción paga más un teléfono de alerta E.164. Pastilla verde = Firebase suscripción 1 (paquete prepago de $10); rojo = 0. Si Send test alert devuelve Authentication Error - invalid username, Firebase secreto TWILIO_ACCOUNT_SID debe ser el SID de cuenta que comienza con AC (34 caracteres) de console.twilio.com, no el token de autenticación ni una clave API (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS suscripción de notificación",
        body: "La píldora SMS es verde cuando Firebase smsSubscribed es 1 (paquete prepago de $10, 466 créditos, no mensual ni anual). Rojo/intermitente significa 0: ¿abierto? y toque Subscribe $10. Los créditos restantes y la fecha del último pago se encuentran en esta ayuda. Desmarque SMS y Guardar para pausar las alertas sin perder el paquete pago."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp suscripción de notificación",
        body: "La píldora WhatsApp es verde cuando Firebase whatsappSubscribed es 1 (paquete prepago de $10, 233 créditos, no mensual ni anual). Rojo/intermitente significa 0: ¿abierto? y toque Subscribe $10. Los créditos restantes y la fecha del último pago se encuentran en esta ayuda. Desmarque WhatsApp y Guardar para pausar las alertas sin perder el paquete pago."
      },
      "help-schedule-message-templates": {
        title: "Programar plantillas de mensajes",
        body: "Club Admin → Notificaciones → Message templates. Estos son mensajes del sistema (Inbox / correo electrónico / SMS / WhatsApp), no ShoutOut. Edite el título y el cuerpo de New shift needs confirmation, Actualización de programación, Turno confirmado y Turno rechazado. Marcadores de posición: {club} {role} {when} {link} {worker}. La bandeja de entrada del trabajador usa Review & confirm shift, nunca Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Confirmar turnos asignados",
        body: "Inbox / Correo electrónico / SMS enlaces abiertos Work Calendar. Mire cada tarea pendiente, márquela (o Select all), luego Approve selected. Abrir el enlace no confirma. Solo el miembro del servicio asignado puede aprobar; Club Admin no puede confirmar en su nombre."
      },
      "help-template-catalog-report": {
        title: "Informe de catálogo de plantillas",
        body: "Enumera cada tipo de plantilla ShoutOut y qué tamaños de LED admite (Is96x48, Is64x48, Is64x32). Un lugar solo ofrece una plantilla cuando al menos una de esas banderas es 1 y la bandera VenueSupports* correspondiente es 1. Las plantillas de cumpleaños/medios divididos son 1 en 96×48, 64×48 y 64×32. 96 × 48 tiene 3 líneas una al lado de la otra; 64×48 y 64×32 repiten la foto y luego el mensaje de 3 líneas con una tarjeta de mango FLOQR +."
      },
      "help-club-display-screens": {
        title: "FLOQR pantallas de visualización",
        body: "Firebase clubLocations almacena VenueSupports96x48, VenueSupports64x48 y VenueSupports64x32 como 0 o 1. Las plantillas almacenan Is96x48, Is64x48 y Is64x32 de la misma manera. Un lugar solo enumera una plantilla cuando al menos un par es 1. Las URL de Xibo permanecen display.html?location=id y display2.html?location=id: el tamaño de la pantalla no está en la URL. Cumpleaños se ofrece en los tres tamaños (3 líneas una al lado de la otra en 96×48; bucle de foto/grito en 64×48 y 64×32). El principal es display.html. El secundario es display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut Pared LED",
        body: "Los camareros llevan a los VIP ShoutOut en la pared LED DonPapi portátil, sostenida en el aire frente a los clientes con el mensaje de agradecimiento en la pantalla central (nombre del club en la parte superior, borde festoneado blanco brillante). Para otros formatos quedan los LED de mesa (64×32) y las paredes verticales (960×1900)."
      },
      "help-staff-week-calendar": {
        title: "Programador",
        body: "Club Admin El programador es una cuadrícula de personas × días de la semana. Save shift cierra el editor con Schedule card successfully saved. Cree borradores, Publish schedule para que los trabajadores confirmen pendientes hasta que se confirmen, Select shifts para realizar una eliminación múltiple y Website ingest para colocar los turnos publicados en el sitio del club. Ventana de turno predeterminada = club abierto − 2 horas hasta el cierre + 1 hora."
      },
      "help-staff-schedule-user-guide": {
        title: "Guía del usuario de programación de personal",
        body: "Abrir el ? al lado de Programador en Club Admin Programación. Cree borradores de turnos, Publish schedule para que los trabajadores confirmen pendientes → confirmados, luego Select shifts para eliminar varios a la vez. Ejemplo: todos los drafts del miércoles más una ficha confirmada el jueves."
      },
      "help-create-publish-schedule": {
        title: "Crear y publicar un horario de personal",
        body: "Agregue turnos preliminares en la cuadrícula de personas x días, revise los chips y luego Publish schedule. Los trabajadores deben confirmar antes de que se confirme un turno. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Eliminar múltiples turnos programados o borradores",
        body: "Select shifts, mezcle las cabezas del día y las patatas fritas, luego Delete selected. Ejemplo: todos los borradores del miércoles más un turno confirmado del jueves."
      },
      "help-staff-worksheet": {
        title: "Hoja de Trabajo - Calendario Semanal del Personal",
        body: "Los miembros del servicio electos abren Work Calendar en Configuración. Inbox / Correo electrónico / SMS enlaces de confirmación llegan aquí. Revise las tareas pendientes, marque cada turno (o Select all), luego Approve selected; abrir el mensaje no confirma. La cuadrícula semanal muestra los turnos de colegas publicados. Los borradores se quedan en Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Todos empiezan como patron FLOQR. En My Profile & Settings pulse Elect to become a service member, elija rol, clubs y envíe al final de la página.\n\nGuía de plantillas de perfil — los perfiles sociales patron siguen en Medios públicos. Cada rol de servicio usa su plantilla en Mi perfil.\n\nAprobación Club Admin — Club Admin → Employee/Workers → Pending Worker Requests, o Revisar y elegir en esta pestaña."
      },
      "help-venue-website-ingest": {
        title: "Ingesta del sitio web del club (API, RSS, iframe)",
        body: "Club Admin → Programación → Website ingest. Genera un secreto (se muestra una vez; solo se almacena un hash). Introduzca los turnos del personal publicados en el sitio web oficial del club con JSON (?format=json&dataset=schedule|hours|profile|all), RSS o un fragmento de iframe. Los borradores, el correo electrónico de los trabajadores y el teléfono nunca se incluyen. Gire el secreto si gotea."
      },
      "help-venue-hours-calendar": {
        title: "Horario de apertura del lugar",
        body: "En el perfil público del club, establezca el horario de apertura/cierre semanal predeterminado y luego agregue anulaciones de períodos para semanas especiales sin perder el horario predeterminado. La página pública del club muestra una cuadrícula de la semana de domingo a sábado con el rango de fechas (por ejemplo, del domingo 9 al sábado 15 de agosto de 2026) y el color del calendario. Los próximos días festivos enumeran los horarios de apertura y cierre y avisan cuando difieren del día habitual de la semana. La programación del personal utiliza abierto − 2 h hasta cierre + 1 h. La lista de invitados puede sugerir noches de puertas abiertas."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin asignación de lugar",
        body: "Los 3 solo abren el Centro de comando del lugar para un club al que están asignados. Abrir admin.html sin un lugar ya no es el predeterminado Zebbies. Las cuentas de demostración temp_clubadmin_N@floqr-demo.com se asignan a temp-democlub-N. Los administradores no asignados solicitan la asignación desde Master Admin."
      },
      "help-venue-command-center": {
        title: "Venue Command Center",
        body: "Aprueba ShoutOuts, revisa el rendimiento del local y concilia la actividad de la cuenta de esta ubicación."
      },
      "help-general-notifications": {
        title: "Notificaciones generales",
        body: "SOS2FA y otros mensajes del sistema FloqR siguen estas banderas según lo establecido en su registro de usuario. Los lugares o miembros del servicio independientes específicos deben suscribirse a servicios pagos de SMS/WhatsApp Twilio."
      },
      "help-do-not-sell": {
        title: "No vender ni compartir",
        body: "Activalo para optar por no personalizacion con etiquetas de perfil. Creatividades house / para todos pueden seguir. Global Privacy Control (GPC) lo activa automaticamente. Consulta la Politica de privacidad (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "Idioma de la aplicación",
        body: "Un visitante nuevo con ubicación de internet en España empieza FloqR en español, y Preferred Language se establece en Spanish. Otros países asignados siguen la misma regla (una IP francesa empieza en francés). Tras la primera visita ganan este ajuste y el idioma guardado del perfil. Cámbialo cuando quieras en My Profile → Language Settings. Los idiomas no admitidos siguen en inglés. Para corregir el texto para todos, Master Admin usa Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Tema del sitio",
        body: "Beta: cambia todo el sitio FLOQR entre Nightlife (neón), Traditional (carbón / blanco), Black Tiffany (negro + Tiffany), White/Black, Purple & White (violeta/coral) y Black & Dark Green (negro + verde bosque). Colores, tarjetas, marca FloqR y chrome cambian juntos. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Interruptor en My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Perfil y ajustes",
        body: "Gestiona tu perfil, My Privacy, notificaciones AI, plantillas ShoutOut, medios públicos, ShoutOuts, listas de invitados, FloqR Inbox y Mingl. Abre Perfil y ajustes para roles, herramientas de vendedor y opciones de cuenta."
      },
      "help-profile-account-type": {
        title: "Tipo de cuenta",
        body: "Personal es la cuenta de patron FloqR predeterminada. Elija Empresa solo si necesita campañas publicitarias (anuncios Inline o Mingl Gist que Master Admin debe aprobar). Sigue siendo patron en ambos casos. Empresa muestra un campo de nombre comercial y la pestaña Campañas."
      },
      "help-profile-height": {
        title: "Estatura",
        body: "Elija primero ft o m y luego escriba su estatura en esa unidad. Pies: 6'0\". Metros: 1.78. No se puede mezclar: 1.78 no se guarda como ft ni 6'0\" como m. EE. UU. usa ft. Todos los demás países y una ubicación de internet no estadounidense usan m. Aun así puede cambiar la unidad."
      },
      "help-profile-country": {
        title: "País",
        body: "Elige tu país en la lista. Primero Estados Unidos, luego Canadá, luego los mercados destacados y el resto. La lista va en la página para que el perfil cargue rápido. El país fija el código móvil (+1 para Estados Unidos), la unidad de altura y ZIP o código postal en la recogida de taxi."
      },
      "help-profile-mobile": {
        title: "Móvil",
        body: "El móvil es obligatorio. FLOQR te reconoce con este número: un móvil es una cuenta. El país rellena el código, por ejemplo (+1) para Estados Unidos. Introduce solo el resto del número. Lo guardamos en formato internacional (E.164) para SMS y WhatsApp. Si ya está en otro acceso FLOQR, deberás usar esa cuenta en lugar de crear una segunda."
      },
      "help-taxi-pickup-address": {
        title: "Dirección de recogida de taxi",
        body: "RydR necesita número, calle, ciudad, estado o provincia (para los países de la lista) y ZIP o código postal. Quienes viven en EE. UU. ponen un ZIP (12345 o 12345-6789). Canadá y otros países, o una ubicación de internet fuera de EE. UU., usan código postal. FLOQR rellena la etiqueta con el país del perfil y la IP. La dirección es privada — no es un dato público de Mingl."
      },
      "help-floqr-handle": {
        title: "Identificador FloqR / Mingl",
        body: "Identificador FloqR / Mingl: solo letras, números, guiones bajos (_) y guiones (-). Sin espacios, emoji ni otros símbolos. Se muestra como @your_handle en perfiles públicos."
      },
      "help-prior-travels": {
        title: "Viajes anteriores (ciudad o país)",
        body: "Liste ciudades o países que ya visitó, separados por comas (Barcelona, Miami, España). Use nombres reales — FLOQR sugiere la grafía de un catálogo y luego Google AI Studio (Gemini) si ha iniciado sesión. Es el datapoint de viaje Mingl público si lo activa en Privacidad."
      },
      "help-future-travel": {
        title: "Destino futuro (ciudad o país)",
        body: "Liste ciudades o países que quiera visitar, separados por comas (Lisboa, Japón). Ciudad o país, no un local ni un barrio. FLOQR sugiere la grafía estándar. Si el viaje está público en Privacidad, BOT DEE puede usar estos destinos igual que los viajes anteriores."
      },
      "help-onboarding": {
        title: "Incorporación",
        body: "Incorporación de patrón/miembro del servicio: solicite Club Admin, DJ, Promoter o acceso de hospitalidad. Los Master Admins también pueden incorporar lugares."
      },
      "help-mingl-search": {
        title: "Acerca de la búsqueda Mingl",
        body: "Busque perfiles públicos por intereses compartidos, estilo de vida, música, viajes, comida, eventos, automóviles, ciudad, nombre de usuario o a quién desea conocer."
      },
      "help-default-template": {
        title: "Plantilla predeterminada",
        body: "Clásico blanco y negro Traditional gratis. La tarjeta muestra una vista previa LED real al tamaño de pantalla principal del local (nombre y dimensión arriba; descripción y etiquetas abajo). Toca Usar para abrir el editor. Busca arriba plantillas públicas, aprobadas por el club y personales por nombre, descripción, etiquetas o popularidad."
      },
      "help-botdee-template-search": {
        title: "Búsqueda de plantillas",
        body: "Usa el campo con lupa (mismo diseño que Search) para encontrar plantillas por nombre, descripción, etiquetas, deportes, VIP, medios o popularidad. Los resultados incluyen plantillas oficiales FLOQR, fondos aprobados por el club y tus fondos personales. Cada tarjeta es una vista previa LED real al tamaño principal — Usar es la única acción."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Una intro de estadio de 20 segundos para cuatro jugadores por $30, disponible en Zebbies Garden DC, Heist Washington DC y Aurelia. Escribe «Football Intro» en Buscar, elige uno de esos locales y sube cuatro fotos que tengas permiso para usar. Solo en pantallas de 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Exclusivo de Heist Washington DC por $30. Tu mensaje aparece 5 segundos frente a la bóveda; luego la puerta de la caja fuerte explota y billetes de $100 saltan detrás de tu texto durante 10 segundos. Al final la pantalla muestra el logo de HEIST sobre Washington DC y todo vuelve a empezar. Escribe «Tengo muchos dólares» en Buscar y pon solo un nombre o elige un @usuario de Instagram / Mingl (máx. 14). La pantalla muestra el nombre y escribe «Tengo muchos dólares... I just did a heist!» letra por letra. Solo en pantallas de 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Exclusivo de Aurelia por $30. La gata Shiloh aparece a la izquierda de la pantalla y tu ShoutOut brilla en blanco en el lado oscuro, a su lado. Los emojis son bienvenidos. Escribe «Shiloh» en Buscar, escribe hasta tres líneas cortas y añade tu @usuario si quieres. Se muestra en los tamaños de pantalla que tiene Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — tarjeta metálica Baller's Express BUSINESS con tu cara bajo el casco. Sube o toma una foto. Gemini aísla el sujeto (bordes aproximados); ajusta zoom/posición. Casco, borde y chip permanecen. Empresa opcional (máx. 18, MAIÚSCULAS; preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween por $15, en todos los clubes. El clásico tablero ShoutOut de tres líneas sobre un cementerio a la luz de la luna con calabazas de Halloween; los emojis son bienvenidos. Al final de cada ciclo, fantasmas blancos salen de una tumba y se lanzan hacia el público mientras se alza la Parca y vuelan murciélagos. Escribe «Halloween» en la búsqueda, redacta hasta tres líneas cortas y añade tu @usuario si quieres. Se muestra en pantallas de 96×48, 64×48 y 64×32."
      },
      "help-club-template-repository": {
        title: "Plantillas de tu club",
        body: "Las plantillas creadas solo para tu club aparecen primero, marcadas con «Exclusivo de» y el nombre del local. Las plantillas asignadas son las que los clientes pueden elegir en tu club; cámbialas con Asignar plantilla o Quitar plantilla. La búsqueda encuentra una plantilla aunque falte una tilde o haya una pequeña errata."
      },
      "help-employee-network": {
        title: "Red de empleados y personal",
        body: "Solo se muestran personas vinculadas a este club: personal designado o aprobado aquí, administradores del club y personal afiliado a este club. Para dar un rol a alguien, escribe su nombre, usuario o email en Designar cliente para un rol, toca Seleccionar junto a la persona correcta, elige el rol, luego toca Designar rol al cliente seleccionado y confirma. La persona necesita primero una cuenta de cliente FLOQR. Los camareros, camareras y bottle girls de la lista pueden ser representantes de atención al cliente (CSR)."
      },
      "help-template-tags": {
        title: "Etiquetas de plantillas",
        body: "Añade palabras que los clientes podrían escribir al buscar una plantilla en tu local, como noche de partido o cumpleaños. Los Gestores de plantillas pueden añadir etiquetas. Los Administradores de plantillas y los Club Admins también pueden quitarlas. El Club Admin asigna estos roles en Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Vista previa de una plantilla",
        body: "Toca Vista previa en cualquier tarjeta de plantilla para verla en una pantalla de ejemplo con texto e imágenes inventados. Cambia entre los tamaños de pantalla de este local. Tu propio ShoutOut muestra tus palabras y fotos."
      },
      "help-display-idle-default": {
        title: "Pantalla en espera: Use ShoutOut @ local",
        body: "Cuando no se muestra ningún ShoutOut, Display 1 muestra «Use ShoutOut @» con el nombre de tu local. Cada ShoutOut aprobado se muestra 10 minutos y luego la pantalla vuelve sola a ese mensaje. Restablecer la pantalla predeterminada en Club Admin lo hace al instante."
      },
      "help-mingl-requests": {
        title: "Acerca de Mingl Solicitudes",
        body: "Las solicitudes de amigo o Mingl enviadas y recibidas aparecen aquí. Las solicitudes permanecen en la página principal Mingl; Las conversaciones aceptadas se abren en Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "Registros de entrega SMS y WhatsApp",
        body: "Club Admin → Marketing → Registros SMS y WhatsApp muestra Twilio SMS y WhatsApp de este local (prueba marketing, alertas). Las mismas filas en Master Admin → Twilio. Dry-run: faltaron secretos o From — no se entregó ni se debitó crédito. Teléfonos enmascarados."
      },
      "help-club-messaging-credit": {
        title: "Crédito SMS y WhatsApp",
        body: "Cada paquete de 10 $ financia 7,00 $ de capacidad Twilio; FloqR retiene 3,00 $ de margen. Paquete SMS → 466 mensajes (≈ 0,015 $ SMS US). Paquete WhatsApp → 233 mensajes (≈ 0,030 $ Twilio + Meta marketing). Con saldo 0, compre otro paquete antes de enviar. Desbloqueo SMS ops (10 $) incluye un paquete SMS. Servicio WhatsApp (10 $) incluye un paquete WhatsApp. Cálculo: 10 $ → 466 SMS o 233 WhatsApp (7,00 $ Twilio / 3,00 $ FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Campañas de marketing",
        body: "Elija plantilla del sector, cargue fondo e imágenes extra, edite textos y guarde o envíe. El envío debita créditos SMS o WhatsApp en Crédito de mensajería."
      },
      "help-club-in-app-marketing": {
        title: "Marketing in-app",
        body: "Publica un flyer o un video de hasta 30 segundos en nombre de tu club. Cuando está pagado y aprobado por FLOQR, aparece en la pantalla de carga de la búsqueda, en Mingl, RydR y en otras pantallas de FLOQR. Publicadores de anuncios del club permite que un miembro del equipo publique anuncios para el club (rol Club Ad Poster). No necesitas créditos SMS."
      },
      "help-public-media-sharing": {
        title: "Medios públicos y uso compartido de datos",
        body: "Elige varias imágenes o videos cortos a la vez y luego ordena su posición en el perfil público. Los perfiles admiten hasta 8 imágenes y 2 videos cortos."
      },
      "help-vip-terms-consent": {
        title: "Términos VIP reserV",
        body: "Tras retener una mesa, abre la página de Términos, léelos y acepta una vez (marketing opcional aparte). El consentimiento se guarda antes de FloqR Stripe Checkout — como un ShoutOut de pago, luego recibo y pase."
      },
      "help-vip-door-pass": {
        title: "Pase de puerta VIP reserV",
        body: "Tras confirmar el depósito, Mi perfil → Reservas → Mostrar pase para un QR de un solo uso. Trae ID 21+. El personal usa VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Check-in en puerta VIP reserV",
        body: "Los VIP Managers abren VIP reserV Door para esta noche. Escanea o pega el token, confirma ID 21+, check-in. No-show solo tras gracia. Un enlace notify no cambia el estado."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS de recibo VIP y redacción de facturas",
        body: "Los SMS de recibo solo usan la API Twilio Messages con registro. Los números FLOQR-YYYYMMDD-… y VR-… siguen legibles en los logs."
      },
      "help-vip-payment-collector": {
        title: "Cobrador de pago VIP reserV y Club POS",
        body: "Preferido para clubs en vivo con Toast/SpotOn: Club POS — FLOQR reserva/retiene/mapa; el POS cobra depósito, cuenta y gasto. Alternativas: Club Stripe, FloqMedia Stripe (FloqR) o motor VIP + CSV. Aurelia (Demo Club) usa FloqMedia Stripe por defecto — pregunte a BOT DEE los pasos Master y Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Estado isBooked de mesas VIP en Firestore",
        body: "Cada club VIP onboarded tiene un doc Firestore por número de mesa y noche: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. El id es el número impreso (p. ej. T1, B3). Tras completar la reserva: isBooked \"1\", isBookedYes \"yes\". Libres: \"0\" / \"no\". Los holds no cambian isBooked. Cancelar → \"0\". getVipAvailability usa isBooked como estado de reserva. Cancelar siempre pone isBooked en \"0\"; FloqMedia/Club Stripe puede reembolsar el depósito según la política del club."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Configurar FloqMedia Stripe para Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) usa FloqMedia Stripe (FloqR Checkout) como cobrador de depósito VIP por defecto — los patronos pagan en el Stripe de plataforma FloqR y luego la mesa queda reservada.\n\nPasos Master Admin:\n1) Abrir Master Admin → Features Mgmt → VIP reserV Payments.\n2) Confirmar que VIP Reservations está habilitado en la red.\n3) Seed / refresh de proveedores POS solo si más adelante usa Club POS — no hace falta para FloqMedia Stripe.\n4) Dejar Aurelia en FloqMedia Stripe salvo Club POS o Club Stripe.\n5) Tras depósitos, revisar Network VIP billing.\n\nPasos Club Admin (Aurelia):\n1) Entrar como temp_clubadmin_1@floqr-demo.com (OTP por email en el inicio) o Club Admin de Aurelia.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) En Payment collector, elegir FloqMedia Stripe (FloqR).\n4) Mantener Require deposit before table is marked booked.\n5) Guardar Save payment collector.\n6) Prueba: vip.html?location=temp-democlub-1 → retener mesa → Términos → Pagar depósito (tarjeta test 4242…).\n7) Door / facturación: Open Door y Refresh billing.\n\nNo elija Club POS en demos Aurelia salvo sandbox Toast/SpotOn. FloqMedia, Stripe, ShoutOut y VIP reserV no se traducen."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio es la biblioteca Master Admin de SMARTstencils y SMARTbackgrounds. Las tarjetas Place SMARTview guardadas aparecen a la derecha — clic para asignación o contenido Place (alias, cosas que hacer, seguridad). Borradores: nombre, sanitizador, SOS2FA y motivo antes de revisión. Publicar: seleccionar borrador en cola y Publish (SOS2FA + motivo). SMARTbackgrounds: SVG, JPEG, PNG o WebP; SMARTstencils solo SVG."
      },
      "help-smartview-place-content": {
        title: "Contenido Place SMARTview",
        body: "Edite smartViewPlaces para una ciudad canónica. Alias, uno por línea — Mónaco y Monte Carlo comparten id; Washington DC acepta DC, D.C. y District of Columbia. Cosas que hacer (3–5 líneas) para la pestaña Things de BOT DEE; texto de Security para la pestaña Security. Guardar y publicar con SOS2FA + motivo. Tras publicar, BOT DEE muestra Things y Security en consultas solo de ciudad."
      }
    },
    "it": {
      "help-smartvisuals-create": {
        title: "Crea / modifica SMARTvisuals",
        body: "Crea o modifica una bozza SMARTstencil o SMARTbackground. Il nome è obbligatorio. Gli SMARTstencils devono essere SVG. Gli SMARTbackgrounds accettano SVG, JPEG, PNG o WebP. I file sono sanificati sul server. Le bozze non arrivano ai patron prima di una pubblicazione con audit. L’arte è illustrazione FLOQR, non foto né un marchio ufficiale di destinazione o Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification Mingl Room",
        body: "Un invito compatto Mingl Room può comparire su Search quando imposti un orario per una room BOT DEE, o un amico Mingl ti invita. L’host vede la propria room programmata su Search senza la query demo Cancun. Vedi invito apre Room SMARTview. Join Now va a BOT DEE, non Mingl chat. Non ora nasconde la scheda in questa scheda; Inbox tiene Review BOT DEE invite. La query demo Cancun è solo Studio. L’arte è illustrazione, non foto. Le room Join Now senza orario non appaiono su Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview con SMARTvisuals",
        body: "Room SMARTview mostra l’invito Mingl: orario, RSVP o stato live, e Join Now. Join Now su Search apre BOT DEE (non Mingl chat) con room= e t=. SMARTstencils e SMARTbackgrounds seguono il titolo autorizzato — Cancun Trip usa arte di viaggio, non una foto reale di Cancun. La chat BOT DEE privata non sceglie mai l’arte. Un Ad etichettato sotto è un campione da quei tag. Vuoto per chat privata o iniezione; non è un inserzionista live."
      },
      "help-scheduling-schedule-for": {
        title: "Pianificazione del personale",
        body: "Pianifica turni e ingaggi, poi avvisa ogni persona tramite Inbox, Email, SMS o WhatsApp. In «Turni per» scegli il calendario su cui lavori: «Il mio calendario DJ» è il tuo calendario, «Club» elenca i club che gestisci e «Società di promozione» le società per cui fai promozione. Ogni calendario ha il proprio abbonamento da 20 $/mese. I turni assegnati a te compaiono in «I miei incarichi», dove li confermi o li rifiuti."
      },
      "help-staff-marketing-consent": {
        title: "Consenso marketing del personale",
        body: "Quando entri nel team di un locale o di un evento, devi selezionare la casella del consenso marketing. Consente a quel locale o organizzatore, e ai suoi amministratori e manager, di usare il tuo nome FLOQR, il tuo ruolo e le tue foto e i tuoi video pubblicati su siti web, volantini e social media (Instagram, Facebook, TikTok, YouTube e simili) senza chiederti di nuovo il permesso per ogni utilizzo. Non possono pubblicare il tuo numero di telefono né la tua email. Puoi revocarlo in qualsiasi momento in Il mio profilo, scheda Servizi e membri del servizio. La revoca interrompe il nuovo marketing; i materiali già stampati o pubblicati non devono essere ritirati. I Club Admin vedono lo stato del consenso di ogni membro del personale in Rete di dipendenti e personale e in Personale in evidenza."
      },
      "help-botdee-privacy-session": {
        title: "Privacy e sessione BOT DEE",
        body: "La pausa di cinque minuti termina la sessione dal vivo. Non cancella questa chat da connesso, i ricordi o i flussi. Restano anche le copie in Il mio profilo → Funzioni e ordini → My BOT DEE. Gli ospiti restano effimeri. Le chat Mingl non vengono mai copiate qui. Invio invia; Maiusc+Invio inizia una nuova riga. Nome e tono sono in Il mio profilo → My BOT DEE, non un pulsante in chat."
      },
      "help-botdee-place-search": {
        title: "Chiedere a BOT DEE i locali FLOQR",
        body: "Chiedi in parole semplici — ristoranti di sushi a Washington DC, club a DC o un club per nome. BOT DEE cerca solo venue FLOQR onboardate, non Google o Yelp. I risultati aprono una Place SMARTview compatta (nome, breve testo, valutazioni, link alla pagina pubblica) con SMARTbackground — non un pozzo foto. Hey e Hi sono saluti — non cercano venue. Miami o let’s talk Miami allega Miami Place SMARTview anche se i club sono già elencati. Nominare una città con VIP reserV (reservations in Miami) allega ancora Place SMARTview accanto alla card VIP. Foto dei patron e pitch ShoutOut restano fuori se non li hai chiesti. Se non c’è ancora nulla, BOT DEE lo dice. Place SMARTview = testo del flusso, SMARTbackground pubblicato e tag. Prenotare un tavolo in un club a Milano in Milan Fashion Week avvia VIP reserV. Senza intento: prima la scheda, poi una frase naturale (niente etichette interne). Incollare la copia Place di BOT DEE non è uno ShoutOut né VIP reserV. Solo parlare: Don Papi the founder said humans like talking to bots. Le schede Cose da fare, Sicurezza e Pendolarismo mostrano solo ciò che FLOQR ha già pubblicato per il locale o la città: serate, età e abbigliamento, indirizzo. Restano vuote se non c’è nulla. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Chatta con BOT DEE nella pagina BOT DEE con parole semplici: eventi e club, ShoutOut, Mingl, RydR, BartR, FloqCAST, il tuo profilo, gli orari del personale o gli strumenti Club Admin. Premi Invio per inviare; Maiusc+Invio inizia una nuova riga. BOT DEE chiacchiera come una persona (prova How are you?) e cerca solo quando chiedi come fare qualcosa in FLOQR. Se hai effettuato l’accesso, BOT DEE conserva questa chat se aggiorni o apri un altro telefono, e dopo la pausa può riprendere la cronologia salvata. La pausa non cancella la chat. Le risposte usano la classificazione del tuo account. Se hai effettuato l’accesso, BOT DEE vede gli stessi datapoint pubblici volontari che vedi tu (musica, cibo, viaggi, hobby e il resto di Privacy datapoint sharing) — mai email, telefono, dati della carta o GPS. Tocca Impostazioni sotto la casella di chat per chat e memorie salvate. Tocca una foto in chat per aprirla in una finestra. Chiudi con X o Chiudi per tornare alla chat. Il + in alto a destra apre le chat salvate e non le elimina."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Risoluzione problemi SMARTview",
        body: "Scheda vuota: campi nascosti o blocco. Salvataggio fallito: accedi — le traduzioni stanno sul server. In attesa o errore: lingua di origine etichettata. Solo il titolare modifica. SMARTviews Master Admin resta il catalogo mock; Places e Yelp restano off. Il tema segue Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "SMARTsummary resta sincronizzato",
        body: "Modifica lo SMARTsummary nella lingua predefinita del profilo. Il salvataggio è immediato. Schede e SMARTview aperti si aggiornano dallo stesso record. Le traduzioni partono in background e non sovrascrivono una modifica più recente. Se nascondi il profilo, blocchi qualcuno o elimini l’account, le schede scompaiono. Gemini non sovrascrive il tuo testo."
      },
      "help-botdee-smartcard-search": {
        title: "Chiedere a BOT DEE chi è qualcuno",
        body: "“Who am I?” apre il tuo SMARTview. “Who is …”, “What do you know of …” o “What about …” più nome, cognome, nome visualizzato, handle Mingl o FloqR, o un handle social (Instagram, TikTok, X). Solo quei campi di identità — non bio, like, drink o generi. Un risultato apre una scheda People SMARTview in chat — non un elenco markdown né una griglia di foto. Più risultati mostrano SMARTcard compatte. Profili privati, bloccati o non pubblicati non compaiono — BOT DEE non conferma se l’account esiste."
      },
      "help-botdee-smartcard": {
        title: "SMARTcard persone",
        body: "Se più profili pubblici FLOQR corrispondono, BOT DEE mostra SMARTcard compatte in chat: prima la foto a tutta larghezza, poi nome e handle, poi un SMARTsummary compatto senza riquadro imbottito. Tocca una scheda per aprire lo SMARTview completo — stesso impilamento. Le schede usano lo stesso profilo pubblico e SMARTsummary. Aprire una scheda non chiama Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Digita Ver, Vers o Version — le maiuscole non contano. BOT DEE mostra la scheda della versione. Una domanda più lunga come “qual è la tua versione?” mostra comunque quella scheda."
      },
      "help-botdee-version-smartview-status": {
        title: "Lo stato Version SMARTview è una sonda live",
        body: "Lo stato del servizio è sondato su questa richiesta Version: Functions e package raggiungibili con Gemini configurato → Operativo; Functions e package ok ma Gemini non configurato → Degradato; Functions assenti da questa richiesta → Non disponibile. Mai un’etichetta statica Non verificato. Il modello IA mostra l’id Gemini configurato di questo deployment anche se questo turno non ha generato. I timbri frontend e backend possono differire; entrambi sono etichettati. Master Admin può vedere diagnostica extra in Dettagli tecnici — i patron no."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Schede Version SMARTview",
        body: "Panoramica descrive BOT DEE e apre Dettagli tecnici senza uscire dalla chat. Novità elenca solo i cambiamenti verificati di BOT DEE e Gemini — non Master Admin, strumenti beta tester o altre note di prodotto FLOQR. Aiuto ripete il comando Ver / Vers / Version. Cambiare scheda o espandere tiene la bozza non inviata e lo scorrimento. La scheda usa il tuo Site Chrome — non c’è un secondo tema."
      },
      "help-botdee-session-popout": {
        title: "Finestra Room e Place",
        body: "Quando BOT DEE apre un Room SMARTview, la scheda riempie lo schermo e tiene i propri controlli, tra cui Entra ora, Invita e l’itinerario. Chiudi riporta solo a questa chat BOT DEE. Il compositore resta in basso nella stessa sessione, con gli stessi messaggi. Place SMARTview, People SMARTview e Version SMARTview restano nel filo e scorrono con esso. Tocca un Place SMARTview per riempire lo schermo con quella scheda e i suoi controlli, leggila, poi Chiudi. Chiudi rimette questi SMARTviews nel filo."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "Nella chat BOT DEE di’ Open Room SMARTview, Start a group chat, o pianifica un viaggio a Cancun in parole semplici. Poi: Entra ora o Imposta un orario. Entra ora apre una sessione di amici Mingl subito e non mette una scheda su Search. Imposta un orario è quando inizia la room BOT DEE — non Shared Itinerary — e attiva SMARTnotification di Search per te e gli amici Mingl invitati. Invita solo amici Mingl — host più 7 ospiti. Anche gli ospiti possono invitare. Unirsi non è un pagamento e non apre un conto condiviso. BOT DEE non prende mai numeri di carta. I messaggi BOT DEE privati restano privati. Site Chrome segue Appearance. Una room live resta aperta fino a End Room, circa quattro ore dopo l’apertura, o se tutti sono assenti da circa 15 minuti. La pausa della chat BOT DEE privata è distinta."
      },
      "help-botdee-room-smartview-invite": {
        title: "Invita amici Mingl",
        body: "Dopo Confirm (Join Now o Set a schedule), Invite mostra solo i tuoi amici Mingl. Tocca un amico o scrivi Invite lorna — Inbox riceve Review BOT DEE invite. Dopo Invite sent resta in questa stanza BOT DEE e scrivi — è la chat di gruppo. Aprono Inbox Review BOT DEE invite oppure Search Join Now (botdee.html?room=, mai Mingl chat). Il chip resta grigio con Invite sent — un secondo tocco non invia un secondo invito. È un comando Room SMARTview, non VIP reserV né People SMARTview Invite. Non è un link pubblico. Capienza: host più 7. Gli ospiti possono invitare altri amici Mingl finché l’host non lo disattiva. Entrare non è un pagamento. Se un chip sei tu o qualcuno già in sessione, resta Sei tu o Già in questa sessione e non invia un secondo invito."
      },
      "help-botdee-room-smartview-join": {
        title: "Unisciti a una sessione BOT DEE",
        body: "Apri l’invito Inbox (Review BOT DEE invite) o Search Join Now autenticato come l’amico Mingl destinatario. Join Now apre BOT DEE (botdee.html?room=, non Mingl chat). Scrivi in quella stanza BOT DEE — è la chat di gruppo Room SMARTview. Tu e gli amici Mingl invitati la condividete; i nomi sono visibili ai membri. Account sbagliato, scaduto o revocato rifiuta. Entrare nella room non è entrare in un conto e non approva un pagamento. BOT DEE non prende mai numeri di carta."
      },
      "help-botdee-room-smartview-end": {
        title: "Termina Room SMARTview",
        body: "Solo l’host può terminare una room. Terminare non addebita nessuno e non cancella le chat private altrui. Un conto condiviso non pagato va prima pagato o annullato. Una room live resta aperta fino a End Room, circa quattro ore dopo l’apertura, o se tutti sono assenti da circa 15 minuti. La pausa della chat BOT DEE privata non è un logout della room. Un ospite che esce non termina la room se l’host è presente."
      },
      "help-botdee-room-smartview-tab": {
        title: "Conto condiviso Room SMARTview",
        body: "Prima l’opt-in. Poi aggiungi una riga. Chiudi con un pagatore o diviso. Solo gli uid che confermano vengono addebitati via FloqR Stripe. Entrare nella room non è entrare nel conto. BOT DEE non prende mai numeri di carta. Club POS più avanti."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Chi paga",
        body: "Chiedi Who’s paying in Room SMARTview per vedere l’opt-in. Nessuno viene addebitato perché qualcuno ha detto buy. Le ultime quattro della carta restano sulla ricevuta del pagatore."
      },
      "help-botdee-room-smartview-kick": {
        title: "Rimuovi qualcuno da Room SMARTview",
        body: "Solo l’host può rimuovere un ospite. Un amico rimosso non legge altri messaggi della room. Una risposta del modello non può espellere nessuno."
      },
      "help-botdee-room-smartview-share": {
        title: "Condividi in Room SMARTview",
        body: "Share this conversation non copia mai il tuo thread BOT DEE privato. BOT DEE mostra un’anteprima di fatti condivisibili da questo messaggio, contrassegnati come provvisori. Puoi modificare o togliere fatti. Profili e SMARTsummary restano fuori dalla room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Entra ora o imposta un orario",
        body: "Dopo il setup Room SMARTview, scegli Entra ora o Imposta un orario. Entra ora apre la sessione BOT DEE subito e non mette una scheda su Search. Imposta un orario è quando inizia la room BOT DEE — non Shared Itinerary. Un orario futuro attiva SMARTnotification di Search solo per te e gli amici Mingl invitati. Gli ospiti RSVP finché la room è live; poi Join Now apre BOT DEE (non Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Condividere una prenotazione headless in Room SMARTview",
        body: "In una Room SMARTview le scelte VIP reserV o ShoutOut dell’host appaiono a tutti. I membri votano Sì o No. Hold it e il pagamento restano all’host — unirsi e votare non è un pagamento. BOT DEE non prende mai numeri di carta. Stripe si apre in un pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Eleggere un host Room SMARTview",
        body: "Chiunque nella sessione può essere host. Candidati te stesso o un altro membro. Un candidato diventa host al 60% dei membri attualmente presenti (arrotondato per eccesso). Se l’host esce, gli altri eleggono un nuovo host — la room resta aperta. Kick e End restano all’host eletto."
      },
      "help-botdee-smartview-review": {
        title: "Rivedi e correggi lo SMARTsummary",
        body: "Gemini bozza solo dai campi pubblici in FLOQR — non a ogni vista. Se un fatto è sbagliato, nascondi il campo o modifica il riassunto. Il tuo testo non viene sovrascritto. Un conflitto di profilo chiede revisione. Segnala una scheda errata dall’overlay."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview e Site Chrome",
        body: "People SMARTview usa il Site Chrome FLOQR di chi guarda (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Nessun secondo tema. Cambiare chrome aggiorna la scheda senza perdere la bozza chat."
      },
      "help-botdee-smartview-categories": {
        title: "Categorie SMARTview",
        body: "Quattro schede: Social, Dating, Dining, Viaggi futuri. Social si apre su Musica, poi Nightlife, Sport, Eventi. I tag sono solo ciò che hai condiviso — niente titoli duplicati né viaggi o voti inventati. I viaggi futuri mostrano solo destinazioni pubbliche."
      },
      "help-botdee-smartview-media": {
        title: "Foto e video SMARTview",
        body: "La scheda compatta usa lo stesso hero della pagina pubblica FLOQR — il primo elemento Profile Media (8 foto + 2 video). Tocca per Foto e Video da quegli slot pubblici. Scorri o frecce, poi X (o Escape) torna allo stesso chat e bozza."
      },
      "help-botdee-smartview-privacy": {
        title: "Privacy SMARTview",
        body: "SMARTview mostra solo campi già pubblici in FLOQR. Non è ricerca web. Dating solo con opt-in. Nascondi un campo in Il mio profilo e sparisce. Chi è bloccato non vede la scheda. Segnala un riassunto errato dall’overlay."
      },
      "help-botdee-smartview-translation": {
        title: "Traduzione SMARTview",
        body: "Il tuo SMARTsummary è salvato nella lingua predefinita del profilo — quella è la fonte, anche se non è l’inglese. Dopo il salvataggio FLOQR mette in coda una traduzione per ogni altra lingua, incluso l’inglese. Un visitatore inglese vede lo SMARTsummary in inglese a lavoro finito. In attesa o errore i visitatori vedono la lingua di origine etichettata — mai una traduzione vecchia come attuale."
      },
      "help-botdee-smartview-edit": {
        title: "Modifica lo SMARTsummary",
        body: "Solo tu modifichi lo SMARTsummary nella lingua predefinita del profilo. Il salvataggio è immediato. Le traduzioni partono in background. Gemini non sovrascrive il tuo testo. Se il profilo pubblico cambia, FLOQR chiede una revisione invece di sostituirlo."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Account FloqR per Spatial Studio",
        body: "Spatial Studio su FloqMedia usa il tuo account FloqR esistente. Non c’è registrazione FloqMedia. Le bozze ospite restano nel browser FloqMedia finché non confermi il collegamento a questo account FloqR. FloqR emette un codice di autorizzazione monouso (PKCE). I token non sono salvati nel file del progetto spaziale."
      },
      "help-sinema-virtual-set": {
        title: "Set virtuale Si-nema",
        body: "Si-nema carica un progetto FloqMedia Spatial Studio concesso come set virtuale. FloqR memorizza solo id progetto e revisione fissata — foto, pose, mesh e geometria semantica restano su FloqMedia. Il primo salvataggio scena FloqR avvia 48 ore da quel timestamp server; i salvataggi successivi non lo azzerano. Dopo serve un’autorizzazione separata. Un modello video non può preservare esattamente questa geometria."
      },
      "help-sinema-stencils": {
        title: "Stencil Si-nema",
        body: "Uno stencil Si-nema è un luogo che hai misurato in Spatial Studio, salvato con telecamere con nome come apt_bedroom.cam_bedside. Pubblica un’autorizzazione Si-nema per il progetto, poi scegli «Salva come stencil Si-nema» nella scheda FloqR. Si-nema conserva solo il tag dello stencil, i nomi delle telecamere e la revisione fissata. La pianta, le foto e il 3D restano in Spatial Studio. Una stanza con dimensioni stimate resta indicata come stimata finché non aggiungi le misure. Si-nema è in beta."
      },
      "help-sinema-cast-profile": {
        title: "Il tuo profilo cast Si-nema",
        body: "Un profilo cast è la tua immagine per i tuoi film Si-nema. Solo tu puoi creare il tuo. Le foto di riferimento devono mostrare abiti aderenti. Le foto nude o in biancheria intima vengono rifiutate. Inserisci la tua altezza e le misure che desideri, accetta il consenso all’uso della tua immagine e conferma di avere almeno 18 anni. Il profilo può essere filmato solo dopo una verifica dell’età con documento d’identità. Puoi revocare il consenso in qualsiasi momento e il profilo non viene più usato."
      },
      "help-sinema-ads-placements": {
        title: "Interruzioni pubblicitarie e product placement in Si-nema",
        body: "Le interruzioni pubblicitarie vanno solo dove finisce una scena. Un’inquadratura può avere spazi per il product placement, come un cartellone davanti a cui passi. Scegli tu, spazio per spazio, se può comparire un marchio a pagamento. Uno spazio rifiutato o non venduto mostra un marchio fittizio. Gli episodi con placement a pagamento mostrano un avviso all’inizio e dopo ogni interruzione."
      },
      "help-sinema-ad-screens": {
        title: "Gli schermi nel tuo film Si-nema",
        body: "Cartelloni, camion LED, rimorchi del caffè, WindowAds, display ShoutOut e poster LED in uno stencil Si-nema sono superfici schermo. Quando consenti un marchio a pagamento su uno schermo, il video o l’immagine approvati dal marchio vengono applicati a quello schermo dopo la ripresa, così appaiono esattamente come il marchio li ha approvati. Un cartellone digitale può ruotare fino a tre marchi per scena. Gli altri schermi mostrano un marchio per scena. Uno schermo rifiutato o non venduto mostra un marchio fittizio."
      },
      "help-botdee-privacy-assistant": {
        title: "Privacy Assistant BOT DEE",
        body: "Cambia in Il mio profilo cosa vedono gli altri utenti FLOQR — BOT DEE non aggiunge un secondo interruttore pubblico. Se la ricerca web ha collegato la persona sbagliata, puoi contestare senza cambiare il profilo. BOT DEE non promette la cancellazione su siti terzi."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Ogni raccomandazione può mostrare prove, data di verifica, personalizzazione e sponsorship. Puoi chiedere a BOT DEE di non personalizzare questa ricerca."
      },
      "help-botdee-research-library": {
        title: "Research Library BOT DEE",
        body: "Salva luoghi e schede chieste a BOT DEE. Un Place ID Google non è una copia di foto o recensioni. Puoi aggiornare o eliminare. Le cache con licenza restano off finché il provider non è approvato."
      },
      "help-botdee-smartview": {
        title: "Vedi il mio SMARTview",
        body: "Vedi il mio SMARTview mostra la tua scheda Persona dai campi pubblici FLOQR, con gli stessi Profile Media della pagina pubblica — non mock di club o ristoranti. Modifica il mio SMART Summary cambia il riassunto nella lingua del profilo. I mock club/ristorante stanno in Master Admin → Features → BOT DEE → SMARTviews. Niente Places o Yelp live."
      },
      "help-botdee-memory": {
        title: "Chat BOT DEE salvate",
        body: "Apri Funzioni e ordini → Il mio BOT DEE per salvare le chat dopo la pausa, esportare o eliminare la cronologia. La pausa di cinque minuti chiude la sessione dal vivo. Con opt-in BOT DEE tiene la chat. Gli ospiti non vengono salvati. Mingl resta in Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Cosa BOT DEE sa di me",
        body: "I fatti salvati con il tuo consenso sono in Funzioni e ordini → Il mio BOT DEE. L’elenco è vuoto se la memoria è spenta o non c’è nulla. Esporta o elimina qui. BOT DEE non memorizza l’IP. Mingl non viene copiato."
      },
      "help-search-settings-appearance": {
        title: "Settings su Search",
        body: "Nella schermata Search tocca Settings per aprire Profile & Settings sulla scheda Appearance — lì c’è Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). La tile Settings usa lo stesso pack di icone chrome degli altri marchi Search."
      },
      "help-club-website-feed": {
        title: "Feed per il sito del club",
        body: "Mostra la pagina del club FLOQR pubblicata sul tuo sito. Tocca «Genera chiave e link», poi incolla il codice iframe nel sito o dai il link JSON o RSS al tuo webmaster. Il feed mostra prossimi eventi, DJ e personale in evidenza, galleria e contatti, secondo le impostazioni della pagina pubblica. Le foto del personale compaiono solo se il consenso per le foto è confermato. Generare una nuova chiave disattiva i vecchi link, compresi quelli dell’orario del personale."
      },
      "help-featured-staff": {
        title: "Personale in evidenza",
        body: "Seleziona il personale da mostrare nella pagina pubblica del club. Per ogni persona tocca una delle sue foto FLOQR o scegli «Carica dal computer». Puoi cambiare il ruolo mostrato sotto il nome. Tocca «Save Public Profile» per pubblicare. Prima di pubblicare foto, ottieni il consenso di ogni persona e seleziona la casella del consenso per le foto."
      },
      "help-shoutout-recommendations": {
        title: "Consigli ShoutOut",
        body: "Scegli uno stile e un tipo di evento, poi tocca «Improve My ShoutOut» per avere idee adatte al tuo modello e alla dimensione dello schermo. Tocca un'idea per inserirla nel messaggio e modificala se vuoi. «Use Past ShoutOut» recupera uno dei tuoi messaggi precedenti."
      },
      "help-ai-recommendations": {
        title: "Consigli IA",
        body: "Idee scritte per te in base al locale, al tipo di evento, alla tua bozza e al tuo profilo. Ogni idea rispetta già righe e caratteri dello schermo scelto. Toccane una per usarla."
      },
      "help-trending-shoutouts": {
        title: "ShoutOut di tendenza",
        body: "ShoutOut popolari approvati da FLOQR, prima quelli adatti alla musica di questo locale. Toccane uno per usarlo."
      },
      "help-generic-shoutouts": {
        title: "ShoutOut generici",
        body: "Idee pronte per momenti comuni come compleanni e feste. Toccane una per usarla, poi personalizzala."
      },
      "help-beta-tester": {
        title: "Test beta",
        body: "A volte FLOQR invita i clienti a provare nuove funzioni in anticipo. Se hai aperto il link dall’email, accedi una volta a FLOQR: torni qui con l’invito. L’invito arriva in Posta in arrivo; aprilo restando connesso allo stesso account. Leggi l’Accordo di beta test FloqR (QA / UAT non ancora completata, COSÌ COM’È), spunta entrambe le caselle obbligatorie (Accordo e disclaimer sulle transazioni), poi Accetto e partecipo alla beta. Vedrai una conferma chiara dell’iscrizione e della registrazione del consenso. Solo le funzioni scelte per te compaiono poi in Cerca con l’etichetta Beta. Possono cambiare o essere disattivate durante i test. Gli inviti scadono dopo 7 giorni e valgono solo per l’account destinatario."
      },
      "help-beta-booking-disclaimer": {
        title: "Disclaimer sulle transazioni di prenotazione",
        body: "Come beta tester FloqR, accetti che annullare i pagamenti durante la beta è difficile. Vendite di biglietti, prenotazioni tavolo, ingresso VIP e altri pagamenti sulle funzioni beta sono definitivi e non rimborsabili da FloqMedia. Partecipi a tuo rischio. Le controversie su ingresso o pagamento si risolvono con il locale o il processore di pagamento (es. Stripe, Papi o Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox contiene System Messages e messaggi di supporto interni. L’elenco si carica per primo così i messaggi appaiono subito. Tocca il pulsante fluttuante New Message per scrivere — digita un nome o @username per trovare un destinatario consentito (Club Admin, CSR o staff approvato). La chat patron-a-patron resta in Mingl dopo il Mingl reciproco. Aprire un invito di turno non conferma — rivedi e Approve selected su Work Calendar."
      },
      "help-location-search": {
        title: "Ricerca in base alla posizione",
        body: "FLOQR mostra prima gli eventi e i club più vicini a te, poi per nome. Se lo consenti, usa la posizione del telefono o del browser (GPS); altrimenti stima la tua città dalla connessione internet (IP). Scrivi un luogo, ad esempio Club a Monaco, per cercare altrove: anche lì i risultati partono dai più vicini a te. Puoi disattivare l'accesso alla posizione nelle impostazioni del browser o del telefono."
      },
      "help-welcome": {
        title: "Benvenuto su FLOQR",
        body: "Accedi con Google, Microsoft, Facebook o una password monouso (OTP). Un OTP è un codice breve che FLOQR invia alla tua email, su WhatsApp (in tutto il mondo) o via SMS (solo numeri di USA e Canada). Inserisci il codice entro pochi minuti per accedere, senza password da ricordare. Ogni codice funziona una sola volta. Non condividere mai il tuo codice."
      },
      "help-ad-campaigns": {
        title: "Campagne pubblicitarie",
        body: "Pubblica un'immagine del flyer o un video fino a 30 secondi per la tua attività, il tuo club, il tuo gruppo promozionale o il tuo servizio (DJ, fotografo, promoter, FloqQ). Scegli Inline ($45 / 7 giorni — schermata di caricamento della ricerca e schermate delle funzioni) o Mingl Gist ($25 / 7 giorni — storie), la durata e chi deve vederlo (età, genere, città, interessi). Paga con carta o abbonamento mensile; gli account approvati possono pagare con fattura. FLOQR controlla ogni annuncio pagato prima della pubblicazione e gli annunci rifiutati vengono rimborsati. I miei annunci mostra stato, visualizzazioni, clic e fattura."
      },
      "help-completed-shoutouts": {
        title: "ShoutOuts completati",
        body: "Gli ShoutOut completati sono ShoutOut approvati dal club (e terminati) per i tuoi record. Archivia sposta uno ShoutOut da Completati ad Archive con testo e media compressi (se presenti). Riusa apre Search con lo stesso testo. Salva come modello appare solo se lo sfondo del modello è modificabile (IsModifiable). Le ricevute pagate restano in FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "ShoutOut archiviati",
        body: "Archive memorizza una copia compressa del testo e dei media dello ShoutOut completato (se presenti) in storage Firebase economico e lo rimuove da Completati. Apri Archive quando vuoi. Riusa funziona anche da Archive."
      },
      "botdee-ask-floqr": {
        title: "Chiedi FloqR con BOT DEE",
        body: "Chiedi FloqR con BOT DEE: tocca il segno animato o attendi il messaggio, quindi digita ciò che desideri in parole semplici. Prodotti: Mingl, RydR, BartR, ShoutOut, FloqCAST (superstar), mazze. Obiettivi: dì \"Voglio poter...\" (ad esempio diventare un Club Admin) o \"make me a superstar\" per passaggi e collegamenti."
      },
      "help-soccer-jersey": {
        title: "Maglia da calcio ShoutOut",
        body: "Cerca calcio, maglia o un paese/club (Tanzania, Chelsea). Ogni scheda del kit fotografico è il retro LED che vedrai su ShoutOut — Calcio · Maglia · Nazione o Club. Formati 96×48, 64×48, 64×32. Nome e marchio di 2 caratteri sovrapposti al kit; i numeri rimangono giustificati al centro."
      },
      "help-floqcast": {
        title: "Fammi un FloqCAST / superstar",
        body: "Scegli un luogo → anteprima tramite telecamera privata → paga $ 20 (Stripe pop-out) → Club Admin approva nella coda FloqCAST → Go live sulla bacheca FloqCAST. Come un ShoutOut, ma video dal vivo. I collegamenti di anteprima utilizzano token segreti in modo che non possano essere indovinati dall'URL di un club."
      },
      "help-floqcast-choose-venue": {
        title: "Scegli un locale FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "SMARTpreview ShoutOut",
        body: "Quando lanci uno ShoutOut in chat BOT DEE, BOT DEE usa l'elenco di input patron di quel modello. Il contesto della chat riempie venue, testo shoutout, nomi e numeri. BOT DEE chiede solo i campi obbligatori mancanti, uno alla volta — nessuna frase magica. Traditional serve venue e testo shoutout. Quando l'elenco è completo, ShoutOut SMARTpreview è pronto; rispondi throw it (o skip extras). @handle è opzionale su Traditional. Foto, jersey, Football Intro, Heist name-only e Baller's Alert hanno i propri campi; i board con foto restano su compose. Un one-shot FloqR o di terzi invia ancora venue, testo del cartello ed extra opzionali in una richiesta."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV dalla chat BOT DEE",
        body: "Di’ VIP reserV o hold a VIP table at Aurelia in BOT DEE. Indica club, serata e tavolo o zona. Mezzanine è una zona: BOT DEE elenca V1–V4 e AURELIA SUITE. Poi hold it, I agree ai Terms, e paga se serve un deposito. BOT DEE non prende mai numeri di carta. Entrare in Room SMARTview non è un pagamento."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview è il catalogo prodotti di BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema e Si-tube. Apri Panoramica, Novità, Percorso, Tutte le funzioni, Prossimamente o Passato/Retired. Lo stato resta Production, Testing, Beta, or In development finché la disponibilità non è evidenziata. Novità resta vuoto finché un revisore non approva una release verificata. Non è Room SMARTview né Version SMARTview. I piani non sono mai trattati come rilasciati. La pagina catalogo si apre senza accesso da Ricerca. Close chiude la scheda prodotto."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview mostra Production, Testing, Beta, or In development quando flag live, rollout Pages o date di disponibilità patron non sono stati controllati. Merged on è l’ora di merge di una pull request, non Available since. Released compare solo con evidenza di deploy o disponibilità. Righe SAMPLE e affermazioni in chat non provano una release live."
      },
      "help-features-smartview-botdee": {
        title: "Chiedere a BOT DEE un prodotto",
        body: "In BOT DEE di’ What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema o When was VIP reserV implemented. BOT DEE risponde dal catalogo Features con citazioni. Ammette Production, Testing, Beta, or In development e non tratta un piano come rilasciato. Digita Ver per Version SMARTview. Digita Open Room SMARTview per una stanza condivisa. Sono altre schede."
      },
      "help-vip-book-table": {
        title: "Prenota un tavolo VIP (VIP reserV)",
        body: "VIP reserV mostra la mappa e prenota tavoli. Apri VIP reserV da Cerca, scegli Decades o Lima Twist Club e una serata, tocca un tavolo verde, tieni 30 minuti, accetta i Termini e paga il deposito con FloqR Stripe. Bar e DJ non prenotabili. Ad Aurelia usa Explore 3D walk-through per la sala interattiva (la prenotazione resta sulla mappa 2D)."
      },
      "help-vip-choose-venue": {
        title: "Scegli un locale VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club e Aurelia hanno ciascuno una pianta 2D pubblicata; Aurelia offre anche Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Diventa un Club Admin",
        body: "Richiedi l'accesso Club Admin, quindi ottieni l'approvazione della sede."
      },
      "help-become-dj": {
        title: "Diventa un DJ",
        body: "Scegli DJ come tuo ruolo di servizio e associalo ai club."
      },
      "help-become-promoter": {
        title: "Diventa un Promoter",
        body: "Richiedi l'accesso Promoter per elenchi di invitati e campagne."
      },
      "help-role-profiles": {
        title: "Panoramica dei profili di ruolo",
        body: "Scopri come funzionano i ruoli Club Admin, DJ, Promoter e ospitalità."
      },
      "help-staff-scheduling": {
        title: "Calendario e pianificazione",
        body: "Club Admin Il calendario mostra le carte Bozza (viola), In sospeso (ambra), Confermata (verde) e Aperte/non compilate, ciascuna con uno stato scritto, non solo il colore. Lo strumento di pianificazione è la griglia di bozze/pubblicazioni persone x giorni. Website ingest / publicVenueCalendar restituisce solo le assegnazioni confermate. Una pillola verde pagata questo mese viene mostrata a Club Admins quando staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Abbonamenti alle notifiche Club SMS e WhatsApp",
        body: "Club Admin → Notifiche: Send test alert utilizza le caselle attualmente selezionate. In-app (e Push) scrive un messaggio di sistema in FloqR Inbox. L'e-mail utilizza gli indirizzi dell'amministratore del club. SMS e WhatsApp necessitano ancora di un abbonamento a pagamento più un telefono di allarme E.164. Pillola verde = abbonamento da Firebase 1 (pacchetto prepagato da $ 10); rosso = 0. Se Send test alert restituisce Authentication Error - invalid username, Firebase segreto TWILIO_ACCOUNT_SID deve essere il SID dell'account che inizia con AC (34 caratteri) da console.twilio.com — non il token di autenticazione e non una chiave API (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS abbonamento alle notifiche",
        body: "La pillola SMS è verde quando Firebase smsSubscribed è 1 (pacchetto prepagato da $ 10, 466 crediti, non mensile o annuale). Rosso/lampeggiante significa 0 — aperto? e tocca Subscribe $10. I crediti rimanenti e la data dell'ultimo pagamento si trovano in questa guida. Deseleziona SMS e Salva per mettere in pausa gli avvisi senza perdere il pacchetto a pagamento."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp abbonamento alle notifiche",
        body: "La pillola da WhatsApp è verde quando Firebase whatsappSubscribed è 1 (pacchetto prepagato da $ 10, 233 crediti, non mensile o annuale). Rosso/lampeggiante significa 0 — aperto? e tocca Subscribe $10. I crediti rimanenti e la data dell'ultimo pagamento si trovano in questa guida. Deseleziona WhatsApp e Salva per mettere in pausa gli avvisi senza perdere il pacchetto pagato."
      },
      "help-schedule-message-templates": {
        title: "Pianifica modelli di messaggi",
        body: "Club Admin → Notifiche → Message templates. Questi sono messaggi di sistema (Inbox / Email / SMS / WhatsApp), non ShoutOut. Modifica titolo e corpo per New shift needs confirmation, Aggiornamento programma, Turno confermato e Turno rifiutato. Segnaposto: {club} {role} {when} {link} {worker}. La posta in arrivo del lavoratore utilizza Review & confirm shift, mai Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Conferma i turni assegnati",
        body: "Inbox / E-mail / SMS i collegamenti si aprono Work Calendar. Guarda ogni compito in sospeso, selezionalo (o Select all), quindi Approve selected. L'apertura del collegamento non conferma. Solo il membro del servizio assegnato può approvare: Club Admin non può confermare per suo conto."
      },
      "help-template-catalog-report": {
        title: "Rapporto sul catalogo dei modelli",
        body: "Elenca ogni tipo di modello ShoutOut e le dimensioni dei LED supportati (Is96x48, Is64x48, Is64x32). Una sede offre un modello solo quando almeno uno di questi flag è 1 e il flag VenueSupports* corrispondente è 1. I modelli Compleanno/Split-Media sono 1 su 96×48, 64×48 e 64×32. 96×48 è a 3 righe affiancate; 64×48 e 64×32 mettono in loop la foto, quindi il messaggio di 3 righe con una carta FLOQR + maniglia."
      },
      "help-club-display-screens": {
        title: "FLOQR schermate di visualizzazione",
        body: "Firebase clubLocations memorizza VenueSupports96x48, VenueSupports64x48 e VenueSupports64x32 come 0 o 1. I modelli memorizza Is96x48, Is64x48 e Is64x32 allo stesso modo. Una sede elenca un modello solo quando almeno una coppia è 1. Gli URL Xibo rimangono display.html?location=id e display2.html?location=id: la dimensione dello schermo non è nell'URL. Birthday è disponibile in tutti e tre i formati (3 righe affiancate su 96×48; ciclo di foto/scherzi su 64×48 e 64×32). Il principale è display.html. Il secondario è display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut Parete LED",
        body: "I VIP vengono trasportati dai camerieri sulla parete LED portatile DonPapi, tenuta in aria davanti agli avventori con il messaggio di ringraziamento sullo schermo centrale (nome del club in alto, bordo smerlato bianco brillante). Per gli altri formati rimangono i LED da tavolo (64×32) e le pareti verticali (960×1900)."
      },
      "help-staff-week-calendar": {
        title: "Pianificatore",
        body: "Club Admin Lo Scheduler è una griglia persone x giorni settimana. Save shift chiude l'editor con Schedule card successfully saved. Crea bozze, Publish schedule in modo che i lavoratori confermino in sospeso fino alla conferma, Select shifts per eliminare più volte e Website ingest per inserire i turni pubblicati sul sito del club. Finestra di turno predefinita = club aperto − 2 ore fino alla chiusura + 1 ora."
      },
      "help-staff-schedule-user-guide": {
        title: "Guida per l'utente alla pianificazione del personale",
        body: "Apri il ? accanto a Pianificatore in Club Admin Pianificazione. Crea una bozza di turni, Publish schedule in modo che i lavoratori confermino in sospeso→confermato, quindi Select shifts per eliminarne diversi contemporaneamente. Esempio: tutti i draft del mercoledì più una fiche confermata del giovedì."
      },
      "help-create-publish-schedule": {
        title: "Creare e pubblicare un programma del personale",
        body: "Aggiungi i turni provvisori sulla griglia persone x giorni, rivedi i chip, quindi Publish schedule. I lavoratori devono confermare prima che un turno venga confermato. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Elimina più turni programmati o bozze",
        body: "Select shifts, mescola le intestazioni del giorno e le fiches, quindi Delete selected. Esempio: tutte le bozze del mercoledì più un turno confermato del giovedì."
      },
      "help-staff-worksheet": {
        title: "Foglio di lavoro - Calendario settimanale del personale",
        body: "I membri del servizio eletti aprono Work Calendar in Impostazioni. I link di conferma Inbox / E-mail / SMS arrivano qui. Rivedi i compiti in sospeso, seleziona ogni turno (o Select all), quindi Approve selected: l'apertura del messaggio non conferma. La griglia settimanale mostra i turni dei colleghi pubblicati. Le bozze restano in Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Tutti iniziano come patron FLOQR. In My Profile & Settings tocca Elect to become a service member, scegli ruolo e club, invia in fondo alla pagina.\n\nGuida modelli profilo — i profili social patron restano in Media pubblici.\n\nApprovazione Club Admin — Club Admin → Employee/Workers → Pending Worker Requests, o Rivedi ed eleggi su questa scheda."
      },
      "help-venue-website-ingest": {
        title: "Acquisizione del sito web del club (API, RSS, iframe)",
        body: "Club Admin → Programmazione → Website ingest. Genera un segreto (mostrato una volta; viene memorizzato solo un hash). Inserisci i turni dello staff pubblicati sul sito web ufficiale del club con JSON (?format=json&dataset=schedule|hours|profile|all), RSS o uno snippet iframe. Le bozze, l'e-mail del lavoratore e il telefono non vengono mai inclusi. Ruota il segreto se perde."
      },
      "help-venue-hours-calendar": {
        title: "Orari di apertura della sede",
        body: "Nel profilo pubblico del club, imposta gli orari di apertura/chiusura settimanali predefiniti, quindi aggiungi le sostituzioni del periodo per le settimane speciali senza perdere l'impostazione predefinita. La pagina del club pubblico mostra una griglia settimanale da domenica a sabato con l'intervallo di date (ad esempio, domenica 9 - sabato 15, agosto 2026) e la colorazione del calendario. I prossimi giorni festivi elencano gli orari di apertura/chiusura e avvisano quando differiscono dal consueto giorno feriale. La pianificazione del personale utilizza l'apertura da − 2 ore alla chiusura + 1 ora. La Guest List può suggerire serate aperte."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin assegnazione della sede",
        body: "I 3 aprono il Venue Command Center solo per il club a cui sono assegnati. L'apertura di admin.html senza una sede non viene più impostata su Zebbies. I conti demo temp_clubadmin_N@floqr-demo.com sono mappati su temp-democlub-N. Gli amministratori non assegnati richiedono l'assegnazione da Master Admin."
      },
      "help-venue-command-center": {
        title: "Venue Command Center",
        body: "Approva ShoutOuts, esamina il rendimento della sede e riconcilia l'attività dell'account per questa sede."
      },
      "help-general-notifications": {
        title: "Notifiche generali",
        body: "SOS2FA e altri messaggi di sistema FloqR seguono questi flag come impostati nel record utente di un utente. Le sedi o i membri specifici del servizio indipendente devono abbonarsi ai servizi Twilio a pagamento SMS/WhatsApp"
      },
      "help-do-not-sell": {
        title: "Non vendere ne condividere",
        body: "Attivalo per escludere la personalizzazione con tag del profilo. Le creative house / per tutti possono restare. Global Privacy Control (GPC) lo attiva automaticamente. Vedi l Informativa sulla privacy (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "Lingua dell'app",
        body: "Un nuovo visitatore con località internet in Spagna avvia FloqR in spagnolo e Preferred Language è impostato su Spanish. Gli altri Paesi mappati seguono la stessa regola (un IP francese parte in francese). Dopo la prima visita vincono questa impostazione e la lingua salvata del profilo. Cambiala in qualsiasi momento in My Profile → Language Settings. Le lingue non supportate restano in inglese. Per correggere i testi per tutti, Master Admin usa Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Tema del sito",
        body: "Beta: passa l’intero sito FLOQR tra Nightlife (neon), Traditional (antracite / bianco), Black Tiffany (nero + Tiffany), White/Black, Purple & White (viola/corallo) e Black & Dark Green (nero + verde foresta). Colori, card, wordmark FloqR e chrome cambiano insieme. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Interruttore in My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Profilo e impostazioni",
        body: "Gestisci il tuo profilo, My Privacy, notifiche AI, modelli ShoutOut, media pubblici, ShoutOuts, liste ospiti, FloqR Inbox e Mingl. Apri Profilo e impostazioni per ruoli, strumenti venditore e opzioni account."
      },
      "help-profile-account-type": {
        title: "Tipo di account",
        body: "Personale è l'account patron FloqR predefinito. Scegli Aziendale solo se ti servono le campagne pubblicitarie (annunci Inline o Mingl Gist che Master Admin deve approvare). Restate patron in entrambi i casi. Aziendale mostra un campo ragione sociale e la scheda Campagne."
      },
      "help-profile-height": {
        title: "Altezza",
        body: "Scegli prima ft o m, poi inserisci l'altezza in quell'unità. Piedi: 6'0\". Metri: 1.78. Il mix è bloccato: 1.78 non si salva come ft e 6'0\" non si salva come m. Gli Stati Uniti partono da ft. Tutti gli altri Paesi e una posizione internet non USA da m. Puoi comunque cambiare unità."
      },
      "help-profile-country": {
        title: "Paese",
        body: "Scegli il paese dall’elenco. Prima gli Stati Uniti, poi il Canada, poi i mercati in evidenza e gli altri. L’elenco è nella pagina così il profilo si apre in fretta. Il paese imposta il prefisso mobile (+1 per gli Stati Uniti), l’unità di altezza e ZIP o CAP per il ritiro taxi."
      },
      "help-profile-mobile": {
        title: "Cellulare",
        body: "Il cellulare è obbligatorio. FLOQR ti riconosce con questo numero: un cellulare è un account. Il Paese riempie il prefisso, ad esempio (+1) per gli Stati Uniti. Inserisci solo il resto del numero. Lo salviamo in formato internazionale (E.164) per SMS e WhatsApp. Se è già su un altro accesso FLOQR, dovrai usare quell’account invece di crearne un secondo."
      },
      "help-taxi-pickup-address": {
        title: "Indirizzo di ritiro taxi",
        body: "RydR richiede numero civico, via, città, stato o provincia (per i paesi in elenco) e ZIP o CAP. I residenti negli Stati Uniti inseriscono uno ZIP (12345 o 12345-6789). Canada e altri paesi, o una posizione internet non USA, usano il CAP. FLOQR riempie l’etichetta dal paese del profilo e dall’IP. L’indirizzo resta privato — non è un dato pubblico Mingl."
      },
      "help-floqr-handle": {
        title: "Handle FloqR / Mingl",
        body: "Handle FloqR / Mingl: solo lettere, numeri, underscore (_) e trattini (-). Niente spazi, emoji o altri simboli. Sui profili pubblici compare come @your_handle."
      },
      "help-prior-travels": {
        title: "Viaggi precedenti (città o paese)",
        body: "Elenca città o paesi già visitati, separati da virgole (Barcellona, Miami, Spagna). Nomi di luoghi reali — FLOQR suggerisce l’ortografia da un catalogo, poi Google AI Studio (Gemini) se hai effettuato l’accesso. È il datapoint di viaggio Mingl pubblico se lo attivi in Privacy."
      },
      "help-future-travel": {
        title: "Destinazione futura (città o paese)",
        body: "Elenca città o paesi che vuoi visitare, separati da virgole (Lisbona, Giappone). Città o paese, non un locale né un quartiere. FLOQR suggerisce l’ortografia standard. Se i viaggi sono pubblici in Privacy, BOT DEE può usare queste destinazioni come i viaggi precedenti."
      },
      "help-onboarding": {
        title: "Onboarding",
        body: "Onboarding utente/membro del servizio: richiedi Club Admin, DJ, Promoter o accesso all'ospitalità. Anche gli utenti possono partecipare alle sedi."
      },
      "help-mingl-search": {
        title: "Informazioni sulla ricerca Mingl",
        body: "Cerca i profili pubblici per interessi condivisi, stile di vita, musica, viaggi, cibo, eventi, automobili, città, nome utente o chi desideri incontrare."
      },
      "help-default-template": {
        title: "Modello predefinito",
        body: "Classico bianco e nero Traditional gratuito. La scheda mostra un’anteprima LED reale alla dimensione display principale del locale (nome e dimensione in alto; descrizione e tag in basso). Tocca Usa per aprire l’editor. Cerca sopra modelli pubblici, approvati dal club e personali per nome, descrizione, tag o popolarità."
      },
      "help-botdee-template-search": {
        title: "Ricerca modelli",
        body: "Usa il campo lente (stesso design di Search) per trovare modelli per nome, descrizione, tag, sport, VIP, media o popolarità. I risultati includono modelli FLOQR ufficiali, sfondi approvati dal club e i tuoi personali. Ogni scheda è un’anteprima LED reale alla dimensione principale — Usa è l’unica azione."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Un’intro da stadio di 20 secondi per quattro giocatori a 30 $, disponibile da Zebbies Garden DC, Heist Washington DC e Aurelia. Scrivi «Football Intro» in Cerca, scegli uno di questi locali e carica quattro foto che hai il permesso di usare. Solo su schermi 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Esclusiva Heist Washington DC a 30 $. Il tuo messaggio appare per 5 secondi davanti al caveau; poi la porta della cassaforte esplode e banconote da 100 $ volano dietro il tuo testo per 10 secondi. Alla fine lo schermo mostra il logo HEIST sopra Washington DC e tutto ricomincia. Scrivi «Tengo muchos dólares» in Cerca, poi inserisci solo un nome o scegli un @handle Instagram / Mingl (max 14). Lo schermo mostra il nome e scrive «Tengo muchos dólares... I just did a heist!» lettera per lettera. Solo su schermi 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Esclusiva Aurelia a 30 $. La gatta Shiloh è seduta a sinistra dello schermo e il tuo ShoutOut brilla in bianco sul lato scuro accanto a lei. Le emoji sono benvenute. Scrivi «Shiloh» in Cerca, scrivi fino a tre righe brevi e aggiungi il tuo @handle se vuoi. Va in onda sulle dimensioni di schermo che ha Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — carta metallica Baller's Express BUSINESS con il volto sotto l'elmo. Carica o scatta una foto. Gemini isola il soggetto (bordi approssimativi); zoom/posizione. Elmo, bordo e chip restano. Azienda opzionale (max 18, MAIUSCOLO; preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween a $15, in tutti i club. Il classico tabellone ShoutOut a tre righe su un cimitero al chiaro di luna con zucche di Halloween; le emoji sono benvenute. Alla fine di ogni ciclo, fantasmi bianchi escono da una tomba e si lanciano verso il pubblico mentre la Morte si alza e volano i pipistrelli. Scrivi «Halloween» nella ricerca, inserisci fino a tre righe brevi e aggiungi il tuo @handle se vuoi. Va in onda sugli schermi 96×48, 64×48 e 64×32."
      },
      "help-club-template-repository": {
        title: "I modelli del tuo club",
        body: "I modelli creati solo per il tuo club compaiono per primi, contrassegnati da «Esclusivo da» e dal nome del locale. I modelli assegnati sono quelli che i clienti possono scegliere nel tuo club; modificali con Assegna modello o Rimuovi modello. La ricerca trova un modello anche senza accento o con un piccolo errore di battitura."
      },
      "help-employee-network": {
        title: "Rete di dipendenti e personale",
        body: "Sono elencate solo le persone collegate a questo club: personale nominato o approvato qui, admin del club e personale affiliato a questo club. Per dare un ruolo a qualcuno, scrivi nome, username o email in Nomina un cliente per un ruolo, tocca Seleziona accanto alla persona giusta, scegli il ruolo, poi tocca Nomina il cliente selezionato per il ruolo e conferma. La persona deve prima avere un account cliente FLOQR. Camerieri, cameriere e bottle girl in elenco possono diventare rappresentanti del servizio clienti (CSR)."
      },
      "help-template-tags": {
        title: "Tag dei modelli",
        body: "Aggiungi parole che i clienti potrebbero scrivere cercando un modello nel tuo locale, come serata partita o compleanno. I Gestori dei modelli possono aggiungere tag. Gli Amministratori dei modelli e i Club Admin possono anche rimuoverli. Il Club Admin assegna questi ruoli in Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Anteprima di un modello",
        body: "Tocca Anteprima su una scheda modello per vederlo su uno schermo di esempio con testo e immagini inventati. Passa da una dimensione all’altra tra gli schermi del locale. Il tuo ShoutOut mostra le tue parole e le tue foto."
      },
      "help-display-idle-default": {
        title: "Schermo di attesa: Use ShoutOut @ locale",
        body: "Quando non c’è nessuno ShoutOut in onda, Display 1 mostra «Use ShoutOut @» con il nome del tuo locale. Ogni ShoutOut approvato resta 10 minuti, poi lo schermo torna da solo a quel messaggio. Il ripristino del display predefinito in Club Admin lo fa subito."
      },
      "help-mingl-requests": {
        title: "Circa Mingl richieste",
        body: "Le richieste di amico o Mingl inviate e ricevute vengono visualizzate qui. Le richieste rimangono nella pagina principale Mingl; le conversazioni accettate si aprono in Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "Registri di consegna SMS e WhatsApp",
        body: "Club Admin → Marketing → Log SMS e WhatsApp mostra Twilio SMS e WhatsApp per questo locale (test marketing, alert club). Stesse righe in Master Admin → Twilio. Dry-run: secrets o From mancanti — nessuna consegna né addebito crediti. Telefoni mascherati."
      },
      "help-club-messaging-credit": {
        title: "Credito SMS e WhatsApp",
        body: "Ogni pacchetto da $10 finanzia $7,00 di capacità Twilio; FloqR trattiene $3,00 di margine piattaforma. Pacchetto SMS → 466 messaggi (≈ $0,015 SMS US). Pacchetto WhatsApp → 233 messaggi (≈ $0,030 Twilio + Meta marketing). A saldo 0 acquistare un altro pacchetto prima di inviare. Sblocco SMS ops ($10) include un pacchetto SMS. Servizio WhatsApp ($10) include un pacchetto WhatsApp. Calcolo: $10 → 466 SMS o 233 WhatsApp ($7,00 Twilio / $3,00 FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Campagne marketing",
        body: "Scegli un modello di settore, carica sfondo e immagini extra, modifica i testi, salva o invia. L’invio addebita crediti SMS o WhatsApp da Credito messaggistica."
      },
      "help-club-in-app-marketing": {
        title: "Marketing in-app",
        body: "Pubblica un flyer o un video fino a 30 secondi a nome del tuo club. Una volta pagato e approvato da FLOQR, appare nella schermata di caricamento della ricerca, in Mingl, RydR e in altre schermate FLOQR. Pubblicatori di annunci del club consente a un membro del team di pubblicare annunci per il club (ruolo Club Ad Poster). Nessun credito SMS necessario."
      },
      "help-public-media-sharing": {
        title: "Public Media and Data Sharing",
        body: "Scegli più immagini o brevi video insieme, poi definisci l'ordine nel profilo pubblico. I profili supportano fino a 8 immagini e 2 brevi video."
      },
      "help-vip-terms-consent": {
        title: "Termini VIP reserV",
        body: "Dopo aver bloccato un tavolo, apri la pagina Termini, leggili e accetta una volta (marketing opzionale a parte). Il consenso è salvato prima di FloqR Stripe Checkout — come uno ShoutOut a pagamento, poi ricevuta e pass."
      },
      "help-vip-door-pass": {
        title: "Pass porta VIP reserV",
        body: "Dopo la conferma del deposito, Il mio profilo → Prenotazioni → Mostra pass per un QR monouso. Porta ID 21+. Lo staff usa VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Check-in porta VIP reserV",
        body: "I VIP Manager aprono VIP reserV Door per stasera. Scansiona o incolla il token, conferma ID 21+, check-in. No-show solo dopo grace. Un link notify non cambia lo stato."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS ricevuta VIP e redazione fatture",
        body: "Gli SMS ricevuta usano solo l’API Twilio Messages con log. I numeri FLOQR-YYYYMMDD-… e VR-… restano leggibili nei log."
      },
      "help-vip-payment-collector": {
        title: "Collettore pagamento VIP reserV e Club POS",
        body: "Preferito per club live con Toast/SpotOn: Club POS — FLOQR prenota/mantiene/mappa; il POS gestisce deposito, conto e spesa. Alternative: Club Stripe, FloqMedia Stripe (FloqR) o motore VIP + CSV. Aurelia (Demo Club) di default FloqMedia Stripe — chiedi a BOT DEE i passi Master e Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Stato isBooked tavoli VIP in Firestore",
        body: "Ogni club VIP onboarded ha un doc Firestore per numero tavolo e notte: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Id = numero stampato (es. T1, B3). Dopo prenotazione completa: isBooked \"1\", isBookedYes \"yes\". Liberi: \"0\" / \"no\". Gli hold non impostano isBooked. Annulla → \"0\". getVipAvailability usa isBooked come stato prenotazione. Annullare azzera sempre isBooked a \"0\"; FloqMedia/Club Stripe può rimborsare il deposito secondo la policy del club."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Configurare FloqMedia Stripe per Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) usa FloqMedia Stripe (FloqR Checkout) come collettore deposito VIP predefinito — i patron pagano sullo Stripe piattaforma FloqR, poi il tavolo risulta prenotato.\n\nPassi Master Admin:\n1) Aprire Master Admin → Features Mgmt → VIP reserV Payments.\n2) Verificare che VIP Reservations sia abilitato nella rete.\n3) Seed / refresh provider POS solo se userete Club POS — non serve per FloqMedia Stripe.\n4) Lasciare Aurelia su FloqMedia Stripe salvo Club POS o Club Stripe.\n5) Dopo i depositi, aprire Network VIP billing.\n\nPassi Club Admin (Aurelia):\n1) Accedere come temp_clubadmin_1@floqr-demo.com (OTP email sulla home) o Club Admin Aurelia.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) In Payment collector scegliere FloqMedia Stripe (FloqR).\n4) Lasciare attivo Require deposit before table is marked booked.\n5) Salvare Save payment collector.\n6) Test: vip.html?location=temp-democlub-1 → hold tavolo → Termini → Paga deposito (carta test 4242…).\n7) Door / fatturazione: Open Door; Refresh billing.\n\nNon scegliere Club POS per le demo Aurelia salvo sandbox Toast/SpotOn. FloqMedia, Stripe, ShoutOut e VIP reserV restano marchi."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio è la libreria Master Admin per SMARTstencils e SMARTbackgrounds. Le carte Place SMARTview salvate sono a destra — clic per assegnazione o contenuto Place (alias, attività, sicurezza). Bozze: nome, sanitizer, SOS2FA e motivo prima della revisione. Pubblica: seleziona la bozza in coda e Publish (SOS2FA + motivo). SMARTbackgrounds: SVG, JPEG, PNG o WebP; SMARTstencils solo SVG."
      },
      "help-smartview-place-content": {
        title: "Contenuto Place SMARTview",
        body: "Modifica smartViewPlaces per una città canonica. Alias, uno per riga — Monaco e Monte Carlo condividono l’id; Washington DC accetta DC, D.C. e District of Columbia. Attività (3–5 righe) per il tab Things di BOT DEE; testo Security per il tab Security. Salva e pubblica con SOS2FA + motivo. Dopo la pubblicazione BOT DEE mostra Things e Security sulle richieste solo città."
      }
    },
    "pt": {
      "help-smartvisuals-create": {
        title: "Criar / editar SMARTvisuals",
        body: "Crie ou edite um rascunho SMARTstencil ou SMARTbackground. O nome é obrigatório. SMARTstencils têm de ser SVG. SMARTbackgrounds aceitam SVG, JPEG, PNG ou WebP. Os ficheiros são limpos no servidor. Rascunhos não chegam a patrons até uma publicação auditada. A arte é ilustração FLOQR, não fotografia nem marca oficial de destino ou Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification Mingl Room",
        body: "Um convite compacto Mingl Room pode aparecer na Search quando você define um horário para uma room BOT DEE, ou um amigo Mingl o convidou. O anfitrião vê a própria room agendada na Search sem a consulta demo Cancun. Ver convite abre Room SMARTview. Join Now vai para BOT DEE, não Mingl chat. Agora não esconde o cartão neste separador; Inbox mantém Review BOT DEE invite. A consulta demo Cancun é só Studio. A arte é ilustração, não foto. Rooms Join Now sem horário não aparecem na Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview com SMARTvisuals",
        body: "Room SMARTview mostra o convite Mingl: horário, RSVP ou estado ao vivo, e Join Now. Join Now na Search abre BOT DEE (não Mingl chat) com room= e t=. SMARTstencils e SMARTbackgrounds seguem o título autorizado — Cancun Trip usa arte de viagem, não uma foto real de Cancun. O chat privado BOT DEE nunca escolhe a arte. Um Ad rotulado abaixo é uma amostra dessas etiquetas. Vazio para chat privado ou injeção; não é um anunciante ao vivo."
      },
      "help-scheduling-schedule-for": {
        title: "Agendamento de pessoal",
        body: "Planeje turnos e contratações e avise cada pessoa por Inbox, Email, SMS ou WhatsApp. Em «Escala de», escolha em qual agenda você está trabalhando: «Minha agenda de DJ» é a sua própria agenda, «Clube» lista os clubes que você administra e «Empresa de promoção» as empresas para as quais você promove. Cada agenda tem sua própria assinatura de US$ 20/mês. Os turnos enviados para você aparecem em «Minhas atribuições», onde você os confirma ou recusa."
      },
      "help-staff-marketing-consent": {
        title: "Consentimento de marketing da equipe",
        body: "Quando você entra na equipe de uma casa ou evento, precisa marcar a caixa de consentimento de marketing. Ela permite que essa casa ou organizador, e seus administradores e gerentes, usem seu nome no FLOQR, sua função e suas fotos e vídeos publicados em sites, flyers e redes sociais (Instagram, Facebook, TikTok, YouTube e similares) sem pedir sua permissão novamente a cada uso. Eles não podem publicar seu telefone nem seu e-mail. Você pode retirar o consentimento a qualquer momento em Meu perfil, aba Serviços e membros do serviço. Isso interrompe novo marketing; materiais já impressos ou publicados não precisam ser recolhidos. Os Club Admins veem o status de consentimento de cada pessoa da equipe em Rede de funcionários e equipe e em Equipe em destaque."
      },
      "help-botdee-privacy-session": {
        title: "Privacidade e sessão BOT DEE",
        body: "A pausa de cinco minutos termina a sessão ao vivo. Não apaga este chat com sessão iniciada, memórias ou fluxos. As cópias em O meu perfil → Funções e encomendas → My BOT DEE também ficam. Os convidados continuam efémeros. Os chats Mingl nunca são copiados para aqui. Enter envia; Shift+Enter começa uma nova linha. Nome e tom estão em O meu perfil → My BOT DEE, não num botão no chat."
      },
      "help-botdee-place-search": {
        title: "Perguntar ao BOT DEE por locais FLOQR",
        body: "Pergunte em palavras simples — restaurantes de sushi em Washington DC, clubs em DC ou um clube pelo nome. O BOT DEE pesquisa só venues FLOQR onboardadas, não Google nem Yelp. As correspondências abrem um Place SMARTview compacto (nome, texto curto, classificações, ligação à página pública) com SMARTbackground — não um poço de foto. Hey e Hi são cumprimentos — não pesquisam venues. Miami ou let’s talk Miami anexa Miami Place SMARTview mesmo com clubs na lista. Nomear uma cidade com VIP reserV (reservations in Miami) continua a anexar Place SMARTview ao lado do cartão VIP. Fotos de patrons e pitches de ShoutOut ficam de fora salvo se pedir. Se ainda não houver listing, o BOT DEE diz. Place SMARTview = texto do fluxo, SMARTbackground publicado e tags. Reservar mesa num clube em Milan na Milan Fashion Week inicia VIP reserV. Sem intenção: primeiro o cartão, depois uma frase natural (sem rótulos internos). Colar a cópia Place do BOT DEE não é ShoutOut nem VIP reserV. Só conversar: Don Papi the founder said humans like talking to bots. As abas Coisas para fazer, Segurança e Deslocamento mostram só o que a FLOQR já publicou para o local ou a cidade — noites, idade e traje, e endereço — e ficam vazias se nada foi publicado. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Converse com o BOT DEE na página BOT DEE em palavras simples: eventos e clubes, ShoutOut, Mingl, RydR, BartR, FloqCAST, seu perfil, escalas da equipe ou ferramentas de Club Admin. Pressione Enter para enviar; Shift+Enter começa uma nova linha. O BOT DEE conversa como uma pessoa (experimente How are you?) e só pesquisa quando você pergunta como fazer algo no FLOQR. Se você estiver conectado, o BOT DEE guarda este chat se você atualizar ou abrir outro telefone, e depois da pausa pode continuar o histórico guardado. A pausa não apaga o chat. As respostas usam a classificação da sua conta. Se estiver conectado, o BOT DEE vê os mesmos datapoints públicos voluntários que você (música, comida, viagem, hobbies e o restante de Privacy datapoint sharing) — nunca e-mail, telefone, dados de cartão ou GPS. Toque em Definições abaixo da caixa de chat para chats e memórias guardados. Toque numa foto do chat para abri-la numa janela. Feche com X ou Fechar para voltar ao chat. O + no canto superior direito abre chats guardados e não os apaga."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Resolução de problemas SMARTview",
        body: "Cartão vazio: campos ocultos ou bloqueio. Falha ao guardar: inicie sessão — as traduções ficam no servidor. Pendente ou falha: idioma de origem com etiqueta. Só o dono edita. SMARTviews Master Admin continua o catálogo mock; Places e Yelp desligados. O tema segue o Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "O SMARTsummary fica sincronizado",
        body: "Edite o SMARTsummary no idioma predefinido do perfil. A gravação é imediata. Cards e SMARTview abertos atualizam a partir do mesmo registo. As traduções correm em segundo plano e não substituem uma edição mais nova. Se ocultar o perfil, bloquear alguém ou apagar a conta, essas cards desaparecem. O Gemini não substitui o seu texto."
      },
      "help-botdee-smartcard-search": {
        title: "Perguntar ao BOT DEE quem é alguém",
        body: "“Who am I?” abre o seu SMARTview. “Who is …”, “What do you know of …” ou “What about …” mais nome, apelido, nome de exibição, handle Mingl ou FloqR, ou um handle social (Instagram, TikTok, X). Só esses campos de identidade — não bios, likes, bebidas ou géneros. Um resultado abre um cartão People SMARTview no chat — não uma lista markdown nem uma grelha de fotos. Vários mostram SMARTcards compactos. Perfis privados, bloqueados ou não publicados não aparecem — o BOT DEE não confirma se essa conta existe."
      },
      "help-botdee-smartcard": {
        title: "SMARTcards de pessoas",
        body: "Quando mais de um perfil público FLOQR corresponde, o BOT DEE mostra SMARTcards compactas no chat: foto em largura total primeiro, depois nome e handle, depois um SMARTsummary compacto sem caixa preenchida. Toque para abrir o SMARTview completo — o mesmo empilhamento. As cards usam o mesmo perfil público e SMARTsummary. Abrir não chama o Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Digite Ver, Vers ou Version — maiúsculas não importam. BOT DEE mostra o cartão de versão. Uma pergunta mais longa como “qual é a sua versão?” também mostra esse cartão."
      },
      "help-botdee-version-smartview-status": {
        title: "O estado do Version SMARTview é uma sonda ao vivo",
        body: "O estado do serviço é sondado neste pedido Version: Functions e pacote alcançáveis com Gemini configurado → Operacional; Functions e pacote ok mas Gemini não configurado → Degradado; Functions fora deste pedido → Indisponível. Nunca um rótulo estático Não verificado. O modelo de IA mostra o id Gemini configurado deste deployment mesmo quando esta vez não gerou. Os carimbos de frontend e backend podem diferir; ambos são rotulados. Master Admin pode ver diagnósticos extra em Detalhes técnicos — patrons não."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Abas do Version SMARTview",
        body: "Visão geral descreve o BOT DEE e abre Detalhes técnicos sem sair do chat. Novidades lista só mudanças verificadas de BOT DEE e Gemini — não Master Admin, ferramentas de beta tester nem outras notas de produto FLOQR. Ajuda repete o comando Ver / Vers / Version. Trocar de aba ou expandir mantém o rascunho não enviado e a rolagem. O cartão usa o seu Site Chrome — não há um segundo tema."
      },
      "help-botdee-session-popout": {
        title: "Janela Room e Place",
        body: "Quando o BOT DEE abre um Room SMARTview, o cartão enche o ecrã e mantém os seus controlos, incluindo Entrar agora, Convidar e o itinerário. Fechar só o devolve a este chat BOT DEE. O compositor fica em baixo na mesma sessão, com as mesmas mensagens. Place SMARTview, People SMARTview e Version SMARTview ficam no fio e deslocam-se com ele. Toque num Place SMARTview para encher o ecrã com esse cartão e os seus controlos, leia-o e depois Fechar. Fechar repõe esses SMARTviews no fio."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "No chat BOT DEE, diga Open Room SMARTview, Start a group chat, ou planeie uma viagem a Cancun em palavras simples. Depois: Entrar agora ou Definir um horário. Entrar agora abre uma sessão de amigos Mingl já e não põe um cartão na Search. Definir um horário é quando a room BOT DEE começa — não Shared Itinerary — e liga SMARTnotification da Search para si e amigos Mingl convidados. Convide só amigos Mingl — anfitrião mais 7 convidados. Convidados também podem convidar. Entrar não é um pagamento e não abre uma conta partilhada. O BOT DEE nunca pede números de cartão. As mensagens privadas do BOT DEE ficam privadas. Site Chrome segue Appearance. Uma room ao vivo fica aberta até End Room, cerca de quatro horas depois de abrir, ou se todos saíram há cerca de 15 minutos. Pausar o chat privado BOT DEE é separado."
      },
      "help-botdee-room-smartview-invite": {
        title: "Convidar amigos Mingl",
        body: "Depois de Confirm (Join Now ou Set a schedule), Invite mostra só os seus amigos Mingl. Toque um amigo ou escreva Invite lorna — Inbox recebe Review BOT DEE invite. Depois de Invite sent, fique nesta sala BOT DEE e escreva — esse é o chat em grupo. Abrem Inbox Review BOT DEE invite ou Search Join Now (botdee.html?room=, nunca Mingl chat). O chip fica cinzento com Invite sent — um segundo toque não envia outro convite. É um comando Room SMARTview, não VIP reserV nem People SMARTview Invite. Não é um link público. Limite: anfitrião mais 7. Convidados podem convidar mais amigos Mingl até o anfitrião desligar isso. Entrar não é pagamento. Se um chip é você ou alguém já na sessão, fica É você ou Já nesta sessão e não envia outro convite."
      },
      "help-botdee-room-smartview-join": {
        title: "Entrar numa sessão BOT DEE",
        body: "Abra o convite do Inbox (Review BOT DEE invite) ou Search Join Now autenticado como o amigo Mingl destinatário. Join Now abre BOT DEE (botdee.html?room=, não Mingl chat). Escreva nessa sala BOT DEE — esse é o chat de grupo Room SMARTview. Tu e os amigos Mingl convidados partilham-no; os nomes aparecem para membros. Conta errada, expirado ou revogado recusa. Entrar na room não é entrar numa conta nem aprovar um pagamento. BOT DEE nunca pega números de cartão."
      },
      "help-botdee-room-smartview-end": {
        title: "Terminar Room SMARTview",
        body: "Só o anfitrião pode terminar uma room. Terminar não cobra ninguém nem apaga chats privados de outros. Uma conta partilhada por pagar deve ser paga ou anulada primeiro. Uma room ao vivo fica aberta até End Room, cerca de quatro horas depois de abrir, ou se todos saíram há cerca de 15 minutos. Pausar o chat privado BOT DEE não é logout da room. Um convidado que sai não termina a room enquanto o anfitrião está presente."
      },
      "help-botdee-room-smartview-tab": {
        title: "Conta partilhada Room SMARTview",
        body: "Primeiro o opt-in. Depois adicione uma linha. Feche com um pagador ou dividido. Só uid que confirmam são cobrados via FloqR Stripe. Entrar na room não é entrar na conta. BOT DEE nunca pega números de cartão. Club POS mais tarde."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Quem paga",
        body: "Pergunte Who’s paying em Room SMARTview para ver o opt-in. Ninguém é cobrado porque alguém disse buy. Os últimos quatro do cartão ficam no recibo do pagador."
      },
      "help-botdee-room-smartview-kick": {
        title: "Remover alguém de Room SMARTview",
        body: "Só o anfitrião pode remover um convidado. Um amigo removido não lê mais mensagens da room. Uma resposta do modelo não pode expulsar ninguém."
      },
      "help-botdee-room-smartview-share": {
        title: "Partilhar em Room SMARTview",
        body: "Share this conversation nunca copia o seu tópico privado BOT DEE. BOT DEE mostra uma pré-visualização de factos partilháveis desta mensagem, marcados como provisórios. Pode editar ou retirar factos. Perfis e SMARTsummary ficam fora da room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Entrar agora ou definir um horário",
        body: "Depois da configuração Room SMARTview, escolha Entrar agora ou Definir um horário. Entrar agora abre a sessão BOT DEE já e não põe um cartão na Search. Definir um horário é quando a room BOT DEE começa — não Shared Itinerary. Uma hora futura liga SMARTnotification da Search só para si e amigos Mingl convidados. Convidados RSVP até a room estar ao vivo; depois Join Now abre BOT DEE (não Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Partilhar uma reserva headless no Room SMARTview",
        body: "Num Room SMARTview, as escolhas VIP reserV ou ShoutOut do anfitrião aparecem para todos. Os membros votam Sim ou Não. Hold it e o pagamento ficam com o anfitrião — juntar-se e votar não é um pagamento. BOT DEE nunca pede números de cartão. O Stripe abre num pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Eleger um anfitrião do Room SMARTview",
        body: "Qualquer pessoa na sessão pode ser anfitrião. Nomeie-se a si ou a outro membro. Um candidato torna-se anfitrião com 60% dos membros atuais (arredondado para cima). Se o anfitrião sair, os restantes elegem um novo — a room fica aberta. Kick e End ficam com o anfitrião eleito."
      },
      "help-botdee-smartview-review": {
        title: "Rever e corrigir o SMARTsummary",
        body: "O Gemini redige só a partir de campos públicos no FLOQR — não em cada vista. Se um facto estiver errado, oculte o campo ou edite o resumo. O seu texto não é substituído. Um conflito de perfil pede revisão. Reporte um cartão errado na sobreposição."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview e Site Chrome",
        body: "O People SMARTview usa o Site Chrome FLOQR de quem vê (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Não há segundo tema. Mudar o chrome atualiza o cartão sem perder o rascunho."
      },
      "help-botdee-smartview-categories": {
        title: "Categorias SMARTview",
        body: "Quatro separadores: Social, Dating, Dining e Viagens futuras. Social abre em Música, depois Nightlife, Desporto e Eventos. As etiquetas são só o que partilhou — sem títulos duplicados nem viagens ou notas inventadas. Viagens futuras só destinos públicos."
      },
      "help-botdee-smartview-media": {
        title: "Fotos e vídeos SMARTview",
        body: "O cartão compacto usa o mesmo hero da página pública FLOQR — o primeiro item de Profile Media (8 fotos + 2 vídeos). Toque para Fotos e Vídeos desses espaços públicos. Deslize ou setas, depois X (ou Escape) regressa ao mesmo chat e rascunho."
      },
      "help-botdee-smartview-privacy": {
        title: "Privacidade SMARTview",
        body: "O SMARTview mostra só campos já públicos no FLOQR. Não é pesquisa web. Dating só com opt-in. Oculte um campo no perfil e sai do SMARTview. Bloqueados não veem o cartão. Reporte um resumo errado na sobreposição."
      },
      "help-botdee-smartview-translation": {
        title: "Tradução SMARTview",
        body: "O seu SMARTsummary fica no idioma predefinido do perfil — essa é a origem, mesmo que não seja inglês. Depois de guardar, o FLOQR mete na fila uma tradução para cada outro idioma, incluindo inglês. Um visitante em inglês vê o SMARTsummary em inglês quando o trabalho termina. Pendente ou falhado, vê-se o idioma de origem com etiqueta — nunca uma tradução antiga como atual."
      },
      "help-botdee-smartview-edit": {
        title: "Editar o SMARTsummary",
        body: "Só você edita o SMARTsummary no idioma predefinido do perfil. A gravação é imediata. As traduções correm em segundo plano. O Gemini não substitui o seu texto. Se o perfil público mudar, o FLOQR pede revisão em vez de substituir."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Conta FloqR para Spatial Studio",
        body: "O Spatial Studio no FloqMedia usa a sua conta FloqR existente. Não há registo FloqMedia. Os rascunhos de convidado ficam no browser FloqMedia até confirmar a associação a esta conta FloqR. O FloqR emite um código de autorização único (PKCE). Os tokens não são guardados no ficheiro do projeto espacial."
      },
      "help-sinema-virtual-set": {
        title: "Cenário virtual Si-nema",
        body: "O Si-nema carrega um projeto concedido do FloqMedia Spatial Studio como cenário virtual. O FloqR guarda só o id do projeto e a revisão afixada — fotos, poses, malhas e geometria semântica ficam no FloqMedia. O primeiro guardar da cena FloqR inicia 48 horas a partir desse carimbo do servidor; guardados seguintes não o reiniciam. Depois é precisa autorização à parte. Um modelo de vídeo não consegue preservar esta geometria exatamente."
      },
      "help-sinema-stencils": {
        title: "Stencils do Si-nema",
        body: "Um stencil do Si-nema é um lugar que você mediu no Spatial Studio, salvo com câmeras nomeadas como apt_bedroom.cam_bedside. Publique uma autorização do Si-nema para o projeto e depois escolha «Salvar como stencil do Si-nema» na aba FloqR. O Si-nema guarda apenas a etiqueta do stencil, os nomes das câmeras e a revisão fixada. Sua planta, suas fotos e o 3D ficam no Spatial Studio. Um ambiente com tamanho estimado continua marcado como estimado até você adicionar medidas. O Si-nema está em beta."
      },
      "help-sinema-cast-profile": {
        title: "Seu perfil de elenco do Si-nema",
        body: "Um perfil de elenco é a sua própria imagem para os seus filmes do Si-nema. Só você pode criar o seu. As fotos de referência devem mostrar roupas justas. Fotos nuas ou de roupa íntima são recusadas. Informe sua altura e as medidas corporais que quiser, aceite o consentimento de uso da sua imagem e confirme que tem 18 anos ou mais. Seu perfil só pode ser filmado após uma verificação de idade com documento. Você pode retirar o consentimento a qualquer momento, e o perfil deixa de ser usado."
      },
      "help-sinema-ads-placements": {
        title: "Intervalos comerciais e product placement no Si-nema",
        body: "Os intervalos comerciais ficam apenas onde uma cena termina. Uma tomada pode ter espaços de product placement, como um outdoor pelo qual você passa. Você escolhe, espaço por espaço, se uma marca paga pode aparecer. Um espaço recusado ou não vendido mostra uma marca fictícia. Episódios com placement pago mostram um aviso no início e depois de cada intervalo."
      },
      "help-sinema-ad-screens": {
        title: "Telas no seu filme do Si-nema",
        body: "Outdoors, caminhões de LED, trailers de café, WindowAds, telas ShoutOut e pôsteres de LED em um stencil do Si-nema são superfícies de tela. Quando você permite uma marca paga em uma tela, o vídeo ou a imagem aprovados pela marca são aplicados nessa tela depois que a tomada é feita, para aparecerem exatamente como a marca aprovou. Um outdoor digital pode alternar até três marcas por cena. As outras telas mostram uma marca por cena. Uma tela recusada ou não vendida mostra uma marca fictícia."
      },
      "help-botdee-privacy-assistant": {
        title: "Assistente de privacidade BOT DEE",
        body: "Altere em O meu perfil o que outros utilizadores FLOQR veem — o BOT DEE não adiciona um segundo interruptor público. Se a pesquisa web associou a pessoa errada, pode contestar sem alterar o perfil. O BOT DEE não promete que um site terceiro apague a página original."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Cada recomendação pode mostrar evidências, data da verificação, personalização e patrocínio. Pode pedir ao BOT DEE para não personalizar esta pesquisa."
      },
      "help-botdee-research-library": {
        title: "Biblioteca de pesquisa BOT DEE",
        body: "Guarde lugares e cartões que pediu ao BOT DEE. Um Place ID do Google não copia fotos ou avaliações. Pode atualizar ou apagar. Caches licenciados ficam desligados até o fornecedor ser aprovado."
      },
      "help-botdee-smartview": {
        title: "Ver o meu SMARTview",
        body: "Ver o meu SMARTview mostra o seu cartão de Pessoa a partir dos campos públicos FLOQR, com os mesmos Profile Media da página pública — não mocks de clube ou restaurante. Editar o meu SMART Summary altera o resumo no idioma do perfil. Os mocks de clube/restaurante ficam em Master Admin → Features → BOT DEE → SMARTviews. Sem Places ou Yelp em direto."
      },
      "help-botdee-memory": {
        title: "Chats BOT DEE guardados",
        body: "Abra Funcionalidades e encomendas → O meu BOT DEE para guardar chats após a pausa, exportar ou apagar histórico. A pausa de cinco minutos termina a sessão ao vivo. Se aderir, o BOT DEE guarda o chat. Convidados não são guardados. Mingl fica no Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "O que o BOT DEE sabe de mim",
        body: "Factos guardados com a sua aprovação estão em Funcionalidades e encomendas → O meu BOT DEE. A lista fica vazia se a memória estiver desligada ou não houver dados. Exporte ou apague aqui. O BOT DEE não guarda IP. Mingl não é copiado."
      },
      "help-search-settings-appearance": {
        title: "Settings na Search",
        body: "No ecrã Search, toque em Settings para abrir Profile & Settings no separador Appearance — o Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green) fica aí. O mosaico Settings usa o mesmo pack de ícones chrome das outras marcas Search."
      },
      "help-club-website-feed": {
        title: "Feed para o site do clube",
        body: "Mostre a página do clube publicada no FLOQR no seu próprio site. Toque em “Gerar chave e links” e cole o código iframe no site, ou passe o link JSON ou RSS para o administrador do site. O feed mostra próximos eventos, DJs e equipe em destaque, galeria e contatos, conforme os controles da página pública. As fotos da equipe só aparecem quando o consentimento de fotos está confirmado. Gerar uma nova chave desativa os links antigos, inclusive os da escala da equipe."
      },
      "help-featured-staff": {
        title: "Equipe em destaque",
        body: "Marque a equipe que deve aparecer na página pública do clube. Para cada pessoa, toque em uma das fotos dela no FLOQR ou escolha “Enviar do computador”. Você pode mudar a função exibida abaixo do nome. Toque em “Save Public Profile” para publicar. Antes de publicar fotos, obtenha a concordância de cada pessoa e marque a caixa de consentimento de fotos."
      },
      "help-shoutout-recommendations": {
        title: "Recomendações de ShoutOut",
        body: "Escolha um estilo e um tipo de evento e toque em «Improve My ShoutOut» para receber ideias que cabem no seu modelo e no tamanho da tela. Toque em uma ideia para colocá-la na sua mensagem e edite-a se quiser. «Use Past ShoutOut» recupera uma das suas mensagens anteriores."
      },
      "help-ai-recommendations": {
        title: "Recomendações de IA",
        body: "Ideias escritas para você com base no local, no tipo de evento, no seu rascunho e no seu perfil. Cada ideia já cabe nas linhas e caracteres da tela escolhida. Toque em uma para usá-la."
      },
      "help-trending-shoutouts": {
        title: "ShoutOuts em alta",
        body: "ShoutOuts populares aprovados pela FLOQR, primeiro os que combinam com a música deste local. Toque em um para usá-lo."
      },
      "help-generic-shoutouts": {
        title: "ShoutOuts genéricos",
        body: "Ideias prontas para momentos comuns, como aniversários e comemorações. Toque em uma para usá-la e depois deixe-a do seu jeito."
      },
      "help-beta-tester": {
        title: "Testes beta",
        body: "Por vezes a FLOQR convida clientes a experimentar novas funcionalidades mais cedo. Se abriu o link a partir do e-mail, inicie sessão uma vez no FLOQR — volta aqui com o convite. O convite chega à Caixa de entrada; abra-o com a mesma conta. Leia o Acordo de teste beta do FloqR (QA / UAT ainda não concluída, TAL COMO ESTÁ), marque as duas caixas obrigatórias (Acordo e Aviso de transações) e toque Concordo e entro na beta. Verá uma confirmação clara de que entrou e de que o consentimento foi registado. Só as funcionalidades escolhidas para si aparecem depois na Pesquisa com a etiqueta Beta. Podem mudar ou ser desativadas durante os testes. Os convites expiram após 7 dias e só funcionam para a conta destinatária."
      },
      "help-beta-booking-disclaimer": {
        title: "Aviso de transações de reserva",
        body: "Como beta tester FloqR, aceita que reverter pagamentos durante a beta é difícil. Vendas de bilhetes, reservas de mesa, entrada VIP e outros pagamentos em funções beta são finais e não reembolsáveis pela FloqMedia. Participa por sua conta e risco. Litígios de entrada ou pagamento resolvem-se com o local ou o processador de pagamentos (p. ex., Stripe, Papi ou Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "O FloqR Inbox guarda System Messages e mensagens internas de suporte. A lista carrega primeiro para as mensagens aparecerem depressa. Toque no botão flutuante New Message para escrever — digite um nome ou @username para encontrar um destinatário permitido (Club Admin, CSR ou staff aprovado). O chat patron-a-patron fica no Mingl após Mingl mútuo. Abrir um convite de turno não confirma — reveja e Approve selected no Work Calendar."
      },
      "help-location-search": {
        title: "Pesquisa por localização",
        body: "O FLOQR mostra primeiro os eventos e clubes mais próximos de si e depois por nome. Se permitir, usa a localização do telemóvel ou do navegador (GPS); caso contrário, estima a sua cidade a partir da ligação à internet (IP). Escreva um local, como Clubes no Mónaco, para pesquisar noutro sítio — aí os resultados também começam pelos mais próximos de si. Pode desativar o acesso à localização nas definições do navegador ou do telemóvel."
      },
      "help-welcome": {
        title: "Bem-vindo ao FLOQR",
        body: "Entre com Google, Microsoft, Facebook ou uma senha de uso único (OTP). Um OTP é um código curto que o FLOQR envia para o seu e-mail, pelo WhatsApp (mundial) ou por SMS (apenas números dos EUA e do Canadá). Digite o código em poucos minutos para entrar — sem senha para lembrar. Cada código funciona só uma vez. Nunca compartilhe o seu código."
      },
      "help-ad-campaigns": {
        title: "Campanhas publicitárias",
        body: "Publique uma imagem de flyer ou um vídeo até 30 segundos para o seu negócio, clube, grupo de promoção ou serviço (DJ, fotógrafo, promotor, FloqQ). Escolha Inline ($45 / 7 dias — ecrã de carregamento da pesquisa e ecrãs de funcionalidades) ou Mingl Gist ($25 / 7 dias — histórias), a duração e quem o deve ver (idade, género, cidades, interesses). Pague com cartão ou subscrição mensal; contas aprovadas podem pagar com fatura. A FLOQR revê cada anúncio pago antes de ir para o ar e os anúncios rejeitados são reembolsados. Os meus anúncios mostra o estado, as visualizações, os cliques e a sua fatura."
      },
      "help-completed-shoutouts": {
        title: "ShoutOuts concluídos",
        body: "ShoutOuts concluídos são ShoutOuts aprovados pelo clube (e finalizados) para seus registros. Arquivar move um ShoutOut de Concluídos para Archive com texto e mídia comprimidos (se houver). Reutilizar abre Search com o mesmo texto. Salvar como modelo aparece só quando o fundo do modelo é modificável (IsModifiable). Recibos pagos ficam no FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "ShoutOuts arquivados",
        body: "Archive guarda uma cópia comprimida do texto e da mídia do seu ShoutOut concluído (se o original tinha mídia) em armazenamento Firebase econômico e remove de Concluídos. Abra Archive a qualquer momento. Reutilizar também funciona a partir de Archive."
      },
      "botdee-ask-floqr": {
        title: "Pergunte FloqR com BOT DEE",
        body: "Pergunte FloqR com BOT DEE — toque na marca animada ou aguarde o prompt e digite o que deseja em palavras simples. Produtos: Mingl, RydR, BartR, ShoutOut, FloqCAST (superstar), clubes. Metas: diga “Eu quero poder…” (por exemplo, tornar-se um Club Admin) ou “make me a superstar” para etapas e links."
      },
      "help-soccer-jersey": {
        title: "Camisa de futebol ShoutOut",
        body: "Pesquise Futebol, Jersey ou um país/clube (Tanzânia, Chelsea). Cada cartão de kit fotográfico é o LED traseiro que você verá em ShoutOut — Futebol · Camisa · País ou Clube. Tamanhos 96×48, 64×48, 64×32. O nome e a marca de 2 caracteres sobrepõem o kit; os números permanecem justificados ao centro."
      },
      "help-floqcast": {
        title: "Faça de mim um FloqCAST / superstar",
        body: "Escolha um local → visualização da câmera privada → pague $20 (Stripe pop-out) → Club Admin aprova na fila FloqCAST → Go live no quadro FloqCAST. Como um ShoutOut, mas vídeo ao vivo. Os links de visualização usam tokens secretos para que não possam ser adivinhados a partir do URL do clube."
      },
      "help-floqcast-choose-venue": {
        title: "Escolher um local FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "SMARTpreview ShoutOut",
        body: "Quando lança um ShoutOut no chat BOT DEE, o BOT DEE usa a lista de entradas de patron desse modelo. O contexto do chat preenche venue, texto do shoutout, nomes e números. O BOT DEE pede só os campos obrigatórios em falta, um de cada vez — sem frase mágica. Traditional precisa de venue e texto do shoutout. Quando a lista está completa, o ShoutOut SMARTpreview está pronto; responda throw it (ou skip extras). @handle é opcional no Traditional. Foto, jersey, Football Intro, Heist name-only e Baller's Alert têm os seus campos; boards com foto continuam no compose. Um envio FloqR ou de terceiros ainda envia venue, texto do letreiro e extras opcionais num pedido."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV a partir do chat BOT DEE",
        body: "Diga VIP reserV ou hold a VIP table at Aurelia no BOT DEE. Nomeie o clube, a noite e a mesa ou zona. Mezzanine é uma zona — BOT DEE lista V1–V4 e AURELIA SUITE. Depois hold it, I agree aos Terms, e pague se houver depósito. BOT DEE nunca pede números de cartão. Entrar num Room SMARTview não é um pagamento."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview é o catálogo de BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema e Si-tube. Abra Visão geral, Novidades, Jornada, Todas as funções, Em breve ou Passado/Retired. O estado permanece Production, Testing, Beta, or In development até haver evidência de disponibilidade. Novidades fica vazio até um revisor aprovar uma versão verificada. Não é Room SMARTview nem Version SMARTview. Planos nunca são tratados como entregues. A página do catálogo abre sem entrar pela Pesquisa. Close fecha a ficha do produto."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview mostra Production, Testing, Beta, or In development quando flags ao vivo, o rollout Pages ou datas de disponibilidade para patrons não foram checados. Merged on é o horário de merge de um pull request, não Available since. Released só aparece com evidência de deploy ou disponibilidade. Linhas SAMPLE e afirmações de conversa não provam um lançamento ao vivo."
      },
      "help-features-smartview-botdee": {
        title: "Perguntar ao BOT DEE sobre um produto",
        body: "No BOT DEE diga What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema ou When was VIP reserV implemented. BOT DEE responde pelo catálogo Features com citações. Admite Production, Testing, Beta, or In development e não trata um plano como entregue. Digite Ver para Version SMARTview. Digite Open Room SMARTview para uma sala compartilhada. São outros cartões."
      },
      "help-vip-book-table": {
        title: "Reservar mesa VIP (VIP reserV)",
        body: "VIP reserV mostra o mapa e reserva mesas. Abra VIP reserV na Busca, escolha Decades ou Lima Twist Club e uma noite, toque numa mesa verde, segure 30 minutos, aceite os Termos e pague o depósito com FloqR Stripe. Barras e DJ não reserváveis. Em Aurelia, use Explore 3D walk-through para a sala interativa (a reserva continua no mapa 2D)."
      },
      "help-vip-choose-venue": {
        title: "Escolher um local VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club e Aurelia têm cada um um mapa 2D publicado; Aurelia também oferece Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Torne-se um Club Admin",
        body: "Solicite acesso Club Admin e obtenha a aprovação do local."
      },
      "help-become-dj": {
        title: "Torne-se um DJ",
        body: "Eleja DJ como sua função de serviço e associe-se aos clubes."
      },
      "help-become-promoter": {
        title: "Torne-se um Promoter",
        body: "Solicite acesso Promoter para listas de convidados e campanhas."
      },
      "help-role-profiles": {
        title: "Visão geral dos perfis de função",
        body: "Veja como funcionam as funções Club Admin, DJ, Promoter e hospitalidade."
      },
      "help-staff-scheduling": {
        title: "Calendário e agendador",
        body: "Club Admin O calendário mostra os cartões Rascunho (roxo), Pendente (âmbar), Confirmado (verde) e Aberto/não preenchido — cada um com um status escrito, e não apenas uma cor. O Agendador é a grade de rascunho/publicação de pessoas × dias. Website ingest / publicVenueCalendar retorna apenas atribuições confirmadas. Uma pílula verde paga este mês é mostrada como Club Admins quando staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Assinaturas de notificação do Club SMS e WhatsApp",
        body: "Club Admin → Notificações: Send test alert usa as caixas atualmente marcadas. No aplicativo (e Push) escreve uma mensagem do sistema em FloqR Inbox. O e-mail usa endereços de administrador do clube. SMS e WhatsApp ainda precisam de uma assinatura paga, além de um telefone de alerta E.164. Pílula verde = Firebase assinatura 1 (pacote pré-pago de US$ 10); vermelho = 0. Se Send test alert retornar Authentication Error - invalid username, Firebase segredo TWILIO_ACCOUNT_SID deve ser o SID da conta começando com AC (34 caracteres) de console.twilio.com — não o token de autenticação e não uma chave de API (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS assinatura de notificação",
        body: "A pílula SMS é verde quando Firebase smsSubscribed é 1 (pacote pré-pago de US$ 10, 466 créditos, não mensal ou anual). Vermelho/piscando significa 0 — aberto? e toque em Subscribe $10. Os créditos restantes e a data do último pagamento estão nesta ajuda. Desmarque SMS e Salvar para pausar alertas sem perder o pacote pago."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp assinatura de notificação",
        body: "A pílula WhatsApp é verde quando Firebase whatsappSubscribed é 1 (pacote pré-pago de US$ 10, 233 créditos, não mensal ou anual). Vermelho/piscando significa 0 — aberto? e toque em Subscribe $10. Os créditos restantes e a data do último pagamento estão nesta ajuda. Desmarque WhatsApp e Salvar para pausar alertas sem perder o pacote pago."
      },
      "help-schedule-message-templates": {
        title: "Agendar modelos de mensagens",
        body: "Club Admin → Notificações → Message templates. Estas são mensagens do sistema (Inbox / Email / SMS / WhatsApp), não ShoutOuts. Edite o título e o corpo de New shift needs confirmation, Atualização programada, Turno confirmado e Turno recusado. Espaços reservados: {club} {role} {when} {link} {worker}. A caixa de entrada do trabalhador usa Review & confirm shift — nunca Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Confirmar turnos atribuídos",
        body: "Inbox / Email / SMS links abrem Work Calendar. Veja cada tarefa pendente, marque-a (ou Select all) e depois Approve selected. Abrir o link não confirma. Somente o membro do serviço designado pode aprovar — Club Admin não pode confirmar em seu nome."
      },
      "help-template-catalog-report": {
        title: "Relatório de catálogo de modelos",
        body: "Lista cada tipo de modelo ShoutOut e quais tamanhos de LED ele suporta (Is96x48, Is64x48, Is64x32). Um local só oferece um modelo quando pelo menos um desses sinalizadores é 1 e o sinalizador VenueSupports* correspondente é 1. Os modelos de aniversário/mídia dividida são 1 em 96×48, 64×48 e 64×32. 96×48 são 3 linhas lado a lado; 64×48 e 64×32 fazem um loop na foto e depois na mensagem de 3 linhas com um cartão FLOQR + alça."
      },
      "help-club-display-screens": {
        title: "FLOQR telas de exibição",
        body: "Firebase clubLocations armazena VenueSupports96x48, VenueSupports64x48 e VenueSupports64x32 como 0 ou 1. templates armazena Is96x48, Is64x48 e Is64x32 da mesma maneira. Um local só lista um modelo quando pelo menos um par é 1. As URLs do Xibo permanecem display.html?location=id e display2.html?location=id — o tamanho da tela não está na URL. O aniversário é oferecido em todos os três tamanhos (3 linhas lado a lado em 96×48; loop de foto/mensagem em 64×48 e 64×32). O principal é display.html. O secundário é display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut Parede LED",
        body: "Os VIP ShoutOuts são carregados por ajudantes de mesa na parede de LED portátil DonPapi – mantida no ar na frente dos clientes com a mensagem de aviso na tela central (nome do clube na parte superior, borda recortada branca brilhante). Os LEDs de mesa (64x32) e as paredes retrato (960x1900) permanecem para os demais formatos."
      },
      "help-staff-week-calendar": {
        title: "Agendador",
        body: "Club Admin O Agendador é uma grade de pessoas × dias por semana. Save shift fecha o editor com Schedule card successfully saved. Crie rascunhos, Publish schedule para que os trabalhadores confirmem pendências até serem confirmados, Select shifts para exclusão múltipla e Website ingest para colocar turnos publicados no site do clube. Janela de turno padrão = clube aberto − 2 horas até o fechamento + 1 hora."
      },
      "help-staff-schedule-user-guide": {
        title: "Guia do usuário de agendamento de equipe",
        body: "Abra o? ao lado de Agendador em Club Admin Agendamento. Crie turnos de rascunho, Publish schedule para que os trabalhadores confirmem pendentes→confirmados, depois Select shifts para excluir vários de uma vez. Exemplo: todos os drafts de quarta-feira mais uma ficha confirmada de quinta-feira."
      },
      "help-create-publish-schedule": {
        title: "Crie e publique uma agenda de equipe",
        body: "Adicione turnos de rascunho na grade pessoas × dias, revise fichas e depois Publish schedule. Os trabalhadores devem confirmar antes que um turno seja confirmado. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Excluir vários turnos agendados ou rascunhos",
        body: "Select shifts, misture cabeçalhos e fichas do dia e depois Delete selected. Exemplo: todos os rascunhos de quarta-feira mais um turno confirmado de quinta-feira."
      },
      "help-staff-worksheet": {
        title: "Planilha de Trabalho - Calendário Semanal da Equipe",
        body: "Os militares eleitos abrem Work Calendar em Configurações. Inbox / Email / SMS links de confirmação chegam aqui. Revise as tarefas pendentes, marque cada turno (ou Select all) e depois Approve selected — abrir a mensagem não confirma. A grade semanal mostra os turnos publicados dos colegas. Os rascunhos ficam em Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Todos começam como patron FLOQR. Em My Profile & Settings toque Elect to become a service member, escolha papel e clubes, envie no final da página.\n\nGuia de modelos de perfil — perfis sociais patron ficam em Mídia pública.\n\nAprovação Club Admin — Club Admin → Employee/Workers → Pending Worker Requests, ou Revisar e eleger neste separador."
      },
      "help-venue-website-ingest": {
        title: "Ingestão do site do clube (API, RSS, iframe)",
        body: "Club Admin → Agendamento → Website ingest. Gere um segredo (mostrado uma vez; apenas um hash é armazenado). Extraia os turnos de funcionários publicados no site oficial do clube com JSON (?format=json&dataset=schedule|hours|profile|all), RSS ou um snippet de iframe. Rascunhos, e-mail do funcionário e telefone nunca são incluídos. Gire o segredo se ele vazar."
      },
      "help-venue-hours-calendar": {
        title: "Horário de funcionamento do local",
        body: "No Perfil Público do Clube, defina o horário de abertura/fechamento semanal padrão e, em seguida, adicione substituições de período para semanas especiais sem perder o padrão. A página pública do clube mostra uma grade semanal de domingo a sábado com o intervalo de datas (por exemplo, domingo, 9 a sábado, 15 de agosto de 2026) e cores do calendário. Os próximos feriados listam os horários de abertura/fechamento e avisam quando forem diferentes do dia normal da semana. O agendamento da equipe utiliza aberto − 2h até fechamento + 1h. A Guest List pode sugerir noites abertas."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin atribuição de local",
        body: "Club Adminsó abrem o Venue Command Center para um clube ao qual estão atribuídos. Abrir admin.html sem um local não é mais o padrão Zebbies. As contas de demonstração temp_clubadmin_N@floqr-demo.com são mapeadas para temp-democlub-N. Administradores não atribuídos solicitam atribuição de Master Admin."
      },
      "help-venue-command-center": {
        title: "Centro de Comando do Local",
        body: "Aprovar ShoutOuts, avaliar o desempenho do local e reconciliar a atividade da conta para este local."
      },
      "help-general-notifications": {
        title: "Notificações Gerais",
        body: "O SOS2FA e outras mensagens do sistema FloqR seguem essas sinalizações conforme definido no registro do usuário do usuário. Locais ou membros de serviços independentes específicos precisam assinar serviços pagos SMS/WhatsApp da Twilio"
      },
      "help-do-not-sell": {
        title: "Nao vender nem partilhar",
        body: "Ative para optar por nao personalizacao com tags de perfil. Creatives house / para todos podem permanecer. Global Privacy Control (GPC) ativa isto automaticamente. Veja a Politica de Privacidade (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "Idioma do aplicativo",
        body: "Um visitante novo com localização de internet em Espanha inicia o FloqR em espanhol, e Preferred Language fica Spanish. Outros países mapeados seguem a mesma regra (um IP francês começa em francês). Depois da primeira visita, esta definição e o idioma guardado do perfil prevalecem. Altere a qualquer momento em My Profile → Language Settings. Idiomas não suportados ficam em inglês. Para corrigir o texto para todos, o Master Admin usa Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Tema do site",
        body: "Beta: alterne todo o site FLOQR entre Nightlife (néon), Traditional (carvão / branco), Black Tiffany (preto + Tiffany), White/Black, Purple & White (violeta/coral) e Black & Dark Green (preto + verde floresta). Cores, cartões, wordmark FloqR e chrome mudam juntos. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Interruptor em My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Perfil e configurações",
        body: "Gerencie seu perfil, My Privacy, notificações AI, modelos ShoutOut, mídia pública, ShoutOuts, listas de convidados, FloqR Inbox e Mingl. Abra Perfil e configurações para funções, ferramentas de vendedor e opções de conta."
      },
      "help-profile-account-type": {
        title: "Tipo de conta",
        body: "Pessoal é a conta de patron FloqR padrão. Escolha Empresarial só se precisar de campanhas publicitárias (anúncios Inline ou Mingl Gist que o Master Admin deve aprovar). Continua patron nos dois casos. Empresarial mostra um campo de nome comercial e o separador Campanhas."
      },
      "help-profile-height": {
        title: "Altura",
        body: "Escolha primeiro ft ou m e depois indique a altura nessa unidade. Pés: 6'0\". Metros: 1.78. Misturar é bloqueado — 1.78 não grava como ft nem 6'0\" como m. Os EUA começam em ft. Todos os outros países e uma localização de internet fora dos EUA em m. Ainda pode mudar a unidade."
      },
      "help-profile-country": {
        title: "País",
        body: "Escolha o país na lista. Primeiro os Estados Unidos, depois o Canadá, depois os mercados em destaque e os restantes. A lista está na página para o perfil abrir depressa. O país define o indicativo móvel (+1 para os Estados Unidos), a unidade de altura e ZIP ou código postal na recolha de táxi."
      },
      "help-profile-mobile": {
        title: "Telemóvel",
        body: "O telemóvel é obrigatório. A FLOQR reconhece-o com este número — um telemóvel é uma conta. O país preenche o indicativo, por exemplo (+1) para os Estados Unidos. Introduza só o resto do número. Guardamos no formato internacional (E.164) para SMS e WhatsApp. Se já estiver noutro acesso FLOQR, use essa conta em vez de criar uma segunda."
      },
      "help-taxi-pickup-address": {
        title: "Morada de recolha de táxi",
        body: "O RydR precisa de número de porta, rua, cidade, estado ou província (para os países da lista) e ZIP ou código postal. Residentes nos EUA introduzem um ZIP (12345 ou 12345-6789). Canadá e outros países, ou uma localização de internet fora dos EUA, usam código postal. A FLOQR preenche o rótulo a partir do país do perfil e do IP. A morada fica privada — não é um dado público Mingl."
      },
      "help-floqr-handle": {
        title: "Identificador FloqR / Mingl",
        body: "Identificador FloqR / Mingl: apenas letras, números, underscores (_) e hífens (-). Sem espaços, emoji ou outros símbolos. Aparece como @your_handle nos perfis públicos."
      },
      "help-prior-travels": {
        title: "Viagens anteriores (cidade ou país)",
        body: "Liste cidades ou países já visitados, separados por vírgulas (Barcelona, Miami, Espanha). Nomes reais — a FLOQR sugere a grafia de um catálogo e depois o Google AI Studio (Gemini) quando você está conectado. É o datapoint de viagem Mingl público se você ativar em Privacidade."
      },
      "help-future-travel": {
        title: "Destino futuro (cidade ou país)",
        body: "Liste cidades ou países que quer visitar a seguir, separados por vírgulas (Lisboa, Japão). Cidade ou país, não um clube nem um bairro. A FLOQR sugere a grafia padrão. Se a viagem estiver pública em Privacidade, a BOT DEE pode usar esses destinos como as viagens anteriores."
      },
      "help-onboarding": {
        title: "Integração",
        body: "Integração de usuários/membros de serviço — solicite acesso Club Admin, DJ, Promoter ou acesso de hospitalidade. Os Master Admins também podem integrar locais."
      },
      "help-mingl-search": {
        title: "Sobre a pesquisa Mingl",
        body: "Pesquise perfis públicos por interesses comuns, estilo de vida, música, viagens, comida, eventos, carros, cidade, nome de usuário ou quem você deseja conhecer."
      },
      "help-default-template": {
        title: "Modelo predefinido",
        body: "Clássico preto e branco Traditional gratuito. O cartão mostra uma pré-visualização LED real no tamanho de ecrã principal do local (nome e dimensão em cima; descrição e tags em baixo). Toque em Usar para abrir o editor. Pesquise acima modelos públicos, aprovados pelo clube e pessoais por nome, descrição, tags ou popularidade."
      },
      "help-botdee-template-search": {
        title: "Pesquisa de modelos",
        body: "Use o campo com lente (mesmo design da Search) para encontrar modelos por nome, descrição, tags, desporto, VIP, média ou popularidade. Os resultados incluem modelos oficiais FLOQR, fundos aprovados pelo clube e os seus pessoais. Cada cartão é uma pré-visualização LED real no tamanho principal — Usar é a única ação."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Uma intro de estádio de 20 segundos para quatro jogadores por US$ 30, disponível no Zebbies Garden DC, Heist Washington DC e Aurelia. Digite «Football Intro» na Busca, escolha um desses locais e envie quatro fotos que você tem permissão para usar. Somente em telas 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Exclusivo do Heist Washington DC por US$ 30. Sua mensagem aparece por 5 segundos diante da caixa-forte; depois a porta do cofre explode e notas de US$ 100 voam atrás do seu texto por 10 segundos. No final, o painel mostra o logo HEIST sobre Washington DC e tudo recomeça. Digite «Tengo muchos dólares» na Busca e informe só um nome ou escolha um @usuário do Instagram / Mingl (máx. 14). O painel mostra o nome e digita «Tengo muchos dólares... I just did a heist!» letra por letra. Somente em telas 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Exclusivo do Aurelia por US$ 30. A gata Shiloh fica à esquerda da tela e o seu ShoutOut brilha em branco no lado escuro, ao lado dela. Emojis são bem-vindos. Digite «Shiloh» na Busca, escreva até três linhas curtas e adicione seu @usuário se quiser. Aparece nos tamanhos de tela que o Aurelia tem."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — cartão metálico Baller's Express BUSINESS com o rosto sob o capacete. Envie ou tire uma foto. Gemini isola o sujeito (bordas aproximadas); ajuste zoom/posição. Capacete, borda e chip permanecem. Empresa opcional (máx. 18, MAYÚSCULAS; preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween por $15, em todos os clubes. O clássico painel ShoutOut de três linhas num cemitério ao luar com abóboras de Halloween; emojis são bem-vindos. No fim de cada ciclo, fantasmas brancos saem de um túmulo e avançam em direção ao público enquanto a Morte surge e morcegos revoam. Digite “Halloween” na busca, escreva até três linhas curtas e adicione seu @usuário se quiser. Passa em painéis 96×48, 64×48 e 64×32."
      },
      "help-club-template-repository": {
        title: "Modelos do seu clube",
        body: "Os modelos feitos só para o seu clube aparecem primeiro, marcados com «Exclusivo em» e o nome do local. Os modelos atribuídos são os que os clientes podem escolher no seu clube; altere isso com Atribuir modelo ou Remover modelo. A busca encontra um modelo mesmo sem acento ou com um pequeno erro de digitação."
      },
      "help-employee-network": {
        title: "Rede de funcionários e equipe",
        body: "Só aparecem pessoas vinculadas a este clube: equipe designada ou aprovada aqui, admins do clube e equipe afiliada a este clube. Para dar uma função a alguém, digite o nome, usuário ou e-mail em Designar cliente para uma função, toque em Selecionar ao lado da pessoa certa, escolha a função, depois toque em Designar função ao cliente selecionado e confirme. A pessoa precisa primeiro de uma conta de cliente FLOQR. Garçons, garçonetes e bottle girls da lista podem ser representantes de atendimento ao cliente (CSR)."
      },
      "help-template-tags": {
        title: "Tags de modelos",
        body: "Adicione palavras que os clientes possam digitar ao procurar um modelo no seu local, como noite de jogo ou aniversário. Gestores de modelos podem adicionar tags. Administradores de modelos e Club Admins também podem removê-las. O Club Admin atribui esses papéis em Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Pré-visualizar um modelo",
        body: "Toque em Pré-visualizar em qualquer cartão de modelo para vê-lo em uma tela de exemplo com texto e imagens inventados. Alterne entre os tamanhos de tela deste local. Seu próprio ShoutOut mostra suas palavras e fotos."
      },
      "help-display-idle-default": {
        title: "Tela de espera: Use ShoutOut @ local",
        body: "Quando nenhum ShoutOut está no ar, o Display 1 mostra «Use ShoutOut @» com o nome do seu local. Cada ShoutOut aprovado fica 10 minutos e depois a tela volta sozinha para essa mensagem. Redefinir a tela padrão no Club Admin faz isso na hora."
      },
      "help-mingl-requests": {
        title: "Sobre Mingl solicitações",
        body: "Solicitações de amizade ou Mingl enviadas e recebidas aparecem aqui. As solicitações ficam na página Mingl principal; conversas aceitas abertas em Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "Registos de entrega SMS e WhatsApp",
        body: "Club Admin → Marketing → Registos SMS e WhatsApp mostra Twilio SMS e WhatsApp deste local (teste marketing, alertas). As mesmas linhas em Master Admin → Twilio. Dry-run: faltaram secrets ou From — nada entregue nem crédito debitado. Telefones mascarados."
      },
      "help-club-messaging-credit": {
        title: "Crédito SMS e WhatsApp",
        body: "Cada pacote de $10 financia $7,00 de capacidade Twilio; a FloqR retém $3,00 de margem. Pacote SMS → 466 mensagens (≈ $0,015 SMS EUA). Pacote WhatsApp → 233 mensagens (≈ $0,030 Twilio + Meta marketing). Com saldo 0, compre outro pacote antes de enviar. Desbloqueio SMS ops ($10) inclui um pacote SMS. Serviço WhatsApp ($10) inclui um pacote WhatsApp. Conta: $10 → 466 SMS ou 233 WhatsApp ($7,00 Twilio / $3,00 FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Campanhas de marketing",
        body: "Escolha um modelo do setor, carregue fundo e imagens extra, edite textos, guarde ou envie. O envio debita créditos SMS ou WhatsApp em Crédito de mensagens."
      },
      "help-club-in-app-marketing": {
        title: "Marketing in-app",
        body: "Publique um flyer ou um vídeo até 30 segundos em nome do seu clube. Depois de pago e aprovado pela FLOQR, aparece no ecrã de carregamento da pesquisa, no Mingl, no RydR e noutros ecrãs FLOQR. Publicadores de anúncios do clube permite que um membro da equipa publique anúncios para o clube (função Club Ad Poster). Não são necessários créditos SMS."
      },
      "help-public-media-sharing": {
        title: "Mídia pública e compartilhamento de dados",
        body: "Escolha várias imagens ou vídeos curtos de uma vez e organize a ordem no perfil público. Os perfis suportam até 8 imagens e 2 vídeos curtos."
      },
      "help-vip-terms-consent": {
        title: "Termos VIP reserV",
        body: "Depois de reter uma mesa, abra a página de Termos, leia e aceite uma vez (marketing opcional à parte). O consentimento é guardado antes do FloqR Stripe Checkout — como um ShoutOut pago, depois recibo e passe."
      },
      "help-vip-door-pass": {
        title: "Passe de porta VIP reserV",
        body: "Após confirmar o depósito, Meu perfil → Reservas → Mostrar passe para um QR de uso único. Traga ID 21+. A equipa usa VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Check-in na porta VIP reserV",
        body: "VIP Managers abrem VIP reserV Door para esta noite. Digitalize ou cole o token, confirme ID 21+, faça check-in. No-show só após grace. Um link notify não altera o estado."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS de recibo VIP e redação de faturas",
        body: "SMS de recibo só pela API Twilio Messages com log. Números FLOQR-YYYYMMDD-… e VR-… permanecem legíveis nos logs."
      },
      "help-vip-payment-collector": {
        title: "Cobrador de pagamento VIP reserV e Club POS",
        body: "Preferido para clubs ao vivo com Toast/SpotOn: Club POS — FLOQR reserva/segura/mapa; o POS trata depósito, conta e gasto. Alternativas: Club Stripe, FloqMedia Stripe (FloqR) ou motor VIP + CSV. Aurelia (Demo Club) usa FloqMedia Stripe por omissão — pergunte ao BOT DEE os passos Master e Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Estado isBooked das mesas VIP no Firestore",
        body: "Cada clube VIP onboarded tem um doc Firestore por número de mesa e noite: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Id = número impresso (ex. T1, B3). Após reserva completa: isBooked \"1\", isBookedYes \"yes\". Livres: \"0\" / \"no\". Holds não alteram isBooked. Cancelar → \"0\". getVipAvailability usa isBooked como estado da reserva. Cancelar sempre define isBooked como \"0\"; FloqMedia/Club Stripe pode reembolsar o depósito conforme a política do clube."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Configurar FloqMedia Stripe para Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) usa FloqMedia Stripe (FloqR Checkout) como cobrador padrão de depósito VIP — os patronos pagam no Stripe da plataforma FloqR e a mesa fica reservada.\n\nPassos Master Admin:\n1) Abrir Master Admin → Features Mgmt → VIP reserV Payments.\n2) Confirmar VIP Reservations ativo na rede.\n3) Seed / refresh de POS só se for usar Club POS depois — não é preciso para FloqMedia Stripe.\n4) Manter Aurelia em FloqMedia Stripe salvo Club POS ou Club Stripe.\n5) Após depósitos, ver Network VIP billing.\n\nPassos Club Admin (Aurelia):\n1) Entrar como temp_clubadmin_1@floqr-demo.com (OTP de e-mail na home) ou Club Admin da Aurelia.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) Em Payment collector, escolher FloqMedia Stripe (FloqR).\n4) Manter Require deposit before table is marked booked.\n5) Guardar Save payment collector.\n6) Teste: vip.html?location=temp-democlub-1 → reter mesa → Termos → Pagar depósito (cartão teste 4242…).\n7) Door / faturação: Open Door; Refresh billing.\n\nNão escolha Club POS nas demos Aurelia salvo sandbox Toast/SpotOn. FloqMedia, Stripe, ShoutOut e VIP reserV não se traduzem."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio é a biblioteca Master Admin de SMARTstencils e SMARTbackgrounds. Os cartões Place SMARTview guardados ficam à direita — clique para atribuição ou conteúdo Place (aliases, coisas a fazer, segurança). Rascunhos: nome, sanitizador, SOS2FA e motivo antes da revisão. Publicar: selecione o rascunho na fila e Publish (SOS2FA + motivo). SMARTbackgrounds: SVG, JPEG, PNG ou WebP; SMARTstencils só SVG."
      },
      "help-smartview-place-content": {
        title: "Conteúdo Place SMARTview",
        body: "Edite smartViewPlaces para uma cidade canónica. Aliases, um por linha — Mónaco e Monte Carlo partilham o id; Washington DC aceita DC, D.C. e District of Columbia. Coisas a fazer (3–5 linhas) para o separador Things do BOT DEE; texto Security para o separador Security. Guardar e publicar com SOS2FA + motivo. Após publicar, o BOT DEE mostra Things e Security em pedidos só de cidade."
      }
    },
    "el": {
      "help-smartvisuals-create": {
        title: "Δημιουργία / επεξεργασία SMARTvisuals",
        body: "Δημιουργήστε ή επεξεργαστείτε προσχέδιο SMARTstencil ή SMARTbackground. Το όνομα είναι υποχρεωτικό. Τα SMARTstencils πρέπει να είναι SVG. Τα SMARTbackgrounds δέχονται SVG, JPEG, PNG ή WebP. Τα αρχεία καθαρίζονται στον διακομιστή. Τα προσχέδια δεν φτάνουν στους patrons πριν από ελεγμένη δημοσίευση. Η τέχνη είναι εικονογράφηση FLOQR, όχι φωτογραφία ούτε επίσημο σήμα προορισμού ή Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification Mingl Room",
        body: "Μια συμπαγής πρόσκληση Mingl Room μπορεί να εμφανιστεί στο Search όταν ορίζετε πρόγραμμα για BOT DEE room, ή σας προσκάλεσε φίλος Mingl. Ο οικοδεσπότης βλέπει τη δική του προγραμματισμένη room στο Search χωρίς το demo Cancun. Προβολή πρόσκλησης ανοίγει Room SMARTview. Το Join Now πηγαίνει στο BOT DEE, όχι Mingl chat. Όχι τώρα κρύβει την κάρτα σε αυτή την καρτέλα· το Inbox κρατά Review BOT DEE invite. Το demo Cancun είναι μόνο Studio. Η τέχνη είναι εικονογράφηση, όχι φωτογραφία. Rooms Join Now χωρίς πρόγραμμα δεν εμφανίζονται στο Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview με SMARTvisuals",
        body: "Το Room SMARTview δείχνει την πρόσκληση Mingl: πρόγραμμα, RSVP ή live κατάσταση, και Join Now. Το Join Now στο Search ανοίγει BOT DEE (όχι Mingl chat) με room= και t=. SMARTstencils και SMARTbackgrounds ακολουθούν τον εγκεκριμένο τίτλο — Cancun Trip χρησιμοποιεί ταξιδιωτική εικονογράφηση, όχι πραγματική φωτογραφία Cancun. Η ιδιωτική συνομιλία BOT DEE δεν επιλέγει ποτέ την τέχνη. Ένα επισημασμένο Ad από κάτω είναι δείγμα από αυτές τις ετικέτες. Κενό για ιδιωτική συνομιλία ή έγχυση· δεν είναι ζωντανός διαφημιστής."
      },
      "help-scheduling-schedule-for": {
        title: "Προγραμματισμός προσωπικού",
        body: "Σχεδιάστε βάρδιες και κρατήσεις και ειδοποιήστε κάθε άτομο μέσω Inbox, Email, SMS ή WhatsApp. Στο «Πρόγραμμα για» επιλέξτε σε ποιο ημερολόγιο δουλεύετε: «Το πρόγραμμά μου ως DJ» είναι το δικό σας ημερολόγιο, το «Club» δείχνει τα clubs που διαχειρίζεστε και η «Εταιρεία προώθησης» τις εταιρείες για τις οποίες κάνετε προώθηση. Κάθε ημερολόγιο έχει τη δική του συνδρομή 20 $/μήνα. Οι βάρδιες που σας ανατίθενται εμφανίζονται στις «Οι αναθέσεις μου», όπου τις επιβεβαιώνετε ή τις απορρίπτετε."
      },
      "help-staff-marketing-consent": {
        title: "Συγκατάθεση μάρκετινγκ προσωπικού",
        body: "Όταν εντάσσεστε στην ομάδα ενός χώρου ή μιας εκδήλωσης, πρέπει να επιλέξετε το πλαίσιο συγκατάθεσης μάρκετινγκ. Επιτρέπει σε αυτόν τον χώρο ή διοργανωτή, και στους διαχειριστές και υπευθύνους του, να χρησιμοποιούν το όνομά σας στο FLOQR, τον ρόλο σας και τις δημοσιευμένες φωτογραφίες και βίντεό σας σε ιστότοπους, φυλλάδια και μέσα κοινωνικής δικτύωσης (Instagram, Facebook, TikTok, YouTube και παρόμοια) χωρίς να σας ρωτούν ξανά για κάθε χρήση. Δεν επιτρέπεται να δημοσιεύουν το τηλέφωνο ή το email σας. Μπορείτε να την ανακαλέσετε ανά πάσα στιγμή στο «Το προφίλ μου», καρτέλα «Μέλη Υπηρεσιών & Υπηρεσιών». Η ανάκληση σταματά το νέο μάρκετινγκ· υλικό που έχει ήδη τυπωθεί ή δημοσιευτεί δεν χρειάζεται να αποσυρθεί. Οι Club Admins βλέπουν την κατάσταση συγκατάθεσης κάθε μέλους του προσωπικού στο Δίκτυο υπαλλήλων και προσωπικού και στο Προβεβλημένο προσωπικό."
      },
      "help-botdee-privacy-session": {
        title: "Απόρρητο και συνεδρία BOT DEE",
        body: "Η παύση των πέντε λεπτών τελειώνει τη ζωντανή συνεδρία. Δεν διαγράφει αυτή τη συνομιλία για συνδεδεμένους, τις μνήμες ή τις ροές. Οι προαιρετικές αντιγραφές στο Προφίλ μου → Λειτουργίες και παραγγελίες → My BOT DEE μένουν κι αυτές. Οι επισκέπτες μένουν προσωρινοί. Οι συνομιλίες Mingl δεν αντιγράφονται εδώ. Enter στέλνει· Shift+Enter ξεκινά νέα γραμμή. Όνομα και ύφος είναι στο Προφίλ μου → My BOT DEE, όχι κουμπί στη συνομιλία."
      },
      "help-botdee-place-search": {
        title: "Ρωτήστε τον BOT DEE για χώρους FLOQR",
        body: "Ρωτήστε απλά — εστιατόρια σούσι στην Washington DC, clubs στην DC ή ένα club με όνομα. Ο BOT DEE ψάχνει μόνο onboarded χώρους FLOQR, όχι Google ή Yelp. Τα αποτελέσματα ανοίγουν μια συμπαγή Place SMARTview (όνομα, σύντομο κείμενο, βαθμολογίες, σύνδεσμος δημόσιας σελίδας) με SMARTbackground — όχι πηγάδι φωτογραφίας. Hey και Hi είναι χαιρετισμοί — όχι αναζήτηση χώρων. Miami ή let’s talk Miami επισυνάπτει Miami Place SMARTview ακόμα κι αν υπάρχουν clubs στη λίστα. Αν ονομάσετε μια πόλη με VIP reserV (reservations in Miami), το Place SMARTview επισυνάπτεται ακόμα δίπλα στην κάρτα VIP. Φωτογραφίες patrons και pitches ShoutOut μένουν εκτός εκτός αν τα ζητήσατε. Αν δεν υπάρχει ακόμα, ο BOT DEE το λέει. Place SMARTview = κείμενο ροής, δημοσιευμένο SMARTbackground και ετικέτες. Κράτηση τραπεζιού σε club στο Milan στο Milan Fashion Week ξεκινά VIP reserV. Χωρίς πρόθεση: πρώτα η κάρτα, μετά φυσική φράση (όχι εσωτερικές ετικέτες). Η επικόλληση του Place κειμένου του BOT DEE δεν είναι ShoutOut ούτε VIP reserV. Μόνο κουβέντα: Don Papi the founder said humans like talking to bots. Οι καρτέλες Πράγματα να κάνεις, Ασφάλεια και Μετακίνηση δείχνουν μόνο όσα έχει ήδη δημοσιεύσει το FLOQR για τον χώρο ή την πόλη — βραδιές, ηλικία και εμφάνιση, και διεύθυνση — και μένουν άδειες αν δεν υπάρχει δημοσίευση. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Συνομιλήστε με τον BOT DEE στη σελίδα BOT DEE με απλά λόγια: εκδηλώσεις και κλαμπ, ShoutOut, Mingl, RydR, BartR, FloqCAST, το προφίλ σας, προγράμματα προσωπικού ή εργαλεία Club Admin. Πατήστε Enter για αποστολή· Shift+Enter ξεκινά νέα γραμμή. Ο BOT DEE συνομιλεί σαν άνθρωπος (δοκιμάστε How are you?) και αναζητά μόνο όταν ρωτάτε πώς να κάνετε κάτι στο FLOQR. Αν έχετε συνδεθεί, ο BOT DEE κρατά αυτή τη συνομιλία αν ανανεώσετε ή ανοίξετε άλλο τηλέφωνο, και μετά την παύση μπορεί να συνεχίσει το αποθηκευμένο ιστορικό. Η παύση δεν διαγράφει τη συνομιλία. Οι απαντήσεις χρησιμοποιούν την ταξινόμηση του λογαριασμού σας. Αν έχετε συνδεθεί, ο BOT DEE βλέπει τα ίδια δημόσια εθελοντικά datapoints προφίλ με εσάς (μουσική, φαγητό, ταξίδια, χόμπι και τα υπόλοιπα του Privacy datapoint sharing) — ποτέ email, τηλέφωνο, στοιχεία κάρτας ή GPS. Πατήστε Ρυθμίσεις κάτω από το πλαίσιο συνομιλίας για αποθηκευμένες συνομιλίες και μνήμες. Πατήστε μια φωτογραφία στη συνομιλία για να ανοίξει σε παράθυρο. Κλείστε με X ή Κλείσιμο για να δείτε πάλι τη συνομιλία. Το + πάνω δεξιά ανοίγει αποθηκευμένες συνομιλίες και δεν τις διαγράφει."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Αντιμετώπιση SMARTview",
        body: "Κενή κάρτα: κρυμμένα πεδία ή αποκλεισμός. Αποτυχία αποθήκευσης: συνδεθείτε — οι μεταφράσεις είναι στον διακομιστή. Εκκρεμές/αποτυχία: γλώσσα πηγής με σήμανση. Μόνο ο κάτοχος επεξεργάζεται. Το SMARTviews Master Admin μένει mock. Places/Yelp κλειστά. Το θέμα ακολουθεί το Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "Το SMARTsummary μένει συγχρονισμένο",
        body: "Επεξεργαστείτε το SMARTsummary στην προεπιλεγμένη γλώσσα προφίλ. Η αποθήκευση είναι άμεση. Ανοιχτές κάρτες και SMARTview ενημερώνονται από την ίδια εγγραφή. Οι μεταφράσεις τρέχουν στο παρασκήνιο και δεν αντικαθιστούν νεότερη επεξεργασία. Αν κρύψετε το προφίλ, αποκλείσετε κάποιον ή διαγράψετε τον λογαριασμό, οι κάρτες εξαφανίζονται. Το Gemini δεν αντικαθιστά το κείμενό σας."
      },
      "help-botdee-smartcard-search": {
        title: "Ρωτήστε τον BOT DEE ποιος είναι κάποιος",
        body: "Το «Who am I?» ανοίγει το SMARTview σας. Το «Who is …», «What do you know of …» ή «What about …» με όνομα, επώνυμο, εμφανιζόμενο όνομα, handle Mingl ή FloqR, ή social handle (Instagram, TikTok, X). Μόνο αυτά τα πεδία ταυτότητας — όχι βιογραφικά, likes, ποτά ή είδη. Ένα αποτέλεσμα ανοίγει κάρτα People SMARTview στη συνομιλία — όχι λίστα markdown ούτε πλέγμα φωτογραφιών. Πολλά δείχνουν συμπαγείς SMARTcard. Ιδιωτικά, αποκλεισμένα ή μη δημοσιευμένα δεν εμφανίζονται — ο BOT DEE δεν επιβεβαιώνει αν υπάρχει λογαριασμός."
      },
      "help-botdee-smartcard": {
        title: "SMARTcard ατόμων",
        body: "Όταν ταιριάζουν περισσότερα δημόσια προφίλ FLOQR, ο BOT DEE δείχνει συμπαγείς SMARTcard στη συνομιλία: πρώτα φωτογραφία σε πλήρες πλάτος, μετά όνομα και handle, μετά συμπαγές SMARTsummary χωρίς γεμάτο πλαίσιο. Πατήστε για πλήρες SMARTview — ίδια στοίβαξη. Οι κάρτες χρησιμοποιούν το ίδιο δημόσιο προφίλ και SMARTsummary. Το άνοιγμα δεν καλεί Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Πληκτρολογήστε Ver, Vers ή Version — τα κεφαλαία δεν μετράνε. Η BOT DEE δείχνει την κάρτα έκδοσης. Μια μεγαλύτερη ερώτηση όπως «ποια είναι η έκδοσή σου;» δείχνει επίσης αυτή την κάρτα."
      },
      "help-botdee-version-smartview-status": {
        title: "Η κατάσταση Version SMARTview είναι ζωντανός έλεγχος",
        body: "Η κατάσταση υπηρεσίας ελέγχεται σε αυτό το αίτημα Version: Functions και πακέτο προσβάσιμα με ρυθμισμένο Gemini → Λειτουργικό; Functions και πακέτο εντάξει αλλά Gemini μη ρυθμισμένο → Υποβαθμισμένο; Functions εκτός αυτού του αιτήματος → Μη διαθέσιμο. Ποτέ στατική ετικέτα Δεν ελέγχθηκε. Το μοντέλο ΤΝ δείχνει το ρυθμισμένο id Gemini αυτού του deployment ακόμα κι αν αυτός ο γύρος δεν παρήγαγε. Τα σφραγίσματα frontend και backend μπορεί να διαφέρουν· και τα δύο έχουν ετικέτα. Ο Master Admin μπορεί να δει επιπλέον διάγνωση στις Τεχνικές λεπτομέρειες — οι patrons όχι."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Καρτέλες Version SMARTview",
        body: "Η Επισκόπηση περιγράφει το BOT DEE και ανοίγει Τεχνικές λεπτομέρειες χωρίς να φύγετε από τη συνομιλία. Νέα δείχνει μόνο επαληθευμένες αλλαγές BOT DEE και Gemini — όχι Master Admin, εργαλεία beta tester ή άλλες σημειώσεις προϊόντος FLOQR. Βοήθεια επαναλαμβάνει την εντολή Ver / Vers / Version. Αλλαγή καρτέλας ή ανάπτυξη κρατά το μη σταλμένο πρόχειρο και την κύλιση. Η κάρτα χρησιμοποιεί το Site Chrome σας — δεν υπάρχει δεύτερο θέμα."
      },
      "help-botdee-session-popout": {
        title: "Παράθυρο Room και Place",
        body: "Όταν ο BOT DEE ανοίγει ένα Room SMARTview, η κάρτα γεμίζει την οθόνη και κρατά τα δικά της χειριστήρια, όπως Συμμετοχή τώρα, Πρόσκληση και το δρομολόγιο. Το Κλείσιμο επιστρέφει μόνο σε αυτή τη συνομιλία BOT DEE. Ο συνθέτης μένει κάτω στην ίδια συνεδρία, με τα ίδια μηνύματα. Τα Place SMARTview, People SMARTview και Version SMARTview μένουν στο νήμα και κυλούν μαζί του. Πατήστε ένα Place SMARTview για να γεμίσει η οθόνη με αυτή την κάρτα και τα χειριστήριά της, διαβάστε την και μετά Κλείσιμο. Το Κλείσιμο επιστρέφει αυτά τα SMARTviews στο νήμα."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "Στη συνομιλία BOT DEE πείτε Open Room SMARTview, Start a group chat ή σχεδιάστε ταξίδι Cancun με απλά λόγια. Έπειτα: Συμμετοχή τώρα ή Ορισμός προγράμματος. Η συμμετοχή τώρα ανοίγει συνεδρία φίλων Mingl τώρα και δεν βάζει κάρτα στο Search. Ορισμός προγράμματος είναι η έναρξη του BOT DEE room — όχι Shared Itinerary — και ενεργοποιεί Search SMARTnotification για εσάς και προσκεκλημένους φίλους Mingl. Προσκαλέστε μόνο φίλους Mingl — host συν 7 επισκέπτες. Οι επισκέπτες μπορούν επίσης να προσκαλούν. Η είσοδος δεν είναι πληρωμή και δεν ανοίγει κοινό λογαριασμό. Το BOT DEE δεν παίρνει ποτέ αριθμούς κάρτας. Τα ιδιωτικά μηνύματα BOT DEE μένουν ιδιωτικά. Το Site Chrome ακολουθεί Appearance. Ένα live room μένει ανοιχτό μέχρι End Room, περίπου τέσσερις ώρες μετά το άνοιγμα, ή αν όλοι έχουν φύγει περίπου 15 λεπτά. Η παύση ιδιωτικής συνομιλίας BOT DEE είναι ξεχωριστή."
      },
      "help-botdee-room-smartview-invite": {
        title: "Πρόσκληση φίλων Mingl",
        body: "Μετά το Confirm (Join Now ή Set a schedule), το Invite δείχνει μόνο τους φίλους Mingl. Πατήστε έναν φίλο ή γράψτε Invite lorna — το Inbox λαμβάνει Review BOT DEE invite. Μετά το Invite sent μείνετε σε αυτό το δωμάτιο BOT DEE και γράψτε — αυτό είναι το group chat. Ανοίγουν Inbox Review BOT DEE invite ή Search Join Now (botdee.html?room=, ποτέ Mingl chat). Το chip μένει γκρι με Invite sent — δεύτερο πάτημα δεν στέλνει δεύτερη πρόσκληση. Είναι εντολή Room SMARTview, όχι VIP reserV ούτε People SMARTview Invite. Όχι δημόσιος σύνδεσμος. Όριο: οικοδεσπότης συν 7. Οι επισκέπτες μπορούν να προσκαλούν περισσότερους φίλους Mingl μέχρι ο οικοδεσπότης να το κλείσει. Η συμμετοχή δεν είναι πληρωμή. Αν ένα chip είστε εσείς ή κάποιος ήδη στη συνεδρία, μένει Είστε εσείς ή Ήδη στη συνεδρία και δεν στέλνει δεύτερη πρόσκληση."
      },
      "help-botdee-room-smartview-join": {
        title: "Συμμετοχή σε συνεδρία BOT DEE",
        body: "Ανοίξτε την πρόσκληση Inbox (Review BOT DEE invite) ή Search Join Now συνδεδεμένοι ως ο φίλος Mingl στον οποίο στάλθηκε. Το Join Now ανοίγει BOT DEE (botdee.html?room=, όχι Mingl chat). Γράψτε σε αυτό το δωμάτιο BOT DEE — αυτό είναι το group chat Room SMARTview. Εσείς και οι προσκεκλημένοι φίλοι Mingl το μοιράζεστε· τα ονόματα φαίνονται στα μέλη. Λάθος λογαριασμός, λήξη ή ανάκληση αρνείται. Η είσοδος στη room δεν είναι είσοδος σε λογαριασμό ούτε έγκριση πληρωμής. Το BOT DEE δεν παίρνει ποτέ αριθμούς καρτών."
      },
      "help-botdee-room-smartview-end": {
        title: "Τέλος Room SMARTview",
        body: "Μόνο ο host μπορεί να τελειώσει μια room. Το τέλος δεν χρεώνει κανέναν και δεν σβήνει ιδιωτικές συνομιλίες άλλων. Ένας απλήρωτος κοινός λογαριασμός πρέπει πρώτα να πληρωθεί ή να ακυρωθεί. Ένα live room μένει ανοιχτό μέχρι End Room, περίπου τέσσερις ώρες μετά το άνοιγμα, ή αν όλοι έχουν φύγει περίπου 15 λεπτά. Η παύση ιδιωτικής συνομιλίας BOT DEE δεν είναι αποσύνδεση room. Ένας επισκέπτης που φεύγει δεν τελειώνει τη room όσο ο host είναι εκεί."
      },
      "help-botdee-room-smartview-tab": {
        title: "Κοινός λογαριασμός Room SMARTview",
        body: "Πρώτα opt-in. Μετά προσθέστε γραμμή. Κλείστε με έναν πληρωτή ή μοιρασμένα. Χρεώνονται μόνο uid που επιβεβαιώνουν, μέσω FloqR Stripe. Η είσοδος στη room δεν είναι είσοδος στον λογαριασμό. Το BOT DEE δεν παίρνει ποτέ αριθμούς καρτών. Club POS αργότερα."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Ποιος πληρώνει",
        body: "Ρωτήστε Who’s paying σε Room SMARTview για να δείτε το opt-in. Κανείς δεν χρεώνεται επειδή κάποιος είπε buy. Τα τελευταία τέσσερα της κάρτας μένουν στην απόδειξη του πληρωτή."
      },
      "help-botdee-room-smartview-kick": {
        title: "Αφαίρεση από Room SMARTview",
        body: "Μόνο ο οικοδεσπότης αφαιρεί επισκέπτη. Ένας απομακρυσμένος φίλος δεν διαβάζει άλλα μηνύματα room. Απάντηση μοντέλου δεν αποκλείει κανέναν."
      },
      "help-botdee-room-smartview-share": {
        title: "Κοινοποίηση σε Room SMARTview",
        body: "Το Share this conversation δεν αντιγράφει ποτέ το ιδιωτικό νήμα BOT DEE. Το BOT DEE δείχνει προεπισκόπηση επιλεγμένων κοινοποιήσιμων στοιχείων από αυτό το μήνυμα, ως προσωρινά. Μπορείτε να επεξεργαστείτε ή να αφαιρέσετε στοιχεία. Προφίλ και SMARTsummary μένουν έξω από τη room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Συμμετοχή τώρα ή ορισμός προγράμματος",
        body: "Μετά το setup Room SMARTview επιλέξτε Συμμετοχή τώρα ή Ορισμός προγράμματος. Η συμμετοχή τώρα ανοίγει τη συνεδρία BOT DEE τώρα και δεν βάζει κάρτα στο Search. Ορισμός προγράμματος είναι η έναρξη του BOT DEE room — όχι Shared Itinerary. Μελλοντική ώρα ενεργοποιεί Search SMARTnotification μόνο για εσάς και προσκεκλημένους φίλους Mingl. Οι επισκέπτες RSVP μέχρι το room να είναι live· μετά το Join Now ανοίγει BOT DEE (όχι Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Κοινή headless κράτηση στο Room SMARTview",
        body: "Σε ένα Room SMARTview οι επιλογές VIP reserV ή ShoutOut του οικοδεσπότη φαίνονται σε όλους. Τα μέλη ψηφίζουν Ναι ή Όχι. Το Hold it και η πληρωμή μένουν στον οικοδεσπότη — η συμμετοχή και η ψήφος δεν είναι πληρωμή. Το BOT DEE δεν παίρνει ποτέ αριθμούς κάρτας. Το Stripe ανοίγει σε pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Εκλογή οικοδεσπότη Room SMARTview",
        body: "Οποιοσδήποτε στη συνεδρία μπορεί να είναι οικοδεσπότης. Προτείνετε τον εαυτό σας ή άλλο μέλος. Ένας υποψήφιος γίνεται οικοδεσπότης στο 60% των τρεχόντων μελών (στρογγυλοποίηση προς τα πάνω). Αν φύγει ο οικοδεσπότης, οι υπόλοιποι εκλέγουν νέο — το room μένει ανοιχτό. Kick και End μένουν στον εκλεγμένο οικοδεσπότη."
      },
      "help-botdee-smartview-review": {
        title: "Έλεγχος και διόρθωση SMARTsummary",
        body: "Το Gemini συντάσσει μόνο από δημόσια πεδία FLOQR — όχι σε κάθε προβολή. Λάθος γεγονός: αποκρύψτε το πεδίο ή επεξεργαστείτε την περίληψη. Το κείμενό σας δεν αντικαθίσταται. Σύγκρουση προφίλ ζητά έλεγχο. Αναφέρετε λάθος κάρτα από την επικάλυψη."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview και Site Chrome",
        body: "Το People SMARTview χρησιμοποιεί το FLOQR Site Chrome του θεατή (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Δεν υπάρχει δεύτερο θέμα. Η αλλαγή chrome ενημερώνει την κάρτα χωρίς απώλεια προσχεδίου."
      },
      "help-botdee-smartview-categories": {
        title: "Κατηγορίες SMARTview",
        body: "Τέσσερις καρτέλες: Κοινωνικά, Γνωριμίες, Εστίαση, Μελλοντικά ταξίδια. Τα Κοινωνικά ανοίγουν στη Μουσική, μετά Nightlife, Αθλητισμός, Εκδηλώσεις. Οι ετικέτες είναι μόνο όσα μοιραστήκατε — χωρίς διπλούς τίτλους ή επινοημένα ταξίδια."
      },
      "help-botdee-smartview-media": {
        title: "Φωτογραφίες και βίντεο SMARTview",
        body: "Η συμπαγής κάρτα χρησιμοποιεί το ίδιο κύριο μέσο με τη δημόσια σελίδα FLOQR — το πρώτο στοιχείο Profile Media (8 φωτογραφίες + 2 βίντεο). Πατήστε για Φωτογραφίες και Βίντεο από αυτές τις δημόσιες θέσεις. Σύρετε ή βέλη, μετά X (ή Escape) επιστρέφετε στην ίδια συνομιλία και προσχέδιο."
      },
      "help-botdee-smartview-privacy": {
        title: "Απόρρητο SMARTview",
        body: "Το SMARTview δείχνει μόνο πεδία ήδη δημόσια στο FLOQR. Δεν είναι αναζήτηση ιστού. Γνωριμίες μόνο με opt-in. Απόκρυψη πεδίου στο προφίλ το αφαιρεί. Οι αποκλεισμένοι δεν βλέπουν την κάρτα. Αναφέρετε λάθος περίληψη από την επικάλυψη."
      },
      "help-botdee-smartview-translation": {
        title: "Μετάφραση SMARTview",
        body: "Το SMARTsummary αποθηκεύεται στην προεπιλεγμένη γλώσσα προφίλ — αυτή είναι η πηγή, ακόμη κι αν δεν είναι αγγλικά. Μετά την αποθήκευση το FLOQR βάζει σε ουρά μετάφραση για κάθε άλλη γλώσσα, συμπεριλαμβανομένων των Αγγλικών. Ένας αγγλόφωνος βλέπει το αγγλικό SMARTsummary όταν τελειώσει η εργασία. Σε εκκρεμότητα ή αποτυχία φαίνεται η γλώσσα πηγής με σήμανση — ποτέ παλιά μετάφραση ως τρέχουσα."
      },
      "help-botdee-smartview-edit": {
        title: "Επεξεργασία SMARTsummary",
        body: "Μόνο εσείς επεξεργάζεστε το SMARTsummary στην προεπιλεγμένη γλώσσα προφίλ. Η αποθήκευση είναι άμεση. Οι μεταφράσεις τρέχουν στο παρασκήνιο. Το Gemini δεν αντικαθιστά το κείμενό σας. Αν αλλάξει το δημόσιο προφίλ, το FLOQR ζητά έλεγχο αντί αντικατάστασης."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Λογαριασμός FloqR για Spatial Studio",
        body: "Το Spatial Studio στο FloqMedia χρησιμοποιεί τον υπάρχοντα λογαριασμό FloqR. Δεν υπάρχει εγγραφή FloqMedia. Τα προσχέδια επισκέπτη μένουν στο πρόγραμμα περιήγησης FloqMedia μέχρι να επιβεβαιώσετε τη σύνδεση σε αυτόν τον λογαριασμό FloqR. Το FloqR εκδίδει εφάπαξ κωδικό εξουσιοδότησης (PKCE). Τα διακριτικά πρόσβασης δεν αποθηκεύονται στο αρχείο χωρικού έργου."
      },
      "help-sinema-virtual-set": {
        title: "Εικονικό σετ Si-nema",
        body: "Το Si-nema φορτώνει ένα εγκεκριμένο έργο FloqMedia Spatial Studio ως εικονικό σετ. Το FloqR αποθηκεύει μόνο το id έργου και την καρφιτσωμένη αναθεώρηση — φωτογραφίες, πόζες, πλέγματα και σημασιολογική γεωμετρία μένουν στο FloqMedia. Η πρώτη αποθήκευση σκηνής FloqR ξεκινά 48 ώρες από εκείνη τη χρονοσφραγίδα διακομιστή· οι επόμενες δεν την μηδενίζουν. Μετά χρειάζεται ξεχωριστή έγκριση. Ένα μοντέλο βίντεο δεν μπορεί να διατηρήσει ακριβώς αυτή τη γεωμετρία."
      },
      "help-sinema-stencils": {
        title: "Stencils του Si-nema",
        body: "Ένα stencil του Si-nema είναι ένας χώρος που μετρήσατε στο Spatial Studio, αποθηκευμένος με κάμερες με όνομα, όπως apt_bedroom.cam_bedside. Δημοσιεύστε μια άδεια Si-nema για το έργο και επιλέξτε «Αποθήκευση ως stencil Si-nema» στην καρτέλα FloqR. Το Si-nema κρατά μόνο την ετικέτα του stencil, τα ονόματα των καμερών και την καρφιτσωμένη αναθεώρηση. Η κάτοψη, οι φωτογραφίες και το 3D μένουν στο Spatial Studio. Ένα δωμάτιο με εκτιμώμενο μέγεθος παραμένει σημειωμένο ως εκτίμηση μέχρι να προσθέσετε μετρήσεις. Το Si-nema είναι σε beta."
      },
      "help-sinema-cast-profile": {
        title: "Το προφίλ ηθοποιού σας στο Si-nema",
        body: "Ένα προφίλ ηθοποιού είναι η δική σας εικόνα για τις ταινίες σας στο Si-nema. Μόνο εσείς μπορείτε να δημιουργήσετε το δικό σας. Οι φωτογραφίες αναφοράς πρέπει να δείχνουν εφαρμοστά ρούχα. Γυμνές φωτογραφίες ή φωτογραφίες με εσώρουχα απορρίπτονται. Προσθέστε το ύψος σας και όποιες σωματικές μετρήσεις θέλετε, αποδεχτείτε τη συναίνεση χρήσης της εικόνας σας και επιβεβαιώστε ότι είστε 18 ετών ή άνω. Το προφίλ σας μπορεί να κινηματογραφηθεί μόνο μετά από έλεγχο ηλικίας με ταυτότητα. Μπορείτε να ανακαλέσετε τη συναίνεση οποιαδήποτε στιγμή και το προφίλ σταματά να χρησιμοποιείται."
      },
      "help-sinema-ads-placements": {
        title: "Διαφημιστικά διαλείμματα και τοποθέτηση προϊόντων στο Si-nema",
        body: "Τα διαφημιστικά διαλείμματα μπαίνουν μόνο εκεί που τελειώνει μια σκηνή. Ένα πλάνο μπορεί να έχει θέσεις τοποθέτησης προϊόντων, όπως μια διαφημιστική πινακίδα από την οποία περνάτε. Εσείς επιλέγετε, θέση προς θέση, αν μπορεί να εμφανιστεί μια επί πληρωμή μάρκα. Μια θέση που αρνείστε ή που δεν πουλήθηκε δείχνει μια φανταστική μάρκα. Τα επεισόδια με επί πληρωμή τοποθέτηση δείχνουν σήμανση στην αρχή και μετά από κάθε διάλειμμα."
      },
      "help-sinema-ad-screens": {
        title: "Οθόνες στην ταινία σας Si-nema",
        body: "Οι πινακίδες, τα φορτηγά LED, τα τρέιλερ καφέ, τα WindowAds, οι οθόνες ShoutOut και οι αφίσες LED σε ένα stencil Si-nema είναι επιφάνειες οθόνης. Όταν επιτρέπετε μια επί πληρωμή μάρκα σε μια οθόνη, το εγκεκριμένο βίντεο ή η εικόνα της μάρκας τοποθετείται σε αυτή την οθόνη μετά τη λήψη του πλάνου, ώστε να φαίνεται ακριβώς όπως το ενέκρινε η μάρκα. Μια ψηφιακή πινακίδα μπορεί να εναλλάσσει έως τρεις μάρκες ανά σκηνή. Οι άλλες οθόνες δείχνουν μία μάρκα ανά σκηνή. Μια οθόνη που αρνείστε ή που δεν πουλήθηκε δείχνει μια φανταστική μάρκα."
      },
      "help-botdee-privacy-assistant": {
        title: "Βοηθός απορρήτου BOT DEE",
        body: "Αλλάξτε στο Προφίλ μου τι βλέπουν άλλοι χρήστες FLOQR — το BOT DEE δεν προσθέτει δεύτερο δημόσιο διακόπτη. Λάθος διαδικτυακή αντιστοίχιση μπορείτε να αμφισβητήσετε χωρίς αλλαγή προφίλ. Το BOT DEE δεν υπόσχεται διαγραφή σε ιστότοπο τρίτου."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Κάθε σύσταση μπορεί να δείξει στοιχεία, ημερομηνία ελέγχου, εξατομίκευση και χορηγία. Μπορείτε να ζητήσετε από το BOT DEE να μην εξατομικεύσει αυτή την αναζήτηση."
      },
      "help-botdee-research-library": {
        title: "Βιβλιοθήκη έρευνας BOT DEE",
        body: "Αποθηκεύστε μέρη και κάρτες που ρωτήσατε το BOT DEE. Ένα Google Place ID δεν αντιγράφει φωτογραφίες ή κριτικές. Μπορείτε να ανανεώσετε ή να διαγράψετε. Οι αδειοδοτημένες μνήμες μένουν κλειστές μέχρι έγκριση παρόχου."
      },
      "help-botdee-smartview": {
        title: "Το SMARTview μου",
        body: "Το SMARTview μου δείχνει την κάρτα Προσώπου από δημόσια πεδία FLOQR, με τα ίδια Profile Media της δημόσιας σελίδας — όχι mock χώρων ή εστιατορίων. Η επεξεργασία SMART Summary αλλάζει την περίληψη στη γλώσσα προφίλ. Τα mock χώρων/εστιατορίων είναι στο Master Admin → Features → BOT DEE → SMARTviews. Χωρίς ζωντανά Places ή Yelp."
      },
      "help-botdee-memory": {
        title: "Αποθηκευμένες συνομιλίες BOT DEE",
        body: "Ανοίξτε Λειτουργίες & παραγγελίες → Το BOT DEE μου για αποθήκευση μετά την παύση, εξαγωγή ή διαγραφή ιστορικού. Η παύση πέντε λεπτών κλείνει τη ζωντανή συνεδρία. Με opt-in το BOT DEE κρατά τη συνομιλία. Οι επισκέπτες δεν αποθηκεύονται. Το Mingl μένει στο Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Τι γνωρίζει το BOT DEE για μένα",
        body: "Τα γεγονότα με την έγκρισή σας βρίσκονται σε Λειτουργίες & παραγγελίες → Το BOT DEE μου. Η λίστα είναι κενή αν η μνήμη είναι off ή δεν υπάρχουν δεδομένα. Εξαγωγή ή διαγραφή εδώ. Το BOT DEE δεν αποθηκεύει IP. Το Mingl δεν αντιγράφεται."
      },
      "help-search-settings-appearance": {
        title: "Settings στην Search",
        body: "Στην οθόνη Search πατήστε Settings για να ανοίξετε Profile & Settings στην καρτέλα Appearance — εκεί είναι το Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Το πλακίδιο Settings χρησιμοποιεί το ίδιο πακέτο εικονιδίων chrome με τα άλλα σήματα Search."
      },
      "help-club-website-feed": {
        title: "Ροή για τον ιστότοπο του κλαμπ",
        body: "Δείξτε τη δημοσιευμένη σελίδα του κλαμπ στο FLOQR στον δικό σας ιστότοπο. Πατήστε «Δημιουργία κλειδιού και συνδέσμων» και επικολλήστε τον κώδικα iframe στον ιστότοπο ή δώστε τον σύνδεσμο JSON ή RSS στον διαχειριστή του. Η ροή δείχνει επερχόμενες εκδηλώσεις, προβεβλημένους DJ και προσωπικό, τη συλλογή και τα στοιχεία επικοινωνίας, σύμφωνα με τις ρυθμίσεις της δημόσιας σελίδας. Οι φωτογραφίες του προσωπικού εμφανίζονται μόνο όταν η συγκατάθεση έχει επιβεβαιωθεί. Ένα νέο κλειδί απενεργοποιεί τους παλιούς συνδέσμους, και αυτούς του προγράμματος προσωπικού."
      },
      "help-featured-staff": {
        title: "Προβεβλημένο προσωπικό",
        body: "Επιλέξτε το προσωπικό για τη δημόσια σελίδα του κλαμπ. Για κάθε άτομο, πατήστε μία από τις φωτογραφίες του στο FLOQR ή επιλέξτε «Μεταφόρτωση από υπολογιστή». Μπορείτε να αλλάξετε τον ρόλο κάτω από το όνομα. Πατήστε «Save Public Profile» για δημοσίευση. Πριν δημοσιεύσετε φωτογραφίες, πάρτε τη συμφωνία κάθε ατόμου και επιλέξτε το πλαίσιο συγκατάθεσης."
      },
      "help-shoutout-recommendations": {
        title: "Προτάσεις ShoutOut",
        body: "Επιλέξτε στυλ και τύπο εκδήλωσης και πατήστε «Improve My ShoutOut» για ιδέες που ταιριάζουν στο πρότυπο και στο μέγεθος της οθόνης σας. Πατήστε μια ιδέα για να μπει στο μήνυμά σας και επεξεργαστείτε την αν θέλετε. Το «Use Past ShoutOut» φέρνει πίσω ένα από τα παλαιότερα μηνύματά σας."
      },
      "help-ai-recommendations": {
        title: "Προτάσεις AI",
        body: "Ιδέες γραμμένες για εσάς με βάση τον χώρο, τον τύπο εκδήλωσης, το πρόχειρό σας και το προφίλ σας. Κάθε ιδέα χωράει ήδη στις γραμμές και τους χαρακτήρες της οθόνης που επιλέξατε. Πατήστε μία για να τη χρησιμοποιήσετε."
      },
      "help-trending-shoutouts": {
        title: "Δημοφιλή ShoutOuts",
        body: "Δημοφιλή ShoutOuts εγκεκριμένα από το FLOQR, πρώτα όσα ταιριάζουν με τη μουσική του χώρου. Πατήστε ένα για να το χρησιμοποιήσετε."
      },
      "help-generic-shoutouts": {
        title: "Γενικά ShoutOuts",
        body: "Έτοιμες ιδέες για συνηθισμένες στιγμές, όπως γενέθλια και γιορτές. Πατήστε μία για να τη χρησιμοποιήσετε και μετά κάντε τη δική σας."
      },
      "help-beta-tester": {
        title: "Δοκιμές beta",
        body: "Μερικές φορές το FLOQR προσκαλεί επισκέπτες να δοκιμάσουν νέες λειτουργίες νωρίτερα. Αν ανοίξατε τον σύνδεσμο από email, συνδεθείτε μία φορά στο FLOQR — επιστρέφετε εδώ με την πρόσκληση. Η πρόσκληση φτάνει στα Εισερχόμενα· ανοίξτε την ενώ είστε συνδεδεμένοι στον ίδιο λογαριασμό. Διαβάστε τη Συμφωνία δοκιμής beta FloqR (QA / UAT δεν έχει ολοκληρωθεί, ΩΣ ΕΧΕΙ), επιλέξτε και τα δύο υποχρεωτικά πλαίσια (Συμφωνία και αποποίηση συναλλαγών) και πατήστε Συμφωνώ και συμμετέχω στη beta. Θα δείτε σαφή επιβεβαίωση εγγραφής και καταγραφής συγκατάθεσης. Στην Αναζήτηση εμφανίζονται μόνο οι λειτουργίες που επέλεξε το FLOQR για εσάς με ετικέτα Beta. Μπορούν να αλλάξουν ή να απενεργοποιηθούν κατά τη δοκιμή. Οι προσκλήσεις λήγουν μετά από 7 ημέρες και ισχύουν μόνο για τον λογαριασμό παραλήπτη."
      },
      "help-beta-booking-disclaimer": {
        title: "Αποποίηση ευθύνης συναλλαγών κράτησης",
        body: "Ως beta tester FloqR, αποδέχεστε ότι η αντιστροφή πληρωμών είναι δύσκολη κατά τη beta. Πωλήσεις εισιτηρίων, κρατήσεις τραπεζιών, VIP είσοδος και άλλες πληρωμές σε beta λειτουργίες είναι οριστικές και μη επιστρέψιμες από τη FloqMedia. Συμμετέχετε με δική σας ευθύνη. Διαφορές εισόδου ή πληρωμής επιλύονται με τον χώρο ή τον επεξεργαστή πληρωμών (π.χ. Stripe, Papi ή Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "Το FloqR Inbox κρατά System Messages και εσωτερικά μηνύματα υποστήριξης. Η λίστα φορτώνει πρώτη ώστε τα μηνύματα να εμφανίζονται γρήγορα. Πατήστε το αιωρούμενο κουμπί New Message για σύνταξη — πληκτρολογήστε όνομα ή @username για επιτρεπόμενο παραλήπτη (Club Admin, CSR ή εγκεκριμένο προσωπικό). Η συνομιλία patron-προς-patron μένει στο Mingl μετά από αμοιβαίο Mingl. Το άνοιγμα πρόσκλησης βάρδιας δεν επιβεβαιώνει — ελέγξτε και Approve selected στο Work Calendar."
      },
      "help-location-search": {
        title: "Αναζήτηση με βάση την τοποθεσία",
        body: "Το FLOQR δείχνει πρώτα τις εκδηλώσεις και τα κλαμπ που είναι πιο κοντά σας και μετά κατά όνομα. Αν το επιτρέψετε, χρησιμοποιεί την τοποθεσία του τηλεφώνου ή του browser (GPS)· αλλιώς εκτιμά την πόλη σας από τη σύνδεσή σας στο διαδίκτυο (IP). Πληκτρολογήστε ένα μέρος, π.χ. Κλαμπ στο Μονακό, για να ψάξετε αλλού — και εκεί τα αποτελέσματα ξεκινούν από τα πιο κοντινά σας. Μπορείτε να απενεργοποιήσετε την πρόσβαση στην τοποθεσία από τις ρυθμίσεις του browser ή του τηλεφώνου."
      },
      "help-welcome": {
        title: "Καλώς ήρθατε στο FLOQR",
        body: "Συνδεθείτε με Google, Microsoft, Facebook ή με κωδικό μίας χρήσης (OTP). Το OTP είναι ένας σύντομος κωδικός που στέλνει το FLOQR στο email σας, στο WhatsApp (παγκοσμίως) ή με SMS (μόνο αριθμοί ΗΠΑ και Καναδά). Πληκτρολογήστε τον κωδικό μέσα σε λίγα λεπτά για να συνδεθείτε — χωρίς κωδικό πρόσβασης να θυμάστε. Κάθε κωδικός λειτουργεί μόνο μία φορά. Μην κοινοποιείτε ποτέ τον κωδικό σας."
      },
      "help-ad-campaigns": {
        title: "Διαφημιστικές καμπάνιες",
        body: "Δημοσιεύστε εικόνα flyer ή βίντεο έως 30 δευτερόλεπτα για την επιχείρηση, το club, την ομάδα προώθησης ή την υπηρεσία σας (DJ, φωτογράφος, promoter, FloqQ). Επιλέξτε Inline ($45 / 7 ημέρες — οθόνη φόρτωσης αναζήτησης και οθόνες λειτουργιών) ή Mingl Gist ($25 / 7 ημέρες — ιστορίες), τη διάρκεια και ποιος θα τη βλέπει (ηλικία, φύλο, πόλεις, ενδιαφέροντα). Πληρώστε με κάρτα ή μηνιαία συνδρομή· οι εγκεκριμένοι λογαριασμοί μπορούν να πληρώνουν με τιμολόγιο. Το FLOQR ελέγχει κάθε πληρωμένη διαφήμιση πριν προβληθεί και οι απορριφθείσες επιστρέφονται. Στο Οι διαφημίσεις μου βλέπετε κατάσταση, προβολές, κλικ και τιμολόγιο."
      },
      "help-completed-shoutouts": {
        title: "Ολοκληρωμένα ShoutOuts",
        body: "Τα ολοκληρωμένα ShoutOuts είναι εγκεκριμένα από το club (και τελειωμένα) για τα αρχεία σας. Η αρχειοθέτηση μεταφέρει ένα ShoutOut από Ολοκληρωμένα στο Archive με συμπιεσμένο κείμενο και media (αν υπήρχε). Η επαναχρησιμοποίηση ανοίγει Search με το ίδιο κείμενο. Αποθήκευση ως πρότυπο εμφανίζεται μόνο όταν το φόντο είναι τροποποιήσιμο (IsModifiable). Οι πληρωμένες αποδείξεις μένουν στο FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "Αρχειοθετημένα ShoutOuts",
        body: "Το Archive αποθηκεύει συμπιεσμένο αντίγραφο κειμένου και media του ολοκληρωμένου ShoutOut (αν υπήρχε media) σε οικονομικό Firebase storage και το αφαιρεί από Ολοκληρωμένα. Ανοίξτε Archive οποτεδήποτε. Η επαναχρησιμοποίηση δουλεύει και από Archive."
      },
      "botdee-ask-floqr": {
        title: "Ρωτήστε το FloqR με το BOT DEE",
        body: "Ρωτήστε το FloqR με το BOT DEE — πατήστε την κινούμενη ένδειξη ή περιμένετε να σας ζητηθεί και μετά πληκτρολογήστε αυτό που θέλετε με απλά λόγια. Προϊόντα: Mingl, RydR, BartR, ShoutOut, FloqCAST (σούπερ σταρ), κλαμπ. Στόχοι: πείτε «Θέλω να μπορώ να…» (π.χ. να γίνω Club Admin) ή «make me a superstar» για βήματα και συνδέσμους."
      },
      "help-soccer-jersey": {
        title: "Ποδοσφαιρική φανέλα ShoutOut",
        body: "Αναζητήστε Ποδόσφαιρο, Τζέρσεϊ ή χώρα/σύλλογο (Τανζανία, Τσέλσι). Κάθε κάρτα κιτ φωτογραφιών είναι το LED πίσω που θα δείτε στο ShoutOut — Ποδόσφαιρο · Τζέρσεϊ · Χώρα ή Σύλλογος. Μεγέθη 96×48, 64×48, 64×32. Το όνομα και το σημάδι 2 χαρακτήρων επικαλύπτουν το κιτ. οι αριθμοί παραμένουν στο κέντρο-δικαιολογημένοι."
      },
      "help-floqcast": {
        title: "Κάνε με FloqCAST / σούπερ σταρ",
        body: "Επιλέξτε έναν χώρο → προεπισκόπηση ιδιωτικής κάμερας → πληρώστε $20 (Stripe αναδυόμενο παράθυρο) → Club Admin εγκρίνει στην ουρά FloqCAST → Go live στον πίνακα FloqCAST. Όπως ένα ShoutOut, αλλά ζωντανό βίντεο. Οι σύνδεσμοι προεπισκόπησης χρησιμοποιούν μυστικά διακριτικά, ώστε να μην μπορούν να μαντευτούν από μια διεύθυνση URL συλλόγου."
      },
      "help-floqcast-choose-venue": {
        title: "Επιλέξτε χώρο FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "ShoutOut SMARTpreview",
        body: "Όταν ρίχνετε ShoutOut στη συνομιλία BOT DEE, το BOT DEE χρησιμοποιεί τη λίστα πεδίων του προτύπου. Το πλαίσιο της συνομιλίας συμπληρώνει χώρο, κείμενο shoutout, ονόματα και αριθμούς. Το BOT DEE ρωτά μόνο τα υποχρεωτικά που λείπουν, ένα τη φορά — χωρίς μαγική φράση. Το Traditional θέλει χώρο και κείμενο shoutout. Όταν η λίστα είναι πλήρης, το ShoutOut SMARTpreview είναι έτοιμο· απαντήστε throw it (ή skip extras). Το @handle είναι προαιρετικό στο Traditional. Φωτογραφία, φανέλα, Football Intro, Heist name-only και Baller's Alert έχουν δικά τους πεδία· οι πινακίδες με φωτογραφία μένουν στο compose. Ένα one-shot FloqR ή τρίτου στέλνει χώρο, κείμενο πινακίδας και προαιρετικά extras σε ένα αίτημα."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV από τη συνομιλία BOT DEE",
        body: "Πείτε VIP reserV ή hold a VIP table at Aurelia στο BOT DEE. Ονομάστε club, βραδιά και τραπέζι ή ζώνη. Το Mezzanine είναι ζώνη — το BOT DEE δείχνει V1–V4 και AURELIA SUITE. Έπειτα hold it, I agree στους Terms, και πληρωμή αν χρειάζεται κατάθεση. Το BOT DEE δεν παίρνει ποτέ αριθμούς καρτών. Η είσοδος σε Room SMARTview δεν είναι πληρωμή."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Το Features SMARTview είναι ο κατάλογος προϊόντων για BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema και Si-tube. Ανοίξτε Επισκόπηση, Νέα, Διαδρομή, Όλες τις λειτουργίες, Σύντομα ή Παρελθόν/Retired. Η κατάσταση μένει Production, Testing, Beta, or In development μέχρι να τεκμηριωθεί η διαθεσιμότητα. Τα Νέα μένουν κενά μέχρι να εγκριθεί επαληθευμένη έκδοση. Δεν είναι Room SMARTview ούτε Version SMARTview. Τα σχέδια δεν θεωρούνται ποτέ παραδομένα. Η σελίδα καταλόγου ανοίγει χωρίς σύνδεση από την Αναζήτηση. Το Close κλείνει το φύλλο λεπτομερειών."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Το Features SMARTview δείχνει Production, Testing, Beta, or In development όταν δεν ελέγχθηκαν ζωντανά flags, το rollout Pages ή ημερομηνίες διαθεσιμότητας για patrons. Το Merged on είναι ώρα συγχώνευσης pull request, όχι Available since. Το Released εμφανίζεται μόνο με τεκμήριο deploy ή διαθεσιμότητας. Γραμμές SAMPLE και ισχυρισμοί συνομιλίας δεν αποδεικνύουν ζωντανή έκδοση."
      },
      "help-features-smartview-botdee": {
        title: "Ρώτα τον BOT DEE για ένα προϊόν",
        body: "Στο BOT DEE πες What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema ή When was VIP reserV implemented. Ο BOT DEE απαντά από τον κατάλογο Features με παραπομπές. Παραδέχεται Production, Testing, Beta, or In development και δεν θεωρεί σχέδιο παραδομένο. Πληκτρολόγησε Ver για Version SMARTview. Πληκτρολόγησε Open Room SMARTview για κοινό δωμάτιο. Είναι άλλες κάρτες."
      },
      "help-vip-book-table": {
        title: "Κράτηση VIP τραπεζιού (VIP reserV)",
        body: "Το VIP reserV δείχνει τον χάρτη και κλείνει τραπέζια. Ανοίξτε VIP reserV από Αναζήτηση, επιλέξτε Decades ή Lima Twist Club και βράδυ, πατήστε πράσινο τραπέζι, κρατήστε 30 λεπτά, αποδεχτείτε Όρους και πληρώστε με FloqR Stripe. Μπαρ και DJ μη κρατήσιμα. Στην Aurelia χρησιμοποιήστε Explore 3D walk-through για την διαδραστική αίθουσα (η κράτηση μένει στο 2D)."
      },
      "help-vip-choose-venue": {
        title: "Επιλέξτε χώρο VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Τα Decades, Lima Twist Club και Aurelia έχουν δημοσιευμένο 2D σχέδιο· η Aurelia προσφέρει και Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Γίνε Club Admin",
        body: "Ζητήστε πρόσβαση Club Admin και, στη συνέχεια, λάβετε έγκριση του χώρου."
      },
      "help-become-dj": {
        title: "Γίνε DJ",
        body: "Επιλέξτε το DJ ως ρόλο υπηρεσίας και συνεργαστείτε με συλλόγους."
      },
      "help-become-promoter": {
        title: "Γίνε Promoter",
        body: "Ζητήστε Promoter πρόσβαση για λίστες καλεσμένων και καμπάνιες."
      },
      "help-role-profiles": {
        title: "Επισκόπηση προφίλ ρόλων",
        body: "Δείτε πώς λειτουργούν οι ρόλοι Club Admin, DJ, Promoter και φιλοξενίας."
      },
      "help-staff-scheduling": {
        title: "Ημερολόγιο & Χρονοδιάγραμμα",
        body: "Club Admin Το Ημερολόγιο εμφανίζει πρόχειρες (μωβ), Εκκρεμείς (πορτοκαλί), Επιβεβαιωμένες (πράσινες) και Ανοιχτές/μη συμπληρωμένες κάρτες — καθεμία με γραπτή κατάσταση, όχι μόνο χρώμα. Ο χρονοπρογραμματιστής είναι το πλέγμα προσχέδιο/δημοσίευσης ατόμων × ημερών. Το Website ingest / publicVenueCalendar επιστρέφει Μόνο επιβεβαιωμένες εργασίες. Ένα πράσινο χάπι Payid this month εμφανίζεται σε Club Admins όταν staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Συνδρομές ειδοποιήσεων Club SMS και WhatsApp",
        body: "Club Admin → Ειδοποιήσεις: Send test alert χρησιμοποιεί τα πλαίσια που είναι επιλεγμένα αυτήν τη στιγμή. Εντός εφαρμογής (και Push) γράφει ένα μήνυμα συστήματος στο FloqR Inbox. Το email χρησιμοποιεί διευθύνσεις διαχειριστή συλλόγου. Τα SMS και WhatsApp εξακολουθούν να χρειάζονται συνδρομή επί πληρωμή συν ένα τηλέφωνο ειδοποίησης E.164. Πράσινο χάπι = Firebase συνδρομή 1 (προπληρωμένο πακέτο 10 $). κόκκινο = 0. Εάν το Send test alert επιστρέψει Authentication Error - invalid username, το Firebase μυστικό TWILIO_ACCOUNT_SID πρέπει να είναι το SID του λογαριασμού που ξεκινά με AC (34 χαρακτήρες) από το console.twilio.com — όχι το Auth Token και όχι ένα κλειδί API (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS συνδρομή ειδοποιήσεων",
        body: "Το χάπι SMS είναι πράσινο όταν το Firebase smsSubscribed είναι 1 (προπληρωμένο πακέτο $10, 466 μονάδες, όχι μηνιαία ή ετήσια). Κόκκινο/αναβοσβήνει σημαίνει 0 — ανοιχτό ? και πατήστε Subscribe $10. Οι πιστώσεις που απομένουν και η ημερομηνία τελευταίας πληρωμής είναι σε αυτήν τη βοήθεια. Καταργήστε την επιλογή SMS και Αποθήκευση για παύση των ειδοποιήσεων χωρίς να χάσετε το πακέτο επί πληρωμή."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp συνδρομή ειδοποιήσεων",
        body: "Το χάπι WhatsApp είναι πράσινο όταν το Firebase whatsappSubscribed είναι 1 (προπληρωμένο πακέτο $10, 233 μονάδες, όχι μηνιαία ή ετήσια). Κόκκινο/αναβοσβήνει σημαίνει 0 — ανοιχτό ? και πατήστε Subscribe $10. Οι πιστώσεις που απομένουν και η ημερομηνία τελευταίας πληρωμής είναι σε αυτήν τη βοήθεια. Καταργήστε την επιλογή WhatsApp και Αποθήκευση για παύση των ειδοποιήσεων χωρίς να χάσετε το πακέτο επί πληρωμή."
      },
      "help-schedule-message-templates": {
        title: "Προγραμματίστε πρότυπα μηνυμάτων",
        body: "Club Admin → Ειδοποιήσεις → Message templates. Αυτά είναι μηνύματα συστήματος (Inbox / Email / SMS / WhatsApp), όχι ShoutOut. Επεξεργαστείτε τον τίτλο και το σώμα για το New shift needs confirmation, το πρόγραμμα ενημέρωσης, το Shift επιβεβαιώθηκε και το Shift απορρίφθηκε. Placeholders: {club} {role} {when} {link} {worker}. Τα εισερχόμενα εργαζομένων χρησιμοποιούν Review & confirm shift — ποτέ Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Επιβεβαιώστε τις ανατεθειμένες βάρδιες",
        body: "Οι σύνδεσμοι Inbox / Email / SMS ανοίγουν Work Calendar. Κοιτάξτε κάθε εκκρεμή εργασία, σημειώστε την (ή Select all) και μετά Approve selected. Το άνοιγμα του συνδέσμου δεν επιβεβαιώνεται. Μόνο το εξουσιοδοτημένο μέλος σέρβις μπορεί να εγκρίνει — Club Admin δεν μπορεί να επιβεβαιώσει εκ μέρους του."
      },
      "help-template-catalog-report": {
        title: "Πρότυπο αναφοράς καταλόγου",
        body: "Εμφανίζει κάθε τύπο προτύπου ShoutOut και ποια μεγέθη LED υποστηρίζει (Is96x48, Is64x48, Is64x32). Ένας χώρος προσφέρει ένα πρότυπο μόνο όταν τουλάχιστον μία από αυτές τις σημαίες είναι 1 και η αντίστοιχη σημαία VenueSupports* είναι 1. Τα πρότυπα γενεθλίων / διαχωρισμένων μέσων είναι 1 σε 96×48, 64×48 και 64×32. Το 96×48 είναι 3 γραμμών δίπλα-δίπλα. 64×48 και 64×32 επαναφέρετε τη φωτογραφία και στη συνέχεια το φωνητικό 3 γραμμών με μια κάρτα λαβής FLOQR +."
      },
      "help-club-display-screens": {
        title: "FLOQR οθόνες εμφάνισης",
        body: "Το Firebase clubLocations αποθηκεύει τα VenueSupports96x48, VenueSupports64x48 και VenueSupports64x32 ως 0 ή 1. Τα πρότυπα αποθηκεύουν τα Is96x48, Is64x48 και Is64x32 με τον ίδιο τρόπο. Ένας χώρος εμφανίζει ένα πρότυπο μόνο όταν τουλάχιστον ένα ζεύγος είναι 1. Οι διευθύνσεις URL Xibo παραμένουν display.html?location=id και display2.html?location=id — το μέγεθος οθόνης δεν περιλαμβάνεται στη διεύθυνση URL. Το Birthday προσφέρεται και στα τρία μεγέθη (3-γραμμές δίπλα-δίπλα σε 96×48· βρόχος φωτογραφίας/αναφώνησης σε 64×48 και 64×32). Το κύριο είναι το display.html. Δευτερεύον είναι το display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut τοίχος LED",
        body: "Τα VIP ShoutOut μεταφέρονται από busboys στον φορητό τοίχο DonPapi LED — κρατούνται στον αέρα μπροστά από τους θαμώνες με το μήνυμα κραυγής στην κεντρική οθόνη (όνομα κλαμπ στην κορυφή, λαμπερό λευκό περίγραμμα). Οι επιτραπέζιες λυχνίες LED (64×32) και οι κατακόρυφα τοίχοι (960×1900) παραμένουν για άλλες μορφές."
      },
      "help-staff-week-calendar": {
        title: "Προγραμματιστής",
        body: "Club Admin Προγραμματιστής είναι ένα πλέγμα ατόμων × ημερών της εβδομάδας. Το Save shift κλείνει το πρόγραμμα επεξεργασίας με Schedule card successfully saved. Δημιουργήστε πρόχειρα, Publish schedule έτσι ώστε οι εργαζόμενοι να επιβεβαιώνουν ότι εκκρεμούν μέχρι να επιβεβαιωθούν, Select shifts για πολλαπλή διαγραφή και Website ingest για να τοποθετήσετε δημοσιευμένες βάρδιες στον ιστότοπο του κλαμπ. Προεπιλεγμένο παράθυρο βάρδιας = κλαμπ ανοιχτό − 2 ώρες έως κλείσιμο + 1 ώρα."
      },
      "help-staff-schedule-user-guide": {
        title: "Οδηγός Χρήστη Προγραμματισμός Προσωπικού",
        body: "Ανοίξτε το ? δίπλα στο Χρονοδιάγραμμα στο Club Admin Προγραμματισμός. Δημιουργήστε πρόχειρες βάρδιες, Publish schedule ώστε οι εργαζόμενοι να επιβεβαιώσουν ότι βρίσκονται σε εκκρεμότητα→ επιβεβαιωθεί, και μετά Select shifts για να διαγράψετε πολλές ταυτόχρονα. Παράδειγμα: όλα τα ντραφτ της Τετάρτης συν ένα τσιπ επιβεβαιωμένο την Πέμπτη."
      },
      "help-create-publish-schedule": {
        title: "Δημιουργήστε και δημοσιεύστε ένα πρόγραμμα προσωπικού",
        body: "Προσθέστε αλλαγές πρόχειρων στο πλέγμα ατόμων × ημερών, ελέγξτε τις μάρκες και μετά Publish schedule. Οι εργαζόμενοι πρέπει να επιβεβαιώσουν πριν επιβεβαιωθεί μια βάρδια. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Διαγράψτε πολλές προγραμματισμένες ή πρόχειρες βάρδιες",
        body: "Select shifts, ανακατέψτε κεφαλίδες ημέρας και μάρκες και μετά Delete selected. Παράδειγμα: όλα τα ντραφτ της Τετάρτης συν μία Πέμπτη επιβεβαιωμένη βάρδια."
      },
      "help-staff-worksheet": {
        title: "Φύλλο Εργασίας - Εβδομαδιαίο Ημερολόγιο Προσωπικού",
        body: "Τα εκλεγμένα μέλη υπηρεσίας ανοίγουν το Work Calendar στις Ρυθμίσεις. Οι σύνδεσμοι Inbox / Email / SMS επιβεβαιώνουν εδώ. Ελέγξτε τις εκκρεμείς εργασίες, επιλέξτε κάθε βάρδια (ή Select all) και μετά Approve selected — το άνοιγμα του μηνύματος δεν επιβεβαιώνεται. Το πλέγμα εβδομάδας δείχνει δημοσιευμένες βάρδιες συναδέλφων. Τα πρόχειρα παραμένουν στο Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Όλοι ξεκινούν ως patron FLOQR. Στο My Profile & Settings πατήστε Elect to become a service member, επιλέξτε ρόλο και clubs, υποβάλετε στο κάτω μέρος.\n\nΟδηγός προτύπων προφίλ — τα κοινωνικά προφίλ patron παραμένουν στα Δημόσια μέσα.\n\nΈγκριση Club Admin — Club Admin → Employee/Workers → Pending Worker Requests, ή Αναθεώρηση και επιλογή σε αυτή την καρτέλα."
      },
      "help-venue-website-ingest": {
        title: "Απορρόφηση ιστότοπου συλλόγου (API, RSS, iframe)",
        body: "Club Admin → Προγραμματισμός → Website ingest. Δημιουργήστε ένα μυστικό (εμφανίζεται μία φορά, αποθηκεύεται μόνο ένας κατακερματισμός). Τραβήξτε τις δημοσιευμένες μετακινήσεις προσωπικού στον επίσημο ιστότοπο του συλλόγου με JSON (?format=json&dataset=schedule|hours|profile|all), RSS ή ένα απόσπασμα iframe. Πρόχειρα, email εργαζομένου και τηλέφωνο δεν περιλαμβάνονται ποτέ. Περιστρέψτε το μυστικό εάν διαρρεύσει."
      },
      "help-venue-hours-calendar": {
        title: "Ώρες λειτουργίας του χώρου",
        body: "Στο Δημόσιο Προφίλ Club, ορίστε τις προεπιλεγμένες εβδομαδιαίες ανοιχτές/κλειστές ώρες και, στη συνέχεια, προσθέστε παρακάμψεις περιόδου για ειδικές εβδομάδες χωρίς να χάσετε την προεπιλογή. Η δημόσια σελίδα του κλαμπ εμφανίζει ένα πλέγμα εβδομάδας Κυριακής-Σαββάτου με το εύρος ημερομηνιών (π.χ. Κυρ 9 – Σαβ 15, Αυγ 2026) και χρωματισμό ημερολογίου. Οι επερχόμενες επίσημες αργίες αναφέρουν τις ώρες λειτουργίας/κλεισίματος και καλέστε όταν διαφέρουν από τις συνηθισμένες καθημερινές. Ο Προγραμματισμός Προσωπικού χρησιμοποιεί ανοιχτό − 2h έως κλείσιμο + 1h. Η λίστα επισκεπτών μπορεί να προτείνει ανοιχτές βραδιές."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin ανάθεση χώρου",
        body: "Club Admin ανοίγει μόνο το Κέντρο Διοίκησης του Χώρου για μια λέσχη στην οποία έχουν ανατεθεί. Το άνοιγμα του admin.html χωρίς χώρο δεν είναι πλέον ως προεπιλογή Zebbies. Οι δοκιμαστικοί λογαριασμοί temp_clubadmin_N@floqr-demo.com αντιστοιχίζονται στο temp-democlub-N. Οι μη εκχωρημένοι διαχειριστές ζητούν εκχώρηση από το Master Admin."
      },
      "help-venue-command-center": {
        title: "Κέντρο εντολών του χώρου διεξαγωγής",
        body: "Έγκριση ShoutOuts, έλεγχος απόδοσης χώρου και αντιστοίχιση δραστηριότητας λογαριασμού για αυτήν την τοποθεσία."
      },
      "help-general-notifications": {
        title: "Γενικές Ειδοποιήσεις",
        body: "Το SOS2FA και άλλα μηνύματα συστήματος FloqR ακολουθούν αυτές τις σημαίες, όπως έχουν οριστεί στο αρχείο χρηστών σας. Χώροι εκδηλώσεων ή συγκεκριμένα ανεξάρτητα μέλη υπηρεσίας πρέπει να εγγραφούν στις επί πληρωμή υπηρεσίες SMS/WhatsApp Twilio"
      },
      "help-do-not-sell": {
        title: "Μην πουλατε η κοινοποιειτε",
        body: "Ενεργοποιηστε το για να εξαιρεθειτε απο προσωποποιημενες διαφημισεις με tags προφιλ. House / ολοι μπορουν να εμφανιζονται. Το Global Privacy Control (GPC) το θετει αυτοματα. Δειτε την Πολιτικη Απορρητου (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "Γλώσσα εφαρμογής",
        body: "Ένας νέος επισκέπτης με τοποθεσία διαδικτύου στην Ισπανία ξεκινά το FloqR στα ισπανικά και το Preferred Language ορίζεται σε Spanish. Άλλες αντιστοιχισμένες χώρες ακολουθούν τον ίδιο κανόνα (γαλλική IP ξεκινά στα γαλλικά). Μετά την πρώτη επίσκεψη υπερισχύουν αυτή η ρύθμιση και η αποθηκευμένη γλώσσα προφίλ. Αλλάξτε την οποιαδήποτε στιγμή στο My Profile → Language Settings. Οι μη υποστηριζόμενες γλώσσες μένουν στα αγγλικά. Για να διορθωθούν τα κείμενα για όλους, ο Master Admin χρησιμοποιεί Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Θέμα ιστότοπου",
        body: "Beta: αλλάξτε ολόκληρο το site FLOQR μεταξύ Nightlife (νεόν), Traditional (ανθρακί / λευκό), Black Tiffany (μαύρο + Tiffany), White/Black, Purple & White (μοβ/κοραλί) και Black & Dark Green (μαύρο + πράσινο δάσους). Χρώματα, κάρτες, FloqR wordmark και chrome αλλάζουν μαζί. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Διακόπτης στο My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Προφίλ και ρυθμίσεις",
        body: "Διαχειριστείτε το προφίλ σας, My Privacy, ειδοποιήσεις AI, πρότυπα ShoutOut, δημόσια μέσα, ShoutOuts, λίστες επισκεπτών, FloqR Inbox και Mingl. Ανοίξτε Προφίλ και ρυθμίσεις για ρόλους, εργαλεία πωλητή και επιλογές λογαριασμού."
      },
      "help-profile-account-type": {
        title: "Τύπος λογαριασμού",
        body: "Προσωπικός είναι ο προεπιλεγμένος λογαριασμός patron FloqR. Επιλέξτε Επιχείρηση μόνο αν χρειάζεστε διαφημιστικές καμπάνιες (Inline ή Mingl Gist που πρέπει να εγκρίνει ο Master Admin). Παραμένετε patron και στις δύο περιπτώσεις. Η Επιχείρηση εμφανίζει πεδίο επωνυμίας και την καρτέλα Καμπάνιες."
      },
      "help-profile-height": {
        title: "Ύψος",
        body: "Επιλέξτε πρώτα ft ή m και μετά εισαγάγετε το ύψος σε αυτή τη μονάδα. Πόδια: 6'0\". Μέτρα: 1.78. Η ανάμειξη αποκλείεται — το 1.78 δεν αποθηκεύεται ως ft και το 6'0\" όχι ως m. Οι ΗΠΑ ξεκινούν σε ft. Όλες οι άλλες χώρες και μη αμερικανική θέση διαδικτύου σε m. Μπορείτε ακόμα να αλλάξετε μονάδα."
      },
      "help-profile-country": {
        title: "Χώρα",
        body: "Επιλέξτε χώρα από τη λίστα. Πρώτα οι Ηνωμένες Πολιτείες, μετά ο Καναδάς, μετά οι προβεβλημένες αγορές και οι υπόλοιπες. Η λίστα είναι στη σελίδα ώστε το προφίλ να φορτώνει γρήγορα. Η χώρα ορίζει τον κωδικό κινητού (+1 για τις ΗΠΑ), τη μονάδα ύψους και ZIP ή ταχυδρομικό κώδικα στην παραλαβή ταξί."
      },
      "help-profile-mobile": {
        title: "Κινητό",
        body: "Το κινητό είναι υποχρεωτικό. Το FLOQR σας αναγνωρίζει με αυτόν τον αριθμό — ένα κινητό είναι ένας λογαριασμός. Η χώρα συμπληρώνει τον κωδικό, π.χ. (+1) για τις ΗΠΑ. Εισαγάγετε μόνο το υπόλοιπο του αριθμού. Τον αποθηκεύουμε διεθνώς (E.164) για SMS και WhatsApp. Αν υπάρχει ήδη σε άλλη είσοδο FLOQR, θα χρησιμοποιήσετε εκείνον τον λογαριασμό αντί για δεύτερο."
      },
      "help-taxi-pickup-address": {
        title: "Διεύθυνση παραλαβής ταξί",
        body: "Το RydR χρειάζεται αριθμό οδού, όνομα οδού, πόλη, πολιτεία ή επαρχία (για τις χώρες της λίστας) και ZIP ή ταχυδρομικό κώδικα. Κάτοικοι ΗΠΑ εισάγουν ZIP (12345 ή 12345-6789). Καναδάς και άλλες χώρες, ή μη αμερικανική θέση διαδικτύου, χρησιμοποιούν ταχυδρομικό κώδικα. Το FLOQR γεμίζει την ετικέτα από τη χώρα προφίλ και την IP. Η διεύθυνση μένει ιδιωτική — δεν είναι δημόσιο σημείο Mingl."
      },
      "help-floqr-handle": {
        title: "Handle FloqR / Mingl",
        body: "Handle FloqR / Mingl: μόνο γράμματα, αριθμοί, κάτω παύλες (_) και παύλες (-). Χωρίς κενά, emoji ή άλλα σύμβολα. Στα δημόσια προφίλ εμφανίζεται ως @your_handle."
      },
      "help-prior-travels": {
        title: "Προηγούμενα ταξίδια (πόλη ή χώρα)",
        body: "Καταγράψτε πόλεις ή χώρες που έχετε ήδη επισκεφθεί, χωρισμένες με κόμμα (Βαρκελώνη, Μαϊάμι, Ισπανία). Πραγματικά τοπωνύμια — η FLOQR προτείνει ορθογραφία από κατάλογο και μετά το Google AI Studio (Gemini) όταν είστε συνδεδεμένοι. Είναι το δημόσιο σημείο δεδομένων ταξιδιού Mingl αν το ενεργοποιήσετε στο Απόρρητο."
      },
      "help-future-travel": {
        title: "Μελλοντικός προορισμός (πόλη ή χώρα)",
        body: "Καταγράψτε πόλεις ή χώρες που θέλετε να επισκεφθείτε, χωρισμένες με κόμμα (Λισαβόνα, Ιαπωνία). Πόλη ή χώρα, όχι club ούτε γειτονιά. Η FLOQR προτείνει την τυπική ορθογραφία. Αν το ταξίδι είναι δημόσιο στο Απόρρητο, η BOT DEE μπορεί να χρησιμοποιήσει αυτούς τους προορισμούς όπως τα προηγούμενα ταξίδια."
      },
      "help-onboarding": {
        title: "Ενσωμάτωση",
        body: "Επιβίβαση προστάτη/μέλους υπηρεσίας — αίτημα Club Admin, DJ, Promoter ή πρόσβαση φιλοξενίας. Τα Master Admin μπορούν επίσης να επιβιβαστούν σε χώρους."
      },
      "help-mingl-search": {
        title: "Σχετικά με την αναζήτηση Mingl",
        body: "Αναζητήστε δημόσια προφίλ με βάση κοινά ενδιαφέροντα, τρόπο ζωής, μουσική, ταξίδια, φαγητό, εκδηλώσεις, αυτοκίνητα, πόλη, όνομα χρήστη ή ποιον θέλετε να γνωρίσετε."
      },
      "help-default-template": {
        title: "Προεπιλεγμένο πρότυπο",
        body: "Δωρεάν κλασικό ασπρόμαυρο Traditional. Η κάρτα δείχνει πραγματική προεπισκόπηση LED στο κύριο μέγεθος οθόνης του χώρου (όνομα και διάσταση πάνω· περιγραφή και ετικέτες κάτω). Πατήστε Χρήση για τον επεξεργαστή. Αναζητήστε πάνω δημόσια, εγκεκριμένα από club και προσωπικά πρότυπα με όνομα, περιγραφή, ετικέτες ή δημοφιλία."
      },
      "help-botdee-template-search": {
        title: "Αναζήτηση προτύπων",
        body: "Χρησιμοποιήστε το πεδίο με φακό (ίδιο σχέδιο με το Search) για πρότυπα με όνομα, περιγραφή, ετικέτες, sports, VIP, μέσα ή δημοφιλία. Τα αποτελέσματα περιλαμβάνουν επίσημα πρότυπα FLOQR, εγκεκριμένα φόντα club και τα προσωπικά σας. Κάθε κάρτα είναι πραγματική προεπισκόπηση LED στο κύριο μέγεθος — η Χρήση είναι η μόνη ενέργεια."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "Εισαγωγή γηπέδου 20 δευτερολέπτων για τέσσερις παίκτες με $30, διαθέσιμη στα Zebbies Garden DC, Heist Washington DC και Aurelia. Πληκτρολογήστε «Football Intro» στην Αναζήτηση, επιλέξτε έναν από αυτούς τους χώρους και ανεβάστε τέσσερις φωτογραφίες για τις οποίες έχετε άδεια. Μόνο σε οθόνες 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Αποκλειστικό του Heist Washington DC με $30. Το μήνυμά σας παίζει για 5 δευτερόλεπτα μπροστά στο θησαυροφυλάκιο· μετά η πόρτα του χρηματοκιβωτίου εκρήγνυται και χαρτονομίσματα των $100 πετούν πίσω από το κείμενό σας για 10 δευτερόλεπτα. Στο τέλος η οθόνη δείχνει το λογότυπο HEIST πάνω από το Washington DC και όλα ξεκινούν ξανά. Πληκτρολογήστε «Tengo muchos dólares» στην Αναζήτηση και βάλτε μόνο ένα όνομα ή διαλέξτε ένα @handle Instagram / Mingl (έως 14). Η οθόνη δείχνει το όνομα και πληκτρολογεί γράμμα-γράμμα «Tengo muchos dólares... I just did a heist!». Μόνο σε οθόνες 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Αποκλειστικό του Aurelia στα 30 $. Η γάτα Shiloh κάθεται στα αριστερά της οθόνης και το ShoutOut σας λάμπει λευκό στη σκοτεινή πλευρά δίπλα της. Τα emoji είναι ευπρόσδεκτα. Πληκτρολογήστε «Shiloh» στην Αναζήτηση, γράψτε έως τρεις σύντομες γραμμές και προσθέστε το @handle σας αν θέλετε. Παίζει στα μεγέθη οθόνης που έχει το Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — μεταλλική κάρτα Baller's Express BUSINESS με το πρόσωπο κάτω από το κράνος. Ανεβάστε ή τραβήξτε φωτογραφία. Το Gemini απομονώνει το θέμα (χονδροειδή άκρα)· ζουμ/θέση. Κράνος, πλαίσιο και chip μένουν. Εταιρεία προαιρετική (μέγ. 18, ΚΕΦΑΛΑΙΑ· preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween με $15, σε κάθε club. Ο κλασικός πίνακας ShoutOut τριών γραμμών σε ένα φεγγαρόλουστο νεκροταφείο με φαναράκια-κολοκύθες· τα emoji είναι ευπρόσδεκτα. Στο τέλος κάθε κύκλου, λευκά φαντάσματα βγαίνουν από έναν τάφο και ορμούν προς το κοινό, ενώ ο Χάρος υψώνεται και νυχτερίδες πετούν. Πληκτρολογήστε «Halloween» στην αναζήτηση, γράψτε έως τρεις σύντομες γραμμές και προσθέστε το @handle σας αν θέλετε. Παίζει σε οθόνες 96×48, 64×48 και 64×32."
      },
      "help-club-template-repository": {
        title: "Τα πρότυπα του club σας",
        body: "Τα πρότυπα που έγιναν μόνο για το club σας εμφανίζονται πρώτα, με την ένδειξη «Αποκλειστικά στο» και το όνομα του χώρου. Τα ανατεθειμένα πρότυπα είναι αυτά που μπορούν να επιλέξουν οι πελάτες στο club σας· αλλάξτε τα με Ανάθεση ή Αφαίρεση προτύπου. Η αναζήτηση βρίσκει ένα πρότυπο ακόμη και χωρίς τόνο ή με μικρό ορθογραφικό λάθος."
      },
      "help-employee-network": {
        title: "Δίκτυο υπαλλήλων και προσωπικού",
        body: "Εμφανίζονται μόνο άτομα συνδεδεμένα με αυτό το club: προσωπικό που ορίστηκε ή εγκρίθηκε εδώ, διαχειριστές του club και προσωπικό συνδεδεμένο με αυτό το club. Για να δώσετε ρόλο σε κάποιον, πληκτρολογήστε όνομα, όνομα χρήστη ή email στο Ορισμός πελάτη σε ρόλο, πατήστε Επιλογή δίπλα στο σωστό άτομο, διαλέξτε τον ρόλο, μετά πατήστε Ορισμός ρόλου στον επιλεγμένο πελάτη και επιβεβαιώστε. Το άτομο χρειάζεται πρώτα λογαριασμό πελάτη FLOQR. Σερβιτόροι, σερβιτόρες και bottle girls της λίστας μπορούν να γίνουν εκπρόσωποι εξυπηρέτησης πελατών (CSR)."
      },
      "help-template-tags": {
        title: "Ετικέτες προτύπων",
        body: "Προσθέστε λέξεις που μπορεί να πληκτρολογήσουν οι πελάτες όταν ψάχνουν πρότυπο στον χώρο σας, όπως βραδιά αγώνα ή γενέθλια. Οι Υπεύθυνοι προτύπων μπορούν να προσθέτουν ετικέτες. Οι Διαχειριστές προτύπων και οι Club Admin μπορούν επίσης να τις αφαιρούν. Ο Club Admin αναθέτει αυτούς τους ρόλους στο Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Προεπισκόπηση προτύπου",
        body: "Πατήστε Προεπισκόπηση σε μια κάρτα προτύπου για να το δείτε σε δείγμα οθόνης με επινοημένο κείμενο και εικόνες. Αλλάξτε ανάμεσα στα μεγέθη οθόνης του χώρου. Το δικό σας ShoutOut δείχνει τα δικά σας λόγια και φωτογραφίες."
      },
      "help-display-idle-default": {
        title: "Οθόνη αναμονής: Use ShoutOut @ χώρος",
        body: "Όταν δεν παίζει κανένα ShoutOut, το Display 1 δείχνει «Use ShoutOut @» με το όνομα του χώρου σας. Κάθε εγκεκριμένο ShoutOut παίζει 10 λεπτά και μετά η οθόνη επιστρέφει μόνη της σε αυτό το μήνυμα. Η επαναφορά της προεπιλεγμένης οθόνης στο Club Admin το κάνει αμέσως."
      },
      "help-mingl-requests": {
        title: "Περίπου Mingl Αιτήματα",
        body: "Απεσταλμένα και ληφθέντα Αιτήματα φίλου ή Mingl εμφανίζονται εδώ. Τα αιτήματα παραμένουν στην κύρια σελίδα Mingl. οι αποδεκτές συνομιλίες ανοίγουν στο Mingl Chat."
      },
      "help-club-messaging-logs": {
        title: "Αρχεία παράδοσης SMS και WhatsApp",
        body: "Club Admin → Marketing → Αρχεία SMS & WhatsApp εμφανίζει Twilio SMS και WhatsApp για τον χώρο (δοκιμή marketing, ειδοποιήσεις club). Ίδιες γραμμές στο Master Admin → Twilio. Dry-run: έλειπαν secrets ή From — καμία παράδοση/χρέωση. Τηλέφωνα masked."
      },
      "help-club-messaging-credit": {
        title: "Πίστωση SMS & WhatsApp",
        body: "Κάθε πακέτο $10 χρηματοδοτεί $7,00 χωρητικότητας Twilio· η FloqR κρατά $3,00 πλατφόρμας. Πακέτο SMS → 466 μηνύματα (≈ $0,015 SMS ΗΠΑ). Πακέτο WhatsApp → 233 μηνύματα (≈ $0,030 Twilio + Meta marketing). Σε μηδενικό υπόλοιπο αγοράστε νέο πακέτο πριν την αποστολή. Ops SMS unlock ($10) περιλαμβάνει πακέτο SMS. Υπηρεσία WhatsApp ($10) περιλαμβάνει πακέτο WhatsApp. Υπολογισμός: $10 → 466 SMS ή 233 WhatsApp ($7,00 Twilio / $3,00 FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Καμπάνιες marketing",
        body: "Επιλέξτε πρότυπο κλάδου, φορτώστε φόντο και επιπλέον εικόνες, επεξεργαστείτε κείμενο, αποθηκεύστε ή στείλτε. Η αποστολή χρεώνει πίστωση SMS ή WhatsApp από Πίστωση μηνυμάτων."
      },
      "help-club-in-app-marketing": {
        title: "Marketing in-app",
        body: "Δημοσιεύστε ένα flyer ή ένα βίντεο έως 30 δευτερόλεπτα εκ μέρους του club σας. Μόλις πληρωθεί και εγκριθεί από το FLOQR, εμφανίζεται στην οθόνη φόρτωσης της αναζήτησης, στο Mingl, στο RydR και σε άλλες οθόνες του FLOQR. Με τους Δημοσιευτές διαφημίσεων του club επιτρέπετε σε μέλος της ομάδας να δημοσιεύει για το club (ρόλος Club Ad Poster). Δεν χρειάζονται μονάδες SMS."
      },
      "help-public-media-sharing": {
        title: "Δημόσια Μέσα και Κοινοποίηση Δεδομένων",
        body: "Επιλέξτε πολλές εικόνες ή σύντομα βίντεο μαζί και στη συνέχεια ρυθμίστε τη σειρά τους στο δημόσιο προφίλ. Τα προφίλ υποστηρίζουν έως 8 εικόνες και 2 σύντομα βίντεο."
      },
      "help-vip-terms-consent": {
        title: "Όροι VIP reserV",
        body: "Μετά την κράτηση τραπεζιού, ανοίξτε τη σελίδα Όρων, διαβάστε και αποδεχτείτε μία φορά (προαιρετικό marketing χωριστά). Η συναίνεση αποθηκεύεται πριν το FloqR Stripe Checkout — όπως πληρωμένο ShoutOut, μετά απόδειξη και πάσο."
      },
      "help-vip-door-pass": {
        title: "Πάσο πόρτας VIP reserV",
        body: "Μετά την επιβεβαίωση προκαταβολής, Το προφίλ μου → Κρατήσεις → Εμφάνιση πάσου για QR μίας χρήσης. Φέρτε ID 21+. Το προσωπικό χρησιμοποιεί VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Check-in πόρτας VIP reserV",
        body: "Οι VIP Managers ανοίγουν VIP reserV Door για απόψε. Σαρώστε ή επικολλήστε token, επιβεβαιώστε ID 21+, check-in. No-show μόνο μετά από grace. Σύνδεσμος notify δεν αλλάζει κατάσταση."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS απόδειξης VIP και σύνταξη τιμολογίων",
        body: "Τα SMS απόδειξης περνούν μόνο από το καταγεγραμμένο Twilio Messages API. Οι αριθμοί FLOQR-YYYYMMDD-… και VR-… μένουν αναγνώσιμοι στα logs."
      },
      "help-vip-payment-collector": {
        title: "Συλλέκτης πληρωμής VIP reserV και Club POS",
        body: "Προτιμώμενο για ζωντανά clubs με Toast/SpotOn: Club POS — το FLOQR κρατάει/χαρτογραφεί· το POS διαχειρίζεται προκαταβολή, λογαριασμό και δαπάνη. Εναλλακτικές: Club Stripe, FloqMedia Stripe (FloqR) ή VIP engine + CSV. Η Aurelia (Demo Club) προεπιλέγει FloqMedia Stripe — ρωτήστε το BOT DEE τα βήματα Master και Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Κατάσταση isBooked τραπεζιών VIP στο Firestore",
        body: "Κάθε VIP club έχει ένα doc Firestore ανά αριθμό τραπεζιού και βραδιά: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Id = εκτυπωμένος αριθμός (π.χ. T1, B3). Μετά την ολοκλήρωση κράτησης: isBooked \"1\", isBookedYes \"yes\". Ελεύθερα: \"0\" / \"no\". Τα holds δεν αλλάζουν isBooked. Ακύρωση → \"0\". Το getVipAvailability χρησιμοποιεί το isBooked ως κατάσταση κράτησης. Η ακύρωση μηδενίζει πάντα το isBooked σε \"0\"· FloqMedia/Club Stripe μπορεί να επιστρέψει την προκαταβολή ανά πολιτική του club."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Ρύθμιση FloqMedia Stripe για Aurelia (Demo Club)",
        body: "Η Aurelia (temp-democlub-1) χρησιμοποιεί FloqMedia Stripe (FloqR Checkout) ως προεπιλεγμένο συλλέκτη προκαταβολής VIP — οι πελάτες πληρώνουν στο platform Stripe του FloqR και μετά το τραπέζι σημειώνεται ως booked.\n\nΒήματα Master Admin:\n1) Ανοίξτε Master Admin → Features Mgmt → VIP reserV Payments.\n2) Επιβεβαιώστε ότι το VIP Reservations είναι ενεργό στο δίκτυο.\n3) Seed / refresh παρόχων POS μόνο αν θα χρησιμοποιήσετε Club POS — δεν χρειάζεται για FloqMedia Stripe.\n4) Αφήστε την Aurelia σε FloqMedia Stripe εκτός αν χρειάζεται Club POS ή Club Stripe.\n5) Μετά τις προκαταβολές, ανοίξτε Network VIP billing.\n\nΒήματα Club Admin (Aurelia):\n1) Σύνδεση ως temp_clubadmin_1@floqr-demo.com (Email OTP στην αρχική) ή Club Admin Aurelia.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) Στο Payment collector επιλέξτε FloqMedia Stripe (FloqR).\n4) Κρατήστε Require deposit before table is marked booked.\n5) Save payment collector.\n6) Δοκιμή: vip.html?location=temp-democlub-1 → κράτηση τραπεζιού → Όροι → Πληρωμή (δοκιμαστική κάρτα 4242…).\n7) Door / τιμολόγηση: Open Door· Refresh billing.\n\nΜην επιλέξετε Club POS για demos Aurelia χωρίς sandbox Toast/SpotOn. Τα FloqMedia, Stripe, ShoutOut και VIP reserV δεν μεταφράζονται."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "Το SMARTvisual Studio είναι η βιβλιοθήκη Master Admin για SMARTstencils και SMARTbackgrounds. Οι αποθηκευμένες κάρτες Place SMARTview είναι δεξιά — κλικ για ανάθεση ή περιεχόμενο Place (ψευδώνυμα, δραστηριότητες, ασφάλεια). Πρόχειρα: όνομα, sanitizer, SOS2FA και λόγος πριν την αναθεώρηση. Δημοσίευση: επιλέξτε πρόχειρο στην ουρά και Publish (SOS2FA + λόγος). SMARTbackgrounds: SVG, JPEG, PNG ή WebP· SMARTstencils μόνο SVG."
      },
      "help-smartview-place-content": {
        title: "Περιεχόμενο Place SMARTview",
        body: "Επεξεργαστείτε smartViewPlaces για κανονική πόλη. Ψευδώνυμα, ένα ανά γραμμή — Monaco και Monte Carlo μοιράζονται id· Washington DC δέχεται DC, D.C. και District of Columbia. Δραστηριότητες (3–5 γραμμές) για την καρτέλα Things του BOT DEE· κείμενο Security για την καρτέλα Security. Αποθήκευση και δημοσίευση με SOS2FA + λόγο. Μετά τη δημοσίευση το BOT DEE δείχνει Things και Security σε ερωτήματα μόνο πόλης."
      }
    },
    "pl": {
      "help-smartvisuals-create": {
        title: "Utwórz / edytuj SMARTvisuals",
        body: "Utwórz lub edytuj szkic SMARTstencil albo SMARTbackground. Nazwa jest wymagana. SMARTstencils muszą być SVG. SMARTbackgrounds przyjmują SVG, JPEG, PNG lub WebP. Pliki są czyszczone na serwerze. Szkice nie trafiają do gości przed audytowaną publikacją. To ilustracja FLOQR, nie zdjęcie i nie oficjalny znak destynacji ani Fashion Week."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification Mingl Room",
        body: "Kompaktowe zaproszenie Mingl Room może pojawić się na Search, gdy ustawisz harmonogram room BOT DEE albo znajomy Mingl Cię zaprosi. Gospodarz widzi własną zaplanowaną room na Search bez zapytania demo Cancun. Zobacz zaproszenie otwiera Room SMARTview. Join Now idzie do BOT DEE, nie Mingl chat. Nie teraz chowa kartę w tej karcie; Inbox zostawia Review BOT DEE invite. Demo Cancun jest tylko Studio. Grafika to ilustracja, nie zdjęcie. Roomy Join Now bez harmonogramu nie pojawiają się na Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview ze SMARTvisuals",
        body: "Room SMARTview pokazuje zaproszenie Mingl: harmonogram, RSVP lub status na żywo oraz Join Now. Join Now na Search otwiera BOT DEE (nie Mingl chat) z room= i t=. SMARTstencils i SMARTbackgrounds idą za autoryzowanym tytułem — Cancun Trip używa grafiki podróży, nie prawdziwego zdjęcia Cancun. Prywatny czat BOT DEE nigdy nie wybiera grafiki. Oznakowane Ad poniżej to próbka z tych tagów. Puste przy czacie prywatnym lub iniekcji; to nie żywy reklamodawca."
      },
      "help-scheduling-schedule-for": {
        title: "Planowanie personelu",
        body: "Planuj zmiany i bookingi, a potem powiadamiaj każdą osobę przez Inbox, Email, SMS lub WhatsApp. W sekcji „Grafik dla” wybierz, czyim kalendarzem się zajmujesz: „Mój grafik DJ” to twój własny kalendarz, „Klub” pokazuje kluby, którymi zarządzasz, a „Firma promocyjna” firmy, dla których promujesz. Każdy kalendarz ma własną subskrypcję za 20 $/miesiąc. Zmiany przypisane tobie pojawiają się w „Moje przydziały”, gdzie je potwierdzasz lub odrzucasz."
      },
      "help-staff-marketing-consent": {
        title: "Zgoda marketingowa personelu",
        body: "Dołączając do zespołu lokalu lub wydarzenia, musisz zaznaczyć pole zgody marketingowej. Pozwala ona temu lokalowi lub organizatorowi oraz jego administratorom i menedżerom używać Twojej nazwy FLOQR, roli oraz opublikowanych zdjęć i filmów na swoich stronach, ulotkach i w mediach społecznościowych (Instagram, Facebook, TikTok, YouTube i podobne) bez ponownego pytania o każde użycie. Nie mogą publikować Twojego numeru telefonu ani adresu e-mail. Zgodę możesz wycofać w każdej chwili w sekcji Mój profil, karta Usługi i członkowie serwisu. Wycofanie zatrzymuje nowy marketing; materiałów już wydrukowanych lub opublikowanych nie trzeba wycofywać. Club Admini widzą status zgody każdej osoby w Sieci pracowników i personelu oraz w Wyróżnionym personelu."
      },
      "help-botdee-privacy-session": {
        title: "Prywatność i sesja BOT DEE",
        body: "Pięciominutowa pauza kończy sesję na żywo. Nie usuwa tego czatu dla zalogowanych, wspomnień ani przepływów. Zostają też kopie w Mój profil → Funkcje i zamówienia → My BOT DEE. Goście pozostają tymczasowi. Czaty Mingl nigdy nie są tu kopiowane. Enter wysyła; Shift+Enter zaczyna nową linię. Imię i ton ustawisz w Mój profil → My BOT DEE, nie przyciskiem na czacie."
      },
      "help-botdee-place-search": {
        title: "Zapytaj BOT DEE o lokale FLOQR",
        body: "Pytaj zwykłym językiem — restauracje sushi w Washington DC, kluby w DC albo konkretny klub. BOT DEE szuka tylko onboardowanych venue FLOQR, nie Google ani Yelp. Trafienia otwierają zwartą kartę Place SMARTview (nazwa, krótki opis, oceny, link do strony publicznej) ze SMARTbackground — nie studnią zdjęcia. Hey i Hi to powitania — bez wyszukiwania lokali. Miami lub let’s talk Miami dołącza Miami Place SMARTview nawet gdy kluby są na liście. Podanie miasta z VIP reserV (reservations in Miami) nadal dołącza Place SMARTview obok karty VIP. Zdjęcia patronów i pitch ShoutOut zostają pominięte, chyba że o nie poprosisz. Jeśli nic jeszcze nie jest onboardowane, BOT DEE to powie. Place SMARTview = tekst przepływu, opublikowane SMARTbackground i tagi. Rezerwacja stolika w klubie w Milan podczas Milan Fashion Week startuje VIP reserV. Bez zamiaru: najpierw karta, potem naturalna linia (bez wewnętrznych etykiet). Wklejenie własnej kopii Place BOT DEE to nie ShoutOut ani VIP reserV. Tylko rozmowa: Don Papi the founder said humans like talking to bots. Karty Rzeczy do zrobienia, Bezpieczeństwo i Dojazd pokazują tylko to, co FLOQR już opublikował dla klubu lub miasta — wieczory, wiek i strój oraz adres — i są puste, gdy nic nie opublikowano. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "Czatuj z BOT DEE na stronie BOT DEE prostymi słowami: wydarzenia i kluby, ShoutOut, Mingl, RydR, BartR, FloqCAST, Twój profil, grafiki personelu lub narzędzia Club Admin. Naciśnij Enter, aby wysłać; Shift+Enter zaczyna nową linię. BOT DEE rozmawia jak człowiek (spróbuj How are you?) i szuka tylko gdy pytasz, jak coś zrobić w FLOQR. Po zalogowaniu BOT DEE zachowuje ten czat przy odświeżeniu lub na drugim telefonie, a po pauzie może wrócić do zapisanej historii. Pauza nie usuwa czatu. Odpowiedzi używają klasyfikacji Twojego konta. Po zalogowaniu BOT DEE widzi te same dobrowolnie publiczne datapointy profilu co Ty (muzyka, jedzenie, podróże, hobby i reszta Privacy datapoint sharing) — nigdy e-mail, telefon, dane karty ani GPS. Dotknij Ustawienia pod polem czatu, aby otworzyć zapisane czaty i wspomnienia. Dotknij zdjęcia na czacie, aby otworzyć je w osobnym oknie. Zamknij X lub Zamknij, aby wrócić do czatu. Znak + w prawym górnym rogu otwiera zapisane czaty i ich nie usuwa."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "Rozwiązywanie problemów SMARTview",
        body: "Pusta karta: ukryte pola lub blokada. Zapis nieudany: zaloguj się — tłumaczenia są na serwerze. Oczekujące/błąd: język źródłowy z etykietą. Edytuje tylko właściciel. SMARTviews Master Admin to nadal mock; Places i Yelp wyłączone. Motyw idzie za Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "SMARTsummary zostaje zsynchronizowane",
        body: "Edytuj SMARTsummary w domyślnym języku profilu. Zapis jest natychmiastowy. Otwarte karty i SMARTview aktualizują się z tego samego rekordu. Tłumaczenia idą w tle i nie nadpisują nowszej edycji. Ukrycie profilu, blokada lub usunięcie konta chowa te karty. Gemini nie nadpisuje Twojego tekstu."
      },
      "help-botdee-smartcard-search": {
        title: "Zapytaj BOT DEE, kim ktoś jest",
        body: "„Who am I?” otwiera Twoje SMARTview. „Who is …”, „What do you know of …” lub „What about …” plus imię, nazwisko, nazwa wyświetlana, handle Mingl lub FloqR albo handle społecznościowy (Instagram, TikTok, X). Trafienia tylko po tych polach tożsamości — nie bio, polubienia, napoje ani gatunki. Jeden wynik otwiera kartę People SMARTview w czacie — nie listę markdown ani siatkę zdjęć. Więcej wyników to zwarte SMARTcard. Prywatne, zablokowane lub nieopublikowane nie są listowane — BOT DEE nie potwierdza, czy konto istnieje."
      },
      "help-botdee-smartcard": {
        title: "SMARTcard osób",
        body: "Gdy pasuje więcej niż jeden publiczny profil FLOQR, BOT DEE pokazuje zwarte karty w czacie: najpierw zdjęcie na pełną szerokość, potem imię i handle, potem zwarty SMARTsummary bez wypełnionego pola. Dotknij, aby otworzyć pełny SMARTview — ten sam układ. Karty używają tego samego profilu i SMARTsummary. Otwarcie nie wywołuje Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "Wpisz Ver, Vers lub Version — wielkość liter nie ma znaczenia. BOT DEE pokazuje kartę wersji. Dłuższe pytanie, na przykład „jaka jest twoja wersja?”, też pokazuje tę kartę."
      },
      "help-botdee-version-smartview-status": {
        title: "Status Version SMARTview to żywa sonda",
        body: "Status usługi jest sondowany przy tym żądaniu Version: Functions i pakiet osiągalne z skonfigurowanym Gemini → Działa; Functions i pakiet ok, ale Gemini nieskonfigurowane → Ograniczone; Functions poza tym żądaniem → Niedostępne. Nigdy statyczna etykieta Nie sprawdzono. Model AI pokazuje skonfigurowane id Gemini tego wdrożenia nawet gdy ta tura nie generowała. Stemple frontendu i backendu mogą się różnić; oba są opisane. Master Admin może zobaczyć dodatkową diagnostykę w Szczegółach technicznych — patroni nie."
      },
      "help-botdee-version-smartview-tabs": {
        title: "Karty Version SMARTview",
        body: "Przegląd opisuje BOT DEE i otwiera Szczegóły techniczne bez opuszczania czatu. Nowości wypisuje tylko zweryfikowane zmiany BOT DEE i Gemini — nie Master Admin, narzędzia beta testerów ani inne notatki produktów FLOQR. Pomoc powtarza polecenie Ver / Vers / Version. Zmiana karty lub rozwinięcie zostawia niewysłany szkic i przewijanie. Karta używa Twojego Site Chrome — nie ma drugiego motywu."
      },
      "help-botdee-session-popout": {
        title: "Okno Room i Place",
        body: "Gdy BOT DEE otwiera Room SMARTview, karta wypełnia ekran i zachowuje własne elementy, w tym Dołącz teraz, Zaproś i plan. Zamknij tylko wraca do tego czatu BOT DEE. Pole wiadomości zostaje na dole tej samej sesji, z tymi samymi wiadomościami. Place SMARTview, People SMARTview i Version SMARTview zostają w wątku i przewijają się z nim. Stuknij Place SMARTview, aby karta z własnymi elementami wypełniła ekran, przeczytaj ją, potem Zamknij. Zamknij wraca te SMARTviews do wątku."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "W czacie BOT DEE powiedz Open Room SMARTview, Start a group chat albo zaplanuj wyjazd do Cancun zwykłymi słowami. Potem: Dołącz teraz lub Ustaw harmonogram. Dołącz teraz otwiera sesję znajomych Mingl od razu i nie kładzie karty na Search. Ustaw harmonogram to start room BOT DEE — nie Shared Itinerary — i włącza Search SMARTnotification dla Ciebie i zaproszonych znajomych Mingl. Zaproś tylko znajomych Mingl — host plus 7 gości. Goście też mogą zapraszać. Dołączenie to nie płatność i nie otwiera wspólnego rachunku. BOT DEE nigdy nie bierze numerów kart. Prywatne wiadomości BOT DEE zostają prywatne. Site Chrome idzie za Appearance. Live room zostaje otwarty do End Room, około czterech godzin po otwarciu, albo gdy wszyscy nieobecni są około 15 minut. Pauza prywatnego czatu BOT DEE jest osobna."
      },
      "help-botdee-room-smartview-invite": {
        title: "Zaproś znajomych Mingl",
        body: "Po Confirm (Join Now lub Set a schedule) Invite pokazuje tylko Twoich znajomych Mingl. Dotknij znajomego albo wpisz Invite lorna — Inbox dostaje Review BOT DEE invite. Po Invite sent zostań w tym pokoju BOT DEE i pisz — to czat grupowy. Otwierają Inbox Review BOT DEE invite albo Search Join Now (botdee.html?room=, nigdy Mingl chat). Chip zostaje szary z Invite sent — drugie stuknięcie nie wysyła drugiego zaproszenia. To polecenie Room SMARTview, nie VIP reserV i nie People SMARTview Invite. To nie jest publiczny link. Limit: gospodarz plus 7. Goście mogą zapraszać więcej znajomych Mingl, dopóki gospodarz tego nie wyłączy. Dołączenie nie jest płatnością. Jeśli chip to ty albo ktoś już w sesji, zostaje To ty albo Już w tej sesji i nie wysyła drugiego zaproszenia."
      },
      "help-botdee-room-smartview-join": {
        title: "Dołącz do sesji BOT DEE",
        body: "Otwórz zaproszenie Inbox (Review BOT DEE invite) lub Search Join Now zalogowany jako znajomy Mingl, do którego je wysłano. Join Now otwiera BOT DEE (botdee.html?room=, nie Mingl chat). Pisz w tym pokoju BOT DEE — to czat grupowy Room SMARTview. Ty i zaproszeni znajomi Mingl dzielicie go; imiona widzą członkowie. Złe konto, wygaśnięcie lub odwołanie odmawia. Dołączenie do room to nie dołączenie do rachunku ani zgoda na płatność. BOT DEE nigdy nie bierze numerów kart."
      },
      "help-botdee-room-smartview-end": {
        title: "Zakończ Room SMARTview",
        body: "Tylko host może zakończyć room. Zakończenie nikogo nie obciąża i nie kasuje prywatnych czatów innych. Nieopłacony wspólny rachunek trzeba najpierw zapłacić lub unieważnić. Live room zostaje otwarty do End Room, około czterech godzin po otwarciu, albo gdy wszyscy nieobecni są około 15 minut. Pauza prywatnego czatu BOT DEE to nie wylogowanie z room. Gość, który wychodzi, nie zamyka room, gdy host jest obecny."
      },
      "help-botdee-room-smartview-tab": {
        title: "Wspólny rachunek Room SMARTview",
        body: "Najpierw opt-in. Potem dodaj pozycję. Zamknij jednym płatnikiem lub podziel. Obciążani są tylko potwierdzający uid przez FloqR Stripe. Dołączenie do room to nie dołączenie do rachunku. BOT DEE nigdy nie bierze numerów kart. Club POS później."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "Kto płaci",
        body: "Zapytaj Who’s paying w Room SMARTview, by zobaczyć opt-in. Nikt nie jest obciążany, bo ktoś powiedział buy. Ostatnie cztery karty zostają na paragonie płatnika."
      },
      "help-botdee-room-smartview-kick": {
        title: "Usuń kogoś z Room SMARTview",
        body: "Tylko gospodarz może usunąć gościa. Usunięty znajomy nie czyta dalszych wiadomości room. Odpowiedź modelu nikogo nie wyrzuca."
      },
      "help-botdee-room-smartview-share": {
        title: "Udostępnij w Room SMARTview",
        body: "Share this conversation nigdy nie kopiuje Twojego prywatnego wątku BOT DEE. BOT DEE pokazuje podgląd wybranych faktów z tej wiadomości, oznaczonych jako wstępne. Możesz edytować lub odrzucić fakty. Profile i SMARTsummary zostają poza room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "Dołącz teraz lub ustaw harmonogram",
        body: "Po konfiguracji Room SMARTview wybierz Dołącz teraz lub Ustaw harmonogram. Dołącz teraz otwiera sesję BOT DEE od razu i nie kładzie karty na Search. Ustaw harmonogram to start room BOT DEE — nie Shared Itinerary. Przyszła godzina włącza Search SMARTnotification tylko dla Ciebie i zaproszonych znajomych Mingl. Goście RSVP, aż room będzie na żywo; potem Join Now otwiera BOT DEE (nie Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "Udostępnij rezerwację headless w Room SMARTview",
        body: "W Room SMARTview wybory VIP reserV lub ShoutOut gospodarza widzą wszyscy. Członkowie głosują Tak lub Nie. Hold it i płatność zostają u gospodarza — dołączenie i głos to nie płatność. BOT DEE nigdy nie bierze numerów kart. Stripe otwiera się w pop-out."
      },
      "help-botdee-room-elect-host": {
        title: "Wybierz gospodarza Room SMARTview",
        body: "Każdy w sesji może być gospodarzem. Nominuj siebie lub innego członka. Kandydat zostaje gospodarzem przy 60% aktualnych członków (zaokrąglenie w górę). Jeśli gospodarz wyjdzie, pozostali wybierają nowego — room zostaje otwarty. Kick i End zostają u wybranego gospodarza."
      },
      "help-botdee-smartview-review": {
        title: "Przejrzyj i popraw SMARTsummary",
        body: "Gemini szkicuje tylko z publicznych pól FLOQR — nie przy każdym otwarciu. Błędny fakt: ukryj pole lub edytuj podsumowanie. Twój tekst nie jest nadpisywany. Konflikt profilu prosi o przegląd. Zgłoś błędną kartę z nakładki."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview i Site Chrome",
        body: "People SMARTview używa Site Chrome FLOQR oglądającego (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Nie ma drugiego motywu. Zmiana chrome odświeża kartę bez utraty szkicu czatu."
      },
      "help-botdee-smartview-categories": {
        title: "Kategorie SMARTview",
        body: "Cztery karty: Społeczność, Randki, Jedzenie, Przyszłe podróże. Społeczność otwiera się na Muzyce, potem Nightlife, Sport, Wydarzenia. Tagi to tylko to, co udostępniłeś — bez podwójnych nagłówków i wymyślonych podróży."
      },
      "help-botdee-smartview-media": {
        title: "Zdjęcia i filmy SMARTview",
        body: "Zwarta karta używa tego samego zdjęcia głównego co publiczna strona FLOQR — pierwszy element Profile Media (8 zdjęć + 2 filmy). Dotknij Zdjęcia i Filmy z tych publicznych slotów. Przesuń lub strzałki, potem X (lub Escape) wraca do tego samego czatu i szkicu."
      },
      "help-botdee-smartview-privacy": {
        title: "Prywatność SMARTview",
        body: "SMARTview pokazuje tylko pola już publiczne w FLOQR. To nie wyszukiwarka sieci. Randki tylko po opt-in. Ukryj pole w profilu — zniknie. Zablokowani nie widzą karty. Zgłoś błędne podsumowanie z nakładki."
      },
      "help-botdee-smartview-translation": {
        title: "Tłumaczenie SMARTview",
        body: "Twój SMARTsummary jest zapisany w domyślnym języku profilu — to źródło, nawet gdy to nie angielski. Po zapisie FLOQR kolejuje tłumaczenie na każdy inny język, w tym angielski. Angielski widz widzi angielski SMARTsummary po zakończeniu zadania. Gdy trwa lub zawiedzie, widać język źródłowy z etykietą — nigdy stare tłumaczenie jako aktualne."
      },
      "help-botdee-smartview-edit": {
        title: "Edytuj SMARTsummary",
        body: "Tylko Ty edytujesz SMARTsummary w domyślnym języku profilu. Zapis jest natychmiastowy. Tłumaczenia idą w tle. Gemini nie nadpisuje Twojego tekstu. Gdy profil publiczny się zmieni, FLOQR prosi o przegląd zamiast zastępować."
      },
      "help-floqr-oidc-floqmedia": {
        title: "Konto FloqR dla Spatial Studio",
        body: "Spatial Studio na FloqMedia używa Twojego istniejącego konta FloqR. Nie ma rejestracji FloqMedia. Szkice gościa zostają w przeglądarce FloqMedia, dopóki nie potwierdzisz przypięcia do tego konta FloqR. FloqR wydaje jednorazowy kod autoryzacji (PKCE). Tokeny nie są zapisywane w pliku projektu przestrzennego."
      },
      "help-sinema-virtual-set": {
        title: "Wirtualny set Si-nema",
        body: "Si-nema wczytuje przyznany projekt FloqMedia Spatial Studio jako wirtualny set. FloqR zapisuje tylko id projektu i przypiętą rewizję — zdjęcia, pozy, siatki i geometria semantyczna zostają w FloqMedia. Pierwszy zapis sceny FloqR startuje 48 godzin od tego znacznika serwera; kolejne zapisy go nie resetują. Potem potrzebna jest osobna zgoda. Model wideo nie zachowa tej geometrii dokładnie."
      },
      "help-sinema-stencils": {
        title: "Stencile Si-nema",
        body: "Stencil Si-nema to miejsce zmierzone w Spatial Studio, zapisane z nazwanymi kamerami, np. apt_bedroom.cam_bedside. Opublikuj zgodę Si-nema dla projektu, a potem wybierz „Zapisz jako stencil Si-nema” na karcie FloqR. Si-nema przechowuje tylko tag stencila, nazwy kamer i przypiętą rewizję. Plan, zdjęcia i model 3D zostają w Spatial Studio. Pomieszczenie o szacowanym rozmiarze pozostaje oznaczone jako szacowane, dopóki nie dodasz pomiarów. Si-nema jest w wersji beta."
      },
      "help-sinema-cast-profile": {
        title: "Twój profil obsady Si-nema",
        body: "Profil obsady to Twój własny wizerunek do Twoich filmów Si-nema. Tylko Ty możesz utworzyć swój. Zdjęcia referencyjne muszą pokazywać dopasowane ubranie. Zdjęcia nago lub w bieliźnie są odrzucane. Podaj wzrost i dowolne wymiary ciała, zaakceptuj zgodę na użycie wizerunku i potwierdź, że masz co najmniej 18 lat. Profil może zostać sfilmowany dopiero po weryfikacji wieku na podstawie dokumentu. Zgodę możesz wycofać w każdej chwili, a profil przestaje być używany."
      },
      "help-sinema-ads-placements": {
        title: "Przerwy reklamowe i lokowanie produktu w Si-nema",
        body: "Przerwy reklamowe pojawiają się tylko tam, gdzie kończy się scena. Ujęcie może mieć miejsca na lokowanie produktu, np. billboard, obok którego przechodzisz. Ty decydujesz dla każdego miejsca, czy może pojawić się płatna marka. Miejsce odrzucone lub niesprzedane pokazuje fikcyjną markę. Odcinki z płatnym lokowaniem pokazują oznaczenie na początku i po każdej przerwie."
      },
      "help-sinema-ad-screens": {
        title: "Ekrany w Twoim filmie Si-nema",
        body: "Billboardy, ciężarówki LED, przyczepy z kawą, WindowAds, ekrany ShoutOut i plakaty LED w stencilu Si-nema to powierzchnie ekranowe. Gdy zezwolisz na płatną markę na ekranie, zatwierdzone przez markę wideo lub obraz zostaje nałożone na ten ekran po nakręceniu ujęcia, więc wygląda dokładnie tak, jak marka je zatwierdziła. Billboard cyfrowy może zmieniać do trzech marek w scenie. Pozostałe ekrany pokazują jedną markę na scenę. Ekran odrzucony lub niesprzedany pokazuje fikcyjną markę."
      },
      "help-botdee-privacy-assistant": {
        title: "Asystent prywatności BOT DEE",
        body: "W Mój profil zmień, co widzą inni użytkownicy FLOQR — BOT DEE nie dodaje drugiego przełącznika publicznego. Błędne powiązanie z sieci możesz zgłosić bez zmiany profilu. BOT DEE nie obiecuje usunięcia na stronie trzeciej."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "Każda rekomendacja może pokazać dowody, datę sprawdzenia, personalizację i sponsoring. Możesz poprosić BOT DEE, aby nie personalizował tego wyszukiwania."
      },
      "help-botdee-research-library": {
        title: "Biblioteka badań BOT DEE",
        body: "Zapisuj miejsca i karty, o które pytałeś BOT DEE. Google Place ID to nie kopia zdjęć ani recenzji. Możesz odświeżyć lub usunąć. Licencjonowane cache zostaje wyłączone, dopóki dostawca nie zostanie zatwierdzony."
      },
      "help-botdee-smartview": {
        title: "Zobacz mój SMARTview",
        body: "Zobacz mój SMARTview pokazuje Twoją kartę osoby z publicznych pól FLOQR, z tymi samymi Profile Media co strona publiczna — nie mocki klubów ani restauracji. Edytuj mój SMART Summary zmienia streszczenie w języku profilu. Mocki klubów/restauracji są w Master Admin → Features → BOT DEE → SMARTviews. Brak żywego Places ani Yelp."
      },
      "help-botdee-memory": {
        title: "Zapisane czaty BOT DEE",
        body: "Otwórz Funkcje i zamówienia → Mój BOT DEE, aby zapisywać czaty po pauzie, eksportować lub usuwać historię. Pięciominutowa pauza kończy sesję na żywo. Po zgodzie BOT DEE zachowuje czat. Goście nie są zapisywani. Mingl zostaje w Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "Co BOT DEE wie o mnie",
        body: "Fakty zapisane za zgodą są w Funkcje i zamówienia → Mój BOT DEE. Lista jest pusta, gdy pamięć jest wyłączona lub brak danych. Eksport lub usuń tutaj. BOT DEE nie zapisuje IP. Mingl nie jest kopiowany."
      },
      "help-search-settings-appearance": {
        title: "Settings na Search",
        body: "Na ekranie Search stuknij Settings, aby otworzyć Profile & Settings na karcie Appearance — tam jest Site chrome (Nightlife, Traditional, Black Tiffany, White/Black, Purple & White, Black & Dark Green). Kafelek Settings używa tego samego pakietu ikon chrome co inne znaki Search."
      },
      "help-club-website-feed": {
        title: "Kanał dla strony klubu",
        body: "Pokaż opublikowaną stronę klubu FLOQR na własnej stronie. Naciśnij „Utwórz klucz i linki”, a potem wklej kod iframe na stronę albo przekaż webmasterowi link JSON lub RSS. Kanał pokazuje nadchodzące wydarzenia, wyróżnionych DJ-ów i personel, galerię oraz dane kontaktowe zgodnie z ustawieniami strony publicznej. Zdjęcia personelu pojawiają się tylko po potwierdzeniu zgody na zdjęcia. Nowy klucz wyłącza stare linki, także linki do grafiku personelu."
      },
      "help-featured-staff": {
        title: "Wyróżniony personel",
        body: "Zaznacz pracowników, którzy mają być na publicznej stronie klubu. Dla każdej osoby dotknij jednego z jej zdjęć w FLOQR lub wybierz „Prześlij z komputera”. Możesz zmienić rolę pod imieniem. Naciśnij „Save Public Profile”, aby opublikować. Przed opublikowaniem zdjęć uzyskaj zgodę każdej osoby i zaznacz pole zgody na zdjęcia."
      },
      "help-shoutout-recommendations": {
        title: "Rekomendacje ShoutOut",
        body: "Wybierz styl i rodzaj wydarzenia, a potem dotknij „Improve My ShoutOut”, aby dostać pomysły dopasowane do szablonu i rozmiaru ekranu. Dotknij pomysłu, aby wstawić go do wiadomości, i w razie potrzeby go zmień. „Use Past ShoutOut” przywraca jedną z Twoich wcześniejszych wiadomości."
      },
      "help-ai-recommendations": {
        title: "Rekomendacje AI",
        body: "Pomysły napisane dla Ciebie na podstawie lokalu, rodzaju wydarzenia, Twojego szkicu i profilu. Każdy pomysł mieści się już w liczbie wierszy i znaków wybranego ekranu. Dotknij jednego, aby go użyć."
      },
      "help-trending-shoutouts": {
        title: "Popularne ShoutOuts",
        body: "Popularne ShoutOuts zatwierdzone przez FLOQR, najpierw te pasujące do muzyki w tym lokalu. Dotknij jednego, aby go użyć."
      },
      "help-generic-shoutouts": {
        title: "Ogólne ShoutOuts",
        body: "Gotowe pomysły na typowe okazje, takie jak urodziny i uroczystości. Dotknij jednego, aby go użyć, a potem dopasuj go do siebie."
      },
      "help-beta-tester": {
        title: "Testy beta",
        body: "Czasem FLOQR zaprasza gości do wcześniejszego testowania nowych funkcji. Jeśli otworzyłeś link z e-maila, zaloguj się raz w FLOQR — wrócisz tutaj z zaproszeniem. Zaproszenie trafia do Skrzynki; otwórz je będąc zalogowanym na to samo konto. Przeczytaj Umowę testów beta FloqR (QA / UAT jeszcze nieukończone, W STANIE JAKIM JEST), zaznacz oba wymagane pola (Umowa i zastrzeżenie transakcji), a potem Zgadzam się i dołączam do bety. Zobaczysz jasne potwierdzenie dołączenia i zapisania zgody. W Wyszukiwaniu pojawią się tylko funkcje wybrane dla Ciebie z etykietą Beta. Mogą się zmieniać lub być wyłączane podczas testów. Zaproszenia wygasają po 7 dniach i działają tylko dla konta odbiorcy."
      },
      "help-beta-booking-disclaimer": {
        title: "Zastrzeżenie dotyczące transakcji rezerwacji",
        body: "Jako tester beta FloqR akceptujesz, że cofanie płatności w fazie beta jest trudne. Sprzedaż biletów, rezerwacje stolików, wejście VIP i inne płatności na funkcjach beta są ostateczne i niepodlegające zwrotowi przez FloqMedia. Bierzesz udział na własne ryzyko. Spory o wejście lub płatność rozstrzygasz z lokalem lub procesorem płatności (np. Stripe, Papi lub Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "FloqR Inbox przechowuje System Messages i wewnętrzne wiadomości wsparcia. Lista ładuje się najpierw, aby wiadomości pojawiały się szybko. Dotknij pływającego przycisku New Message, aby napisać — wpisz imię lub @username, by znaleźć dozwolonego odbiorcę (Club Admin, CSR lub zatwierdzony personel). Czat patron-do-patron zostaje w Mingl po wzajemnym Mingl. Otwarcie zaproszenia na zmianę nie potwierdza — przejrzyj i Approve selected w Work Calendar."
      },
      "help-location-search": {
        title: "Wyszukiwanie według lokalizacji",
        body: "FLOQR najpierw pokazuje wydarzenia i kluby najbliżej Ciebie, a potem według nazwy. Jeśli na to pozwolisz, używa lokalizacji telefonu lub przeglądarki (GPS); w przeciwnym razie szacuje Twoje miasto na podstawie połączenia internetowego (IP). Wpisz miejsce, np. Kluby w Monako, aby szukać gdzie indziej — tam również wyniki zaczynają się od najbliższych Tobie. Dostęp do lokalizacji możesz wyłączyć w ustawieniach przeglądarki lub telefonu."
      },
      "help-welcome": {
        title: "Witamy w FLOQR",
        body: "Zaloguj się przez Google, Microsoft, Facebook lub hasłem jednorazowym (OTP). OTP to krótki kod, który FLOQR wysyła na Twój e-mail, przez WhatsApp (cały świat) lub SMS-em (tylko numery z USA i Kanady). Wpisz kod w ciągu kilku minut, aby się zalogować — bez hasła do zapamiętania. Każdy kod działa tylko raz. Nigdy nikomu nie udostępniaj swojego kodu."
      },
      "help-ad-campaigns": {
        title: "Kampanie reklamowe",
        body: "Opublikuj obraz ulotki lub wideo do 30 sekund dla swojej firmy, klubu, grupy promocyjnej lub usługi (DJ, fotograf, promotor, FloqQ). Wybierz Inline ($45 / 7 dni — ekran ładowania wyszukiwania i ekrany funkcji) lub Mingl Gist ($25 / 7 dni — relacje), czas emisji i odbiorców (wiek, płeć, miasta, zainteresowania). Zapłać kartą lub subskrypcją miesięczną; zatwierdzone konta mogą płacić na fakturę. FLOQR sprawdza każdą opłaconą reklamę przed emisją, a odrzucone są zwracane. Moje reklamy pokazuje status, wyświetlenia, kliknięcia i fakturę."
      },
      "help-completed-shoutouts": {
        title: "Zakończone ShoutOuts",
        body: "Zakończone ShoutOuts to zatwierdzone przez klub (i zakończone) ShoutOuts do Twojej dokumentacji. Archiwizacja przenosi ShoutOut z Zakończonych do Archive ze skompresowanym tekstem i mediami (jeśli były). Ponów otwiera Search z tym samym tekstem. Zapisz jako szablon pojawia się tylko, gdy tło szablonu jest modyfikowalne (IsModifiable). Opłacone paragony zostają w FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "Zarchiwizowane ShoutOuts",
        body: "Archive przechowuje skompresowaną kopię tekstu i mediów zakończonego ShoutOut (jeśli media były) w niedrogim Firebase Storage i usuwa je z Zakończonych. Otwórz Archive w dowolnym momencie. Ponów działa też z Archive."
      },
      "botdee-ask-floqr": {
        title: "Zapytaj FloqR z BOT DEE",
        body: "Zapytaj FloqR z BOT DEE — stuknij animowaną ikonę lub poczekaj na komunikat, a następnie wpisz, czego chcesz w zwykłych słowach. Produkty: Mingl, RydR, BartR, ShoutOut, FloqCAST (supergwiazda), kluby. Cele: powiedz „Chcę być w stanie…” (np. zostać Club Admin) lub „make me a superstar” po kroki i linki."
      },
      "help-soccer-jersey": {
        title: "Koszulka piłkarska ShoutOut",
        body: "Wyszukaj Soccer, Jersey lub kraj/klub (Tanzania, Chelsea). Każda karta z zestawem zdjęć to podświetlenie LED, które zobaczysz na ShoutOut — Soccer · Jersey · Country or Club. Rozmiary 96×48, 64×48, 64×32. Nazwa i 2-znakowa ikona nałożone na zestaw; numery pozostają wyśrodkowane."
      },
      "help-floqcast": {
        title: "Zrób mi FloqCAST / supergwiazdę",
        body: "Wybierz miejsce → prywatny podgląd kamery → zapłać 20 $ (Stripe wysuwane) → Club Admin zatwierdza w kolejce FloqCAST → Go live na tablicy FloqCAST. Jak ShoutOut, ale wideo na żywo. Linki podglądu używają tajnych tokenów, więc nie można ich odgadnąć z URL-u klubu."
      },
      "help-floqcast-choose-venue": {
        title: "Wybierz lokal FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "ShoutOut SMARTpreview",
        body: "Gdy rzucasz ShoutOut na czacie BOT DEE, BOT DEE używa listy pól patron tego szablonu. Kontekst czatu wypełnia venue, tekst shoutout, imiona i numery. BOT DEE pyta tylko o brakujące wymagane pola, po jednym — bez magicznego zdania. Traditional potrzebuje venue i tekstu shoutout. Gdy lista jest kompletna, ShoutOut SMARTpreview jest gotowy; odpowiedz throw it (albo skip extras). @handle jest opcjonalne na Traditional. Zdjęcie, jersey, Football Intro, Heist name-only i Baller's Alert mają własne pola; tablice ze zdjęciem nadal przez compose. One-shot FloqR lub strony trzeciej nadal wysyła venue, tekst tablicy i opcjonalne dodatki w jednym żądaniu."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV z czatu BOT DEE",
        body: "Powiedz VIP reserV albo hold a VIP table at Aurelia w BOT DEE. Podaj klub, wieczór i stolik lub strefę. Mezzanine to strefa — BOT DEE wymieni V1–V4 i AURELIA SUITE. Potem hold it, I agree do Terms i zapłać, jeśli potrzebna jest kaucja. BOT DEE nigdy nie bierze numerów kart. Dołączenie do Room SMARTview nie jest płatnością."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview to katalog produktów BOT-DEE, Mingl, ShoutOut, RydR, floqCast, VIP reserV, Si-nema i Si-tube. Otwórz Przegląd, Nowości, Ścieżkę, Wszystkie funkcje, Wkrótce lub Przeszłość/Retired. Status zostaje Production, Testing, Beta, or In development, dopóki dostępność nie ma dowodu. Nowości zostają puste, aż recenzent zatwierdzi zweryfikowane wydanie. To nie Room SMARTview i nie Version SMARTview. Planów nigdy nie traktujemy jako dostarczonych. Strona katalogu otwiera się bez logowania w Wyszukiwaniu. Close zamyka kartę szczegółów produktu."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "Features SMARTview pokazuje Production, Testing, Beta, or In development, gdy nie sprawdzono flag na żywo, wdrożenia Pages ani dat dostępności dla patronów. Merged on to czas scalenia pull request, nie Available since. Released pojawia się tylko z dowodem wdrożenia lub dostępności. Wiersze SAMPLE i twierdzenia z rozmowy nie dowodzą wydania na żywo."
      },
      "help-features-smartview-botdee": {
        title: "Zapytaj BOT DEE o produkt",
        body: "W BOT DEE powiedz What can Mingl do, What can RydR do, What can floqCast do, What changed in ShoutOut, What is coming to Si-nema albo When was VIP reserV implemented. BOT DEE odpowiada z katalogu Features z cytatami. Przyznaje Production, Testing, Beta, or In development i nie traktuje planu jako dostarczonego. Wpisz Ver dla Version SMARTview. Wpisz Open Room SMARTview dla wspólnego pokoju. To inne karty."
      },
      "help-vip-book-table": {
        title: "Zarezerwuj stolik VIP (VIP reserV)",
        body: "VIP reserV pokazuje mapę i rezerwuje stoliki. Otwórz VIP reserV z Wyszukiwania, wybierz Decades lub Lima Twist Club i wieczór, stuknij zielony stolik, blokuj 30 min, zaakceptuj warunki i zapłać depozyt FloqR Stripe. Bary i DJ nie do rezerwacji. W Aurelii użyj Explore 3D walk-through dla interaktywnej sali (rezerwacja zostaje na mapie 2D)."
      },
      "help-vip-choose-venue": {
        title: "Wybierz lokal VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. Decades, Lima Twist Club i Aurelia mają opublikowany plan 2D; Aurelia oferuje też Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "Zostań Club Admin",
        body: "Poproś o dostęp do Club Admin, a następnie uzyskaj zatwierdzenie miejsca."
      },
      "help-become-dj": {
        title: "Zostań DJ",
        body: "Wybierz DJ jako swoją rolę usługową i połącz się z klubami."
      },
      "help-become-promoter": {
        title: "Zostań Promoter",
        body: "Poproś o dostęp Promoter do list gości i kampanii."
      },
      "help-role-profiles": {
        title: "Przegląd profili ról",
        body: "Zobacz, jak działają role Club Admin, DJ, Promoter i gościnne."
      },
      "help-staff-scheduling": {
        title: "Kalendarz i Harmonogram",
        body: "Kalendarz Club Admin pokazuje Wersje robocze (fioletowe), Oczekujące (bursztynowe), Potwierdzone (zielone) i Otwarte/niewypełnione karty — każda z pisanym statusie, nie tylko kolorem. Harmonogram to siatka osób × dni dla wersji roboczej/publikacji. Website ingest / publicVenueCalendar pokazuje tylko potwierdzone zadania. Zielona etykieta Opłacone w tym miesiącu jest wyświetlana dla Club Admin, gdy staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "Subskrypcje powiadomień Klubowe dla SMS i WhatsApp",
        body: "Club Admin → Powiadomienia: Send test alert używa obecnie zaznaczonych pól. W aplikacji (i Push) zapisuje wiadomość systemową w FloqR Inbox. E-mail używa adresów administratora klubu. SMS i WhatsApp nadal wymagają płatnej subskrypcji oraz telefonu ostrzegawczego E.164. Zielona tabletka = Firebase subskrypcja 1 (przedpłacony pakiet $10); czerwona = 0. Jeśli Send test alert zwraca Authentication Error - invalid username, sekret Firebase TWILIO_ACCOUNT_SID musi być SID konta zaczynającym się od AC (34 znaki) z console.twilio.com — nie Token uwierzytelniający i nie Klucz API (SK)."
      },
      "help-club-sms-notification": {
        title: "SMS subskrypcja powiadomień",
        body: "Tabletka SMS jest zielona, gdy Firebase smsSubscribed wynosi 1 (przedpłacony pakiet $10, 466 kredytów, nie miesięczny ani roczny). Czerwona/migająca oznacza 0 — otwórz ? i stuknij Subscribe $10. Pozostałe kredyty i data ostatniej płatności są w tej pomocy. Odznacz SMS i Zapisz, aby wstrzymać alerty bez utraty opłaconego pakietu."
      },
      "help-club-whatsapp-notification": {
        title: "WhatsApp subskrypcja powiadomień",
        body: "Pigułka WhatsApp jest zielona, gdy Firebase whatsappSubscribed wynosi 1 (przedpłacony pakiet $10, 233 kredyty, nie miesięczny ani roczny). Czerwona/migająca oznacza 0 — otwórz ? i stuknij Subscribe $10. Pozostałe kredyty i ostatnia data płatności znajdują się w tej pomocy. Odznacz WhatsApp i Zapisz, aby wstrzymać alerty bez utraty opłaconego pakietu."
      },
      "help-schedule-message-templates": {
        title: "Szablony wiadomości w harmonogramie",
        body: "Club Admin → Powiadomienia → Message templates. Są to Wiadomości systemowe (Inbox / Email / SMS / WhatsApp), nie ShoutOut. Edytuj tytuł i treść dla New shift needs confirmation, Aktualizacja harmonogramu, Potwierdzono zmianę i Odrzucono zmianę. Pola zastępcze: {club} {role} {when} {link} {worker}. Skrzynka odbiorcza pracownika używa Review & confirm shift — nigdy Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "Potwierdź przypisane zmiany",
        body: "Inbox / Email / linki SMS otwierają Work Calendar. Sprawdź każde oczekujące przypisanie, zaznacz je (lub Select all), a następnie Approve selected. Otwarcie linku nie oznacza potwierdzenia. Tylko przypisany członek służby może zatwierdzić — Club Admin nie może potwierdzić w jego imieniu."
      },
      "help-template-catalog-report": {
        title: "Raport katalogu szablonów",
        body: "Wymienia każdy typ szablonu ShoutOut i jakie rozmiary LED obsługuje (Is96x48, Is64x48, Is64x32). Miejsce oferuje szablon tylko wtedy, gdy przynajmniej jeden z tych wskaźników wynosi 1, a odpowiadający mu wskaźnik VenueSupports* jest również równy 1. Szablony urodzinowe / z podziałem mediów są 1 na 96×48, 64×48 i 64×32. 96×48 to 3-liniowy obok siebie; 64×48 i 64×32 pokazują w pętli zdjęcie, a następnie 3-liniowy shoutout z kartą FLOQR + handle."
      },
      "help-club-display-screens": {
        title: "FLOQR ekrany wyświetlaczy",
        body: "Firebase clubLocations przechowuje VenueSupports96x48, VenueSupports64x48 i VenueSupports64x32 jako 0 lub 1. Szablony przechowują Is96x48, Is64x48 i Is64x32 w ten sam sposób. Miejsce wyświetla szablon tylko wtedy, gdy przynajmniej jedna para wynosi 1. Adresy URL Xibo pozostają display.html?location=id i display2.html?location=id — rozmiar ekranu nie jest w URL. Urodziny są oferowane we wszystkich trzech rozmiarach (3-liniowy obok siebie na 96×48; pętla zdjęcie/shoutout na 64×48 i 64×32). Główny to display.html. Drugorzędny to display2.html."
      },
      "help-donpapi-led-wall": {
        title: "DonPapi ShoutOut ściana LED",
        body: "VIP ShoutOut są przenoszeni przez kelnerów na przenośnej ścianie LED DonPapi — trzymanej w powietrzu przed gośćmi z wiadomością powitalną na ekranie centralnym (nazwa klubu na górze, świecąca biała falista ramka). Diody stołowe (64×32) i ściany portretowe (960×1900) pozostają dla innych formatów."
      },
      "help-staff-week-calendar": {
        title: "Harmonogram",
        body: "Club Admin Harmonogram to siatka osób × dni tygodnia. Save shift zamyka edytor z Schedule card successfully saved. Twórz szkice, Publish schedule aby pracownicy potwierdzili oczekujące na potwierdzenie, Select shifts do wielokrotnego usuwania oraz Website ingest do publikowania harmonogramu zmian na stronie klubu. Domyślne okno zmian = otwarcie klubu − 2 godziny do zamknięcia + 1 godzina."
      },
      "help-staff-schedule-user-guide": {
        title: "Przewodnik użytkownika do harmonogramu personelu",
        body: "Otwórz ? obok Harmonogramu na Club Admin Harmonogramowanie. Twórz szkice zmian, Publish schedule aby pracownicy potwierdzili oczekujące→potwierdzone, następnie Select shifts aby usunąć kilka naraz. Przykład: wszystkie środowe szkice oraz potwierdzona zmianę z czwartku."
      },
      "help-create-publish-schedule": {
        title: "Tworzenie i publikowanie harmonogramu pracy personelu",
        body: "Dodaj robocze zmiany na siatce osoby × dni, przejrzyj chipy, potem Publish schedule. Pracownicy muszą potwierdzić, zanim zmiana zostanie potwierdzona. BOT DEE: create a schedule, publish schedule, how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "Usuń wiele zaplanowanych lub roboczych zmian",
        body: "Select shifts, połącz nagłówki dni i chipy, potem Delete selected. Przykład: wszystkie robocze zmiany w środę plus jedna potwierdzona zmiana w czwartek."
      },
      "help-staff-worksheet": {
        title: "Arkusz pracy - Tygodniowy kalendarz personelu",
        body: "Wybrani członkowie służby otwierają Work Calendar w Ustawieniach. Inbox / Email / SMS linki potwierdzające trafiają tutaj. Przejrzyj oczekujące zadania, zaznacz każdą zmianę (lub Select all), potem Approve selected — otwarcie wiadomości nie oznacza potwierdzenia. Siatka tygodnia pokazuje opublikowane zmiany współpracowników. Robocze pozostają w Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "Wszyscy zaczynają jako patron FLOQR. W My Profile & Settings naciśnij Elect to become a service member, wybierz rolę i kluby, wyślij na dole strony.\n\nPrzewodnik po szablonach profilu — profile społeczne patron pozostają w Mediach publicznych.\n\nZatwierdzenie Club Admin — Club Admin → Employee/Workers → Pending Worker Requests lub Przegląd i wybór na tej karcie."
      },
      "help-venue-website-ingest": {
        title: "Import strony klubu (API, RSS, iframe)",
        body: "Club Admin → Harmonogram → Website ingest. Wygeneruj sekret (pokazany raz; przechowywany jest tylko hash). Pobierz opublikowane zmiany pracowników na oficjalną stronę klubu za pomocą JSON (?format=json&dataset=schedule|hours|profile|all), RSS lub fragmentu iframe. Szkice, e-mail pracownika i telefon nigdy nie są uwzględniane. Zmień sekret, jeśli wycieknie."
      },
      "help-venue-hours-calendar": {
        title: "Godziny otwarcia lokalu",
        body: "Na profilu publicznym klubu ustaw domyślne godziny otwarcia/zamknięcia w tygodniu, a następnie dodaj nadpisania okresowe dla specjalnych tygodni, nie tracąc wartości domyślnych. Publiczna strona klubu pokazuje siatkę tygodnia od niedzieli do soboty z zakresem dat (np. Nied 9 – Sob 15, sierpnia 2026) i kolorowanie kalendarza. Nadchodzące święta publiczne uwzględniają godziny otwarcia/zamknięcia i wskazują, kiedy różnią się od zwykłego dnia roboczego. Harmonogram pracowników korzysta z czasu otwarcia − 2h do zamknięcia + 1h. Lista gości może sugerować nocne otwarcia."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin przypisanie lokalu",
        body: "Club Adminotwierza tylko Centrum Dowodzenia Miejsca dla klubu, do którego są przypisani. Otwarcie admin.html bez miejsca nie domyślnie ustawia już Zebbies. Konta demonstracyjne temp_clubadmin_N@floqr-demo.com mapują na temp-democlub-N. Nieprzypisani administratorzy proszą o przypisanie od Master Admin."
      },
      "help-venue-command-center": {
        title: "Centrum dowodzenia obiektem",
        body: "Zatwierdź ShoutOuts, sprawdź wydajność atrakcji i uzgodnij aktywność na koncie dla tej lokalizacji."
      },
      "help-general-notifications": {
        title: "Powiadomienia ogólne",
        body: "SOS2FA i inne systemowe wiadomości FloqR podążają za tymi flagami ustawionymi w rekordzie użytkownika patrona. Miejsca lub konkretnych niezależnych członków usługowych muszą subskrybować płatne usługi Twilio SMS/WhatsApp"
      },
      "help-do-not-sell": {
        title: "Nie sprzedawaj ani nie udostepniaj",
        body: "Wlacz, aby zrezygnowac z personalizacji po tagach profilu. Creatives house / dla wszystkich moga zostac. Global Privacy Control (GPC) ustawia to automatycznie. Zobacz Polityke prywatnosci (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "Język aplikacji",
        body: "Nowy gość z hiszpańską lokalizacją internetową uruchamia FloqR po hiszpańsku, a Preferred Language zostaje ustawione na Spanish. Inne zmapowane kraje działają tak samo (francuskie IP startuje po francusku). Po pierwszej wizycie wygrywa to ustawienie i zapisany język profilu. Zmień w dowolnym momencie w My Profile → Language Settings. Nieobsługiwane języki zostają po angielsku. Aby poprawić treść dla wszystkich, Master Admin używa Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "Motyw strony",
        body: "Beta: przełącz całą witrynę FLOQR między Nightlife (neon), Traditional (antracyt / biel), Black Tiffany (czerń + Tiffany), White/Black, Purple & White (fiolet/koral) i Black & Dark Green (czerń + zieleń leśna). Kolory, karty, wordmark FloqR i chrome zmieniają się razem. isSiteChrome: 0 Nightlife, 1 Traditional, 2 Black Tiffany, 3 White/Black, 4 Purple & White, 5 Black & Dark Green. Przełącznik w My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "Profil i ustawienia",
        body: "Zarządzaj profilem, My Privacy, powiadomieniami AI, szablonami ShoutOut, mediami publicznymi, ShoutOuts, listami gości, FloqR Inbox i Mingl. Otwórz Profil i ustawienia, aby uzyskać dostęp do ról, narzędzi sprzedawcy i opcji konta."
      },
      "help-profile-account-type": {
        title: "Typ konta",
        body: "Osobiste to domyślne konto patron FloqR. Wybierz Firmowe tylko, gdy potrzebujesz kampanii reklamowych (Inline lub Mingl Gist, które musi zatwierdzić Master Admin). W obu przypadkach pozostajesz patronem. Firmowe pokazuje pole nazwy firmy i kartę Kampanie."
      },
      "help-profile-height": {
        title: "Wzrost",
        body: "Najpierw wybierz ft lub m, potem wpisz wzrost w tej jednostce. Stopy: 6'0\". Metry: 1.78. Mieszanie jest zablokowane — 1.78 nie zapisze się jako ft, a 6'0\" jako m. USA startują od ft. Wszystkie inne kraje i nielokacja internetowa spoza USA od m. Jednostkę nadal można zmienić."
      },
      "help-profile-country": {
        title: "Kraj",
        body: "Wybierz kraj z listy. Najpierw Stany Zjednoczone, potem Kanada, potem wyróżnione rynki i reszta. Lista jest na stronie, żeby profil ładował się szybko. Kraj ustawia numer kierunkowy (+1 dla USA), jednostkę wzrostu oraz ZIP lub kod pocztowy przy adresie taksówki."
      },
      "help-profile-mobile": {
        title: "Telefon komórkowy",
        body: "Numer komórkowy jest wymagany. FLOQR rozpoznaje Cię po tym numerze — jeden numer to jedno konto. Kraj uzupełnia numer kierunkowy, np. (+1) dla USA. Wpisz tylko resztę numeru. Zapisujemy go w formacie międzynarodowym (E.164), aby działały SMS i WhatsApp. Jeśli numer jest już na innym logowaniu FLOQR, użyj tego konta zamiast zakładać drugie."
      },
      "help-taxi-pickup-address": {
        title: "Adres odbioru taksówki",
        body: "RydR wymaga numeru, nazwy ulicy, miasta, stanu lub prowincji (dla krajów z listy) oraz ZIP lub kodu pocztowego. Mieszkańcy USA wpisują ZIP (12345 lub 12345-6789). Kanada i inne kraje albo lokalizacja internetowa poza USA używają kodu pocztowego. FLOQR uzupełnia etykietę z kraju profilu i IP. Adres zostaje prywatny — to nie publiczny punkt Mingl."
      },
      "help-floqr-handle": {
        title: "Handle FloqR / Mingl",
        body: "Handle FloqR / Mingl: tylko litery, cyfry, podkreślenia (_) i myślniki (-). Bez spacji, emoji i innych znaków. Na profilach publicznych wyświetlany jako @your_handle."
      },
      "help-prior-travels": {
        title: "Wcześniejsze podróże (miasto lub kraj)",
        body: "Wymień już odwiedzone miasta lub kraje, oddzielone przecinkami (Barcelona, Miami, Hiszpania). Prawdziwe nazwy miejsc — FLOQR podpowiada pisownię z katalogu, a potem Google AI Studio (Gemini), gdy jesteś zalogowany. To publiczny punkt danych podróży Mingl, jeśli włączysz go w Prywatności."
      },
      "help-future-travel": {
        title: "Przyszły kierunek (miasto lub kraj)",
        body: "Wymień miasta lub kraje, które chcesz odwiedzić, oddzielone przecinkami (Lizbona, Japonia). Miasto lub kraj, nie klub i nie dzielnica. FLOQR podpowiada standardową pisownię. Jeśli podróże są publiczne w Prywatności, BOT DEE może używać tych kierunków tak jak wcześniejszych podróży."
      },
      "help-onboarding": {
        title: "Wprowadzenie",
        body: "Onboarding patrona / członka obsługi — żądanie dostępu do Club Admin, DJ, Promoter lub usług hotelarskich. Master Admin może również wdrażać obiekty."
      },
      "help-mingl-search": {
        title: "O wyszukiwaniu Mingl",
        body: "Wyszukuj publiczne profile według wspólnych zainteresowań, stylu życia, muzyki, podróży, jedzenia, wydarzeń, samochodów, miasta, nazwy użytkownika lub osoby, którą chcesz poznać."
      },
      "help-default-template": {
        title: "Domyślny szablon",
        body: "Bezpłatny klasyczny czarno-biały Traditional. Karta pokazuje prawdziwy podgląd LED w głównym rozmiarze ekranu lokalu (nazwa i wymiar u góry; opis i tagi u dołu). Dotknij Użyj, aby otworzyć edytor. Szukaj powyżej publicznych, zatwierdzonych przez klub i osobistych szablonów po nazwie, opisie, tagach lub popularności."
      },
      "help-botdee-template-search": {
        title: "Wyszukiwanie szablonów",
        body: "Użyj pola z lupą (ten sam wygląd co Search), aby znaleźć szablony po nazwie, opisie, tagach, sporcie, VIP, mediach lub popularności. Wyniki obejmują oficjalne szablony FLOQR, tła zatwierdzone przez klub i Twoje osobiste. Każda karta to prawdziwy podgląd LED w głównym rozmiarze — Użyj to jedyna akcja."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "20-sekundowe stadionowe intro dla czterech graczy za 30 $, dostępne w Zebbies Garden DC, Heist Washington DC i Aurelia. Wpisz „Football Intro” w wyszukiwarce, wybierz jeden z tych lokali i prześlij cztery zdjęcia, na które masz zgodę. Tylko na ekranach 96×48."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "Wyłącznie w Heist Washington DC za 30 $. Twoja wiadomość wyświetla się przez 5 sekund przed skarbcem; potem drzwi sejfu wybuchają, a banknoty 100 $ fruwają za Twoim tekstem przez 10 sekund. Na koniec ekran pokazuje logo HEIST nad napisem Washington DC i wszystko zaczyna się od nowa. Wpisz „Tengo muchos dólares” w wyszukiwarce i podaj tylko imię albo wybierz @nick z Instagrama / Mingl (maks. 14). Ekran pokaże imię i litera po literze wypisze „Tengo muchos dólares... I just did a heist!”. Tylko na ekranach 96×48."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "Wyłącznie w Aurelia za 30 $. Kotka Shiloh siedzi po lewej stronie ekranu, a Twój ShoutOut świeci na biało po ciemnej stronie obok niej. Emoji są mile widziane. Wpisz „Shiloh” w wyszukiwarce, napisz do trzech krótkich linijek i dodaj swój @nick, jeśli chcesz. Wyświetla się na ekranach w rozmiarach, które ma Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — metalowa karta Baller's Express BUSINESS z twarzą pod hełmem. Prześlij lub zrób zdjęcie. Gemini izoluje osobę (przybliżone krawędzie); zoom/pozycja. Hełm, ramka i chip zostają. Firma opcjonalna (maks. 18, WIELKIE LITERY; preset WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween za $15, w każdym klubie. Klasyczna trzywierszowa tablica ShoutOut na tle cmentarza w świetle księżyca z dyniowymi lampionami; emoji są mile widziane. Na końcu każdego cyklu białe duchy wylatują z grobu i pędzą w stronę publiczności, a Kostucha się podnosi i krążą nietoperze. Wpisz „Halloween” w wyszukiwarce, napisz do trzech krótkich linijek i dodaj swój @nick, jeśli chcesz. Wyświetla się na ekranach 96×48, 64×48 i 64×32."
      },
      "help-club-template-repository": {
        title: "Szablony Twojego klubu",
        body: "Szablony stworzone tylko dla Twojego klubu są na początku listy, oznaczone „Na wyłączność w” z nazwą lokalu. Przypisane szablony to te, które goście mogą wybrać w Twoim klubie; zmienisz to przyciskami Przypisz szablon lub Usuń szablon. Wyszukiwarka znajdzie szablon nawet bez polskich znaków lub z drobną literówką."
      },
      "help-employee-network": {
        title: "Sieć pracowników i personelu",
        body: "Widoczne są tylko osoby powiązane z tym klubem: personel wyznaczony lub zatwierdzony tutaj, administratorzy klubu i personel powiązany z tym klubem. Aby nadać komuś rolę, wpisz imię, nazwę użytkownika lub e-mail w polu Wyznacz gościa do roli, stuknij Wybierz obok właściwej osoby, wybierz rolę, potem stuknij Wyznacz wybranego gościa do roli i potwierdź. Ta osoba potrzebuje najpierw konta gościa FLOQR. Kelnerzy, kelnerki i bottle girls z listy mogą zostać przedstawicielami obsługi klienta (CSR)."
      },
      "help-template-tags": {
        title: "Tagi szablonów",
        body: "Dodaj słowa, które goście mogą wpisać, szukając szablonu w Twoim lokalu, np. wieczór meczowy albo urodziny. Menedżerowie szablonów mogą dodawać tagi. Administratorzy szablonów i Club Admin mogą je też usuwać. Club Admin przydziela te role w sekcji Role Activity & Permission."
      },
      "help-template-preview": {
        title: "Podgląd szablonu",
        body: "Stuknij Podgląd na karcie szablonu, aby zobaczyć go na przykładowym ekranie z wymyślonym tekstem i obrazami. Przełączaj rozmiary ekranów dostępne w tym lokalu. Twój ShoutOut pokaże Twoje słowa i zdjęcia."
      },
      "help-display-idle-default": {
        title: "Ekran oczekiwania: Use ShoutOut @ lokal",
        body: "Gdy nie leci żaden ShoutOut, Display 1 pokazuje „Use ShoutOut @” z nazwą Twojego lokalu. Każdy zatwierdzony ShoutOut trwa 10 minut, potem ekran sam wraca do tego komunikatu. Przywrócenie domyślnego ekranu w Club Admin robi to od razu."
      },
      "help-mingl-requests": {
        title: "O żądaniach Mingl",
        body: "Wysłane i odebrane prośby o przyjaźń lub Mingl pojawiają się tutaj. Prośby pozostają na głównej stronie Mingl; zaakceptowane rozmowy otwierają się w Mingl Czat."
      },
      "help-club-messaging-logs": {
        title: "Dzienniki dostawy SMS i WhatsApp",
        body: "Club Admin → Marketing → Dzienniki SMS i WhatsApp pokazuje Twilio SMS i WhatsApp dla lokalu (test marketing, alerty klubu). Te same wiersze w Master Admin → Twilio. Dry-run: brak secrets lub From — brak dostawy i obciążenia. Telefony zamaskowane."
      },
      "help-club-messaging-credit": {
        title: "Kredyt SMS i WhatsApp",
        body: "Każdy pakiet $10 finansuje $7,00 pojemności Twilio; FloqR zatrzymuje $3,00 marży platformy. Pakiet SMS → 466 wiadomości (≈ $0,015 SMS US). Pakiet WhatsApp → 233 wiadomości (≈ $0,030 Twilio + Meta marketing). Przy saldzie 0 kup kolejny pakiet przed wysyłką. Ops SMS unlock ($10) obejmuje pakiet SMS. Usługa WhatsApp ($10) obejmuje pakiet WhatsApp. Rachunek: $10 → 466 SMS lub 233 WhatsApp ($7,00 Twilio / $3,00 FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "Kampanie marketingowe",
        body: "Wybierz szablon branżowy, dodaj tło i dodatkowe obrazy, edytuj treść, zapisz lub wyślij. Wysyłka obciąża kredyt SMS lub WhatsApp w Kredyt wiadomości."
      },
      "help-club-in-app-marketing": {
        title: "Marketing in-app",
        body: "Opublikuj ulotkę lub wideo do 30 sekund w imieniu klubu. Po opłaceniu i zatwierdzeniu przez FLOQR reklama pojawia się na ekranie ładowania wyszukiwania, w Mingl, RydR i na innych ekranach FLOQR. Publikujący reklamy klubu pozwala członkowi zespołu publikować reklamy dla klubu (rola Club Ad Poster). Kredyty SMS nie są potrzebne."
      },
      "help-public-media-sharing": {
        title: "Udostępnianie mediów publicznych i danych",
        body: "Wybierz kilka obrazów lub krótkich filmów naraz, a następnie ułóż ich kolejność w profilu publicznym. Profile obsługują do 8 obrazów i 2 krótkich filmów."
      },
      "help-vip-terms-consent": {
        title: "Warunki VIP reserV",
        body: "Po zablokowaniu stolika otwórz stronę Warunków, przeczytaj i zaakceptuj raz (marketing opcjonalnie osobno). Zgoda jest zapisywana przed FloqR Stripe Checkout — jak płatny ShoutOut, potem paragon i pass."
      },
      "help-vip-door-pass": {
        title: "Pass drzwi VIP reserV",
        body: "Po potwierdzeniu depozytu: Mój profil → Rezerwacje → Pokaż pass dla jednorazowego QR. Weź ID 21+. Personel używa VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "Check-in drzwi VIP reserV",
        body: "VIP Managerowie otwierają VIP reserV Door na dziś. Zeskanuj lub wklej token, potwierdź ID 21+, check-in. No-show dopiero po grace. Link notify nie zmienia statusu."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS paragonu VIP i redakcja faktur",
        body: "SMS paragonów tylko przez zalogowane Twilio Messages API. Numery FLOQR-YYYYMMDD-… i VR-… pozostają czytelne w logach."
      },
      "help-vip-payment-collector": {
        title: "Kolektor płatności VIP reserV i Club POS",
        body: "Preferowane dla klubów live z Toast/SpotOn: Club POS — FLOQR rezerwuje/trzyma/mapę; POS obsługuje depozyt, rachunek i wydatki. Alternatywy: Club Stripe, FloqMedia Stripe (FloqR) lub silnik VIP + CSV. Aurelia (Demo Club) domyślnie FloqMedia Stripe — zapytaj BOT DEE o kroki Master i Club Admin."
      },
      "help-vip-table-isbooked": {
        title: "Status isBooked stolików VIP w Firestore",
        body: "Każdy klub VIP ma dokument Firestore na numer stolika i noc: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. Id = drukowany numer (np. T1, B3). Po zakończeniu rezerwacji: isBooked \"1\", isBookedYes \"yes\". Wolne: \"0\" / \"no\". Hold nie ustawia isBooked. Anulowanie → \"0\". getVipAvailability używa isBooked jako statusu rezerwacji. Anulowanie zawsze ustawia isBooked na \"0\"; FloqMedia/Club Stripe może zwrócić depozyt wg polityki klubu."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "Skonfiguruj FloqMedia Stripe dla Aurelia (Demo Club)",
        body: "Aurelia (temp-democlub-1) domyślnie używa FloqMedia Stripe (FloqR Checkout) jako kolektora depozytu VIP — patroni płacą na platformowym Stripe FloqR, potem stolik jest zarezerwowany.\n\nKroki Master Admin:\n1) Otwórz Master Admin → Features Mgmt → VIP reserV Payments.\n2) Potwierdź, że VIP Reservations jest włączone w sieci.\n3) Seed / refresh dostawców POS tylko gdy później użyjesz Club POS — niepotrzebne dla FloqMedia Stripe.\n4) Zostaw Aurelię na FloqMedia Stripe, chyba że Club POS lub Club Stripe.\n5) Po depozytach otwórz Network VIP billing.\n\nKroki Club Admin (Aurelia):\n1) Zaloguj się jako temp_clubadmin_1@floqr-demo.com (OTP e-mail na stronie głównej) lub Club Admin Aurelii.\n2) Club Admin → VIP reserV (location=temp-democlub-1).\n3) W Payment collector wybierz FloqMedia Stripe (FloqR).\n4) Zostaw Require deposit before table is marked booked.\n5) Zapisz Save payment collector.\n6) Test: vip.html?location=temp-democlub-1 → hold stolika → Warunki → Zapłać depozyt (karta testowa 4242…).\n7) Door / rozliczenia: Open Door; Refresh billing.\n\nNie wybieraj Club POS w demo Aurelii bez sandbox Toast/SpotOn. FloqMedia, Stripe, ShoutOut i VIP reserV pozostają markami."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio to biblioteka Master Admin dla SMARTstencils i SMARTbackgrounds. Zapisane karty Place SMARTview są po prawej — kliknij, by edytować przypisanie lub treść Place (aliasy, atrakcje, bezpieczeństwo). Szkice: nazwa, sanitizer, SOS2FA i powód przed recenzją. Publikacja: wybierz szkic z kolejki i Publish (SOS2FA + powód). SMARTbackgrounds: SVG, JPEG, PNG lub WebP; SMARTstencils tylko SVG."
      },
      "help-smartview-place-content": {
        title: "Treść Place SMARTview",
        body: "Edytuj smartViewPlaces dla kanonicznego miasta. Aliasy, jeden w wierszu — Monaco i Monte Carlo dzielą id; Washington DC akceptuje DC, D.C. i District of Columbia. Atrakcje (3–5 linii) dla zakładki Things BOT DEE; tekst Security dla zakładki Security. Zapis i publikacja z SOS2FA + powodem. Po publikacji BOT DEE pokazuje Things i Security przy zapytaniach tylko o miasto."
      }
    },
    "ar": {
      "help-smartvisuals-create": {
        title: "إنشاء / تعديل SMARTvisuals",
        body: "أنشئ أو عدّل مسودة SMARTstencil أو SMARTbackground. الاسم مطلوب. يجب أن تكون SMARTstencils بصيغة SVG. تقبل SMARTbackgrounds SVG أو JPEG أو PNG أو WebP. تُنظَّف الملفات على الخادم. لا تصل المسودات إلى الرواد قبل نشر مُدقَّق. الفن رسم FLOQR وليس صورة ولا علامة رسمية لوجهة أو لأسبوع الموضة."
      },
      "help-smartvisuals-notification": {
        title: "SMARTnotification لـ Mingl Room",
        body: "يمكن أن تظهر دعوة Mingl Room مختصرة على Search عندما تضبط جدولاً لـ room BOT DEE أو يدعوك صديق Mingl. يرى المضيف room المجدولة على Search دون استعلام Cancun التجريبي. عرض الدعوة يفتح Room SMARTview. Join Now يذهب إلى BOT DEE وليس Mingl chat. ليس الآن يخفي البطاقة في هذا التبويب؛ يبقى Inbox فيه Review BOT DEE invite. استعلام Cancun التجريبي لـ Studio فقط. الرسم توضيح وليس صورة. غرف Join Now بلا جدول لا تظهر على Search."
      },
      "help-smartvisuals-room": {
        title: "Room SMARTview مع SMARTvisuals",
        body: "يعرض Room SMARTview دعوة Mingl: الجدول وRSVP أو الحالة المباشرة وJoin Now. Join Now على Search يفتح BOT DEE (وليس Mingl chat) مع room= وt=. تتبع SMARTstencils وSMARTbackgrounds العنوان المصرّح — Cancun Trip فن سفر وليس صورة Cancun حقيقية. دردشة BOT DEE الخاصة لا تختار الرسم أبداً. إعلان موسوم أسفلها عيّنة من تلك الوسوم. يبقى فارغاً للدردشة الخاصة أو الحقن وليس معلناً مباشراً."
      },
      "help-scheduling-schedule-for": {
        title: "جداول الموظفين",
        body: "خطّط المناوبات والحجوزات ثم أبلغ كل شخص عبر Inbox أو Email أو SMS أو WhatsApp. من «الجدول لـ» اختر التقويم الذي تعمل عليه: «جدولي كـ DJ» هو تقويمك الخاص، و«نادٍ» يعرض النوادي التي تديرها، و«شركة ترويج» يعرض الشركات التي تروّج لها. لكل تقويم اشتراكه الخاص بـ 20 دولارًا شهريًا. تظهر المناوبات المسندة إليك في «مهامي» حيث تؤكدها أو ترفضها."
      },
      "help-staff-marketing-consent": {
        title: "موافقة الطاقم على التسويق",
        body: "عند انضمامك إلى فريق مكان أو فعالية، يجب أن تحدد مربع الموافقة على التسويق. تسمح هذه الموافقة لذلك المكان أو المنظّم ومسؤوليه ومديريه باستخدام اسمك على FLOQR ودورك وصورك ومقاطع الفيديو المنشورة على مواقعهم الإلكترونية ومنشوراتهم ووسائل التواصل الاجتماعي (Instagram وFacebook وTikTok وYouTube وما شابهها) دون أن يطلبوا إذنك مجددًا لكل استخدام. لا يجوز لهم نشر رقم هاتفك أو بريدك الإلكتروني. يمكنك سحب الموافقة في أي وقت من ملفي، علامة تبويب أعضاء الخدمات والخدمة. يوقف السحب التسويق الجديد، ولا يلزم استرجاع المواد المطبوعة أو المنشورة بالفعل. يرى Club Admins حالة موافقة كل فرد من الطاقم في شبكة الموظفين والعاملين وفي الطاقم المميز."
      },
      "help-botdee-privacy-session": {
        title: "خصوصية وجلسة BOT DEE",
        body: "توقف الخمس دقائق ينهي جلسة BOT DEE المباشرة. لا يحذف هذه المحادثة للمستخدم المسجّل أو الذكريات أو مسارات العمل. تبقى النسخ الاختيارية في ملفي → الميزات والطلبات → My BOT DEE أيضًا. يبقى الضيوف مؤقتين. لا تُنسخ محادثات Mingl إلى هنا. Enter يرسل؛ Shift+Enter يبدأ سطرًا جديدًا. الاسم والأسلوب من ملفي → My BOT DEE، وليس زرًا في المحادثة."
      },
      "help-botdee-place-search": {
        title: "اسأل BOT DEE عن أماكن FLOQR",
        body: "اسأل بكلمات بسيطة — مطاعم السوشي في Washington DC أو النوادي في DC أو نادٍ باسمه. يبحث BOT DEE فقط في أماكن FLOQR المسجّلة، وليس Google أو Yelp. النتائج تفتح Place SMARTview مضغوطًا (الاسم، نبذة قصيرة، التقييمات، رابط الصفحة العامة) مع SMARTbackground — وليس بئر صورة. Hey و Hi تحيات — ليست بحث أماكن. Miami أو let’s talk Miami يُرفق Miami Place SMARTview حتى عند ظهور النوادي. ذكر مدينة مع VIP reserV (reservations in Miami) ما زال يُرفق Place SMARTview بجانب بطاقة VIP. صور الرواد وعروض ShoutOut لا تظهر إلا إذا طلبتها. إذا لم يُدرج المكان بعد، يقول BOT DEE ذلك. Place SMARTview = نص سير العمل وSMARTbackground منشور ووسوم المكان/الموضوع. حجز طاولة في نادٍ في Milan خلال Milan Fashion Week يبدأ VIP reserV. بلا نية: البطاقة أولاً ثم جملة طبيعية (بدون تسميات داخلية للمنتج). لصق نص Place الخاص بـ BOT DEE ليس ShoutOut ولا VIP reserV. للحديث فقط: Don Papi the founder said humans like talking to bots. تبويبات أشياء للقيام بها والأمن والتنقل تعرض فقط ما نشرته FLOQR بالفعل لهذا المكان أو المدينة — الليالي والعمر واللباس والعنوان — وتبقى فارغة إن لم يُنشر شيء. City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name."
      },
      "help-botdee-page": {
        title: "BOT DEE",
        body: "تحدث مع BOT DEE في صفحة BOT DEE بكلمات بسيطة: الفعاليات والنوادي وShoutOut وMingl وRydR وBartR وFloqCAST وملفك الشخصي وجداول الطاقم وأدوات Club Admin. اضغط Enter للإرسال؛ Shift+Enter يبدأ سطرًا جديدًا. يتحدث BOT DEE كشخص (جرّب How are you?) ويبحث فقط عندما تسأل كيف تفعل شيئًا في FLOQR. إذا سجّلت الدخول، يحتفظ BOT DEE بهذه المحادثة عند التحديث أو على هاتف آخر وبعد التوقف يمكنه متابعة السجل المحفوظ. التوقف لا يحذف المحادثة. تستخدم الإجابات تصنيف حسابك. بعد تسجيل الدخول يرى BOT DEE نفس نقاط البيانات العامة المتطوع بها التي تراها (الموسيقى والطعام والسفر والهوايات وبقية Privacy datapoint sharing) — لا بريد إلكتروني ولا هاتف ولا بيانات بطاقة ولا GPS. اضغط الإعدادات تحت صندوق الدردشة للمحادثات والذكريات المحفوظة. اضغط على صورة في المحادثة لفتحها في نافذة. أغلق بـ X أو إغلاق للعودة إلى المحادثة. علامة + أعلى اليمين تفتح المحادثات المحفوظة ولا تحذفها."
      },
      "help-botdee-smartview-troubleshoot": {
        title: "استكشاف أخطاء SMARTview",
        body: "بطاقة فارغة: الحقول مخفية أو أنت محظور. فشل الحفظ: سجّل الدخول — الترجمات على الخادم. انتظار أو فشل: لغة المصدر بوسم. التعديل للمالك فقط. SMARTviews في Master Admin ما زال كتالوج المحاكاة؛ Places وYelp متوقفان. السمة تتبع Site Chrome."
      },
      "help-botdee-smartcard-sync": {
        title: "يبقى SMARTsummary متزامنًا",
        body: "عدّل SMARTsummary بلغة الملف الافتراضية. الحفظ فوري. البطاقات وSMARTview المفتوحة تتحدّث من نفس السجل. تُترجم اللغات الأخرى في الخلفية ولا تستبدل تعديلاً أحدث. إذا أخفيت الملف أو حظرت شخصًا أو حذفت الحساب تختفي البطاقات. لا يستبدل Gemini نصك."
      },
      "help-botdee-smartcard-search": {
        title: "اسأل BOT DEE من هذا الشخص",
        body: "«Who am I?» يفتح SMARTview الخاص بك. «Who is …» أو «What do you know of …» أو «What about …» مع الاسم الأول أو الأخير أو الاسم المعروض أو معرّف Mingl أو FloqR أو معرّف اجتماعي (Instagram أو TikTok أو X). المطابقة على حقول الهوية فقط — وليس السيرة أو الإعجابات أو المشروبات أو الأنواع. نتيجة واحدة تفتح بطاقة People SMARTview في الدردشة — وليس قائمة markdown أو شبكة صور. عدة نتائج تعرض SMARTcard مدمجة. الملفات الخاصة أو المحظورة أو غير المنشورة لا تُعرض — BOT DEE لا يؤكد وجود الحساب."
      },
      "help-botdee-smartcard": {
        title: "SMARTcard الأشخاص",
        body: "عندما يطابق أكثر من ملف FLOQR عام، يعرض BOT DEE بطاقات مضغوطة في الدردشة: الصورة بعرض كامل أولاً، ثم الاسم والمعرّف، ثم SMARTsummary مضغوط بلا صندوق مبطّن. اضغط لفتح SMARTview الكامل — نفس الترتيب. البطاقات تستخدم نفس الملف العام وSMARTsummary. الفتح لا يستدعي Gemini."
      },
      "help-botdee-version-smartview": {
        title: "Version SMARTview",
        body: "اكتب Ver أو Vers أو Version — لا يهم حجم الأحرف. تعرض BOT DEE بطاقة الإصدار. سؤال أطول مثل «ما إصدارك؟» يعرض هذه البطاقة أيضًا."
      },
      "help-botdee-version-smartview-status": {
        title: "حالة Version SMARTview فحص حي",
        body: "تُفحص حالة الخدمة في طلب Version هذا: Functions والحزمة قابلان للوصول وGemini مضبوط → تشغيلي؛ Functions والحزمة جاهزان لكن Gemini غير مضبوط → متدهور؛ Functions ليست في هذا الطلب → غير متاح. ليست أبداً تسمية ثابتة «لم يُتحقق». يعرض نموذج الذكاء الاصطناعي معرّف Gemini المضبوط لهذا النشر حتى إن لم يولّد هذا الدور. يمكن أن يختلف ختم الواجهة عن الخلفية؛ كلاهما مُسمّى. قد يرى Master Admin تشخيصاً إضافياً تحت التفاصيل التقنية — الضيوف لا."
      },
      "help-botdee-version-smartview-tabs": {
        title: "علامات Version SMARTview",
        body: "نظرة عامة تصف BOT DEE وتفتح التفاصيل التقنية دون مغادرة الدردشة. ما الجديد يعرض تغييرات BOT DEE وGemini الموثّقة فقط — وليس Master Admin أو أدوات مختبري بيتا أو ملاحظات منتجات FLOQR الأخرى. المساعدة تكرر أمر Ver / Vers / Version. تبديل العلامات أو توسيع التفاصيل يبقي المسودة غير المُرسلة والتمرير. البطاقة تستخدم Site Chrome لديك — لا يوجد مظهر ثانٍ."
      },
      "help-botdee-session-popout": {
        title: "نافذة Room وPlace",
        body: "عندما يفتح BOT DEE بطاقة Room SMARTview تملأ الشاشة وتحتفظ بعناصرها، ومنها انضم الآن والدعوة وخط السير. الإغلاق يعيدك فقط إلى دردشة BOT DEE هذه. يبقى حقل الكتابة أسفل الجلسة نفسها، مع الرسائل نفسها. تبقى Place SMARTview وPeople SMARTview وVersion SMARTview في المحادثة وتتحرك معها عند التمرير. اضغط Place SMARTview لتملأ البطاقة وعناصرها الشاشة، اقرأها، ثم إغلاق. الإغلاق يعيد بطاقات SMARTview هذه إلى المحادثة."
      },
      "help-botdee-room-smartview": {
        title: "Room SMARTview",
        body: "في دردشة BOT DEE قل Open Room SMARTview أو Start a group chat أو خطط لرحلة Cancun بكلام بسيط. بعد ذلك: انضم الآن أو تعيين جدول. انضم الآن يفتح جلسة أصدقاء Mingl فوراً ولا يضع بطاقة على Search. تعيين جدول هو وقت بدء room BOT DEE — وليس Shared Itinerary — ويفعّل SMARTnotification في Search لك ولأصدقاء Mingl المدعوين. ادعُ أصدقاء Mingl فقط — مضيف زائد 7 ضيوف. يمكن للضيوف الدعوة أيضاً. الانضمام ليس دفعاً ولا يفتح فاتورة مشتركة. BOT DEE لا يأخذ أرقام بطاقات أبداً. رسائل BOT DEE الخاصة تبقى خاصة. يتبع Site Chrome مظهر Appearance. تبقى الـ room المباشرة مفتوحة حتى End Room، أو نحو أربع ساعات بعد فتحها، أو إذا غاب الجميع نحو 15 دقيقة. إيقاف دردشة BOT DEE الخاصة أمر منفصل."
      },
      "help-botdee-room-smartview-invite": {
        title: "دعوة أصدقاء Mingl",
        body: "بعد Confirm (Join Now أو Set a schedule) يعرض Invite أصدقاء Mingl فقط. اضغط صديقاً أو اكتب Invite lorna — يصل Inbox كـ Review BOT DEE invite. بعد Invite sent ابقَ في غرفة BOT DEE هذه واكتب هناك — هذه الدردشة الجماعية. يفتحون Inbox Review BOT DEE invite أو Search Join Now (botdee.html?room= وليس Mingl chat). تبقى الشريحة رمادية مع Invite sent — الضغط مرة أخرى لا يرسل دعوة ثانية. هذا أمر Room SMARTview وليس VIP reserV ولا People SMARTview Invite. ليست رابط انضمام عاماً. الحد المضيف مع 7. يمكن للضيوف دعوة مزيد من أصدقاء Mingl ما لم يوقف المضيف ذلك. الانضمام ليس دفعاً. إذا كانت الشريحة أنت أو شخصاً موجوداً في الجلسة تُعلَّم هذا أنت أو موجود في هذه الجلسة ولا تُرسل دعوة ثانية."
      },
      "help-botdee-room-smartview-join": {
        title: "الانضمام إلى جلسة BOT DEE",
        body: "افتح دعوة Inbox (Review BOT DEE invite) أو Search Join Now وأنت مسجّل كصديق Mingl المُرسَل إليه. Join Now يفتح BOT DEE (botdee.html?room= وليس Mingl chat). اكتب في غرفة BOT DEE هذه — هذه دردشة مجموعة Room SMARTview. أنت وأصدقاء Mingl المدعوون تتشاركونها؛ تظهر الأسماء للأعضاء. الحساب الخطأ أو المنتهية أو الملغاة تُرفض. الانضمام إلى room ليس انضماماً إلى حساب مشترك ولا موافقة على دفع. BOT DEE لا يأخذ أرقام البطاقات أبداً."
      },
      "help-botdee-room-smartview-end": {
        title: "إنهاء Room SMARTview",
        body: "المضيف وحده يمكنه إنهاء room. الإنهاء لا يحصّل أحداً ولا يمسح دردشات الآخرين الخاصة. يجب دفع الفاتورة المشتركة غير المدفوعة أو إلغاؤها أولاً. تبقى الـ room المباشرة مفتوحة حتى End Room، أو نحو أربع ساعات بعد فتحها، أو إذا غاب الجميع نحو 15 دقيقة. إيقاف دردشة BOT DEE الخاصة ليس خروجاً من الـ room. مغادرة ضيف لا تنهي الـ room ما دام المضيف موجوداً."
      },
      "help-botdee-room-smartview-tab": {
        title: "الحساب المشترك Room SMARTview",
        body: "أولاً الموافقة. ثم أضف بنداً. أغلق بدافع واحد أو مقسّم. يُخصم فقط من الحسابات المؤكِّدة عبر FloqR Stripe. الانضمام إلى room ليس انضماماً إلى الحساب. BOT DEE لا يأخذ أرقام البطاقات أبداً. Club POS لاحقاً."
      },
      "help-botdee-room-smartview-who-pays": {
        title: "من يدفع",
        body: "اسأل Who’s paying في Room SMARTview لرؤية حالة الموافقة. لا يُخصم أحد لأن شخصاً قال buy. آخر أربعة أرقام تبقى على إيصال الدافع."
      },
      "help-botdee-room-smartview-kick": {
        title: "إزالة شخص من Room SMARTview",
        body: "المضيف فقط يخرج ضيفاً. الصديق المُزال لا يقرأ رسائل الـ room بعدها. رد النموذج لا يطرد أحداً."
      },
      "help-botdee-room-smartview-share": {
        title: "المشاركة في Room SMARTview",
        body: "Share this conversation لا ينسخ محادثتك الخاصة في BOT DEE أبداً. يعرض BOT DEE معاينة حقائق قابلة للمشاركة من هذه الرسالة، معلَّمة مؤقتة. يمكنك تعديل الحقائق أو حذفها. الملفات الشخصية وSMARTsummary تبقى خارج الـ room."
      },
      "help-botdee-room-smartview-schedule": {
        title: "انضم الآن أو عيّن جدولاً",
        body: "بعد إعداد Room SMARTview اختر انضم الآن أو تعيين جدول. انضم الآن يفتح جلسة BOT DEE فوراً ولا يضع بطاقة على Search. تعيين جدول هو وقت بدء room BOT DEE — وليس Shared Itinerary. وقت مستقبلي يفعّل SMARTnotification في Search لك ولأصدقاء Mingl المدعوين فقط. الضيوف يؤكدون RSVP حتى تصبح الـ room مباشرة؛ ثم Join Now يفتح BOT DEE (وليس Mingl chat)."
      },
      "help-botdee-room-collab": {
        title: "مشاركة حجز headless في Room SMARTview",
        body: "في Room SMARTview تظهر اختيارات المضيف لـ VIP reserV أو ShoutOut للجميع. يصوّت الأعضاء بنعم أو لا. يبقى Hold it والدفع لدى المضيف — الانضمام والتصويت ليسا دفعًا. BOT DEE لا يأخذ أرقام بطاقات أبدًا. يفتح Stripe في نافذة منبثقة."
      },
      "help-botdee-room-elect-host": {
        title: "انتخاب مضيف Room SMARTview",
        body: "أي شخص في الجلسة يمكن أن يكون مضيفًا. رشّح نفسك أو عضوًا آخر. يصبح المرشح مضيفًا عند 60٪ من الأعضاء الحاليين (تقريب لأعلى). إذا غادر المضيف، ينتخب الباقون مضيفًا جديدًا — تبقى الغرفة مفتوحة. يبقى Kick و End لدى المضيف المنتخب."
      },
      "help-botdee-smartview-review": {
        title: "مراجعة وتصحيح SMARTsummary",
        body: "يصوغ Gemini من حقول FLOQR العامة فقط — ليس عند كل عرض. إن كان واقعًا خاطئًا أخفِ الحقل أو عدّل الملخص. لا يُستبدل نصك. تعارض الملف يطلب مراجعة. بلّغ عن بطاقة خاطئة من الطبقة."
      },
      "help-botdee-smartview-chrome": {
        title: "SMARTview وSite Chrome",
        body: "يستخدم People SMARTview Site Chrome الحالي للمشاهد (Nightlife وTraditional وBlack Tiffany وWhite/Black وPurple & White وBlack & Dark Green). لا إعداد سمة ثانٍ. تغيير الكروم يحدّث البطاقة دون فقدان مسودة الدردشة."
      },
      "help-botdee-smartview-categories": {
        title: "فئات SMARTview",
        body: "أربع علامات: اجتماعي، مواعدة، طعام، رحلات قادمة. الاجتماعي يفتح على الموسيقى ثم Nightlife والرياضة والفعاليات. الوسوم فقط ما شاركته — بلا عناوين مكررة أو رحلات أو تقييمات مخترعة. الرحلات القادمة للوجهات العامة فقط."
      },
      "help-botdee-smartview-media": {
        title: "صور وفيديو SMARTview",
        body: "تستخدم البطاقة نفس الصورة الرئيسية لصفحة FLOQR العامة — أول عنصر في وسائط الملف (8 صور + فيديوهان). اضغط للصور والفيديو من تلك الخانات العامة. اسحب أو الأسهم، ثم X (أو Escape) للعودة لنفس الدردشة والمسودة."
      },
      "help-botdee-smartview-privacy": {
        title: "خصوصية SMARTview",
        body: "يعرض SMARTview فقط الحقول التي جعلتها عامة داخل FLOQR. ليس بحثًا على الويب. المواعدة تظهر بموافقة صريحة فقط. إخفاء حقل في ملفي يزيله. المحظورون لا يرون البطاقة. بلّغ عن ملخص خاطئ من الطبقة."
      },
      "help-botdee-smartview-translation": {
        title: "ترجمة SMARTview",
        body: "يُحفظ SMARTsummary بلغة الملف الافتراضية — تلك هي المصدر حتى إن لم تكن الإنجليزية. بعد الحفظ يضع FLOQR ترجمة لكل لغة أخرى في الانتظار، بما فيها الإنجليزية. يرى المشاهد الإنجليزي SMARTsummary بالإنجليزية عند اكتمال المهمة. أثناء الانتظار أو الفشل تُعرض لغة المصدر بوسم واضح — لا ترجمة قديمة كأنها الحالية."
      },
      "help-botdee-smartview-edit": {
        title: "تعديل SMARTsummary",
        body: "أنت وحدك تعدّل SMARTsummary بلغة الملف الافتراضية. الحفظ فوري. تُترجم اللغات الأخرى في الخلفية. لا يستبدل Gemini نصك. إذا تغيّر الملف العام، يطلب FLOQR المراجعة بدل الاستبدال."
      },
      "help-floqr-oidc-floqmedia": {
        title: "حساب FloqR لـ Spatial Studio",
        body: "يستخدم Spatial Studio على FloqMedia حساب FloqR الحالي. لا يوجد تسجيل FloqMedia. تبقى مسودات الضيف في متصفح FloqMedia حتى تؤكد إرفاقها بهذا الحساب. يصدر FloqR رمز تفويض لمرة واحدة (PKCE). لا تُخزَّن رموز الوصول في ملف المشروع المكاني."
      },
      "help-sinema-virtual-set": {
        title: "مجموعة Si-nema الافتراضية",
        body: "يحمّل Si-nema مشروع FloqMedia Spatial Studio الممنوح كمجموعة افتراضية. يحفظ FloqR معرّف المشروع والمراجعة المثبّتة فقط — تبقى الصور والوضعيات والشبكات والهندسة الدلالية لدى FloqMedia. أول حفظ لمشهد FloqR يبدأ نافذة 48 ساعة من ذلك الختم الزمني للخادم؛ الحفظ اللاحق لا يعيد ضبطها. بعد 48 ساعة يلزم إذن منفصل. لا يستطيع نموذج فيديو الحفاظ على هذه الهندسة بدقة."
      },
      "help-sinema-stencils": {
        title: "قوالب Si-nema",
        body: "قالب Si-nema هو مكان قمت بقياسه في Spatial Studio، محفوظ مع كاميرات مسمّاة مثل apt_bedroom.cam_bedside. انشر إذن Si-nema للمشروع، ثم اختر «حفظ كقالب Si-nema» في تبويب FloqR. يحتفظ Si-nema فقط بوسم القالب وأسماء الكاميرات والمراجعة المثبّتة. يبقى المخطط والصور والنموذج ثلاثي الأبعاد في Spatial Studio. تبقى الغرفة ذات الحجم المقدَّر موسومة بأنها مقدَّرة حتى تضيف القياسات. Si-nema في المرحلة التجريبية."
      },
      "help-sinema-cast-profile": {
        title: "ملف التمثيل الخاص بك في Si-nema",
        body: "ملف التمثيل هو صورتك الشخصية لأفلامك في Si-nema. أنت وحدك من يمكنه إنشاء ملفك. يجب أن تُظهر الصور المرجعية ملابس ضيقة. تُرفض الصور العارية أو بالملابس الداخلية. أضف طولك وأي قياسات للجسم تريدها، ووافق على استخدام صورتك، وأكّد أن عمرك 18 عامًا أو أكثر. لا يمكن تصوير ملفك إلا بعد التحقق من العمر بوثيقة هوية. يمكنك سحب موافقتك في أي وقت، فيتوقف استخدام الملف."
      },
      "help-sinema-ads-placements": {
        title: "الفواصل الإعلانية ووضع المنتجات في Si-nema",
        body: "توضع الفواصل الإعلانية فقط حيث ينتهي مشهد. يمكن أن تحتوي اللقطة على أماكن لوضع المنتجات، مثل لوحة إعلانية تمرّ بجانبها. أنت تختار، مكانًا بمكان، ما إذا كان يمكن ظهور علامة تجارية مدفوعة. المكان الذي ترفضه أو الذي لم يُبع يعرض علامة تجارية خيالية. تعرض الحلقات التي تتضمن وضعًا مدفوعًا تنويهًا في البداية وبعد كل فاصل."
      },
      "help-sinema-ad-screens": {
        title: "الشاشات في فيلمك على Si-nema",
        body: "اللوحات الإعلانية وشاحنات LED ومقطورات القهوة وWindowAds وشاشات ShoutOut وملصقات LED في قالب Si-nema هي أسطح شاشات. عندما تسمح بعلامة تجارية مدفوعة على شاشة، يُضاف الفيديو أو الصورة المعتمدة من العلامة إلى تلك الشاشة بعد تصوير اللقطة، فتظهر تمامًا كما اعتمدتها العلامة. يمكن للوحة الإعلانية الرقمية أن تبدّل حتى ثلاث علامات في المشهد الواحد. تعرض الشاشات الأخرى علامة واحدة في كل مشهد. الشاشة التي ترفضها أو التي لم تُبع تعرض علامة تجارية خيالية."
      },
      "help-botdee-privacy-assistant": {
        title: "مساعد خصوصية BOT DEE",
        body: "غيّر في ملفي ما يراه مستخدمو FLOQR الآخرون — لا يضيف BOT DEE مفتاحًا عامًا ثانيًا. إذا ربط البحث شخصًا خطأ، يمكنك الاعتراض دون تغيير ملفك. لا يعد BOT DEE بحذف الصفحة الأصلية لدى طرف ثالث."
      },
      "help-botdee-explain": {
        title: "Explain My Recommendation",
        body: "يمكن لكل توصية إظهار الأدلة وتاريخ الفحص وما إذا كان التخصيص قيد التشغيل وما إذا كان الموضع مدعومًا. يمكنك أن تطلب من BOT DEE عدم تخصيص هذا البحث."
      },
      "help-botdee-research-library": {
        title: "مكتبة بحث BOT DEE",
        body: "احفظ الأماكن والبطاقات التي سألت BOT DEE عنها. معرّف Google Place ليس نسخة من صور أو مراجعات Google. يمكنك التحديث أو الحذف. تبقى ذاكرة التخزين المرخّصة متوقفة حتى اعتماد المزود."
      },
      "help-botdee-smartview": {
        title: "عرض SMARTview الخاص بي",
        body: "عرض SMARTview يظهر بطاقة الشخص من الحقول العامة في FLOQR، مع نفس وسائط الملف العام — وليست نماذج نوادٍ أو مطاعم. تعديل SMART Summary يغيّر الملخص بلغة الملف. نماذج النوادي/المطاعم في Master Admin → Features → BOT DEE → SMARTviews. لا Places أو Yelp مباشر."
      },
      "help-botdee-memory": {
        title: "محادثات BOT DEE المحفوظة",
        body: "افتح الميزات والطلبات → BOT DEE الخاص بي لحفظ المحادثات بعد التوقف أو التصدير أو الحذف. توقف الخمس دقائق ينهي الجلسة المباشرة. إذا وافقت، يحتفظ BOT DEE بالمحادثة. لا يُحفظ الضيوف. يبقى Mingl في Mingl."
      },
      "help-botdee-knows-of-me": {
        title: "ما يعرفه BOT DEE عني",
        body: "الحقائق المحفوظة بموافقتك في الميزات والطلبات → BOT DEE الخاص بي. القائمة فارغة إذا كانت الذاكرة مغلقة أو لا توجد بيانات. صدّر أو احذف هنا. لا يخزّن BOT DEE عنوان IP. لا يُنسخ Mingl."
      },
      "help-search-settings-appearance": {
        title: "Settings في Search",
        body: "في شاشة Search، اضغط Settings لفتح Profile & Settings على تبويب Appearance — حيث يوجد Site chrome (Nightlife وTraditional وBlack Tiffany وWhite/Black وPurple & White وBlack & Dark Green). تستخدم بلاطة Settings نفس حزمة أيقونات الكروم لعلامات Search الأخرى."
      },
      "help-club-website-feed": {
        title: "موجز موقع النادي",
        body: "اعرض صفحة ناديك المنشورة على FLOQR في موقعك الخاص. اضغط «إنشاء المفتاح والروابط»، ثم الصق رمز iframe في موقعك أو أعطِ مسؤول الموقع رابط JSON أو RSS. يعرض الموجز الفعاليات القادمة ومنسقي الموسيقى والطاقم المميزين ومعرض الصور وبيانات التواصل وفق إعدادات صفحتك العامة. لا تظهر صور الطاقم إلا بعد تأكيد الموافقة على الصور. إنشاء مفتاح جديد يعطّل الروابط القديمة، بما فيها روابط جدول الطاقم."
      },
      "help-featured-staff": {
        title: "طاقم الخدمة المميز",
        body: "حدّد أفراد الطاقم الذين تريدهم في صفحة النادي العامة. لكل شخص، اضغط على إحدى صوره في FLOQR أو اختر «رفع من الكمبيوتر». يمكنك تغيير الدور الظاهر تحت اسمه. اضغط «Save Public Profile» للنشر. قبل نشر الصور، احصل على موافقة كل شخص وحدّد مربع الموافقة على الصور."
      },
      "help-shoutout-recommendations": {
        title: "توصيات ShoutOut",
        body: "اختر أسلوبًا ونوع المناسبة، ثم اضغط «Improve My ShoutOut» للحصول على أفكار تناسب القالب وحجم الشاشة. اضغط على أي فكرة لوضعها في رسالتك، ثم عدّلها إن شئت. يعيد «Use Past ShoutOut» إحدى رسائلك السابقة."
      },
      "help-ai-recommendations": {
        title: "توصيات الذكاء الاصطناعي",
        body: "أفكار مكتوبة لك بناءً على المكان ونوع المناسبة ومسودتك وملفك الشخصي. كل فكرة تناسب مسبقًا عدد الأسطر والأحرف في الشاشة التي اخترتها. اضغط على واحدة لاستخدامها."
      },
      "help-trending-shoutouts": {
        title: "ShoutOuts الرائجة",
        body: "ShoutOuts شائعة وافقت عليها FLOQR، مع تقديم ما يناسب موسيقى هذا المكان أولًا. اضغط على واحدة لاستخدامها."
      },
      "help-generic-shoutouts": {
        title: "ShoutOuts عامة",
        body: "أفكار جاهزة للمناسبات الشائعة مثل أعياد الميلاد والاحتفالات. اضغط على واحدة لاستخدامها، ثم اجعلها خاصة بك."
      },
      "help-beta-tester": {
        title: "الاختبار التجريبي",
        body: "أحيانًا تدعو FLOQR الزوار لتجربة ميزات جديدة مبكرًا. إذا فتحت الرابط من البريد، سجّل الدخول مرة واحدة في FLOQR — ستعود هنا مع الدعوة. تصل الدعوة إلى الوارد؛ افتحها وأنت مسجّل الدخول بنفس الحساب. اقرأ اتفاقية اختبار بيتا لـ FloqR (ضمان الجودة / لم يُكمل اختبار قبول المستخدم، كما هو)، وفعّل المربعين الإلزاميين (الاتفاقية وإخلاء مسؤولية معاملات الحجز)، ثم اضغط أوافق وأنضم إلى النسخة التجريبية. سترى تأكيدًا واضحًا للانضمام وتسجيل الموافقة. يظهر في البحث فقط الميزات التي اختارتها FLOQR لك بتصنيف بيتا. قد تتغير أو تُوقف أثناء الاختبار. تنتهي الدعوات بعد 7 أيام وتعمل فقط لحساب المستلم."
      },
      "help-beta-booking-disclaimer": {
        title: "إخلاء مسؤولية معاملات الحجز",
        body: "كمختبر بيتا لـ FloqR، تقبل أن عكس المدفوعات صعب أثناء مرحلة البيتا. مبيعات التذاكر وحجوزات الطاولات ودخول VIP والمدفوعات الأخرى على ميزات البيتا نهائية وغير قابلة للاسترداد من FloqMedia. تشارك على مسؤوليتك. تُحل نزاعات الدخول أو الدفع مع المكان أو معالج الدفع (مثل Stripe أو Papi أو Social OS)."
      },
      "help-floqr-inbox-rules": {
        title: "FloqR Inbox",
        body: "يحفظ FloqR Inbox رسائل System Messages ورسائل الدعم الداخلية. تُحمَّل القائمة أولاً لتظهر رسائلك بسرعة. اضغط زر New Message العائم للكتابة — اكتب اسمًا أو @username للعثور على مستلم مسموح (Club Admin أو CSR أو طاقم معتمد). محادثة patron-إلى-patron تبقى في Mingl بعد Mingl متبادل. فتح دعوة وردية لا يؤكدها — راجع ثم Approve selected في Work Calendar."
      },
      "help-location-search": {
        title: "البحث حسب الموقع",
        body: "يعرض FLOQR الفعاليات والنوادي الأقرب إليك أولاً، ثم حسب الاسم. إذا سمحت بذلك، يستخدم موقع هاتفك أو متصفحك (GPS)؛ وإلا فإنه يقدّر مدينتك من اتصالك بالإنترنت (IP). اكتب مكاناً، مثل نوادي في موناكو، للبحث في مكان آخر — وستبدأ النتائج هناك أيضاً بالأقرب إليك. يمكنك إيقاف الوصول إلى الموقع من إعدادات المتصفح أو الهاتف."
      },
      "help-welcome": {
        title: "مرحباً بك في FLOQR",
        body: "سجّل الدخول عبر Google أو Microsoft أو Facebook أو بكلمة مرور لمرة واحدة (OTP). رمز OTP هو رمز قصير يرسله FLOQR إلى بريدك الإلكتروني أو عبر WhatsApp (عالمياً) أو عبر SMS (لأرقام الولايات المتحدة وكندا فقط). اكتب الرمز خلال دقائق قليلة لتسجيل الدخول، دون الحاجة إلى تذكّر كلمة مرور. كل رمز يعمل مرة واحدة فقط. لا تشارك رمزك مع أي شخص."
      },
      "help-ad-campaigns": {
        title: "حملات إعلانية",
        body: "انشر صورة منشور دعائي أو فيديو حتى 30 ثانية لنشاطك التجاري أو ناديك أو مجموعة الترويج أو خدمتك (DJ، مصوّر، مروّج، FloqQ). اختر Inline (45$ / 7 أيام — شاشة تحميل البحث وشاشات الميزات) أو Mingl Gist (25$ / 7 أيام — القصص)، ومدة العرض ومن يجب أن يراه (العمر، الجنس، المدن، الاهتمامات). ادفع بالبطاقة أو باشتراك شهري؛ ويمكن للحسابات المعتمدة الدفع بفاتورة. تراجع FLOQR كل إعلان مدفوع قبل عرضه، وتُسترد قيمة الإعلانات المرفوضة. تعرض إعلاناتي الحالة والمشاهدات والنقرات وفاتورتك."
      },
      "help-completed-shoutouts": {
        title: "ShoutOuts المكتملة",
        body: "ShoutOuts المكتملة هي المعتمدة من النادي (والمنتهية) لسجلاتك. تنقل الأرشفة ShoutOut من المكتملة إلى Archive مع نص ووسائط مضغوطة (إن وُجدت). إعادة الاستخدام تفتح Search بنفس النص. يظهر حفظ كقالب فقط عندما تكون خلفية القالب قابلة للتعديل (IsModifiable). تبقى الإيصالات المدفوعة في FloqR Inbox."
      },
      "help-archived-shoutouts": {
        title: "ShoutOuts المؤرشفة",
        body: "يخزّن Archive نسخة مضغوطة من نص ووسائط ShoutOut المكتمل (إن وُجدت وسائط) في تخزين Firebase منخفض التكلفة ويزيله من المكتملة. افتح Archive في أي وقت. تعمل إعادة الاستخدام أيضاً من Archive."
      },
      "botdee-ask-floqr": {
        title: "اسأل FloqR مع BOT DEE",
        body: "اسأل FloqR مع BOT DEE — اضغط على العلامة المتحركة أو انتظر المطالبة، ثم اكتب ما تريد بكلمات عادية. المنتجات: Mingl، RydR، BartR، ShoutOut، FloqCAST (نجمة مشهورة)، الأندية. الأهداف: قُل “أريد أن أتمكن من…” (مثلاً أن أصبح Club Admin) أو “make me a superstar” للخطوات والروابط."
      },
      "help-soccer-jersey": {
        title: "قميص كرة القدم ShoutOut",
        body: "ابحث عن كرة القدم، القميص، أو دولة/نادي (تنزانيا، تشيلسي). كل بطاقة مجموعة الصور هي الخلفية LED التي ستراها على ShoutOut — كرة القدم · القميص · الدولة أو النادي. المقاسات 96×48، 64×48، 64×32. الاسم وعلامة من حرفين فوق المجموعة؛ الأرقام تبقى في مركز التوسيط."
      },
      "help-floqcast": {
        title: "اصنع لي FloqCAST / نجمة مشهورة",
        body: "اختر مكانًا → معاينة الكاميرا الخاصة → دفع 20 دولارًا (نافذة منبثقة Stripe) → موافقة Club Admin في قائمة FloqCAST → Go live على لوح FloqCAST. مثل ShoutOut، ولكن فيديو مباشر. روابط المعاينة تستخدم رموزًا سرية بحيث لا يمكن التخمين منها من عنوان URL للنادي."
      },
      "help-floqcast-choose-venue": {
        title: "اختر مكان FloqCAST",
        body: "Search or choose a venue. The first four clubs are the nearest FloqCAST venues (GPS / localization). Cards show screen size and whether sound is supported. Type a club or event name to find more. Only clubs with FloqCAST enabled appear here."
      },
      "help-shoutout-choose-venue": {
        title: "Choose a ShoutOut venue",
        body: "Search or choose a FLOQR club for your ShoutOut. The first four are nearest (GPS). Cards show LED display sizes supported and whether patrons can create custom ShoutOuts. Select a venue to continue to templates."
      },
      "help-shoutout-headless-smartview": {
        title: "ShoutOut SMARTpreview",
        body: "عندما ترمي ShoutOut في دردشة BOT DEE يستخدم BOT DEE قائمة حقول ذلك القالب. سياق الدردشة يملأ المكان ونص الـ shoutout والأسماء والأرقام. يسأل BOT DEE فقط عن الحقول المطلوبة الناقصة واحداً تلو الآخر — بلا جملة سحرية. Traditional يحتاج مكاناً ونص shoutout. عندما تكتمل القائمة يكون ShoutOut SMARTpreview جاهزاً؛ أجب throw it (أو skip extras) للإرسال. @handle اختياري على Traditional. الصورة والقميص وFootball Intro وHeist name-only وBaller's Alert لها حقولها؛ لوحات الصور ما زالت عبر compose. طلب FloqR أو طرف ثالث دفعة واحدة ما زال يرسل المكان ونص اللافتة والإضافات الاختيارية في طلب واحد."
      },
      "help-botdee-headless-vip": {
        title: "VIP reserV من محادثة BOT DEE",
        body: "قل VIP reserV أو hold a VIP table at Aurelia في BOT DEE. اذكر النادي والليلة والطاولة أو المنطقة. Mezzanine منطقة — BOT DEE يعرض V1–V4 وAURELIA SUITE. ثم hold it وI agree لـ Terms وادفع إن لزم عربون. BOT DEE لا يأخذ أرقام البطاقات. الانضمام إلى Room SMARTview ليس دفعاً."
      },
      "help-features-smartview": {
        title: "Features SMARTview",
        body: "Features SMARTview هو كتالوج منتجات BOT-DEE وMingl وShoutOut وRydR وfloqCast وVIP reserV وSi-nema وSi-tube. افتح نظرة عامة أو ما الجديد أو رحلة الميزة أو كل الميزات أو قريبًا أو السابق/Retired. تبقى الحالة Production, Testing, Beta, or In development حتى يثبت التوفر. ما الجديد يبقى فارغًا حتى يوافق مراجع على إصدار موثّق. هذا ليس Room SMARTview وليس Version SMARTview. لا تُعامل الخطط كأنها أُطلقت. تفتح صفحة الكتالوج دون تسجيل الدخول من البحث. Close يغلق ورقة تفاصيل المنتج."
      },
      "help-features-smartview-status": {
        title: "Production, Testing, Beta, In development",
        body: "يعرض Features SMARTview الحالة Production, Testing, Beta, or In development عندما لم تُفحص الأعلام الحية أو طرح Pages أو تواريخ توفر الـ patron. Merged on وقت دمج طلب سحب، وليس Available since. Released يظهر فقط مع دليل نشر أو توفر. صفوف SAMPLE وادّعاءات المحادثة ليست إثباتًا لإصدار حي."
      },
      "help-features-smartview-botdee": {
        title: "اسأل BOT DEE عن منتج",
        body: "في BOT DEE قل What can Mingl do, What can RydR do, What can floqCast do أو What changed in ShoutOut أو What is coming to Si-nema أو When was VIP reserV implemented. يجيب BOT DEE من كتالوج Features مع استشهادات. يعترف بـ Production, Testing, Beta, or In development ولن يعامل خطة كأنها أُطلقت. اكتب Ver لـ Version SMARTview. اكتب Open Room SMARTview لغرفة مشتركة. تلك بطاقات مختلفة."
      },
      "help-vip-book-table": {
        title: "حجز طاولة VIP (VIP reserV)",
        body: "VIP reserV يعرض خريطة القاعة ويحجز الطاولات. افتح VIP reserV من البحث، اختر Decades أو Lima Twist Club وليلة، اضغط طاولة خضراء، احجز 30 دقيقة، اقبل الشروط وادفع العربون عبر FloqR Stripe. البارات وDJ غير قابلة للحجز. في Aurelia استخدم Explore 3D walk-through للقاعة التفاعلية (الحجز يبقى على خريطة 2D)."
      },
      "help-vip-choose-venue": {
        title: "اختر مكان VIP reserV",
        body: "Only clubs subscribed to VIP reserV appear here. The first four are nearest (GPS). Cards show open days, minimum deposit, dress code, and age. Search by name, city, or genre, then Select venue to open that club’s floor map and night picker."
      },
      "help-vip-floor-map": {
        title: "VIP reserV floor map",
        body: "Green = available, amber = held, red = booked, grey = not bookable, blue = DJ booth. On phones the map opens on one area with chips to jump; pinch and pan; targets are at least 44px. Area names are club-editable; printed table labels stay as drawn. لدى Decades وLima Twist Club وAurelia خطة 2D منشورة؛ Aurelia توفر أيضاً Explore 3D walk-through."
      },
      "help-become-club-admin": {
        title: "كن Club Admin",
        body: "اطلب الوصول إلى Club Admin، ثم الحصول على موافقة المكان."
      },
      "help-become-dj": {
        title: "أصبح DJ",
        body: "اختر DJ كدور الخدمة الخاص بك وارتبط بالأندية."
      },
      "help-become-promoter": {
        title: "أصبح Promoter",
        body: "اطلب الوصول إلى Promoter لقوائم الضيوف والحملات."
      },
      "help-role-profiles": {
        title: "نظرة عامة على ملفات الأدوار",
        body: "شاهد كيف تعمل أدوار Club Admin وDJ وPromoter ودوام الضيافة."
      },
      "help-staff-scheduling": {
        title: "التقويم والجدولة",
        body: "يعرض تقويم Club Admin الحالات المسودة (بنفسجي)، المعلقة (كهرماني)، المؤكدة (أخضر)، والبطاقات المفتوحة / غير المملوءة — كل منها مع حالة مكتوبة، وليس اللون فقط. الجدول هو شبكة الأشخاص × الأيام للمسودات / النشر. تعود Website ingest / publicVenueCalendar بالمهام المؤكدة فقط. يتم عرض علامة مدفوع هذا الشهر باللون الأخضر لـ Club Admins عندما تكون staffSchedulingPaid=1."
      },
      "help-club-notification-subscriptions": {
        title: "اشتراكات الإشعارات لنادي SMS وWhatsApp",
        body: "Club Admin → الإشعارات: Send test alert يستخدم المربعات المؤشرة حاليًا. داخل التطبيق (والإشعارات الفورية) يكتب رسالة نظام في FloqR Inbox. البريد الإلكتروني يستخدم عناوين مديري النادي. SMS و WhatsApp لا تزال بحاجة إلى اشتراك مدفوع بالإضافة إلى هاتف تنبيه E.164. الحبة الخضراء = اشتراك Firebase 1 (حزمة مسبقة الدفع بقيمة 10 دولارات)؛ الأحمر = 0. إذا أعاد Send test alert Authentication Error - invalid username، يجب أن يكون سر Firebase TWILIO_ACCOUNT_SID هو SID الحساب الذي يبدأ بـ AC (34 حرفًا) من console.twilio.com — وليس رمز المصادقة ولا مفتاح API (SK)."
      },
      "help-club-sms-notification": {
        title: "اشتراك إشعارات SMS",
        body: "الحبة SMS خضراء عندما يكون Firebase smsSubscribed 1 (حزمة مسبقة الدفع بقيمة 10 دولارات، 466 رصيدًا، ليست شهرية أو سنوية). الأحمر/يومض يعني 0 — افتح ؟ واضغط على Subscribe $10. الأرصدة المتبقية وآخر تاريخ دفع موجودان في هذه المساعدة. قم بإلغاء تحديد SMS وحفظ للإيقاف المؤقت للتنبيهات دون فقدان الحزمة المدفوعة."
      },
      "help-club-whatsapp-notification": {
        title: "اشتراك إشعارات WhatsApp",
        body: "حبّة WhatsApp تكون خضراء عندما يكون Firebase whatsappSubscribed 1 (حزمة مدفوعة مسبقًا $10، 233 رصيد، ليست شهرية أو سنوية). الأحمر / الوميض يعني 0 — افتح ? واضغط Subscribe $10. الأرصدة المتبقية وتاريخ الدفع الأخير موجودان في هذه المساعدة. قم بإلغاء تحديد WhatsApp وحفظ لإيقاف التنبيهات دون فقدان الحزمة المدفوعة."
      },
      "help-schedule-message-templates": {
        title: "جدول نماذج الرسائل",
        body: "Club Admin → الإشعارات → Message templates. هذه رسائل النظام (Inbox / البريد الإلكتروني / SMS / WhatsApp)، ليست ShoutOut. حرر العنوان والنص لـ New shift needs confirmation، تحديث الجدول، تأكيد الوردية، ورفض الوردية. العناصر النائبة: {club} {role} {when} {link} {worker}. صندوق وارد العامل يستخدم Review & confirm shift — أبدًا Open Related ShoutOut."
      },
      "help-schedule-confirm": {
        title: "تأكيد الورديات المخصصة",
        body: "Inbox / البريد الإلكتروني / روابط SMS تفتح Work Calendar. انظر لكل مهمة معلقة، ضع علامة عليها (أو Select all)، ثم Approve selected. فتح الرابط لا يؤكد. فقط عضو الخدمة المخصص يمكنه الموافقة — Club Admin لا يمكنه التأكيد نيابة عنه."
      },
      "help-template-catalog-report": {
        title: "تقرير كتالوج النماذج",
        body: "يسرد كل نوع قالب ShoutOut وأي أحجام LED يدعمه (Is96x48، Is64x48، Is64x32). يقدم المكان قالبًا فقط عندما يكون واحد على الأقل من هذه العلامات 1 وعلامة VenueSupports* المطابقة 1. قوالب عيد الميلاد / الوسائط المقسمة هي 1 على 96×48 و64×48 و64×32. 96×48 عبارة عن 3 أسطر جنبًا إلى جنب؛ 64×48 و64×32 يقومان بتكرار الصورة ثم التحية المكونة من 3 أسطر مع بطاقة FLOQR + معرف."
      },
      "help-club-display-screens": {
        title: "شاشات العرض FLOQR",
        body: "مخازن clubLocations Firebase تحفظ VenueSupports96x48 وVenueSupports64x48 وVenueSupports64x32 كـ 0 أو 1. القوالب تحفظ Is96x48 وIs64x48 و8 بنفس الطريقة. يسرد المكان قالبًا فقط عندما تكون إحدى الأزواج 1 على الأقل. تظل عناوين Xibo URL على display.html?location=id وdisplay2.html?location=id — حجم الشاشة غير موجود في URL. يتم تقديم عيد الميلاد بجميع الأحجام الثلاثة (3 أسطر جنبًا إلى جنب على 96×48؛ تكرار الصورة/التحية على 64×48 و64×32). القالب الأساسي هو display.html. القالب الثانوي هو display2.html."
      },
      "help-donpapi-led-wall": {
        title: "جدار LED DonPapi ShoutOut",
        body: "يتم حمل كبار الشخصيات بواسطة العاملين في الباص على الحائط LED المحمول — يُرفع في الهواء أمام الزبائن مع رسالة التحية على الشاشة الوسطى (اسم النادي في الأعلى، إطار متوهج أبيض على شكل متموّج). تبقى شاشات الطاولة LED (64×32) وجدران البورتريه (960×1900) للمحتويات الأخرى."
      },
      "help-staff-week-calendar": {
        title: "الجدول الزمني",
        body: "الجدول الزمني 5 هو شبكة أشخاص × أيام الأسبوع. 4 يغلق المحرر باستخدام 0. إنشاء مسودات، 1 حتى يؤكد العمال ما هو معلق حتى يُؤكد، 3 للحذف الجماعي، و2 لوضع الورديات المنشورة على موقع النادي. نافذة الورديات الافتراضية = وقت فتح النادي − ساعتان مروراً بالإغلاق + ساعة واحدة."
      },
      "help-staff-schedule-user-guide": {
        title: "دليل مستخدم جدولة الموظفين",
        body: "افتح ؟ بجانب الجدول الزمني على 2 الجدولة. أنشئ مسودات الورديات، 0 حتى يؤكد العمال ما هو معلق→مؤكد، ثم 1 لحذف عدة ورديات مرة واحدة. مثال: جميع مسودات يوم الأربعاء بالإضافة إلى شريحة يوم الخميس المؤكدة."
      },
      "help-create-publish-schedule": {
        title: "إنشاء ونشر جدول الموظفين",
        body: "أضف نوبات مسودة على شبكة الأشخاص × الأيام، راجع البطاقات، ثم Publish schedule. يجب على العمال التأكيد قبل أن تصبح النوبة مؤكدة. BOT DEE: create a schedule، publish schedule، how to schedule staff."
      },
      "help-multi-delete-shifts": {
        title: "حذف عدة نوبات مجدولة أو مسودة",
        body: "Select shifts، اخلط رؤوس الأيام والبطاقات، ثم Delete selected. مثال: جميع مسودات يوم الأربعاء بالإضافة إلى نوبة مؤكدة واحدة يوم الخميس."
      },
      "help-staff-worksheet": {
        title: "ورقة العمل - تقويم الموظفين الأسبوعي",
        body: "الأعضاء المنتخبون يفتحون Work Calendar في الإعدادات. روابط التأكيد Inbox / البريد الإلكتروني / SMS تصل هنا. راجع المهام المعلقة، ضع علامة على كل نوبة (أو Select all)، ثم Approve selected — فتح الرسالة لا يؤكد. تظهر شبكة الأسبوع نوبات الزملاء المنشورة. تبقى المسودات في Club Admin."
      },
      "help-service-members": {
        title: "Services & Service Members",
        body: "يبدأ الجميع كـ patron FLOQR. في My Profile & Settings اضغط Elect to become a service member واختر الدور والأندية وأرسل في أسفل الصفحة.\n\nدليل قوالب الملف — تبقى الملفات الاجتماعية للـ patron في الوسائط العامة.\n\nموافقة Club Admin — Club Admin → Employee/Workers → Pending Worker Requests، أو مراجعة واختيار على هذا التبويب."
      },
      "help-venue-website-ingest": {
        title: "استيراد موقع النادي (API، RSS، iframe)",
        body: "Club Admin → الجدولة → Website ingest. إنشاء سرّي (يُعرض مرة واحدة فقط؛ يُخزن مجرد هاش). استدعاء الورديات المنشورة للموظفين على الموقع الرسمي للنادي باستخدام JSON (?format=json&dataset=schedule|hours|profile|all)، أو RSS، أو كود iframe. المسودات، البريد الإلكتروني للموظفين، والهاتف لا تُدرج أبداً. قم بتدوير السر إذا تسرب."
      },
      "help-venue-hours-calendar": {
        title: "ساعات فتح المكان",
        body: "في الملف العام للنادي، اضبط ساعات الفتح/الإغلاق الأسبوعية الافتراضية، ثم أضف تجاوزات للفترات الخاصة دون فقدان الافتراضي. تُظهر صفحة النادي العامة شبكة أسبوعية من الأحد إلى السبت مع نطاق التواريخ (مثلاً الأحد 9 – السبت 15، أغسطس 2026) وتلوين التقويم. تُدرج قائمة العطلات الرسمية القادمة ساعات الفتح والإغلاق وتوضح متى تختلف عن أيام الأسبوع المعتادة. يستخدم جدول الموظفين ساعات من الفتح − ساعتين إلى الإغلاق + ساعة. يمكن لقائمة الضيوف اقتراح الليالي المفتوحة."
      },
      "help-club-admin-affiliation": {
        title: "Club Admin تعيين المكان",
        body: "Club Admin يفتح فقط مركز قيادة المكان للنادي الذي يتم تعيينه له. فتح admin.html بدون مكان لم يعد يحدد Zebbies افتراضياً. حسابات العرض temp_clubadmin_N@floqr-demo.com تتطابق مع temp-democlub-N. المطالبين الذين لم يتم تعيينهم يطلبون التعيين من Master Admin."
      },
      "help-venue-command-center": {
        title: "مركز قيادة المنشأة",
        body: "الموافقة على ShoutOuts، ومراجعة أداء المكان، وتسوية نشاط الحساب لهذا الموقع."
      },
      "help-general-notifications": {
        title: "الإشعارات العامة",
        body: "رسائل نظام SOS2FA وغيرها من FloqR تتبع هذه العلامات كما هو محدد في سجل المستخدم الخاص بك. الأماكن أو أعضاء الخدمة المستقلين المحددين بحاجة للاشتراك في خدمات Twilio المدفوعة SMS/WhatsApp"
      },
      "help-do-not-sell": {
        title: "عدم البيع أو المشاركة",
        body: "فعّل هذا لإيقاف التخصيص عبر وسوم الملف. إعلانات عامة/منزلية قد تظهر. Global Privacy Control (GPC) يفعّل هذا تلقائياً. راجع سياسة الخصوصية (CCPA / CPRA)."
      },
      "help-app-language": {
        title: "لغة التطبيق",
        body: "زائر جديد بموقع إنترنت في إسبانيا يبدأ FloqR بالإسبانية، ويُضبط Preferred Language على Spanish. البلدان المعيَّنة الأخرى تتبع القاعدة نفسها (عنوان IP فرنسي يبدأ بالفرنسية). بعد الزيارة الأولى يفوز هذا الإعداد ولغة الملف الشخصي المحفوظة. غيّرها في أي وقت من My Profile → Language Settings. اللغات غير المدعومة تبقى بالإنجليزية. لتصحيح الصياغة للجميع يستخدم Master Admin Translation Overrides."
      },
      "help-chrome-scheme": {
        title: "سمة الموقع",
        body: "تجريبي: بدّل موقع FLOQR بالكامل بين Nightlife (نيون) وTraditional (فحمي / أبيض) وBlack Tiffany (أسود + تيفاني) وWhite/Black وPurple & White (بنفسجي/مرجاني) وBlack & Dark Green (أسود + أخضر غابات). تتغير الألوان والبطاقات وشعار FloqR والكروم معاً. isSiteChrome: 0 Nightlife، 1 Traditional، 2 Black Tiffany، 3 White/Black، 4 Purple & White، 5 Black & Dark Green. المفتاح في My Profile → Appearance → Site chrome."
      },
      "help-chrome-audit": {
        title: "Site chrome audit",
        body: "Master Admin only. After you switch Site chrome under My Profile → Appearance, FLOQR records each page you open and checks whether html[data-floqr-chrome] matches your choice (pass/fail). Open Master Admin → Diagnostics → Manual Feature Tests → Site chrome audit → Read Site chrome audit. If receipts stay on Nightlife, Copy chrome fix prompt and give it to Codex."
      },
      "help-my-profile": {
        title: "الملف والإعدادات",
        body: "أدِر ملفك وMy Privacy وإشعارات AI وقوالب ShoutOut والوسائط العامة وShoutOuts وقوائم الضيوف وFloqR Inbox وMingl. افتح الملف والإعدادات للأدوار وأدوات البائع وخيارات الحساب."
      },
      "help-profile-account-type": {
        title: "نوع الحساب",
        body: "شخصي هو حساب FloqR الافتراضي للزائر. اختر أعمال فقط إذا كنت تحتاج حملات إعلانية (إعلانات Inline أو Mingl Gist التي يجب أن يوافق عليها Master Admin). تبقى زائرًا في الحالتين. أعمال يظهر حقل اسم النشاط التجاري وعلامة تبويب الحملات."
      },
      "help-profile-height": {
        title: "الطول",
        body: "اختر ft أو m أولاً ثم أدخل طولك بهذه الوحدة. الأقدام: 6'0\". الأمتار: 1.78. الخلط ممنوع — لا يُحفظ 1.78 كـ ft ولا 6'0\" كـ m. الولايات المتحدة تبدأ بـ ft. كل البلدان الأخرى وموقع الإنترنت غير الأمريكي بـ m. يمكنك تبديل الوحدة."
      },
      "help-profile-country": {
        title: "البلد",
        body: "اختر بلدك من القائمة. الولايات المتحدة أولاً ثم كندا ثم الأسواق المميزة ثم بقية البلدان. القائمة مضمّنة في الصفحة حتى يفتح الملف الشخصي بسرعة. البلد يضبط رمز الجوّال (+1 للولايات المتحدة) ووحدة الطول وZIP أو الرمز البريدي لعنوان التاكسي."
      },
      "help-profile-mobile": {
        title: "الجوّال",
        body: "الجوال مطلوب. يتعرّف FLOQR عليك بهذا الرقم — جوال واحد يعني حسابًا واحدًا. تملأ الدولة رمز الاتصال، مثل (+1) للولايات المتحدة. أدخل بقية الرقم فقط. نخزّنه بالصيغة الدولية (E.164) ليصلك SMS و WhatsApp. إذا كان الرقم على دخول FLOQR آخر فستُطلب منك استخدام ذلك الحساب بدل إنشاء حساب ثانٍ."
      },
      "help-taxi-pickup-address": {
        title: "عنوان التقاط سيارة الأجرة",
        body: "يحتاج RydR رقم الشارع واسم الشارع والمدينة والولاية أو المقاطعة (للبلدان المذكورة) وZIP أو الرمز البريدي. سكان الولايات المتحدة يدخلون ZIP (12345 أو 12345-6789). كندا والبلدان الأخرى أو موقع إنترنت خارج الولايات المتحدة تستخدم رمزاً بريدياً. تملأ FLOQR التسمية من بلد الملف وIP. العنوان يبقى خاصاً — ليس نقطة Mingl عامة."
      },
      "help-floqr-handle": {
        title: "معرّف FloqR / Mingl",
        body: "معرّف FloqR / Mingl: أحرف وأرقام وشرطات سفلية (_) وشرطات (-) فقط. بدون مسافات أو إيموجي أو رموز أخرى. يظهر كـ @your_handle في الملفات العامة."
      },
      "help-prior-travels": {
        title: "رحلات سابقة (مدينة أو بلد)",
        body: "أدرج مدناً أو بلداناً زرتها، مفصولة بفواصل (برشلونة، ميامي، إسبانيا). أسماء أماكن حقيقية — تقترح FLOQR الإملاء من كتالوج ثم Google AI Studio (Gemini) عند تسجيل الدخول. هذه نقطة بيانات سفر Mingl العامة إذا فعّلتها في الخصوصية."
      },
      "help-future-travel": {
        title: "وجهة السفر القادمة (مدينة أو بلد)",
        body: "أدرج مدناً أو بلداناً تريد زيارتها لاحقاً، مفصولة بفواصل (لشبونة، اليابان). مدينة أو بلد، وليس نادياً أو حياً. تقترح FLOQR الإملاء القياسي. إذا كان السفر عاماً في الخصوصية، يمكن لـ BOT DEE استخدام هذه الوجهات كما تستخدم الرحلات السابقة."
      },
      "help-onboarding": {
        title: "الإعداد",
        body: "إعداد الرعاة / أعضائها في الخدمة — طلب Club Admin، DJ، Promoter، أو الوصول للضيافة. يمكن أيضًا لـ Master Admin إعداد الأماكن."
      },
      "help-mingl-search": {
        title: "حول بحث Mingl",
        body: "ابحث في الملفات الشخصية العامة حسب الاهتمامات المشتركة، أسلوب الحياة، الموسيقى، السفر، الطعام، الفعاليات، السيارات، المدينة، اسم المستخدم، أو من ترغب في مقابلتهم."
      },
      "help-default-template": {
        title: "القالب الافتراضي",
        body: "كلاسيكي أسود وأبيض Traditional مجاني. تُظهر البطاقة معاينة LED حقيقية بحجم الشاشة الأساسي للمكان (الاسم والأبعاد في الأعلى؛ الوصف والوسوم في الأسفل). اضغط استخدام لفتح المحرر. ابحث أعلاه عن القوالب العامة والمعتمدة من النادي والشخصية بالاسم أو الوصف أو الوسوم أو الشهرة."
      },
      "help-botdee-template-search": {
        title: "بحث القوالب",
        body: "استخدم حقل العدسة (نفس تصميم Search) للعثور على القوالب بالاسم أو الوصف أو الوسوم أو الرياضة أو VIP أو الوسائط أو الشهرة. تشمل النتائج قوالب FLOQR الرسمية وخلفيات النادي المعتمدة وخلفياتك الشخصية. كل بطاقة معاينة LED حقيقية بالحجم الأساسي — استخدام هو الإجراء الوحيد."
      },
      "help-football-intro": {
        title: "Football Intro",
        body: "مقدمة ملعب مدتها 20 ثانية لأربعة لاعبين مقابل 30 دولارًا، متاحة في Zebbies Garden DC وHeist Washington DC وAurelia. اكتب «Football Intro» في البحث، واختر أحد هذه الأماكن، ثم ارفع أربع صور لديك إذن باستخدامها. على شاشات 96×48 فقط."
      },
      "help-tengo-muchos-dolares": {
        title: "Tengo muchos dólares",
        body: "حصري لـ Heist Washington DC مقابل 30 دولارًا. تظهر رسالتك أمام غرفة الخزنة لمدة 5 ثوانٍ؛ ثم ينفجر باب الخزنة وتتطاير أوراق المئة دولار خلف نصك لمدة 10 ثوانٍ. في النهاية تعرض الشاشة شعار HEIST فوق Washington DC ثم يتكرر العرض. اكتب «Tengo muchos dólares» في البحث، ثم أدخل اسمًا فقط أو اختر @معرّف Instagram / Mingl (14 حرفًا كحد أقصى). تعرض الشاشة الاسم ثم تكتب «Tengo muchos dólares... I just did a heist!» حرفًا حرفًا. على شاشات 96×48 فقط."
      },
      "help-shiloh": {
        title: "Shiloh",
        body: "حصري في Aurelia مقابل 30 $. تجلس القطة Shiloh على يسار الشاشة ويتوهّج ShoutOut الخاص بك باللون الأبيض على الجانب الداكن بجانبها. الرموز التعبيرية مرحّب بها. اكتب «Shiloh» في البحث، واكتب حتى ثلاثة أسطر قصيرة، وأضف @اسمك إن أردت. يُعرض على أحجام الشاشات المتوفرة في Aurelia."
      },
      "help-black-card": {
        title: "Black Card (retired)",
        body: "Black Card was removed from the ShoutOut catalog. Use Baller's Alert instead — $100 with your face under the warrior helmet, optional company (max 18, UPPERCASE)."
      },
      "help-ballers-alert": {
        title: "Baller's Alert",
        body: "$100 Baller's Alert — بطاقة Baller's Express BUSINESS المعدنية مع وجهك تحت الخوذة. ارفع صورة أو التقطها. يعزل Gemini الشخص (حواف تقريبية)؛ ثم كبّر/ضع الوجه. الخوذة والإطار والشريحة تبقى. الشركة اختيارية (حد أقصى 18، أحرف كبيرة؛ الإعداد WE'RE OUTSIDE LLC). Valid Thru 12/50."
      },
      "help-classic-halloween": {
        title: "Classic Halloween",
        body: "Classic Halloween مقابل $15، في كل النوادي. لوحة ShoutOut الكلاسيكية بثلاثة أسطر على مقبرة مضاءة بالقمر مع فوانيس اليقطين، والرموز التعبيرية مرحّب بها. في نهاية كل دورة، تنطلق أشباح بيضاء من قبر وتندفع نحو الجمهور بينما يظهر حاصد الأرواح وتحلّق الخفافيش. اكتب «Halloween» في البحث، واكتب حتى ثلاثة أسطر قصيرة، وأضف @معرّفك إن أردت. تُعرض على لوحات 96×48 و64×48 و64×32."
      },
      "help-club-template-repository": {
        title: "قوالب ناديك",
        body: "تظهر القوالب المصممة لناديك فقط في المقدمة مع عبارة «حصريًا في» واسم المكان. القوالب المعيّنة هي التي يمكن للزبائن اختيارها في ناديك؛ غيّر ذلك عبر تعيين القالب أو إزالة القالب. يعثر البحث على القالب حتى بدون علامات التشكيل أو مع خطأ إملائي بسيط."
      },
      "help-employee-network": {
        title: "شبكة الموظفين والعاملين",
        body: "تظهر هنا فقط الأشخاص المرتبطون بهذا النادي: العاملون المعيّنون أو الموافق عليهم هنا، ومسؤولو النادي، والعاملون المنتسبون إلى هذا النادي. لمنح شخص دورًا، اكتب اسمه أو اسم المستخدم أو بريده الإلكتروني في تعيين زبون لدور، ثم اضغط اختيار بجانب الشخص الصحيح، واختر الدور، ثم اضغط تعيين الزبون المحدد للدور وأكّد. يحتاج الشخص أولًا إلى حساب زبون في FLOQR. يمكن جعل النُدُل والنادلات والـ bottle girls في القائمة ممثلين لخدمة العملاء (CSR)."
      },
      "help-template-tags": {
        title: "وسوم القوالب",
        body: "أضف كلمات قد يكتبها الزبائن عند البحث عن قالب في مكانك، مثل ليلة المباراة أو عيد الميلاد. يمكن لمديري القوالب إضافة الوسوم. ويمكن لمسؤولي القوالب وClub Admin إزالتها أيضًا. يعيّن Club Admin هذه الأدوار من قسم Role Activity & Permission."
      },
      "help-template-preview": {
        title: "معاينة قالب",
        body: "اضغط معاينة على أي بطاقة قالب لتراه يُعرض على شاشة تجريبية بنص وصور مختلقة. بدّل بين أحجام الشاشات المتاحة في هذا المكان. يعرض ShoutOut الخاص بك كلماتك وصورك أنت."
      },
      "help-display-idle-default": {
        title: "شاشة الانتظار: Use ShoutOut @ المكان",
        body: "عندما لا يُعرض أي ShoutOut، يعرض Display 1 عبارة «Use ShoutOut @» مع اسم مكانك. يُعرض كل ShoutOut معتمد لمدة 10 دقائق ثم تعود الشاشة تلقائيًا إلى هذه الرسالة. إعادة ضبط الشاشة إلى الوضع الافتراضي في Club Admin تفعل ذلك فورًا."
      },
      "help-mingl-requests": {
        title: "حول طلبات Mingl",
        body: "تظهر هنا الطلبات المرسلة والمستلمة من الأصدقاء أو Mingl. تبقى الطلبات في الصفحة الرئيسية لـ Mingl؛ المحادثات المقبولة تفتح في دردشة Mingl."
      },
      "help-club-messaging-logs": {
        title: "سجلات تسليم SMS وWhatsApp",
        body: "Club Admin → Marketing → سجلات SMS وWhatsApp تعرض Twilio SMS وWhatsApp لهذا المكان (اختبار تسويق، تنبيهات النادي). نفس الصفوف في Master Admin → Twilio. dry-run: نقص secrets أو From — لم يُسلَّم شيء ولم يُخصم رصيد. أرقام مخفية."
      },
      "help-club-messaging-credit": {
        title: "رصيد SMS وWhatsApp",
        body: "كل حزمة بـ 10$ تموّل 7.00$ من سعة Twilio؛ تحتفظ FloqR بـ 3.00$ هامش المنصة. حزمة SMS → 466 رسالة (≈ 0.015$ SMS أمريكي). حزمة WhatsApp → 233 رسالة (≈ 0.030$ Twilio + Meta marketing). عند الرصيد 0 اشترِ حزمة أخرى قبل الإرسال. فتح SMS ops (10$) يمنح حزمة SMS. خدمة WhatsApp (10$) تمنح حزمة WhatsApp. الحساب: 10$ → 466 SMS أو 233 WhatsApp (7.00$ Twilio / 3.00$ FloqR)."
      },
      "help-club-marketing-campaigns": {
        title: "حملات التسويق",
        body: "اختر قالبًا للقطاع، حمّل الخلفية والصور الإضافية، عدّل النص، ثم احفظ أو أرسل. الإرسال يخصم رصيد SMS أو WhatsApp من رصيد المراسلة."
      },
      "help-club-in-app-marketing": {
        title: "التسويق داخل التطبيق",
        body: "انشر منشورًا دعائيًا أو فيديو حتى 30 ثانية باسم ناديك. بعد الدفع وموافقة FLOQR يظهر على شاشة تحميل البحث وفي Mingl وRydR وشاشات FLOQR الأخرى. يتيح ناشرو إعلانات النادي لأحد أعضاء الفريق نشر إعلانات للنادي (دور Club Ad Poster). لا حاجة إلى رصيد SMS."
      },
      "help-public-media-sharing": {
        title: "وسائل الإعلام العامة ومشاركة البيانات",
        body: "اختر عدة صور أو مقاطع فيديو قصيرة دفعة واحدة، ثم رتّب ترتيبها في الملف العام. تدعم الملفات حتى 8 صور ومقطعي فيديو قصيرين."
      },
      "help-vip-terms-consent": {
        title: "شروط VIP reserV",
        body: "بعد حجز الطاولة افتح صفحة الشروط واقرأها واقبل مرة واحدة (التسويق اختياري ومنفصل). تُحفظ الموافقة قبل FloqR Stripe Checkout — مثل ShoutOut المدفوع ثم الإيصال وتصريح الباب."
      },
      "help-vip-door-pass": {
        title: "تصريح باب VIP reserV",
        body: "بعد تأكيد العربون، ملفي → الحجوزات → عرض التصريح لرمز QR لمرة واحدة. أحضر هوية 21+. يستخدم طاقم الباب VIP reserV Door."
      },
      "help-vip-door-ops": {
        title: "تسجيل الدخول عند الباب VIP reserV",
        body: "يفتح VIP Managers صفحة VIP reserV Door لهذه الليلة. امسح أو الصق الرمز، أكّد هوية 21+، ثم check-in. No-show فقط بعد المهلة. رابط notify لا يغيّر الحالة."
      },
      "help-vip-receipt-sms-redaction-fixes": {
        title: "SMS إيصال VIP وتنقيح الفواتير",
        body: "رسائل SMS للإيصالات تمر فقط عبر Twilio Messages API المسجّل. أرقام FLOQR-YYYYMMDD-… وVR-… تبقى مقروءة في السجلات."
      },
      "help-vip-payment-collector": {
        title: "جامع دفع VIP reserV وClub POS",
        body: "المفضّل للأندية الحية مع Toast/SpotOn: Club POS — FLOQR يحجز/يمسك/خريطة؛ الـ POS يملك العربون والحساب والإنفاق. بدائل: Club Stripe أو FloqMedia Stripe (FloqR) أو محرك VIP + CSV. Aurelia (Demo Club) افتراضياً FloqMedia Stripe — اسأل BOT DEE عن خطوات Master وClub Admin."
      },
      "help-vip-table-isbooked": {
        title: "حالة isBooked لطاولات VIP في Firestore",
        body: "لكل نادٍ VIP مستند Firestore لكل رقم طاولة وليلة: clubLocations/{locationId}/vipNights/{YYYY-MM-DD}/tables/{tableNumber}. المعرّف = الرقم المطبوع (مثل T1، B3). بعد اكتمال الحجز: isBooked \"1\" وisBookedYes \"yes\". الفارغة: \"0\" / \"no\". الـhold لا يغيّر isBooked. الإلغاء → \"0\". getVipAvailability يعتمد isBooked لحالة الحجز. الإلغاء يصفّر isBooked دائماً إلى \"0\"؛ ويمكن لـ FloqMedia/Club Stripe استرداد العربون وفق سياسة النادي."
      },
      "help-vip-floqr-stripe-aurelia": {
        title: "إعداد FloqMedia Stripe لنادي Aurelia (Demo Club)",
        body: "يستخدم Aurelia (temp-democlub-1) FloqMedia Stripe (FloqR Checkout) كجامع عربون VIP الافتراضي — يدفع الرواد على Stripe منصة FloqR ثم تُعلَّم الطاولة محجوزة.\n\nخطوات Master Admin:\n1) افتح Master Admin ← Features Mgmt ← VIP reserV Payments.\n2) تأكد من تفعيل VIP Reservations على الشبكة.\n3) Seed / refresh لمزوّدي POS فقط إذا ستستخدم Club POS لاحقاً — غير مطلوب لـ FloqMedia Stripe.\n4) أبقِ Aurelia على FloqMedia Stripe ما لم تحتاج Club POS أو Club Stripe.\n5) بعد العربون افتح Network VIP billing.\n\nخطوات Club Admin (Aurelia):\n1) سجّل الدخول كـ temp_clubadmin_1@floqr-demo.com (OTP عبر البريد من الصفحة الرئيسية) أو حساب Club Admin لأوريليا.\n2) Club Admin ← VIP reserV (location=temp-democlub-1).\n3) تحت Payment collector اختر FloqMedia Stripe (FloqR).\n4) أبقِ Require deposit before table is marked booked مفعّلاً للعروض.\n5) احفظ Save payment collector.\n6) اختبار: vip.html?location=temp-democlub-1 ← احجز طاولة ← الشروط ← ادفع العربون (بطاقة اختبار 4242…).\n7) الباب / الفوترة: Open Door؛ Refresh billing.\n\nلا تختر Club POS لعروض Aurelia إلا مع sandbox Toast/SpotOn عمداً. FloqMedia وStripe وShoutOut وVIP reserV علامات تجارية لا تُترجم."
      },
      "help-smartvisuals-studio": {
        title: "SMARTvisual Studio",
        body: "SMARTvisual Studio هي مكتبة Master Admin لـ SMARTstencils وSMARTbackgrounds. بطاقات Place SMARTview المحفوظة على اليمين — انقر لتعديل التعيين أو محتوى Place (أسماء بديلة، أنشطة، أمان). المسودات تحتاج اسمًا ومنظّفًا وSOS2FA وسببًا قبل المراجعة. النشر: اختر المسودة في الطابور ثم Publish (SOS2FA + سبب). SMARTbackgrounds: SVG أو JPEG أو PNG أو WebP؛ SMARTstencils SVG فقط."
      },
      "help-smartview-place-content": {
        title: "محتوى Place SMARTview",
        body: "حرّر smartViewPlaces لمدينة قياسية. اسم بديل في كل سطر — موناكو ومونت كارلو يتشاركان المعرف؛ واشنطن العاصمة تقبل DC وD.C. وDistrict of Columbia. أنشطة (3–5 أسطر) لتبويب Things في BOT DEE؛ نص Security لتبويب Security. الحفظ والنشر بـ SOS2FA + سبب. بعد النشر يعرض BOT DEE Things وSecurity عند سؤال المدينة فقط."
      }
    }
  };

  function localize(entry, lang) {
    if (!entry || typeof entry !== "object") return entry;
    const code = String(lang || "").trim().toLowerCase().split(/[-_]/)[0];
    if (!code || code === "en") return entry;
    const pack = packs[code];
    if (!pack) return entry;
    const id = String(entry.id || "").trim();
    const row = id && pack[id] ? pack[id] : null;
    if (!row) return entry;
    const next = Object.assign({}, entry);
    if (row.title) next.title = row.title;
    if (row.body) next.body = row.body;
    if (Array.isArray(row.searchPhrases) && row.searchPhrases.length) {
      next.searchPhrases = Array.from(new Set([...(entry.searchPhrases || []), ...row.searchPhrases]));
    }
    return next;
  }

  function resolveLang() {
    try {
      if (global.FLOQRI18n && typeof global.FLOQRI18n.getLanguage === "function") {
        return global.FLOQRI18n.getLanguage() || "en";
      }
      if (global.FLOQRI18n && global.FLOQRI18n.current) return global.FLOQRI18n.current;
      return localStorage.getItem("floqr.uiLanguage") || "en";
    } catch (_) {
      return "en";
    }
  }

  function applyHelpDom(root) {
    const doc = root && typeof root.querySelectorAll === "function" ? root : global.document;
    if (!doc || typeof doc.querySelectorAll !== "function") return;
    const lang = resolveLang();
    const nodes = [
      ...doc.querySelectorAll("details.help-popout"),
      ...doc.querySelectorAll(".floqr-help-popout")
    ];
    nodes.forEach(node => {
      const id = String(
        node.dataset?.helpId
        || node.getAttribute?.("data-help-id")
        || node.dataset?.botdeeHelpId || node.dataset?.floqaiHelpId
        || node.getAttribute?.("data-botdee-help-id")
        || node.getAttribute?.("data-floqai-help-id")
        || ""
      ).trim();
      if (!id) return;
      let entry = null;
      try {
        const list = typeof global.FLOQRHelpRepository?.entries === "function"
          ? global.FLOQRHelpRepository.entries()
          : [];
        entry = (list || []).find(e => e && e.id === id) || null;
      } catch (_) {}
      if (!entry) {
        const summary = node.querySelector?.("summary");
        const bodyEl = node.querySelector?.(".help-popout-body, .botdee-help-body, div:not(summary)");
        entry = {
          id,
          title: String(summary?.getAttribute("aria-label") || "").replace(/^Help:\s*/i, "") || id,
          body: String(bodyEl?.textContent || "")
        };
      }
      const localized = localize(entry, lang);
      const packCode = String(lang || "").split(/[-_]/)[0];
      if (!packs[packCode] || !packs[packCode][id]) return;
      const title = localized.title || entry.title;
      const body = localized.body || entry.body;
      const summary = node.querySelector?.("summary");
      if (summary) summary.setAttribute("aria-label", title ? `Help: ${title}` : "Help");
      const bodyEl = node.querySelector?.(".help-popout-body, .botdee-help-body");
      if (bodyEl && body != null && body !== "") {
        if (!bodyEl.querySelector?.("a,button,ul,ol")) bodyEl.textContent = body;
      }
    });
  }

  global.FLOQRI18nHelp = {
    VERSION,
    packs,
    localize,
    applyHelpDom
  };
})(typeof window !== "undefined" ? window : globalThis);
