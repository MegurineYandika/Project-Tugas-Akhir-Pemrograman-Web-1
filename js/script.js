/**
 * ==============================================================================
 * JAVASCRIPT UTAMA - PORTAL EKSPLORASI BANYUWANGI (BUMI BLAMBANGAN)
 * Proyek: Tugas Praktikum Pemrograman Web 1
 * Fitur: Dual-Engine BGM (MP3 + Web Audio Synthesizer Osing), Floating Audio Widget,
 *        Autoplay Welcome Overlay, Filter Kategori, Tab Media Iframe, Modal Dialog.
 * ==============================================================================
 */

(function () {
  'use strict';

  /* ==========================================================================
     1. SISTEM AUDIO LATAR (BGM) DUAL-ENGINE: UMBUL-UMBUL BLAMBANGAN
     ========================================================================== */
  
  const AudioEngine = {
    audioEl: null,
    isPlaying: false,
    volume: 0.7,
    mode: 'auto', // 'mp3' atau 'synthesizer'
    synthContext: null,
    synthInterval: null,
    synthGain: null,
    step: 0,

    // Tangga nada tradisional Gamelan Slendro / Pelog Osing Banyuwangi (Hz)
    melodyNotes: [
      { f: 330, d: 0.35 }, // Mi
      { f: 392, d: 0.35 }, // Sol
      { f: 440, d: 0.45 }, // La
      { f: 494, d: 0.45 }, // Si
      { f: 587, d: 0.60 }, // Re'
      { f: 494, d: 0.35 }, // Si
      { f: 440, d: 0.35 }, // La
      { f: 392, d: 0.50 }, // Sol
      { f: 330, d: 0.40 }, // Mi
      { f: 294, d: 0.40 }, // Re
      { f: 330, d: 0.60 }, // Mi
      { f: 220, d: 0.80 }, // Gong rendah (A2)
      { f: 392, d: 0.35 },
      { f: 440, d: 0.35 },
      { f: 494, d: 0.50 },
      { f: 440, d: 0.35 },
      { f: 392, d: 0.35 },
      { f: 330, d: 0.70 },
      { f: 165, d: 1.00 }  // Kempul Bas (E2)
    ],

    formatTime(seconds) {
      if (isNaN(seconds) || seconds < 0) return '0:00';
      const m = Math.floor(seconds / 60);
      const s = Math.floor(seconds % 60);
      return `${m}:${s < 10 ? '0' : ''}${s}`;
    },

    init() {
      // Buat atau kaitkan elemen audio native
      let existingAudio = document.getElementById('bgmAudio');
      if (!existingAudio) {
        existingAudio = document.createElement('audio');
        existingAudio.id = 'bgmAudio';
        existingAudio.loop = true;
        existingAudio.preload = 'auto';

        const source = document.createElement('source');
        source.src = 'audio/umbul-umbul-blambangan.mp3';
        source.type = 'audio/mpeg';
        existingAudio.appendChild(source);
        document.body.appendChild(existingAudio);
      }
      this.audioEl = existingAudio;

      // Ambil preferensi volume dari localStorage jika ada
      const savedVol = localStorage.getItem('bwi_bgm_volume');
      if (savedVol !== null) {
        this.volume = parseFloat(savedVol);
      }
      this.audioEl.volume = this.volume;

      // Pulihkan langkah synthesizer jika ada
      const savedStep = localStorage.getItem('bwi_bgm_synthStep');
      if (savedStep !== null) {
        this.step = parseInt(savedStep, 10) || 0;
      }

      // Pulihkan titik waktu terakhir pemutaran (currentTime) agar tidak reset saat ganti halaman
      const restoreSavedTime = () => {
        const savedTime = localStorage.getItem('bwi_bgm_currentTime');
        if (savedTime !== null && !isNaN(parseFloat(savedTime))) {
          const t = parseFloat(savedTime);
          if (t > 0 && (!this.audioEl.duration || t < this.audioEl.duration)) {
            try {
              this.audioEl.currentTime = t;
            } catch (err) {
              console.warn('Gagal memulihkan titik waktu audio:', err);
            }
          }
        }
      };

      if (this.audioEl.readyState >= 1) {
        restoreSavedTime();
      } else {
        this.audioEl.addEventListener('loadedmetadata', restoreSavedTime, { once: true });
        this.audioEl.addEventListener('canplay', restoreSavedTime, { once: true });
      }

      // Simpan currentTime secara real-time saat audio berputar & update indikator UI
      let lastSaveTs = 0;
      this.audioEl.addEventListener('timeupdate', () => {
        const now = Date.now();
        if (now - lastSaveTs > 250) {
          lastSaveTs = now;
          if (this.audioEl.currentTime > 0) {
            localStorage.setItem('bwi_bgm_currentTime', this.audioEl.currentTime.toString());
          }
        }

        const currSpan = document.getElementById('audioCurrentTime');
        const durSpan = document.getElementById('audioDuration');
        const bar = document.getElementById('audioProgressBar');

        if (currSpan) currSpan.textContent = this.formatTime(this.audioEl.currentTime);
        if (durSpan && this.audioEl.duration) durSpan.textContent = this.formatTime(this.audioEl.duration);
        if (bar && this.audioEl.duration) {
          const pct = (this.audioEl.currentTime / this.audioEl.duration) * 100;
          bar.style.width = `${pct}%`;
        }
      });

      // Simpan waktu terakhir sebelum halaman ditutup / berpindah secara native
      const saveAudioState = () => {
        if (this.audioEl && this.audioEl.currentTime > 0) {
          localStorage.setItem('bwi_bgm_currentTime', this.audioEl.currentTime.toString());
        }
        localStorage.setItem('bwi_bgm_state', this.isPlaying ? 'playing' : 'paused');
        localStorage.setItem('bwi_bgm_synthStep', this.step.toString());
      };
      window.addEventListener('beforeunload', saveAudioState);
      window.addEventListener('pagehide', saveAudioState);

      // Event listener saat file MP3 selesai atau gagal
      this.audioEl.addEventListener('error', () => {
        console.info('Pemberitahuan: File MP3 lokal dialihkan ke Osing Gamelan Synthesizer.');
        this.mode = 'synthesizer';
        this.updateBadgeUI('Mode: Gamelan Synthesizer Osing');
      });

      this.audioEl.addEventListener('canplaythrough', () => {
        if (this.mode === 'auto') {
          this.mode = 'mp3';
          this.updateBadgeUI('Mode: Audio File MP3');
        }
      });
    },

    // Inisialisasi Synthesizer Web Audio API
    initSynthContext() {
      if (!this.synthContext) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.synthContext = new AudioCtx();
          this.synthGain = this.synthContext.createGain();
          this.synthGain.gain.setValueAtTime(this.volume * 0.35, this.synthContext.currentTime);
          this.synthGain.connect(this.synthContext.destination);
        }
      } else if (this.synthContext.state === 'suspended') {
        this.synthContext.resume();
      }
    },

    // Membunyikan satu nada lonceng gamelan saron/angklung
    playGamelanBell(freq, duration) {
      if (!this.synthContext || freq <= 0) return;
      const now = this.synthContext.currentTime;

      // Osilator utama (karakter instrumen bilah bambu / perunggu)
      const osc = this.synthContext.createOscillator();
      const oscGain = this.synthContext.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      // Overtones gamelan khas
      const overtone = this.synthContext.createOscillator();
      const overGain = this.synthContext.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2.76, now);

      // Pembentukan amplop ADSR (Attack cepat, decay perlahan)
      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.exponentialRampToValueAtTime(0.7, now + 0.02);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration + 0.2);

      overGain.gain.setValueAtTime(0.001, now);
      overGain.gain.exponentialRampToValueAtTime(0.25, now + 0.01);
      overGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.5);

      osc.connect(oscGain);
      overtone.connect(overGain);
      oscGain.connect(this.synthGain);
      overGain.connect(this.synthGain);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + duration + 0.25);
      overtone.stop(now + duration + 0.25);
    },

    startSynthLoop() {
      this.initSynthContext();
      if (!this.synthContext) return;

      const savedStep = localStorage.getItem('bwi_bgm_synthStep');
      if (savedStep !== null) {
        this.step = parseInt(savedStep, 10) || 0;
      }

      clearInterval(this.synthInterval);
      
      const playNext = () => {
        if (!this.isPlaying) return;
        const current = this.melodyNotes[this.step];
        this.playGamelanBell(current.f, current.d);
        this.step = (this.step + 1) % this.melodyNotes.length;
        localStorage.setItem('bwi_bgm_synthStep', this.step.toString());
      };

      playNext();
      this.synthInterval = setInterval(playNext, 480);
    },

    stopSynthLoop() {
      clearInterval(this.synthInterval);
      this.synthInterval = null;
    },

    // Memutar musik
    play() {
      this.isPlaying = true;
      localStorage.setItem('bwi_bgm_state', 'playing');

      // Pastikan posisi terakhir dari last point langsung dipulihkan sebelum melanjutkan
      const savedTime = localStorage.getItem('bwi_bgm_currentTime');
      if (savedTime !== null && this.audioEl && !isNaN(parseFloat(savedTime))) {
        const t = parseFloat(savedTime);
        if (t > 0 && Math.abs(this.audioEl.currentTime - t) > 1.0) {
          try {
            if (!this.audioEl.duration || t < this.audioEl.duration) {
              this.audioEl.currentTime = t;
            }
          } catch (e) {}
        }
      }

      // Coba putar MP3 terlebih dahulu
      if (this.mode === 'mp3' || this.mode === 'auto') {
        const playPromise = this.audioEl.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              this.updateUI(true);
            })
            .catch(() => {
              // Jika autoplay diblokir atau file kosong, fallback ke Web Audio synthesizer
              this.mode = 'synthesizer';
              this.startSynthLoop();
              this.updateUI(true);
              this.updateBadgeUI('Mode: Gamelan Synthesizer Osing');
            });
        }
      } else {
        this.startSynthLoop();
        this.updateUI(true);
      }
    },

    // Menjeda musik
    pause() {
      this.isPlaying = false;
      if (this.audioEl) {
        this.audioEl.pause();
        if (this.audioEl.currentTime > 0) {
          localStorage.setItem('bwi_bgm_currentTime', this.audioEl.currentTime.toString());
        }
      }
      this.stopSynthLoop();
      this.updateUI(false);
      localStorage.setItem('bwi_bgm_state', 'paused');
    },

    toggle() {
      if (this.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
    },

    setVolume(val) {
      this.volume = parseFloat(val);
      if (this.audioEl) {
        this.audioEl.volume = this.volume;
      }
      if (this.synthGain && this.synthContext) {
        this.synthGain.gain.setValueAtTime(this.volume * 0.35, this.synthContext.currentTime);
      }
      localStorage.setItem('bwi_bgm_volume', this.volume);
    },

    updateUI(playing) {
      // Tombol floating audio
      const fabBtn = document.getElementById('audioFabBtn');
      const navAudioBtn = document.getElementById('navAudioBtn');
      const panelPlayBtn = document.getElementById('audioPanelPlayBtn');
      const statusText = document.getElementById('audioStatusText');

      if (fabBtn) {
        fabBtn.classList.toggle('playing', playing);
      }
      if (navAudioBtn) {
        navAudioBtn.classList.toggle('playing', playing);
        const iconSpan = navAudioBtn.querySelector('.nav-audio-icon');
        const textSpan = navAudioBtn.querySelector('.nav-audio-text');
        if (iconSpan) iconSpan.textContent = playing ? '🔊' : '🔈';
        if (textSpan) textSpan.textContent = playing ? 'Lagu Aktif' : 'Putar BGM';
      }
      if (panelPlayBtn) {
        panelPlayBtn.innerHTML = playing ? '<span>⏸ Jeda Musik</span>' : '<span>▶ Putar Musik</span>';
      }
      if (statusText) {
        statusText.textContent = playing ? 'Memutar: Umbul-Umbul Blambangan' : 'Audio Dijeda';
      }
    },

    updateBadgeUI(text) {
      const badge = document.getElementById('audioEngineBadge');
      if (badge) badge.textContent = text;
    }
  };


  /* ==========================================================================
     2. INISIALISASI UI & FLOATING WIDGET
     ========================================================================== */

  function renderFloatingAudioWidget() {
    if (document.querySelector('.floating-audio-widget')) return;

    const widget = document.createElement('div');
    widget.className = 'floating-audio-widget';
    widget.innerHTML = `
      <!-- Panel Pemutar Pop-Out -->
      <div class="audio-panel" id="audioPanel">
        <div class="audio-panel-header">
          <span class="audio-panel-title">🎵 Audio Latar Tradisional</span>
          <button class="audio-close-btn" id="audioPanelCloseBtn" title="Tutup Panel">✕</button>
        </div>
        
        <div class="audio-track-info">
          <div class="audio-thumb-art">
            <img src="images/emblem-banyuwangi.svg" alt="Emblem Banyuwangi">
          </div>
          <div class="audio-meta-text">
            <div class="audio-song-name">Umbul-Umbul Blambangan</div>
            <div class="audio-artist-name">Cipt. Andang C.Y. (Lagu Daerah Osing)</div>
          </div>
        </div>

        <!-- Indikator Waktu & Progress Bar Lagu -->
        <div class="audio-time-row" style="display:flex; justify-content:space-between; font-size:0.75rem; color:var(--color-text-muted); margin: 8px 0 3px;">
          <span id="audioCurrentTime">0:00</span>
          <span id="audioDuration">--:--</span>
        </div>
        <div class="audio-progress-wrap" id="audioProgressWrap" style="width:100%; height:5px; background:rgba(255,255,255,0.12); border-radius:3px; overflow:hidden; margin-bottom:12px; cursor:pointer;" title="Klik untuk melompat menit lagu">
          <div id="audioProgressBar" style="width:0%; height:100%; background:linear-gradient(90deg, #f59e0b, #b91c1c); transition:width 0.15s ease;"></div>
        </div>

        <div class="audio-controls-row">
          <button class="btn-audio-main-play" id="audioPanelPlayBtn">
            <span>▶ Putar Musik</span>
          </button>
          
          <div class="audio-volume-wrap">
            <span class="audio-volume-icon" id="audioVolumeIcon" title="Volume">🔊</span>
            <input type="range" class="audio-volume-slider" id="audioVolumeSlider" min="0" max="1" step="0.05" value="${AudioEngine.volume}">
          </div>
        </div>

        <div class="audio-engine-badge" id="audioEngineBadge">
          Lagu Resmi Bumi Blambangan
        </div>
      </div>

      <!-- Tombol Mengambang (Floating Action Button) -->
      <button class="audio-fab-btn" id="audioFabBtn" title="Kontrol Musik Latar Banyuwangi">
        <span class="audio-icon-vinyl">🎵</span>
        <div class="sound-wave">
          <span class="sound-wave-bar"></span>
          <span class="sound-wave-bar"></span>
          <span class="sound-wave-bar"></span>
          <span class="sound-wave-bar"></span>
        </div>
      </button>
    `;

    document.body.appendChild(widget);

    // Event Listeners Widget
    const fabBtn = document.getElementById('audioFabBtn');
    const panel = document.getElementById('audioPanel');
    const closeBtn = document.getElementById('audioPanelCloseBtn');
    const playBtn = document.getElementById('audioPanelPlayBtn');
    const volSlider = document.getElementById('audioVolumeSlider');
    const volIcon = document.getElementById('audioVolumeIcon');
    const progressWrap = document.getElementById('audioProgressWrap');

    fabBtn.addEventListener('click', (e) => {
      // Jika panel sedang tertutup, buka panel
      if (!panel.classList.contains('open')) {
        panel.classList.add('open');
      } else {
        // Jika sudah terbuka, toggle play/pause
        AudioEngine.toggle();
      }
    });

    closeBtn.addEventListener('click', () => {
      panel.classList.remove('open');
    });

    playBtn.addEventListener('click', () => {
      AudioEngine.toggle();
    });

    if (progressWrap) {
      progressWrap.addEventListener('click', (e) => {
        if (!AudioEngine.audioEl || !AudioEngine.audioEl.duration) return;
        const rect = progressWrap.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const ratio = Math.max(0, Math.min(1, clickX / rect.width));
        const newTime = ratio * AudioEngine.audioEl.duration;
        AudioEngine.audioEl.currentTime = newTime;
        localStorage.setItem('bwi_bgm_currentTime', newTime.toString());
      });
    }

    volSlider.addEventListener('input', (e) => {
      AudioEngine.setVolume(e.target.value);
      if (parseFloat(e.target.value) === 0) {
        volIcon.textContent = '🔇';
      } else {
        volIcon.textContent = '🔊';
      }
    });

    volIcon.addEventListener('click', () => {
      if (AudioEngine.volume > 0) {
        AudioEngine.setVolume(0);
        volSlider.value = 0;
        volIcon.textContent = '🔇';
      } else {
        AudioEngine.setVolume(0.7);
        volSlider.value = 0.7;
        volIcon.textContent = '🔊';
      }
    });
  }


  /* ==========================================================================
     3. OVERLAY MODAL SAMBUTAN & AUTOPLAY CONSENT (BROWSER POLICY FIX)
     ========================================================================== */

  function setupWelcomeOverlay() {
    const hasVisited = sessionStorage.getItem('bwi_welcomed');
    const overlay = document.getElementById('welcomeOverlay');
    if (!overlay) return;

    if (!hasVisited) {
      overlay.classList.add('active');
    }

    const btnWithMusic = document.getElementById('btnWelcomeMusic');
    const btnMuted = document.getElementById('btnWelcomeMute');

    if (btnWithMusic) {
      btnWithMusic.addEventListener('click', () => {
        sessionStorage.setItem('bwi_welcomed', 'true');
        overlay.classList.remove('active');
        AudioEngine.play();
      });
    }

    if (btnMuted) {
      btnMuted.addEventListener('click', () => {
        sessionStorage.setItem('bwi_welcomed', 'true');
        overlay.classList.remove('active');
        AudioEngine.pause();
      });
    }

    // Jika user mengklik sembarang tempat pertama kali di dokumen, bantu pulihkan status jika sebelumnya playing
    const handleFirstUserInteraction = () => {
      const savedState = localStorage.getItem('bwi_bgm_state');
      if (savedState === 'playing' && !AudioEngine.isPlaying) {
        AudioEngine.play();
      }
      document.removeEventListener('click', handleFirstUserInteraction);
    };
    document.addEventListener('click', handleFirstUserInteraction, { once: true });
  }


  /* ==========================================================================
     4. NAVBAR & MOBILE DRAWER NAVIGATION
     ========================================================================== */

  function setupNavbar() {
    const header = document.querySelector('.site-header');
    const navToggle = document.getElementById('navToggleBtn');
    const mainNav = document.getElementById('mainNav');
    const navAudioBtn = document.getElementById('navAudioBtn');

    // Sticky shadow saat di-scroll
    window.addEventListener('scroll', () => {
      if (window.scrollY > 40) {
        header?.classList.add('scrolled');
      } else {
        header?.classList.remove('scrolled');
      }
    });

    // Mobile menu toggle
    if (navToggle && mainNav) {
      navToggle.addEventListener('click', () => {
        mainNav.classList.toggle('active');
        navToggle.setAttribute('aria-expanded', mainNav.classList.contains('active'));
      });

      // Tutup menu saat link diklik
      mainNav.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
          mainNav.classList.remove('active');
        });
      });
    }

    // Nav audio button toggle
    if (navAudioBtn) {
      navAudioBtn.addEventListener('click', () => {
        AudioEngine.toggle();
      });
    }
  }


  /* ==========================================================================
     5. FILTER KATEGORI TRADISI (TRADISI.HTML)
     ========================================================================== */

  function setupTraditionFilters() {
    const filterBtns = document.querySelectorAll('.filter-btn');
    const cards = document.querySelectorAll('.tradition-card');

    if (!filterBtns.length || !cards.length) return;

    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        // Hapus kelas aktif dari tombol lain
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const filter = btn.getAttribute('data-filter');

        cards.forEach(card => {
          const category = card.getAttribute('data-category');
          if (filter === 'all' || category === filter) {
            card.style.display = 'flex';
            card.style.animation = 'fadeIn 0.4s ease forwards';
          } else {
            card.style.display = 'none';
          }
        });
      });
    });
  }


  /* ==========================================================================
     6. TAB MEDIA DESTINASI (SPOT-JEMPOLAN.HTML: FOTO vs GOOGLE MAPS IFRAME)
     ========================================================================== */

  function setupDestinationMediaTabs() {
    const cards = document.querySelectorAll('.destination-card');
    if (!cards.length) return;

    cards.forEach(card => {
      const tabBtns = card.querySelectorAll('.media-tab-btn');
      const panels = card.querySelectorAll('.media-panel');

      tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          tabBtns.forEach(b => b.classList.remove('active'));
          panels.forEach(p => p.classList.remove('active'));

          btn.classList.add('active');
          const target = btn.getAttribute('data-tab');
          const activePanel = card.querySelector(`.media-panel[data-panel="${target}"]`);
          if (activePanel) {
            activePanel.classList.add('active');
          }
        });
      });
    });
  }


  /* ==========================================================================
     7. PETA WILAYAH INTERAKTIF (PETA.HTML)
     ========================================================================== */

  function setupInteractiveMap() {
    const mapIframe = document.getElementById('banyuwangiMapIframe');
    const chips = document.querySelectorAll('.map-chip');
    if (!chips.length || !mapIframe) return;

    // Koleksi koordinat embed Google Maps titik penting Banyuwangi
    const mapLocations = {
      pusat: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3948.8787968430737!2d114.36648731478144!3d-8.21491709408669!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd1548170d7aaab%3A0xe54d68249fc31a1b!2sTaman%20Sri%20Tanjung!5e0!3m2!1sid!2sid!4v1689000000000!5m2!1sid!2sid',
      ijen: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3949.6267784013095!2d114.24075131478093!3d-8.058316994197992!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd146ef9f27c3f7%3A0x8aa55e2d83e18c50!2sKawah%20Ijen!5e0!3m2!1sid!2sid!4v1689000000001!5m2!1sid!2sid',
      alaspurwo: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d63148.82862842416!2d114.36440795493019!3d-8.665792518776092!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd3fb7a00f86237%3A0x608e922aa17351ad!2sTaman%20Nasional%20Alas%20Purwo!5e0!3m2!1sid!2sid!4v1689000000002!5m2!1sid!2sid',
      pulaumerah: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3946.8524419515915!2d114.02450831478278!3d-8.599710993819875!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd3f1c1f1ec7c81%3A0x3344d938b8ca8192!2sPantai%20Pulau%20Merah!5e0!3m2!1sid!2sid!4v1689000000003!5m2!1sid!2sid',
      djawatan: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3947.5312015099713!2d114.21853831478233!3d-8.496350993891461!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd3e4fa8e20fc77%3A0x7d819e0eb3f33ce!2sDe%20Djawatan%20Forest!5e0!3m2!1sid!2sid!4v1689000000004!5m2!1sid!2sid',
      bangsring: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3950.4137813589433!2d114.42571231478044!3d-7.973948994258169!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd139a06ee06ce3%3A0x1d5828e83344a2aa!2sBangsring%20Underwater!5e0!3m2!1sid!2sid!4v1689000000005!5m2!1sid!2sid',
      ketapang: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3949.1245085816827!2d114.39420831478128!3d-8.151978994132896!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x2dd1459a19c63283%3A0x88fca4a9b58ee116!2sPelabuhan%20Ketapang%20Banyuwangi!5e0!3m2!1sid!2sid!4v1689000000006!5m2!1sid!2sid'
    };

    chips.forEach(chip => {
      chip.addEventListener('click', () => {
        chips.forEach(c => c.classList.remove('active'));
        chip.classList.add('active');

        const locKey = chip.getAttribute('data-location');
        if (mapLocations[locKey]) {
          mapIframe.src = mapLocations[locKey];
        }
      });
    });
  }


  /* ==========================================================================
     8. MODAL DETAIL UNIVERSAL (UNTUK BACA SELENGKAPNYA)
     ========================================================================== */

  function setupUniversalDetailModal() {
    let modalOverlay = document.getElementById('detailModalOverlay');
    if (!modalOverlay) {
      modalOverlay = document.createElement('div');
      modalOverlay.id = 'detailModalOverlay';
      modalOverlay.className = 'detail-modal-overlay';
      modalOverlay.innerHTML = `
        <div class="detail-modal-box">
          <button class="detail-modal-close" id="detailModalClose" aria-label="Tutup Modal">✕</button>
          <div class="detail-modal-header">
            <span class="detail-modal-category" id="detailModalCategory">Informasi Lengkap</span>
            <h3 class="detail-modal-title" id="detailModalTitle">Judul</h3>
          </div>
          <div class="detail-modal-body" id="detailModalBody">
            Konten informasi...
          </div>
        </div>
      `;
      document.body.appendChild(modalOverlay);
    }

    const closeBtn = document.getElementById('detailModalClose');
    const titleEl = document.getElementById('detailModalTitle');
    const catEl = document.getElementById('detailModalCategory');
    const bodyEl = document.getElementById('detailModalBody');

    const closeModal = () => modalOverlay.classList.remove('active');
    closeBtn?.addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) closeModal();
    });

    // Delegasi klik tombol baca selengkapnya
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-modal-target]');
      if (!trigger) return;

      e.preventDefault();
      const title = trigger.getAttribute('data-modal-title') || 'Detail Warisan Banyuwangi';
      const category = trigger.getAttribute('data-modal-category') || 'Budaya & Sejarah';
      const content = trigger.getAttribute('data-modal-content') || '';

      if (titleEl) titleEl.textContent = title;
      if (catEl) catEl.textContent = category;
      if (bodyEl) bodyEl.innerHTML = content;

      modalOverlay.classList.add('active');
    });
  }


  /* ==========================================================================
     9. SISTEM NAVIGASI SEAMLESS (CONTINUOUS BGM & SOFT PAGE TRANSITION)
     Mencegah reset audio saat berpindah halaman: Audio berjalan tanpa henti!
     ========================================================================== */

  function setupSeamlessNavigation() {
    // Intersep klik pada seluruh link internal
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;

      const rawHref = link.getAttribute('href');
      if (!rawHref) return;

      // Abaikan anchor murni dalam halaman (#), mailto, tel, javascript, download, target _blank
      if (rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) {
        return;
      }
      if (link.target === '_blank' || link.hasAttribute('download')) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      // Pastikan domain / origin sama
      let destUrl;
      try {
        destUrl = new URL(link.href, window.location.href);
      } catch (err) {
        return;
      }

      if (destUrl.origin !== window.location.origin) {
        return;
      }

      // Jika hanya perubahan hash pada file yang sama
      if (destUrl.pathname === window.location.pathname && destUrl.search === window.location.search) {
        if (destUrl.hash) {
          const targetEl = document.querySelector(destUrl.hash);
          if (targetEl) {
            e.preventDefault();
            targetEl.scrollIntoView({ behavior: 'smooth' });
          }
        }
        return;
      }

      // Jalankan navigasi seamless
      e.preventDefault();
      navigateToPage(destUrl.href, true);
    });

    // Tangani navigasi riwayat browser Back / Forward
    window.addEventListener('popstate', () => {
      navigateToPage(window.location.href, false);
    });
  }

  function navigateToPage(url, pushToHistory = true) {
    const mainEl = document.querySelector('main');
    if (!mainEl) {
      window.location.href = url;
      return;
    }

    // Simpan timestamp audio ke localStorage sebelum navigasi
    if (AudioEngine.audioEl && AudioEngine.audioEl.currentTime > 0) {
      localStorage.setItem('bwi_bgm_currentTime', AudioEngine.audioEl.currentTime.toString());
    }

    // Efek transisi visual keluar (fade-out halus)
    mainEl.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
    mainEl.style.opacity = '0.35';
    mainEl.style.transform = 'translateY(6px)';

    fetch(url)
      .then(response => {
        if (!response.ok) throw new Error('Gagal memuat dokumen: ' + response.status);
        return response.text();
      })
      .then(htmlText => {
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlText, 'text/html');

        const newMain = doc.querySelector('main');
        if (!newMain) {
          window.location.href = url;
          return;
        }

        // Ganti judul dokumen
        if (doc.title) {
          document.title = doc.title;
        }

        // Ganti konten <main> secara dinamis (Audio player tetap hidup di background!)
        mainEl.innerHTML = newMain.innerHTML;

        // Efek transisi masuk (fade-in)
        mainEl.style.opacity = '1';
        mainEl.style.transform = 'translateY(0)';

        // Perbarui riwayat browser
        if (pushToHistory) {
          window.history.pushState(null, doc.title, url);
        }

        // Perbarui indikator menu navigasi aktif di header dan footer
        updateActiveNavLinks(url);

        // Scroll ke atas halaman atau ke anchor tujuan
        const destObj = new URL(url, window.location.href);
        if (destObj.hash) {
          setTimeout(() => {
            const targetEl = document.querySelector(destObj.hash);
            if (targetEl) {
              targetEl.scrollIntoView({ behavior: 'smooth' });
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }, 60);
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        // Tutup mobile drawer jika terbuka
        const mainNav = document.getElementById('mainNav');
        if (mainNav) mainNav.classList.remove('active');

        // Re-inisialisasi komponen interaktif halaman baru
        setupTraditionFilters();
        setupDestinationMediaTabs();
        setupInteractiveMap();

        // Pastikan Audio UI tetap sinkron
        AudioEngine.updateUI(AudioEngine.isPlaying);
      })
      .catch(err => {
        console.warn('Navigasi seamless beralih ke native HTTP reload:', err);
        window.location.href = url;
      });
  }

  function updateActiveNavLinks(targetUrl) {
    let destFile = 'index.html';
    try {
      const urlObj = new URL(targetUrl, window.location.href);
      destFile = urlObj.pathname.split('/').pop() || 'index.html';
    } catch (e) {}

    document.querySelectorAll('.nav-link').forEach(link => {
      const href = link.getAttribute('href');
      if (!href) return;
      const file = href.split('#')[0].split('/').pop() || 'index.html';

      if (file === destFile) {
        link.classList.add('active');
      } else {
        link.classList.remove('active');
      }
    });
  }


  /* ==========================================================================
     10. INISIALISASI SAAT DOM SIAP
     ========================================================================== */

  document.addEventListener('DOMContentLoaded', () => {
    AudioEngine.init();
    renderFloatingAudioWidget();
    setupWelcomeOverlay();
    setupNavbar();
    setupTraditionFilters();
    setupDestinationMediaTabs();
    setupInteractiveMap();
    setupUniversalDetailModal();
    setupSeamlessNavigation();

    // Pulihkan status pemutaran jika user berpindah halaman dan sebelumnya sedang aktif
    const savedState = localStorage.getItem('bwi_bgm_state');
    if (savedState === 'playing') {
      AudioEngine.play();
    }
  });

})();

