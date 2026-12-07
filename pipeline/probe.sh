p() { echo "=================== $1"; curl -s -m 120 -A "my-world-probe" -o out -w "HTTP %{http_code} %{size_download}B %{time_total}s\n" "$1"; head -c ${2:-1500} out; echo; }
p "https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IMTS/AUS+USA.XG_FOB_USD.CHN+G001.A?startPeriod=2022" 100; grep -o '<Series.*' out | head -c 2500; echo
echo "== bulk 2024 all exporters"; curl -s -m 300 -o bulk -w "HTTP %{http_code} %{size_download}B %{time_total}s\n" "https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IMTS/.XG_FOB_USD..A?startPeriod=2024&endPeriod=2024"; grep -o '<Series ' bulk | wc -l; grep -o 'COUNTERPART_COUNTRY="[^"]*"' bulk | sort -u | tr '\n' ' ' | head -c 3000; echo; grep -o 'SCALE="[^"]*"' bulk | sort | uniq -c
echo "== bulk 1995-2025 one country"; curl -s -m 300 -o b2 -w "HTTP %{http_code} %{size_download}B %{time_total}s\n" "https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IMTS/.XG_FOB_USD..A?startPeriod=2010&endPeriod=2014"
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=156&period=2024&cmdCode=10,26,27&flowCode=M&includeDesc=false" 200; python3 -c "
import json; d=json.load(open('out')); r=d['data']; print('count',d.get('count'),len(r)); import collections
print(collections.Counter((x['cmdCode'],x['motCode'],x['customsCode'],x['partner2Code']) for x in r).most_common(8)); print(r[0])"
sleep 3
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=156&period=2024&cmdCode=10,26,27&flowCode=M&partner2Code=0&motCode=0&customsCode=C00&includeDesc=false" 100; python3 -c "
import json; d=json.load(open('out')); print('count',d.get('count'))"
