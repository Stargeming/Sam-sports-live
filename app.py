from flask import Flask, render_template, request, jsonify
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import URLError, HTTPError
import json
import os
import time

app = Flask(__name__)

BASE_API = "https://sportscore.com/api/widget/matches/"
SPORTS = {"cricket", "football", "tennis", "basketball"}

cache = {}
CACHE_SECONDS = 60

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/matches")
def matches():
    sport = request.args.get("sport", "cricket").lower()

    if sport not in SPORTS:
        return jsonify({"error": "Unsupported sport"}), 400

    now = time.time()
    if sport in cache and now - cache[sport]["time"] < CACHE_SECONDS:
        return jsonify(cache[sport]["data"])

    url = BASE_API + "?" + urlencode({
        "sport": sport,
        "limit": 30
    })

    try:
        req = Request(
            url,
            headers={"User-Agent": "SAM-Sports-Live/1.0"}
        )
        with urlopen(req, timeout=20) as response:
            data = json.loads(response.read().decode("utf-8"))

        cache[sport] = {"time": now, "data": data}
        return jsonify(data)

    except HTTPError as e:
        return jsonify({"error": f"Sports API HTTP error: {e.code}"}), 502
    except (URLError, TimeoutError, json.JSONDecodeError) as e:
        return jsonify({"error": "Live data is temporarily unavailable."}), 502
    except Exception:
        return jsonify({"error": "Could not load sports data."}), 502



@app.route("/api/match")
def match_detail():
    sport = request.args.get("sport", "cricket").lower()
    slug = request.args.get("slug", "").strip("/")

    if sport not in SPORTS or not slug or "/" in slug:
        return jsonify({"error": "Invalid sport or match slug"}), 400

    url = "https://sportscore.com/api/widget/match/?" + urlencode({
        "sport": sport,
        "slug": slug
    })

    try:
        req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urlopen(req, timeout=20) as response:
            data = json.loads(response.read().decode("utf-8"))
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": "Match details unavailable"}), 502


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)
