set +e
echo "== trase datasets"; curl -sL -m 60 -A "Mozilla/5.0" https://trase.earth/open-data | grep -oE 'open-data/datasets/[a-z0-9-]+' | sort -u
echo "== trase zip"; curl -s -m 600 -o soy.zip -w "%{http_code} %{size_download} %{time_total}\n" https://resources.trase.earth/20261207/data/supply-chains/brazil_soy_v2_7_0.zip; unzip -l soy.zip; f=$(unzip -Z1 soy.zip | grep -i csv | head -1); unzip -p soy.zip "$f" | head -4; unzip -p soy.zip "$f" | wc -l
echo "== IDS"; for u in https://dmp.unodc.org/sites/dmp.local/files/2026-10/IDS-data-2023-2026.xlsx https://dmp.unodc.org/sites/default/files/2026-10/IDS-data-2023-2026.xlsx; do curl -sL -m 300 -A "Mozilla/5.0" -o ids.xlsx -w "$u %{http_code} %{size_download} %{content_type}\n" "$u"; done
curl -sL -m 60 -A "Mozilla/5.0" https://dmp.unodc.org/downloadIDS | grep -oE 'href="[^"]*xlsx[^"]*"' | sort -u
