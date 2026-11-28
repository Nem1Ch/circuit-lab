"""
Превращает таблицу вопросов (CSV из Excel) в public/data/questions.json.

Столбцы таблицы (первая строка — заголовки):
  number;topic;question;short;full;points;source;coverage[;supplement]
  points   — пункты чек-листа через «|»: определение|принцип работы|таблица
  coverage — «полностью» или «частично» (частично = отметка «Дополнение к лекциям»)

Запуск:  python tools/csv_to_questions.py questions.csv public/data/questions.json
"""
import csv
import json
import sys

REQUIRED = ["number", "topic", "question", "short", "full", "points", "source", "coverage"]


def convert(csv_path, json_path):
    # utf-8-sig убирает невидимый символ BOM, который добавляет Excel
    with open(csv_path, encoding="utf-8-sig", newline="") as f:
        sample = f.read(2048)
        f.seek(0)
        # Excel в русской локали сохраняет CSV через «;», в английской — через «,»
        delimiter = ";" if sample.count(";") > sample.count(",") else ","
        rows = list(csv.DictReader(f, delimiter=delimiter))

    if not rows:
        sys.exit("Таблица пустая")
    missing = [col for col in REQUIRED if col not in rows[0]]
    if missing:
        sys.exit(f"Не хватает столбцов: {', '.join(missing)}")

    questions = []
    for line_no, row in enumerate(rows, start=2):
        if not row["question"].strip():
            continue  # пустые строки пропускаем
        points = [p.strip() for p in row["points"].split("|") if p.strip()]
        if not points:
            print(f"Строка {line_no}: нет пунктов чек-листа — вопрос пропущен")
            continue
        number = int(row["number"])
        questions.append({
            "id": f"q{number}",
            "number": number,
            "topic": row["topic"].strip(),
            "question": row["question"].strip(),
            "shortAnswer": row["short"].strip(),
            "fullAnswer": row["full"].strip(),
            "requiredPoints": points,
            "source": row["source"].strip(),
            "sourceCoverage": row["coverage"].strip() or "полностью",
        })
        # Необязательный столбец supplement — что добавлено сверх лекций
        if (row.get("supplement") or "").strip():
            questions[-1]["supplement"] = row["supplement"].strip()

    questions.sort(key=lambda q: q["number"])
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(questions, f, ensure_ascii=False, indent=2)
    print(f"Готово: вопросов — {len(questions)}, файл {json_path}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Использование: python csv_to_questions.py questions.csv questions.json")
    convert(sys.argv[1], sys.argv[2])
