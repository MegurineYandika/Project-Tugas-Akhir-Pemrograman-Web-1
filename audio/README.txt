============================================================
PANDUAN AUDIO LATAR (BGM) - UMBUL-UMBUL BLAMBANGAN
============================================================

Proyek ini telah dikonfigurasi dengan sistem Dual-Engine Audio:

1. ENGINE UTAMA (File Lokal MP3):
   - Lokasi file: audio/umbul-umbul-blambangan.mp3
   - Anda dapat menimpa/mengganti file ini dengan file rekaman MP3 
     resmi lagu daerah "Umbul-Umbul Blambangan" (ciptaan Andang C.Y.).

2. ENGINE CADANGAN (Web Audio API Synthesizer):
   - Jika file MP3 tidak ada, rusak, atau belum dimuat, JavaScript 
     (script.js) secara otomatis menyintesis instrumen gamelan Osing 
     laras pelog/slendro tradisional secara langsung di browser tanpa 
     perlu koneksi internet atau library eksternal.

3. KONTROL AUDIO:
   - Floating widget di pojok kanan bawah dapat digunakan untuk Play / Pause,
     mengatur volume, dan melihat animasi visualizer gelombang suara.
   - Tersedia tombol interaksi pertama (Welcome Banner) agar audio dapat 
     langsung diputar tanpa terblokir oleh Autoplay Policy browser modern.
============================================================

