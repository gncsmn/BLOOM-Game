
#!/bin/bash

set -e

echo "BLOOM iOS hazirlaniyor..."

mkdir -p www

cp index.html www/
cp style.css www/
cp app.js www/

for file in *.jpg *.jpeg *.png *.webp *.mp3 *.wav *.ogg; do
  if [ -f "$file" ]; then
    cp "$file" www/
  fi
done

for i in $(seq 1 50); do
  file=$(printf "level-%03d.jpg" "$i")
  if [ ! -f "www/$file" ]; then
    echo "Eksik gorsel: $file"
    exit 1
  fi
done

echo "50 seviye kontrol edildi."
echo "BLOOM web dosyalari hazir."
