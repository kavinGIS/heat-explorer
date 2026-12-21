import os
import re
import json
import time
from datetime import date

import pandas as pd
from google import genai
from google.genai import types

# ---------- CONFIG ----------
API_KEY = os.environ["GEMINI_API_KEY"]
MODEL = "gemini-3.5-flash-lite"
EXCEL_PATH = "india_heat_cooling_scraper_seed_database.xlsx"
SHEET = 0
PROMPT_PATH = "prompt.txt"
OUTPUT_PATH = "result.json"
BATCH_SIZE = 5
MAX_RETRIES = 3
DELAY_BETWEEN_BATCHES = 5          # seconds
USE_SEARCH = False                 # set True once billing is enabled

COLUMNS = ["organisation", "URL", "heat_theme",
           "RSS_or_news_page", "LinkedIn", "what_to_scrape"]
# ----------------------------

with open(PROMPT_PATH, encoding="utf-8") as f:
    BASE_PROMPT = f.read()

EXTRA_RULES = f"""

# ADDITIONAL RULES FOR THIS RUN
- Today's date is {date.today().strftime('%d %B, %Y')}. Prefer recent items.
- The user message contains a JSON list of SEVERAL organisations. Return ONE JSON
  array with exactly one object per organisation, in the same order, using the
  exact "organisation" string you were given. Treat each organisation
  independently: use only its own URLs, heat_theme and what_to_scrape.
- You can only read the URLs given in the user message (RSS_or_news_page, URL,
  LinkedIn). Open them with the URL tool. Do not rely on memory.
- The links in the few-shot example are illustrative only. Never copy them.
  Every "link" must be a real URL you actually opened or saw on those pages.
- Never invent titles, dates or links. If nothing relevant is found for an
  organisation, return "results": [] for it. Never skip an organisation.
- If a LinkedIn page cannot be read, skip it and rely on the other sources.
"""

client = genai.Client(api_key=API_KEY)

tools = [types.Tool(url_context=types.UrlContext())]
if USE_SEARCH:
    tools.append(types.Tool(google_search=types.GoogleSearch()))

config = types.GenerateContentConfig(
    system_instruction=BASE_PROMPT + EXTRA_RULES,
    tools=tools,
    temperature=0,
)


def extract_json(text: str):
    text = text.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, flags=re.DOTALL)
    if fenced:
        text = fenced.group(1).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"(\[.*\]|\{.*\})", text, flags=re.DOTALL)
        if match:
            return json.loads(match.group(1))
        raise


def clean(value):
    return None if pd.isna(value) else str(value).strip()


def norm(name):
    return re.sub(r"\s+", " ", (name or "")).strip().lower()


def call_model(rows: list):
    """Send a list of row dicts in one request. Returns the list of org objects."""
    user_msg = (
        f"Process these {len(rows)} organisations from the Excel sheet:\n"
        f"{json.dumps(rows, ensure_ascii=False, indent=2)}\n\n"
        "Return ONLY the JSON array in a single ```json code block."
    )
    last_err = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            resp = client.models.generate_content(
                model=MODEL, contents=user_msg, config=config
            )
            parsed = extract_json(resp.text)
            if isinstance(parsed, dict):
                parsed = [parsed]
            return parsed
        except Exception as e:
            last_err = e
            msg = str(e)
            if "RESOURCE_EXHAUSTED" in msg or "429" in msg:
                wait = 30 * attempt
                print(f"  Rate limited, waiting {wait}s...")
                time.sleep(wait)
            elif "404" in msg or "403" in msg or "API key" in msg:
                break
            else:
                time.sleep(2 * attempt)
    raise RuntimeError(str(last_err))


def process_batch(rows: list):
    """Returns one output object per input row, in the same order."""
    try:
        parsed = call_model(rows)
        error = None
    except Exception as e:
        parsed, error = [], str(e)

    # Match model output back to each input row by organisation name
    by_name = {norm(o.get("organisation")): o for o in parsed if isinstance(o, dict)}

    out = []
    for i, row in enumerate(rows):
        org = row["organisation"]
        obj = by_name.get(norm(org))
        # fall back to position if the model changed a name but count matches
        if obj is None and len(parsed) == len(rows) and isinstance(parsed[i], dict):
            obj = parsed[i]
        if obj is not None:
            out.append({"organisation": org, "results": obj.get("results", [])})
        else:
            out.append({"organisation": org, "results": [],
                        "error": error or "organisation missing from model output"})
    return out


def save(output):
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2, ensure_ascii=False)


def main():
    df = pd.read_excel(EXCEL_PATH, sheet_name=SHEET)
    df.columns = [str(c).strip() for c in df.columns]
    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Missing columns in Excel: {missing}")

    all_rows = [{c: clean(r.get(c)) for c in COLUMNS} for _, r in df.iterrows()]
    total_batches = (len(all_rows) + BATCH_SIZE - 1) // BATCH_SIZE

    output = []
    for b in range(total_batches):
        batch = all_rows[b * BATCH_SIZE:(b + 1) * BATCH_SIZE]
        names = ", ".join(r["organisation"] or "?" for r in batch)
        print(f"[batch {b + 1}/{total_batches}] {names}")
        output.extend(process_batch(batch))
        save(output)                      # progress saved after every batch
        time.sleep(DELAY_BETWEEN_BATCHES)

    failed = [o["organisation"] for o in output if "error" in o]
    print(f"Saved {len(output)} organisations to {OUTPUT_PATH}")
    if failed:
        print(f"{len(failed)} had errors: {failed}")


if __name__ == "__main__":
    main()