# Для Марии ♡ (`2026 — ∞`)

Интерактивная романтическая новогодняя открытка от Нурасыла для Марии, посвящённая воспоминаниям 2026 года и продолжению вашей истории в 2027 году и дальше.

Проект поддерживает два режима работы:
1. **Локальная разработка через Flask** (`romantic-new-year/app.py`).
2. **Статическая сборка в `~/Projects/Nura/docs/`** (`build.py` в корне репозитория) для бесплатного деплоя на **GitHub Pages** (`https://gorkiychocolate.github.io/for-maria/`).

---

## 1. Локальный запуск (Flask)

```bash
cd ~/Projects/Nura/romantic-new-year
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python app.py
```

Открой в браузере: `http://127.0.0.1:5000`

- **Фотографии**: `romantic-new-year/static/images/photos/` (`01.jpg` … `08.jpg`, поддерживаются `.jpg`, `.jpeg`, `.png`, `.webp` в любом регистре, сортировка строго по числу в имени файла).
- **Музыка**: `romantic-new-year/static/audio/music.mp3`.
- Личные медиафайлы в `romantic-new-year/static/` защищены от случайного коммита через `romantic-new-year/.gitignore`.

---

## 2. Статическая сборка для GitHub Pages (`build.py` → `docs/`)

В корне Git-репозитория (`~/Projects/Nura/build.py`) находится скрипт сборки, который рендерит HTML через Flask `test_client`, заменяет все пути на относительные (`./static/...`), копирует статику в `~/Projects/Nura/docs/` и создаёт `docs/.nojekyll`.

### Сборка без личных фото и музыки (с эстетичными SVG-плейсхолдерами)

```bash
cd ~/Projects/Nura
python3 build.py
```

### Сборка с включением личных фотографий и музыки (`--include-media`)

```bash
cd ~/Projects/Nura
python3 build.py --include-media
```

### Проверка собранной статики без Flask

```bash
cd ~/Projects/Nura/docs
python3 -m http.server 8000
```

Открой `http://127.0.0.1:8000/`.

---

## 3. Настройка деплоя на GitHub Pages (`for-maria`)

1. В корне репозитория `~/Projects/Nura` выполни сборку (`python3 build.py --include-media`, если хочешь опубликовать открытку вместе с фотографиями и музыкой, либо `python3 build.py` для версии с плейсхолдерами).
2. Закоммить изменения и отправь в GitHub:
   ```bash
   cd ~/Projects/Nura
   git status
   git add build.py .gitignore docs/ romantic-new-year/
   git commit -m "Build static site in docs/ for GitHub Pages"
   git push origin main
   ```
3. На GitHub открой репозиторий `https://github.com/gorkiychocolate/for-maria` → **Settings** → **Pages**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main`, папка **`/docs`** → нажми **Save**.
4. Через 1–2 минуты сайт откроется по адресу:
   `https://gorkiychocolate.github.io/for-maria/`

---

## Тестирование

```bash
cd ~/Projects/Nura/romantic-new-year
.venv/bin/pytest -v
```
