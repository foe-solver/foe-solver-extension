# The extension's own texts: the window over the game and its menu. The steps', the buildings' and the plan's are the page's
# (server/web/locales): the build adds them.

window-title = FoE Solver
window-counting = Считаю план сбора…
window-due = Пора собирать
window-done = Сделано { $done } из { $total }
window-wait = Сбор через { $left }
window-wait-ready = К { $at } созреет производство
window-wait-schedule = В { $at } по расписанию стратегии
window-rest = Остальное созреет к { $at }, через { $left }
window-wait-until = Подождите до { $at }, строится: { $what }
window-wait-check = Проверьте, достроено ли: { $what }
window-wait-left = Осталось ждать { $left }
window-wait-for = Ждать { $left }
window-wait-over = Уже должно быть достроено
window-wait-hint = Производство достроенных зданий начнётся, только когда игра открыта: не закрывайте её или вернитесь к этому времени.
window-move-hint = Здания одинаковые: любое с места пунктиром ставьте на любое место в сплошной рамке.
window-remind-built = Напомнить, когда построится
window-remind-harvest = Напомнить о сборе
window-remind-set = Напомню: { $at }
window-remind-drop = Не нужно
window-remind-refused = Chrome не разрешил уведомления. Нажмите ещё раз и разрешите их.
window-reminder-built = Стройка закончена
window-reminder-built-how = Можно продолжать сбор.
window-reminder-harvest = Пора собирать
window-reminder-harvest-how = Подошло время сбора в квантовом поселении.
window-hours = { $h } ч { $m } мин
window-hours-whole = { $h } ч
window-minutes = { $m } мин
window-no-steps = Для этого сбора в плане нет действий.
window-map = Город после этого шага, места шага подсвечены
window-city = Город QA
window-colours = Цвета на плане
window-back = Предыдущий шаг (стрелка влево)
window-next = Следующий шаг (стрелка вправо)
window-step-now = { $n ->
    [1] Последний шаг
    [one] Остался { $n } шаг
    [few] Осталось { $n } шага
   *[many] Осталось { $n } шагов
}
window-step-first = Первый шаг
window-step-done = ✓ Сделано
window-step-ahead = Предстоит
window-step-ahead-wait = Предстоит, { $left }
window-to-now = К текущему шагу
window-forecast = Прогноз на конец сезона
window-forecast-left = Осталось набрать { $left }. { $strategy }
window-strategy-own = Стратегия «{ $name }»
window-ends = До конца сезона
window-points = Набрано очков
window-qa = QA в запасе
window-qa-of = из { $most }
window-more = Подробнее
window-qa-hour = QA в час
window-qa-full = Запас QA полон
window-fights = Боёв впереди
window-donations = Донатов впереди
window-shards-got = Осколков получено
window-shards-spent = Осколков потрачено
window-lost = Нет связи с сервером. Показано последнее, пробую снова.
window-lost-first = Нет связи с сервером, пробую снова.
window-many = Окон с планом открыто слишком много: закройте одно, и план появится здесь сам.
window-off = Расширение не подключено
window-off-how = Нажмите на значок FoE Solver на панели Chrome и выберите «Согласен, подключить».
window-gone = Расширение обновилось
window-gone-how = Обновите страницу игры (F5) и откройте это окно снова.
window-need-reload = Обновите страницу игры
window-need-reload-how = Нажмите F5 на вкладке игры, войдите в квантовое поселение и откройте это окно снова.
window-need-enter = Войдите в квантовое поселение
window-need-enter-how = Если вы уже в нём, выйдите и вернитесь: так расширение прочитает город заново.
window-need-enter-later = План обновится, когда вы заново войдёте в поселение. Если вы в поселении, сначала закончите начатый шаг.
window-need-update = Нужна новая версия расширения
window-need-update-how = Перезапустите Chrome, он её установит. Затем снова откройте игру.

menu-off = Расширение не подключено
menu-changed = Изменилось то, что расширение отправляет
# What is sent, told before it is agreed to: true to filter.js and to the site's guide/privacy.*.md. Changed in its meaning, it
# raises AGREEMENT in config.js.
menu-data = Для плана сбора и прогноза подключённое расширение читает в игре и отправляет на foesolver.com из каждого мира, где вы открываете квантовое поселение:
menu-data-city = адрес и название мира и само поселение: здания, земля, ресурсы, бусты, сезон
menu-data-actions = что и когда вы там делаете
menu-data-points = вашу строку рейтинга гильдии, когда вы его открываете: очки и потраченные действия
menu-data-pass = квантовый пропуск, когда вы его открываете: очки чемпионата и награды основной дорожки
menu-data-not = Не отправляет: главный город, данные других игроков, пароль и сессию игры.
menu-data-failed = Если план не посчитается, город сохранится на 30 дней без вашего логина: мы посмотрим его, чтобы найти причину.
menu-data-more = Всё о данных на foesolver.com
menu-agree = Согласен, подключить
menu-agree-again = Согласен, продолжить
menu-no-game = Откройте Forge of Empires
menu-no-game-how = План показывается поверх игры, когда она открыта в этом браузере.
menu-not-seen-how = Игра открыта раньше, чем включилось расширение. Нажмите F5 на её вкладке.
menu-open = Показать план поверх игры
menu-is-open = Окно с планом уже открыто.
menu-hotkey = Или { $keys } на вкладке игры
menu-open-failed = Окно не открылось. Перейдите на вкладку игры, щёлкните по ней и попробуйте ещё раз.
menu-read = Город прочитан: { $at }
menu-next-going = Сбор идёт: сделано { $done } из { $total }
menu-not-read = Город ещё не прочитан
menu-disconnect = Отключить
menu-theme = Тема
menu-theme-system = Тема: системная
menu-theme-light = Тема: светлая
menu-theme-dark = Тема: тёмная
menu-lang = Язык
