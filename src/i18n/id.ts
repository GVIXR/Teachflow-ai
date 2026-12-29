import type { Messages } from "./en";

/** Indonesian UI strings. `Messages` makes every key of `en` required here. */
export const id: Messages = {
  app: {
    name: "TeachFlow AI",
  },
  validation: {
    required: "Isian ini wajib diisi.",
    tooLong: "Maksimal {max} karakter.",
    tooLongGeneric: "Isian ini terlalu panjang.",
    notInteger: "Masukkan bilangan bulat.",
    outOfRange: "Masukkan nilai antara {min} dan {max}.",
    outOfRangeMax: "Masukkan paling banyak {max} butir.",
    outOfRangeGeneric: "Nilai ini di luar rentang yang diizinkan.",
    invalidOption: "Pilih salah satu pilihan yang tersedia.",
    duplicate: "Hapus isian yang sama.",
    invalidFormat: "Format isian tidak sesuai.",
    notAllowed: "Nilai ini tidak diizinkan.",
    httpsRequired: "Penyedia cloud harus memakai alamat HTTPS.",
    loopbackRequired:
      "Penyedia lokal harus mengarah ke komputer ini (localhost atau 127.0.0.1).",
  },
  nav: {
    label: "Navigasi utama",
    breadcrumb: "Jejak halaman",
    groups: {
      workspace: "Ruang Kerja",
    },
    items: {
      dashboard: "Dasbor",
      marketplace: "Galeri Plugin",
      plugins: "Plugin Tersedia",
      resources: "Materi Saya",
      settings: "Pengaturan",
      quizGenerator: "Generator Kuis",
    },
    switchToLight: "Ganti ke tema terang",
    switchToDark: "Ganti ke tema gelap",
  },
  plugins: {
    categories: {
      planning: "Perencanaan",
      assessment: "Penilaian",
      worksheets: "Lembar kerja",
    },
    status: {
      ready: "Siap",
      planned: "Direncanakan",
    },
    open: "Buka",
    openNamed: "Buka {name}",
    notYet: "Belum tersedia",
    items: {
      "quiz-generator": {
        name: "Generator Kuis",
        description:
          "Ubah topik menjadi kuis siap pakai dengan beragam jenis soal.",
      },
      "lesson-planner": {
        name: "Perencana Pelajaran",
        description:
          "Susun rencana untuk satu pelajaran, dari tujuan sampai kegiatan.",
      },
      "worksheet-maker": {
        name: "Pembuat Lembar Kerja",
        description:
          "Buat lembar latihan siap cetak yang sesuai dengan topik dan kelas Anda.",
      },
      "rubric-generator": {
        name: "Generator Rubrik",
        description:
          "Tulis kriteria penilaian dan tingkat pencapaian untuk sebuah tugas.",
      },
      "essay-grader": {
        name: "Penilai Esai",
        description:
          "Buat draf umpan balik esai siswa berdasarkan rubrik untuk Anda periksa.",
      },
    },
  },
  labels: {
    educationLevels: {
      primary: "SD (Kelas 1–6)",
      "lower-secondary": "SMP (Kelas 7–9)",
      "upper-secondary": "SMA (Kelas 10–12)",
      vocational: "SMK (Kelas 10–12)",
    },
    outputLanguages: {
      en: "Bahasa Inggris",
      id: "Bahasa Indonesia",
    },
    uiLocales: {
      en: "English",
      id: "Bahasa Indonesia",
    },
    resourceKinds: {
      quiz: "Kuis",
    },
    providerKinds: {
      cloud: "Cloud",
      local: "Lokal",
    },
    protocols: {
      openai: "OpenAI",
      anthropic: "Anthropic",
      gemini: "Google Gemini",
      "openai-compatible": "Kompatibel OpenAI",
      ollama: "Ollama",
    },
    questionTypes: {
      "multiple-choice": "Pilihan Ganda",
      "true-false": "Benar/Salah",
      "short-answer": "Isian Singkat",
      essay: "Esai",
    },
  },
  pages: {
    dashboard: {
      title: "Dasbor",
      description: "Lanjutkan pekerjaan terakhir atau mulai yang baru.",
      start: {
        title: "Apa yang akan Anda ajarkan berikutnya?",
        body: "Beri plugin topik dan kelas Anda, periksa draf yang dibuatnya, lalu simpan di Materi Saya.",
        newQuiz: "Kuis baru",
        browse: "Jelajahi galeri",
      },
      costCloud: "Ditagihkan ke akun API Anda.",
      costLocal: "Gratis di komputer ini.",
      costAgent: "Memakai kuota akun {vendor} Anda.",
      runner: {
        title: "Kuis dibuat dengan",
        loading: "Memeriksa layanan AI…",
        cloud:
          "Permintaan kuis Anda dikirim ke {name} lewat internet. Ditagihkan ke akun API Anda.",
        local:
          "Permintaan kuis Anda tetap di komputer ini. Gratis dijalankan secara lokal.",
        agent:
          "Berjalan di komputer ini dengan login {vendor} Anda sendiri. Permintaan dikirim ke cloud {vendor} dan memakai kuota akun {vendor} Anda.",
        none: "Layanan AI belum disiapkan",
        noneHint:
          "Tambahkan layanan cloud atau model di komputer ini sebelum membuat kuis pertama.",
        loadError: "Layanan AI tidak dapat diperiksa.",
        retry: "Coba Lagi",
        setUp: "Siapkan layanan AI",
        change: "Ubah",
      },
      recent: {
        title: "Materi terbaru",
        viewAll: "Lihat semua",
        empty:
          "Belum ada yang disimpan. Kuis yang Anda terima akan muncul di sini.",
        loadError: "Materi Anda tidak dapat dimuat.",
      },
      yourPlugins: {
        title: "Plugin Anda",
        viewAll: "Lihat yang tersedia",
        planned: "{count} lagi sedang direncanakan.",
        plannedLink: "Lihat Galeri Plugin",
      },
    },
    marketplace: {
      title: "Galeri Plugin",
      description: "Plugin untuk persiapan mengajar sehari-hari.",
      count: "{ready} siap, {planned} direncanakan",
      howTitle: "Cara kerja plugin",
      steps: {
        topic: {
          title: "Topik Anda",
          body: "Tuliskan apa yang Anda ajarkan dan untuk kelas berapa.",
        },
        plugin: {
          title: "Plugin membuat draf",
          body: "Plugin berjalan dengan layanan AI yang Anda pilih di Pengaturan.",
        },
        resource: {
          title: "Anda periksa dan simpan",
          body: "Edit drafnya, lalu simpan di Materi Saya.",
        },
      },
      browseTitle: "Jelajahi plugin",
      browseCount: "{count} plugin",
    },
    plugins: {
      title: "Plugin Tersedia",
      description: "Plugin yang siap dipakai di komputer ini.",
      heading: "Siap digunakan",
      count: "{count} siap",
      more: "Plugin lain sedang direncanakan.",
      moreLink: "Lihat Galeri Plugin",
    },
    resources: {
      title: "Materi Saya",
      description: "Materi yang Anda buat dan simpan.",
      emptyTitle: "Belum ada yang disimpan",
      emptyBody:
        "Kuis yang Anda terima di plugin akan muncul di sini, dikelompokkan menurut hari terakhir Anda mengubahnya.",
      emptyAction: "Buka Generator Kuis",
      loadError: "Materi Anda tidak dapat dimuat.",
      retry: "Coba Lagi",
      updated: "Diperbarui {date}",
      openResource: "Buka {title}",
      filters: {
        label: "Cari dan filter",
        search: "Cari",
        searchPlaceholder: "Judul atau mata pelajaran",
        kind: "Jenis",
        allKinds: "Semua jenis",
        language: "Bahasa",
        allLanguages: "Semua bahasa",
        sort: "Urutkan",
        reset: "Hapus Filter",
        resultCount: "{count} materi",
        noResults: "Tidak ada materi yang cocok",
        noResultsBody: "Coba kata lain atau hapus filter.",
        sorts: {
          "updated-desc": "Terakhir diubah",
          "updated-asc": "Paling lama tidak diubah",
          "created-desc": "Terbaru dibuat",
          "created-asc": "Terlama dibuat",
          "title-asc": "Judul, A ke Z",
          "title-desc": "Judul, Z ke A",
        },
      },
      groups: {
        today: "Hari ini",
        yesterday: "Kemarin",
        week: "7 hari terakhir",
        month: "30 hari terakhir",
        older: "Lebih lama",
      },
      detail: {
        back: "Kembali ke daftar",
        subject: "Mata Pelajaran",
        topic: "Topik",
        level: "Jenjang Pendidikan",
        grade: "Kelas",
        language: "Bahasa",
        created: "Dibuat",
        updated: "Terakhir Diubah",
        questions: "Soal ({count})",
        origin: "Asal",
        provider: "Penyedia",
        model: "Model",
        deleteButton: "Hapus Materi",
        deleteConfirm: 'Hapus "{title}"? Tindakan ini tidak dapat dibatalkan.',
        deleteConfirmAction: "Ya, hapus",
        deleteCancel: "Batal",
        deleteError: "Materi ini tidak dapat dihapus.",
        loadError: "Materi ini tidak dapat dimuat.",
      },
      pagination: {
        label: "Halaman",
        previous: "Sebelumnya",
        next: "Berikutnya",
      },
    },
    aiProviders: {
      title: "Penyedia AI",
      description:
        "Layanan cloud dan model di komputer ini yang dapat dipakai plugin. Kunci API disimpan di penyimpanan aman sistem Anda.",
      advancedTitle: "Lanjutan: penyedia dengan kunci API & URL lokal",
      advancedSummary:
        "Penyiapan manual opsional untuk OpenAI, Anthropic, endpoint yang kompatibel dengan OpenAI, atau server Ollama lokal.",
      back: "Kembali ke layanan AI",
      cloudTitle: "Layanan cloud",
      cloudHint: "Permintaan dikirim lewat internet ke layanan tersebut.",
      localTitle: "Di komputer ini",
      localHint: "Permintaan tetap di komputer ini.",
      emptyTitle: "Belum ada penyedia yang terhubung",
      emptyBody:
        "Tambahkan penyedia untuk memakai alat bertenaga AI. Kunci API disimpan di penyimpanan aman sistem Anda, tidak pernah di berkas biasa.",
      sections: {
        identity: "Penyedia",
        credential: "Kredensial",
        activeProvider: "Penyedia Aktif",
      },
      providerNotFound: "Penyedia tidak ditemukan.",
      addProvider: "Tambah Penyedia",
      editProvider: "Edit Penyedia",
      retry: "Coba Lagi",
      loadError: "Daftar penyedia Anda tidak dapat dimuat.",
      save: "Simpan",
      saving: "Menyimpan…",
      saved: "Penyedia disimpan.",
      saveError: "Penyedia ini tidak dapat disimpan.",
      cancel: "Batal",
      deleteProvider: "Hapus Penyedia",
      deleteConfirm: "Hapus penyedia ini? Tindakan ini tidak dapat dibatalkan.",
      deleteConfirmAction: "Ya, hapus",
      deleteError: "Penyedia ini tidak dapat dihapus.",
      active: "Aktif",
      setActive: "Jadikan penyedia aktif",
      unsetActive: "Berhenti memakai sebagai penyedia aktif",
      setActiveError: "Penyedia aktif tidak dapat diubah.",
      credentialStored: "Kunci API tersimpan",
      credentialNone: "Tidak ada kunci API",
      credentialNotRequired: "Tidak perlu kredensial",
      addApiKey: "Tambah Kunci API",
      addApiKeyHint:
        "Simpan penyedia terlebih dahulu, lalu tambahkan kunci API.",
      replaceApiKey: "Ganti Kunci API",
      removeApiKey: "Hapus Kunci API",
      removeApiKeyConfirm:
        "Hapus kunci API yang tersimpan untuk penyedia ini? Permintaan cloud tidak akan berfungsi sampai Anda menambahkan kunci baru.",
      removeApiKeyConfirmAction: "Ya, hapus kunci",
      apiKeyLabel: "Kunci API",
      apiKeyPlaceholder: "Tempel kunci API Anda di sini",
      saveApiKey: "Simpan Kunci",
      savingApiKey: "Menyimpan…",
      apiKeySaved: "Kunci API disimpan.",
      apiKeyRemoved: "Kunci API dihapus.",
      apiKeySaveError: "Kunci API tidak dapat disimpan.",
      apiKeyCleared:
        "Penyedia disimpan. Kunci API-nya dihapus karena jenis atau URL penyedia berubah. Tambahkan kunci untuk alamat yang baru.",
      apiKeyRemoveError: "Kunci API tidak dapat dihapus.",
      credentialUnavailable:
        "Penyimpanan aman tidak tersedia di sistem ini. Penyedia cloud yang memerlukan kunci API tidak dapat dipakai.",
      testConnection: "Tes Koneksi",
      testingConnection: "Mengetes…",
      testOutcomes: {
        connected: "Terhubung.",
        rateLimited:
          "Penyedia menjawab, tetapi batas pemakaiannya tercapai. Coba lagi nanti.",
        missingKey: "Belum ada kunci API.",
        badKey: "Kunci API ditolak. Periksa kuncinya.",
        badRequest: "Penyedia menolak permintaan. Periksa nama modelnya.",
        httpError: "Penyedia mengembalikan galat (HTTP {status}).",
        modelMissing:
          'Model "{model}" belum terpasang. Jalankan ollama pull {model} atau pilih model lain.',
        badModelList: "Daftar model Ollama tidak dapat dibaca.",
        timedOut: "Koneksi terlalu lama.",
        unreachable:
          "Tidak dapat terhubung. Periksa alamatnya dan pastikan layanannya berjalan.",
        networkError: "Gangguan jaringan.",
        unsupported: "Protokol ini belum didukung.",
      },
      fields: {
        label: "Nama",
        protocol: "Protokol",
        kind: "Jenis",
        baseUrl: "URL Dasar",
        model: "Model",
        id: "ID Penyedia",
        modelSource: "Sumber Model",
        suggestedModel: "Model yang Disarankan",
        customModel: "ID Model Khusus",
        modelFromOllama: "Dari Ollama",
        modelCustom: "Khusus",
        modelPlaceholder: "mis. {example}",
      },
      refreshModels: "Segarkan",
      refreshModelsLabel: "Segarkan daftar model Ollama",
      hints: {
        baseUrlCloud: "Harus memakai HTTPS, mis. https://api.openai.com/v1",
        baseUrlLocal:
          "Harus mengarah ke komputer ini, mis. http://localhost:11434",
        id: "Dibuat otomatis dari nama penyedia.",
        geminiNotSupported:
          "Protokol asli Gemini belum didukung. Pakai Kompatibel OpenAI dengan endpoint Gemini yang kompatibel dengan OpenAI (https://generativelanguage.googleapis.com/v1beta/openai).",
        geminiProtocolWarning:
          "Protokol asli Google Gemini belum didukung. Untuk memakai Gemini, tambahkan penyedia Kompatibel OpenAI dengan URL Dasar https://generativelanguage.googleapis.com/v1beta/openai.",
        customModelHint:
          "Masukkan ID model apa pun yang didukung penyedia Anda. Isian ini menggantikan model yang disarankan.",
        ollamaModelsLoading: "Memuat model yang tersedia…",
        ollamaModelsError: "Daftar model dari Ollama tidak dapat dimuat.",
        ollamaModelsEmpty:
          "Model tidak ditemukan. Unduh model dengan: ollama pull llama3",
      },
      agents: {
        title: "Aplikasi agen",
        description:
          "TeachFlow dapat menjalankan Codex atau Antigravity di komputer ini dengan akun Anda sendiri. Permintaan Anda dikirim ke cloud vendor dan dihitung dalam batas pemakaian akun tersebut. TeachFlow tidak pernah melihat data login Anda.",
        heading: "{name} dari {vendor}",
        checkAgain: "Periksa Lagi",
        checking: "Memeriksa…",
        loadError: "Aplikasi agen tidak dapat diperiksa.",
        installed: "Terpasang",
        notInstalled: "Belum terpasang",
        notInstalledHint:
          "Pasang dari {vendor}, atau atur lokasi programnya di bawah.",
        unsupported:
          "{path} ditemukan, tetapi TeachFlow tidak dapat menjalankan berkas .cmd dari npm. Atur lokasi ke programnya langsung.",
        version: "Versi",
        program: "Lokasi program",
        signIn: "Status login",
        signedIn: "Sudah login",
        signInWithChatGpt: "Login dengan ChatGPT",
        signInHint:
          "Membuka halaman OpenAI di browser Anda. TeachFlow tidak pernah melihat kata sandi Anda.",
        signInWaiting: "Selesaikan login di browser, lalu kembali ke sini.",
        signInCancel: "Batalkan Login",
        signInError: "Login gagal.",
        notSignedIn: "Belum login. Jalankan {command} di terminal.",
        signInUnknown:
          "Tidak dapat diperiksa dari sini. Jika gagal dijalankan, jalankan {command} di terminal untuk login.",
        pathLabel: "Lokasi Program",
        pathHint: "Opsional. Kosongkan agar dicari otomatis.",
        modelLabel: "Model",
        modelHint: "Opsional. Kosongkan untuk memakai model bawaan aplikasi.",
        save: "Simpan Pengaturan",
        saving: "Menyimpan…",
        saved: "Pengaturan disimpan.",
        saveError: "Pengaturan ini tidak dapat disimpan.",
      },
      mcp: {
        title: "Pakai TeachFlow dari Claude",
        description:
          "Claude Desktop dan Claude Code dapat menyimpan kuis ke Materi Saya lewat server MCP TeachFlow. TeachFlow tidak mengubah pengaturan aplikasi tersebut: salin sendiri salah satu teks berikut ke aplikasinya. Selama terhubung, Claude dapat membaca dan menambah materi Anda.",
        loadError: "Berkas program TeachFlow tidak ditemukan.",
        claudeCodeTitle: "Claude Code",
        claudeCodeHint: "Jalankan sekali di terminal:",
        claudeDesktopTitle: "Claude Desktop",
        claudeDesktopHint:
          "Tambahkan ini ke claude_desktop_config.json (di Claude Desktop: Settings, Developer, Edit Config), lalu mulai ulang Claude Desktop:",
        copy: "Salin",
        copied: "Disalin.",
        copyFailed: "Tidak dapat menyalin. Pilih teksnya dan salin sendiri.",
      },
    },
    quizGenerator: {
      title: "Generator Kuis",
      description: "Buat kuis dari topik apa pun dengan AI.",
      sectionInput: "Detail kuis",
      subjectLabel: "Mata Pelajaran",
      subjectPlaceholder: "mis. IPA, Sejarah, Matematika",
      topicLabel: "Topik",
      topicPlaceholder: "mis. Proklamasi Kemerdekaan",
      educationLevelLabel: "Jenjang Pendidikan",
      gradeLabel: "Kelas",
      questionCountLabel: "Jumlah Soal",
      questionTypesLabel: "Jenis Soal",
      difficultyLabel: "Tingkat Kesulitan",
      outputLanguageLabel: "Bahasa Hasil",
      learningObjectivesLabel: "Tujuan Pembelajaran",
      learningObjectivesPlaceholder: "Satu tujuan per baris (opsional)",
      generate: "Buat Kuis",
      generatingWith: "Membuat dengan {name}…",
      agentSlowHint:
        "Aplikasi agen bisa memerlukan satu atau dua menit, dan berhenti setelah 5 menit.",
      runWith: "Buat Dengan",
      runWithHint:
        "Penyedia cloud menerima permintaan kuis Anda lewat internet; penyedia lokal menyimpannya di komputer ini.",
      runWithAgentHint:
        "Menjalankan aplikasi agen di komputer ini dengan login Anda sendiri. Permintaan kuis Anda dikirim ke cloud vendor dan memakai batas pemakaian akun Anda.",
      runnerProvider: "{name}, {model} ({kind})",
      runnerAgent: "{name} dari {vendor} (aplikasi agen, Cloud)",
      cancel: "Batal",
      regenerate: "Buat Ulang",
      acceptAndSave: "Terima & Simpan",
      editQuestion: "Edit",
      reviewTitle: "Periksa Kuis Anda",
      reviewDescription:
        "Periksa dan edit kuis yang dibuat sebelum menyimpannya sebagai materi.",
      question: "Soal",
      of: "dari",
      questionOf: "Soal {index} dari {total}",
      saving: "Menyimpan…",
      showAnswerKey: "Tampilkan kunci jawaban",
      hideAnswerKey: "Sembunyikan kunci jawaban",
      correctLabel: "Benar",
      answerKeyHeading: "Salinan guru — termasuk kunci jawaban",
      answerLabel: "Jawaban:",
      explanationLabel: "Penjelasan:",
      studentLine:
        "Nama: ___________________________    Tanggal: _______________",
      copyTxt: "Salin teks",
      copiedTxt: "Disalin",
      copyFailed: "Tidak dapat menyalin. Coba unduh berkas .txt.",
      downloadStudentTxt: "Unduh .txt (Siswa)",
      downloadAnswerKeyTxt: "Unduh .txt (Kunci jawaban)",
      downloadPdf: "Unduh .pdf",
      downloadDocx: "Unduh .docx",
      exporting: "Mengekspor…",
      exportError: "Kuis ini tidak dapat diekspor.",
      pdfSymbolsError:
        "Kuis ini memuat simbol, seperti √ atau ≤, yang tidak dapat ditampilkan di PDF. Unduh berkas .docx saja.",
      editDetails: "Edit detail",
      generatedWith: "Dibuat dengan {name} · {model} ({kind})",
      cancelledTitle: "Pembuatan dibatalkan",
      cancelledBody:
        "Tidak ada kuis yang disimpan. Topik dan pengaturan Anda masih utuh.",
      fallbackConfirmTitle: "Layanan AI utama gagal",
      fallbackConfirmBody:
        "{primary} tidak dapat menyelesaikan permintaan ini. Coba lagi dengan {fallback} ({model}, {kind})?",
      fallbackCostCloud:
        "Permintaan akan dikirim lewat internet ke {fallback} dan mungkin dikenai biaya API.",
      fallbackCostLocal: "Permintaan tetap di komputer ini dengan {fallback}.",
      fallbackConfirmAction: "Coba dengan {fallback}",
      fallbackDeclineAction: "Tetap di {primary}",
      acceptedTitle: "Kuis Disimpan",
      acceptedBody: "Kuis Anda disimpan di Materi Saya.",
      goToResources: "Buka Materi Saya",
      generateAnother: "Buat Kuis Lain",
      noProvider: "Belum ada penyedia AI yang dipilih.",
      noProviderHint:
        "Tambahkan layanan AI di Pengaturan dan jadikan aktif, atau pasang aplikasi agen.",
      goToProviders: "Siapkan layanan AI",
      signedOut: "Login ke {name} terlebih dahulu.",
      signedOutHint:
        "Login dengan akun {vendor} Anda. Jika browser tidak terbuka, jalankan {command} di terminal, lalu muat ulang. Anda juga dapat menambahkan kunci API di Pengaturan, Layanan AI.",
      noCredential: "Kunci API diperlukan.",
      noCredentialHint:
        "Tambahkan kunci API untuk penyedia aktif di Pengaturan, Layanan AI.",
      providerError: "Penyedia tidak dapat dihubungi.",
      providerUnavailable:
        "Layanan AI sedang tidak tersedia. Periksa koneksi internet atau server lokal Anda, lalu coba lagi.",
      credentialUnavailableError:
        "Penyimpanan aman tidak tersedia di komputer ini, sehingga kunci API tidak dapat dibaca.",
      credentialFailedError:
        "Kunci API tidak dapat dibaca atau ditolak. Periksa kunci Anda di Pengaturan, Layanan AI.",
      invalidOutput: "Format jawaban AI tidak sesuai. Coba buat ulang.",
      saveError: "Kuis tidak dapat disimpan.",
      unsupportedProtocol:
        "Protokol penyedia ini belum didukung. Ganti ke Kompatibel OpenAI di pengaturan penyedia.",
      openAiServices: "Buka layanan AI",
      retrySave: "Coba Simpan Lagi",
      staleConfig:
        "Penyedia dalam pengaturan plugin Anda sudah tidak ada. Perbarui di Pengaturan, Layanan AI, atau pilih penyedia aktif.",
      fallbackBanner: "Memakai cadangan: {name}",
      retryHint: "Coba lagi atau pilih penyedia lain.",
      answerTrue: "Benar",
      answerFalse: "Salah",
      sampleAnswerLabel: "Contoh jawaban:",
      guidanceLabel: "Panduan penilaian:",
      difficultyOptions: {
        easy: "Mudah",
        medium: "Sedang",
        hard: "Sulit",
        mixed: "Campuran",
      },
      questionTypeLabels: {
        "multiple-choice": "Pilihan Ganda",
        "true-false": "Benar / Salah",
        "short-answer": "Isian Singkat",
        essay: "Esai",
      },
      editor: {
        done: "Selesai",
        titleLabel: "Judul kuis",
        editTitle: "Edit judul kuis",
        editNumber: "Edit soal {number}",
        removeNumber: "Hapus soal {number}",
        remove: "Hapus",
        removed: "Soal {number} dihapus.",
        undo: "Urungkan",
        prompt: "Pertanyaan",
        options: "Pilihan jawaban",
        optionsHint:
          "Pilih jawaban yang benar. Untuk menghapusnya, tandai dulu pilihan lain sebagai jawaban benar.",
        option: "Pilihan {letter}",
        markCorrect: "Tandai pilihan {letter} sebagai jawaban benar",
        addOption: "Tambah Pilihan",
        removeOption: "Hapus pilihan {letter}",
        answer: "Jawaban yang benar",
        newType: "Jenis soal baru",
        add: "Tambah Soal",
        total: "{count} dari maksimal {max} soal",
        incomplete: "Soal ini belum lengkap.",
        problems: "Beberapa isian masih perlu diperbaiki sebelum disimpan.",
        discard: "Hasil edit Anda pada kuis ini akan hilang.",
        keep: "Lanjut Mengedit",
        discardAndRegenerate: "Buang dan Buat Ulang",
        discardAndEditDetails: "Buang dan Edit Detail",
      },
    },
    device: {
      title: "Perangkat ini",
      description:
        "Spesifikasi perangkat keras dan kemampuan AI lokal komputer ini.",
      refreshButton: "Segarkan",
      refreshing: "Menyegarkan…",
      loadError: "Informasi perangkat tidak dapat dibaca.",
      retry: "Coba Lagi",
      sections: {
        hardware: "Perangkat Keras",
        capability: "Kemampuan AI Lokal",
        localSoftware: "Perangkat Lunak AI Lokal",
        modelRecommendations: "Rekomendasi Model",
      },
      hardware: {
        cpu: "CPU",
        cores: "inti",
        threads: "thread",
        ram: "RAM",
        available: "tersedia",
        swap: "Memori swap",
        gpu: "GPU",
        vram: "VRAM",
        computeCapability: "Kemampuan Komputasi",
        gpuAcceleration: "Akselerasi LLM",
        accelerationYes: "Diperkirakan tersedia (SM ≥ 5.0)",
        accelerationNo: "Tidak tersedia",
        accelerationUnknown: "Tidak diketahui",
        storage: "Penyimpanan",
        free: "kosong",
        os: "Sistem Operasi",
        kernel: "Kernel",
        arch: "Arsitektur",
        unknown: "—",
        detectedVia: "Terdeteksi lewat",
      },
      capability: {
        tiers: [
          {
            label: "Tidak didukung",
            description:
              "Perangkat ini tidak dapat menjalankan model AI lokal. Pakai penyedia cloud.",
          },
          {
            label: "Terbatas",
            description:
              "Hanya model sangat kecil (1–3B parameter). Jawaban akan lambat.",
          },
          {
            label: "Mampu",
            description:
              "Model kecil sampai sedang (3–7B parameter). Kecepatan wajar dengan 4 thread atau lebih.",
          },
          {
            label: "Kuat",
            description:
              "Model sedang sampai besar (7–13B parameter). Kinerja baik.",
          },
          {
            label: "Sangat kuat",
            description:
              "Model besar (30B parameter atau lebih). Sangat cocok untuk AI lokal.",
          },
        ],
        factorTexts: {
          highMemoryPressure:
            "Memori yang kosong kurang dari 30%. Tutup aplikasi lain.",
          someMemoryPressure:
            "Memori yang kosong hanya 30–40%. Sebaiknya tutup aplikasi di latar belakang.",
          oneThread:
            "CPU hanya punya satu thread, jadi jawaban akan sangat lambat. AI lokal tidak disarankan.",
          twoThreads:
            "CPU hanya punya dua thread, jadi model di atas 3B parameter akan lambat.",
          manyThreads: "8 thread CPU atau lebih: bagus untuk AI lokal.",
          cpu32Bit: "CPU 32-bit: sebagian besar model saat ini butuh 64-bit.",
          arm64:
            "CPU ARM64. Di Apple Silicon, Ollama dapat memakai chip grafisnya (Metal).",
          slowCpu: "CPU lambat ({mhz} MHz): jawaban akan sangat lambat.",
          gpu: "Akselerasi GPU tersedia: {name}.",
          gpuTooOld:
            "{name} terlalu lama untuk mempercepat model AI (SM {version}, perlu 5.0).",
          gpuUnclear:
            "{name} ditemukan, tetapi belum jelas apakah dapat mempercepat model AI.",
        },
        estimateNote:
          "Ini perkiraan berdasarkan spesifikasi perangkat keras. Kinerja sebenarnya bergantung pada kuantisasi model, versi Ollama, dan kondisi sistem saat dijalankan.",
        factors: "Faktor yang dipertimbangkan:",
      },
      software: {
        ollama: "Ollama",
        lmStudio: "LM Studio",
        running: "Berjalan",
        notFound: "Tidak ditemukan",
        timeout: "Tidak merespons (waktu habis)",
        error: "Galat",
        installHint:
          "Ollama tidak berjalan. Pasang dari ollama.com lalu jalankan: ollama pull llama3.2",
      },
      models: {
        comfortable: "Nyaman",
        possible: "Mungkin (pas-pasan)",
        notRecommended: "Tidak Disarankan",
        comfortableHint:
          "Seharusnya berjalan dengan sisa RAM 25%. Risiko swap rendah.",
        possibleHint:
          "Muat di RAM yang tersedia, tetapi tanpa sisa. Bisa memakai swap saat beban tinggi.",
        notRecommendedHint:
          "Tidak muat di RAM yang tersedia saat ini, atau membutuhkan lebih banyak thread CPU.",
        pullCommand: "ollama pull",
        needs:
          "{params} parameter · memori minimal {memory} GiB · {threads} thread atau lebih",
        notes: {
          "tinyllama:1.1b":
            "Pilihan tercepat; cocok untuk tugas teks sederhana.",
          "gemma2:2b":
            "Model 2B hemat dari Google; kualitas baik untuk ukurannya.",
          "llama3.2:3b": "Model kecil dari Meta; mendukung banyak bahasa.",
          "phi3:mini":
            "Model ringkas dari Microsoft; penalaran kuat untuk ukurannya.",
          "qwen2.5:3b":
            "Mendukung banyak bahasa termasuk Indonesia; bagus untuk tugas pendidikan.",
          "mistral:7b":
            "Model 7B serbaguna yang kuat; cocok jika mengutamakan kualitas.",
          "llama3.1:8b": "Model 8B dari Meta; kualitas dan ukuran seimbang.",
          "qwen2.5:7b":
            "Model 7B multibahasa yang kuat; disarankan untuk konten Indonesia.",
          "mistral-nemo:12b":
            "Model 12B yang dapat membaca teks panjang; untuk perangkat dengan RAM besar.",
          "llama3.1:70b":
            "Butuh GPU atau RAM minimal 48 GiB. Kualitas terbaik.",
        },
        estimateDisclaimer:
          "Ukuran diperkirakan untuk kuantisasi Q4_K_M dengan konteks 4096 token. Pemakaian sebenarnya bervariasi.",
      },
    },
    settings: {
      title: "Pengaturan",
      description: "Tampilan, layanan AI, dan komputer ini.",
      tabsLabel: "Bagian pengaturan",
      tabs: {
        general: "Umum",
        ai: "Layanan AI",
        device: "Perangkat ini",
      },
      appearance: {
        title: "Tampilan",
        description:
          "Pilih tema untuk semua halaman. Sistem mengikuti komputer Anda.",
      },
      routingSaved: "Pilihan penyedia disimpan.",
      loadError: "Preferensi Anda tidak dapat dimuat.",
      saveError: "Preferensi Anda tidak dapat disimpan.",
      saved: "Preferensi disimpan.",
      save: "Simpan",
      saving: "Menyimpan…",
      retry: "Coba Lagi",
      themeLabel: "Tema",
      themeMode: {
        light: "Terang",
        dark: "Gelap",
        system: "Sistem",
      },
      sections: {
        defaults: "Bawaan plugin",
        interface: "Antarmuka",
      },
      workflowRouting: {
        title: "Penyedia per plugin",
        description:
          "Pilih penyedia AI untuk setiap plugin. Jika tidak dipilih di sini, plugin memakai penyedia aktif Anda.",
        workflowLabel: "Generator Kuis",
        primaryLabel: "Penyedia utama",
        fallbackLabel: "Penyedia cadangan",
        primaryHint:
          "Menggantikan penyedia aktif untuk plugin ini. Biarkan bawaan untuk memakai pengaturan umum.",
        fallbackHint:
          "Ditawarkan jika penyedia utama gagal karena tidak tersedia atau galat server. Tidak ada yang dikirim sebelum Anda setuju. Harus berbeda dari penyedia utama.",
        globalDefault: "Bawaan umum",
        noFallback: "Tanpa cadangan",
        staleWarning:
          "Penyedia ini sudah tidak ada. Kosongkan pilihan untuk memperbaikinya.",
        samePrimaryFallbackWarning:
          "Cadangan tidak boleh sama dengan penyedia utama dan akan diabaikan.",
        localToCloudWarning:
          "Catatan privasi: penyedia utama Anda berjalan secara lokal, sedangkan cadangan ini mengirim permintaan ke layanan cloud dan mungkin dikenai biaya API.",
      },
      fields: {
        defaultOutputLanguage: {
          label: "Bahasa hasil",
          description: "Bahasa untuk konten yang dibuat di alat baru.",
        },
        defaultEducationLevel: {
          label: "Jenjang pendidikan",
          description:
            "Terisi otomatis di alat baru. Anda selalu dapat mengubahnya di setiap alat.",
          none: "Belum diatur",
        },
        uiLocale: {
          label: "Bahasa antarmuka",
          description:
            "Langsung berubah. Konten yang dibuat tetap memakai bahasa hasil di atas.",
          saveError: "Pilihan bahasa tidak dapat disimpan.",
        },
      },
    },
  },
  states: {
    loading: "Memuat…",
    errorTitle: "Terjadi masalah",
    errorBody: "Halaman ini berhenti bekerja. Muat ulang untuk mencoba lagi.",
    errorDetails: "Detail galat",
    reload: "Muat Ulang",
  },
};
