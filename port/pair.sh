# build once, then run host + joiner together: bash pair.sh host.js join.js name
B=$(node build.js out.html 2>&1) || { echo "$B" | head -12; exit 1; }
rm -f nh_*.jpg nj_*.jpg
node cdp.js out.html $1 nh.png >nh.txt & node cdp.js out.html $2 nj.png >nj.txt & wait
echo HOST; cat nh.txt; echo JOIN; cat nj.txt; bash sheet.sh sheet_o.png nh_*.jpg nj_*.jpg
