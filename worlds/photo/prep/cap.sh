# bash worlds/photo/prep/cap.sh sheetname "range out" ...   from the project root
P=shots/photo; o=$1; shift; L=""
for r in "$@"; do set -- $r; node worlds/photo/prep/shot.mjs photo --strip=$1 --out=$2 $3 | grep -A3 '"errors": \[$'; L="$L $P/$2_sheet.jpg"; done
magick montage $L -tile 1x -geometry 2000x+0+10 $P/$o.jpg
