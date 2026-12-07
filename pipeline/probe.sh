p() { echo "=================== $1"; curl -s -m 90 -A "my-world-probe" -o out -w "HTTP %{http_code} %{size_download}B %{time_total}s\n" "$1"; head -c ${2:-1500} out; echo; }
p "https://api.imf.org/external/sdmx/3.0/structure/datastructure/IMF.STA/DSD_IMTS/+?references=none&detail=full" 6000
p "https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/IMTS/+/AUS.XG_FOB_USD.*.A?dimensionAtObservation=AllDimensions&c%5BTIME_PERIOD%5D=ge:2022" 2500
p "https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IMTS/AUS.XG_FOB_USD..A?startPeriod=2022&format=csv" 1500
p "https://api.imf.org/external/sdmx/2.1/data/IMF.STA,IMTS/AUS+USA.XG_FOB_USD.CHN.A?startPeriod=2020" 1500
p "https://comtradeapi.un.org/files/v1/app/reference/Reporters.json" 600
sleep 3
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=36&period=2024&cmdCode=27&flowCode=X&includeDesc=false" 300
sleep 3
p "https://comtradeapi.un.org/public/v1/preview/C/A/HS?reporterCode=76&period=2023,2024&cmdCode=10,12&flowCode=X&includeDesc=false" 300
sleep 3
p "https://comtradeapi.un.org/public/v1/getDA/C/A/HS?period=2024" 1500
sleep 3
p "https://comtradeapi.un.org/public/v1/getDA/C/A/HS?period=2023" 300
