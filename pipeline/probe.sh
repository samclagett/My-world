p() { echo "=================== $1"; curl -s -m 60 -A "my-world-probe" -o out -w "HTTP %{http_code} %{size_download}B %{time_total}s\n" "$1"; head -c ${2:-1500} out; echo; }
p "https://api.unhcr.org/population/v1/population/?limit=3&year=2024&coo_all=true&coa_all=true"
p "https://api.unhcr.org/population/v1/population/?limit=3&yearFrom=2023&yearTo=2024&coo_all=true&coa_all=true" 600
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=36&period=2023&cmdCode=TOTAL&flowCode=X&includeDesc=false" 1200
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?period=2023&cmdCode=TOTAL&flowCode=X&partnerCode=0" 1200
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=36,842&period=2023&cmdCode=27,TOTAL&flowCode=X" 600
for i in 1 2 3 4 5 6; do curl -s -m 30 -o /dev/null -w "rapid $i: %{http_code}\n" "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=$((i*4))&period=2023&cmdCode=TOTAL&flowCode=X"; done
p "https://wits.worldbank.org/API/V1/SDMX/V21/datasource/tradestats-trade/reporter/aus/year/2021/partner/all/product/total/indicator/XPRT-TRD-VL" 1000
p "https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/IMTS" 800
p "https://supplychains.trase.earth/api/v3/contexts" 1000
p "https://raw.githubusercontent.com/owid/etl/master/README.md" 200
