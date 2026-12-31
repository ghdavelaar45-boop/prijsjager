"""Audit the actual catalog payloads before publication; report gaps without inventing data."""
import gzip
import hashlib
import importlib.util
import json
import math
import re
from pathlib import Path
from collections import defaultdict
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]

def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def require(condition, detail):
    if not condition:
        raise ValueError(detail)

def amount(value, minimum=0):
    return value is None or (type(value) in (float, int) and math.isfinite(value)
                             and minimum <= value <= 1_000_000)

def audit(root=ROOT / "data"):
    awin, tt = load("update-shop-catalogs"), load("update-tradetracker-catalogs")
    report = {}
    global_seen = set()
    for shop in sorted(awin.SHOPS.keys() | tt.SHOPS.keys()):
        folder = root / shop
        manifest = json.loads((folder / "manifest.json").read_text())
        trade = shop in tt.SHOPS
        merchant = tt.SHOPS[shop][0] if trade else awin.SHOPS[shop]["mid"]
        hosts = {tt.IMAGE_HOSTS.get(shop, tt.SHOPS[shop][2])} if trade else awin.SHOPS[shop]["hosts"]
        require(manifest["schema"] == 2 and manifest["merchantId"] == merchant
                and manifest["publisherId"] == ("518245" if trade else "3124230")
                and (not trade or manifest.get("network") == "tradetracker"), shop + ": wrong merchant")
        held = manifest.get("quarantinedCount", 0)
        require(type(held) is int and held >= 0 and
                manifest.get("sourceCount", manifest["count"]) == manifest["count"] + held,
                shop + ": inconsistent quarantine counts")
        seen, parts = set(), set()
        missing_photo = missing_price = 0
        offer_signatures = set()
        duplicate_offers = 0
        image_titles = defaultdict(set)
        for part in manifest["files"]:
            name = part["file"]
            require(re.fullmatch(r"catalog-\d{2}\.json\.gz", name) and name not in parts,
                    shop + ": invalid catalog filename")
            parts.add(name)
            raw = (folder / name).read_bytes()
            require(hashlib.sha256(raw).hexdigest() == part["sha256"], shop + ": checksum mismatch")
            rows = json.loads(gzip.decompress(raw))
            require(isinstance(rows, list) and len(rows) == part["count"], shop + ": incomplete part")
            for row in rows:
                require(isinstance(row, list) and len(row) == (9 if trade else 8)
                        and all(isinstance(v, str) for v in row[:5]), shop + ": malformed row")
                title, brand, category, image, pid, price, shipping, stock = row[:8]
                require(all(s.strip() for s in (title, brand, category)), shop + ": missing identity fields")
                require(re.fullmatch(r"\d+", pid) and pid not in seen, shop + ": invalid or duplicate ID")
                require(pid not in global_seen, shop + ": ID already used by another shop")
                seen.add(pid)
                global_seen.add(pid)
                # Same complete visible offer, excluding its listing ID. This is a
                # candidate, not enough evidence to delete arbitrary products.
                signature = tuple(row[:4] + row[5:])
                if signature in offer_signatures:
                    duplicate_offers += 1
                offer_signatures.add(signature)
                if image:
                    image_titles[image].add(title.casefold().strip())
                require(amount(price) and (price is None or price > 0) and amount(shipping)
                        and type(stock) is bool, shop + ": invalid price, delivery or stock")
                if image:
                    u = urlsplit(image)
                    require(u.scheme == "https" and u.hostname in hosts and u.port in (None, 443)
                            and not u.username and not u.password
                            and (shop != "dutchplaza" or u.path.startswith("/shops/328120/files/")),
                            shop + ": image outside approved source")
                else:
                    missing_photo += 1
                if price is None:
                    missing_price += 1
                if trade:
                    require(tt.valid_link(row[8], shop), shop + ": invalid affiliate destination")
                    require(not tt.unavailable_destination(shop, row[8]), shop + ": verified unavailable destination still listed")
        # Historical files not referenced by the manifest are not loaded by the website.
        unused_parts = len({p.name for p in folder.glob("catalog-*.json.gz")} - parts)
        require(len(seen) == manifest["count"] and len(seen) > 0
                and len(seen) - missing_photo == manifest["withImages"]
                and len(seen) - missing_price == manifest["withPrices"], shop + ": misleading manifest counts")
        report[shop] = {"listings": len(seen), "missing_photo": missing_photo,
                        "missing_price": missing_price, "unreferenced_parts": unused_parts,
                        "fetched_at": manifest["fetchedAt"], "quarantined": held,
                        "duplicate_offer_candidates": duplicate_offers,
                        "shared_image_candidates": sum(len(titles) > 1 for titles in image_titles.values())}
    return report

if __name__ == "__main__":
    report = audit()
    print("Catalogue structure, source hosts and affiliate link syntax verified; not a visual or live merchant check.")
    for shop, row in report.items():
        print(f"{shop}: {row['listings']} listings, {row['missing_photo']} missing photos, {row['missing_price']} missing prices, {row['quarantined']} quality holds, {row['duplicate_offer_candidates']} identical offer candidates, {row['shared_image_candidates']} images reused for different titles (review only), {row['unreferenced_parts']} unreferenced parts; {row['fetched_at']}")
    print("TOTAL:", {k: sum(row[k] for row in report.values()) for k in ("listings", "missing_photo", "missing_price", "quarantined", "duplicate_offer_candidates", "shared_image_candidates")})
