import type { Client } from "@libsql/client";

const IMG = (name: string) => `/src/assets/images/${name}.jpg`;

interface DestinationRefresh {
  slug: string;
  name: string;
  region: string;
  address: string;
  lat: number;
  lng: number;
  category_slug: string;
  category_label: string;
  images: [string, string];
  summary: string;
  description: string;
  opening_hours: string;
  ticket_info: string;
  estimated_cost_idr: number;
  visit_duration_min: number;
  facilities: string[];
  accessibility: string;
  tips: string;
  highlights: string[];
  interests: string[];
  is_popular: number;
  is_local_gem: number;
  initial_like_count: number;
  view_count: number;
  contact_info: string;
}

const DESTINATIONS: DestinationRefresh[] = [
  {
    slug: "danau-hijau-balocci",
    name: "Danau Hijau Balocci",
    region: "Balocci",
    address: "Kecamatan Balocci, Kabupaten Pangkep, Sulawesi Selatan",
    lat: -4.892,
    lng: 119.665,
    category_slug: "geosite-geopark",
    category_label: "Geosite & Geopark",
    images: [IMG("danau_hijau_1"), IMG("danau_hijau_2")],
    summary:
      "Danau alami berwarna hijau zamrud yang tenang dikelilingi tebing karst menjulang tinggi dan kabut tipis pagi hari.",
    description:
      "Danau alami berwarna hijau zamrud yang tenang dikelilingi tebing karst menjulang tinggi dan kabut tipis pagi hari. Warna airnya yang jernih berpadu dengan dinding batu kapur raksasa menciptakan panorama yang sangat fotogenik, terutama saat matahari terbit ketika kabut masih menggantung di permukaan air dan perahu kayu kecil terparkir di tepian.",
    opening_hours: "24 Jam (Terbaik pukul 06.30 - 09.00 WITA)",
    ticket_info: "Rp5.000 - Rp10.000/orang",
    estimated_cost_idr: 10000,
    visit_duration_min: 90,
    facilities: ["Spot Pandang Danau", "Area Parkir", "Warung Warga"],
    accessibility: "Jalan desa menuju lokasi; berhati-hati saat berada di tepian tebing karst yang curam.",
    tips: "Datang pukul 06.30–09.00 WITA untuk kabut pagi, permukaan air yang tenang, dan cahaya terbaik.",
    highlights: ["Danau Hijau Zamrud", "Tebing Karst Berkabut", "Perahu Kayu di Tepian"],
    interests: ["alam", "geopark", "fotografi"],
    is_popular: 1,
    is_local_gem: 1,
    initial_like_count: 486,
    view_count: 265,
    contact_info: "Pengelola Wisata Balocci (konfirmasi di lokasi)",
  },
  {
    slug: "taman-batu-balocci",
    name: "Taman Batu Balocci",
    region: "Balocci",
    address: "Kecamatan Balocci, Kabupaten Pangkep, Sulawesi Selatan",
    lat: -4.865,
    lng: 119.672,
    category_slug: "geosite-geopark",
    category_label: "Geosite & Geopark",
    images: [IMG("taman_batu_1"), IMG("taman_batu_2")],
    summary:
      "Gugusan menara batu kapur (karst) eksotis di atas padang rumput hijau luas menyerupai taman batu prasejarah.",
    description:
      "Gugusan menara batu kapur (karst) eksotis di atas padang rumput hijau luas menyerupai taman batu prasejarah. Jalan setapak yang membelah padang rumput menuju kaki tebing menjulang menjadi latar favorit untuk berfoto, terutama saat cahaya matahari pagi keemasan menyinari sisi menara karst.",
    opening_hours: "06.30 - 18.00 WITA",
    ticket_info: "Rp10.000/orang",
    estimated_cost_idr: 10000,
    visit_duration_min: 90,
    facilities: ["Padang Rumput", "Jalur Setapak", "Spot Foto Menara Karst", "Area Parkir"],
    accessibility: "Area terbuka yang relatif datar dengan jalur tanah setapak di padang rumput.",
    tips: "Kunjungi pagi hari untuk cahaya keemasan dan gunakan alas kaki yang nyaman untuk berjalan di padang rumput.",
    highlights: ["Menara Batu Kapur", "Padang Rumput Luas", "Jalan Setapak Estetik"],
    interests: ["alam", "geopark", "fotografi"],
    is_popular: 1,
    is_local_gem: 1,
    initial_like_count: 512,
    view_count: 0,
    contact_info: "Pokdarwis Balocci",
  },
  {
    slug: "taman-prasejarah-sumpang-bita",
    name: "Taman Purbakala Sumpang Bita",
    region: "Balocci",
    address: "Kelurahan Balocci Baru, Kecamatan Balocci, Kabupaten Pangkep",
    lat: -4.8428,
    lng: 119.6584,
    category_slug: "geosite-geopark",
    category_label: "Geosite & Geopark",
    images: [IMG("sumpang_bita_1"), IMG("sumpang_bita_2")],
    summary:
      "Situs sejarah goa purba dengan lukisan telapak tangan prasejarah yang dicapai lewat jalur tangga estetik di tengah hutan karst.",
    description:
      "Situs sejarah goa purba dengan lukisan telapak tangan prasejarah yang dicapai lewat jalur tangga estetik di tengah hutan karst. Sebagai bagian dari kawasan UNESCO Global Geopark Maros-Pangkep, pengunjung mendaki tangga batu dan kayu yang teduh hingga tiba di mulut goa besar tempat jejak peradaban purba Sulawesi terabadikan di dindingnya.",
    opening_hours: "08.00 - 17.00 WITA",
    ticket_info: "Rp5.000 - Rp10.000/orang",
    estimated_cost_idr: 10000,
    visit_duration_min: 120,
    facilities: ["Jalur Tangga Batu", "Mulut Goa Karst", "Papan Informasi", "Area Parkir"],
    accessibility: "Memerlukan kondisi fisik cukup baik karena terdapat ratusan anak tangga menanjak menuju mulut goa.",
    tips: "Jangan pernah menyentuh atau mencoret lukisan telapak tangan prasejarah di dinding goa.",
    highlights: ["Goa Prasejarah", "Lukisan Telapak Tangan Purba", "Tangga Hutan Karst"],
    interests: ["budaya", "alam", "geopark"],
    is_popular: 1,
    is_local_gem: 0,
    initial_like_count: 634,
    view_count: 412,
    contact_info: "Pokdarwis Balocci",
  },
  {
    slug: "kawasan-karst-leang-lonrong",
    name: "Wisata Leang Lonrong",
    region: "Minasatene",
    address: "Desa Panaikang, Kecamatan Minasatene, Kabupaten Pangkep",
    lat: -4.839,
    lng: 119.612,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("leang_lonrong_1"), IMG("leang_lonrong_2")],
    summary:
      "Pemandian mata air alami super jernih yang mengalir langsung dari mulut goa karst di bawah pepohonan rindang.",
    description:
      "Pemandian mata air alami super jernih yang mengalir langsung dari mulut goa karst di bawah pepohonan rindang. Kolam biru kehijauan yang sangat bening ini keluar dari celah tebing batu gamping raksasa, menjadi tempat favorit keluarga untuk berendam segar dan bersantai di bawah teduhnya hutan karst Minasatene.",
    opening_hours: "08.00 - 17.00 WITA",
    ticket_info: "Rp5.000 - Rp15.000/orang",
    estimated_cost_idr: 15000,
    visit_duration_min: 120,
    facilities: ["Kolam Mata Air Alami", "Area Parkir", "Toilet", "Warung Warga"],
    accessibility: "Akses jalan darat beraspal dari pusat Kota Pangkajene sekitar 15–20 menit.",
    tips: "Bawa pakaian ganti jika ingin berendam di mata air yang jernih, dan selalu awasi anak di tepian kolam.",
    highlights: ["Mata Air Super Jernih", "Mulut Goa Karst", "Berenang di Alam Terbuka"],
    interests: ["alam", "geopark"],
    is_popular: 1,
    is_local_gem: 1,
    initial_like_count: 721,
    view_count: 344,
    contact_info: "Pengelola Desa Wisata Panaikang",
  },
  {
    slug: "sungai-galaggara",
    name: "Sungai Galaggara",
    region: "Minasatene",
    address: "Aliran Sungai Galaggara, Kecamatan Minasatene, Kabupaten Pangkep",
    lat: -4.855,
    lng: 119.635,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("sungai_galaggara_1"), IMG("sungai_galaggara_2")],
    summary:
      "Hidden gem aliran sungai tenang berair jernih kehijauan yang diapit tebing kapur dan pepohonan asri jauh dari keramaian.",
    description:
      "Hidden gem aliran sungai tenang berair jernih kehijauan yang diapit tebing kapur dan pepohonan asri jauh dari keramaian. Sungai toska yang membelah ngarai karst hijau ini dilengkapi jembatan kayu estetik dan perahu kecil, menjadikannya spot menyepi dan berfoto yang masih jarang terjamah wisatawan.",
    opening_hours: "08.00 - 17.00 WITA",
    ticket_info: "Gratis - Rp5.000 (parkir/swadaya)",
    estimated_cost_idr: 5000,
    visit_duration_min: 120,
    facilities: ["Tepian Sungai", "Jembatan Kayu", "Area Parkir Swadaya"],
    accessibility: "Jalan desa dilanjutkan jalur tanah menuju bantaran sungai.",
    tips: "Datang pagi hari untuk cahaya lembut di ngarai karst; tetap di jalur yang aman dan awasi anak di tepian sungai.",
    highlights: ["Sungai Toska Jernih", "Ngarai Tebing Kapur", "Jembatan Kayu Estetik"],
    interests: ["alam", "fotografi"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 298,
    view_count: 0,
    contact_info: "Warga setempat (swadaya di lokasi)",
  },
  {
    slug: "dengeng-highland-tondongkura",
    name: "Dengeng Highland / Puncak Tondongkura",
    region: "Tondong Tallasa",
    address: "Puncak Tondongkura, Kecamatan Tondong Tallasa, Kabupaten Pangkep",
    lat: -4.895,
    lng: 119.715,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("dengeng_highland_1"), IMG("dengeng_highland_2")],
    summary:
      "Spot ketinggian dengan panorama pegunungan kapur, terasering sawah, udara dingin berkabut, dan view air terjun di kejauhan.",
    description:
      "Spot ketinggian dengan panorama pegunungan kapur, terasering sawah, udara dingin berkabut, dan view air terjun di kejauhan. Dari puncak bukit hijau ini, hamparan lembah berkabut dan jajaran pegunungan karst terlihat berlapis-lapis saat sunrise — menjadikannya favorit untuk camping dan berburu matahari terbit.",
    opening_hours: "24 Jam (Spot camping & sunrise)",
    ticket_info: "Rp10.000 - Rp15.000/orang",
    estimated_cost_idr: 15000,
    visit_duration_min: 180,
    facilities: ["Spot Sunrise", "Area Camping", "Pemandangan Terasering Sawah", "Area Parkir"],
    accessibility: "Jalan menanjak menuju puncak; pastikan kendaraan prima dan berhati-hati saat kabut tebal.",
    tips: "Udara dingin dan berkabut — bawa jaket hangat, serta senter kecil jika bermalam atau berburu sunrise.",
    highlights: ["Panorama Pegunungan Kapur", "Terasering Sawah", "Spot Camping & Sunrise"],
    interests: ["alam", "petualangan", "fotografi"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 356,
    view_count: 0,
    contact_info: "Pengelola Dengeng Highland (konfirmasi di lokasi)",
  },
  {
    slug: "telaga-biru-palleo-segeri",
    name: "Telaga Biru Palleo / Telaga Biru Segeri",
    region: "Segeri",
    address: "Kecamatan Segeri, Kabupaten Pangkep, Sulawesi Selatan",
    lat: -4.748,
    lng: 119.552,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("telaga_biru_1"), IMG("telaga_biru_2")],
    summary:
      "Telaga alami tersembunyi dengan air biru jernih kehijauan yang gradasi warnanya berubah mengikuti cahaya matahari.",
    description:
      "Telaga alami tersembunyi dengan air biru jernih kehijauan yang gradasi warnanya berubah mengikuti cahaya matahari. Dikelilingi tebing batu dan pepohonan tropis lebat, permukaan telaga berkilau biru toska yang memikat — terutama saat sinar matahari menembus kanopi dan memantul di air yang tenang.",
    opening_hours: "07.30 - 16.30 WITA",
    ticket_info: "Rp5.000 - Rp10.000/orang",
    estimated_cost_idr: 10000,
    visit_duration_min: 90,
    facilities: ["Tepian Telaga", "Area Parkir"],
    accessibility: "Jalan desa menuju telaga; permukaan batu di tepian bisa licin sehingga hati-hati melangkah.",
    tips: "Kunjungi menjelang siang saat warna biru telaga terlihat paling jernih di bawah cahaya matahari.",
    highlights: ["Telaga Biru Jernih", "Tebing Batu & Hutan Tropis", "Gradasi Warna Air"],
    interests: ["alam", "fotografi"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 274,
    view_count: 0,
    contact_info: "Pengelola Telaga Biru Segeri (konfirmasi di lokasi)",
  },
  {
    slug: "mangrove-dewi-biringkassi",
    name: "Wisata Hutan Mangrove Dewi Biringkassi",
    region: "Bungoro",
    address: "Desa Bulu Cindea, Kecamatan Bungoro, Kabupaten Pangkep",
    lat: -4.8115,
    lng: 119.513,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("mangrove_biringkassi_1"), IMG("mangrove_biringkassi_2")],
    summary:
      "Ekowisata pesisir dengan jembatan kayu panjang membelah hutan bakau rimbun, sangat estetik untuk menikmati sunset.",
    description:
      "Ekowisata pesisir dengan jembatan kayu panjang membelah hutan bakau rimbun, sangat estetik untuk menikmati sunset. Lorong bakau hijau yang membelah perairan pesisir memantulkan langit jingga matahari terbenam — sekaligus menjadi sarana edukasi ekosistem pesisir bagi nelayan dan petambak bandeng Pangkep.",
    opening_hours: "09.00 - 21.30 WITA",
    ticket_info: "Rp5.000 - Rp10.000/orang",
    estimated_cost_idr: 10000,
    visit_duration_min: 90,
    facilities: ["Jembatan Kayu Panjang", "Menara Pandang", "Gazebo", "Area Parkir"],
    accessibility: "Ramah keluarga dan mudah diakses dari jalan poros Trans-Sulawesi di Bungoro.",
    tips: "Waktu paling estetik adalah menjelang sunset; jembatan kayu bisa licin setelah hujan.",
    highlights: ["Jembatan Kayu di Hutan Bakau", "Sunset Pesisir", "Edukasi Ekosistem Mangrove"],
    interests: ["alam", "bahari", "budaya"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 402,
    view_count: 210,
    contact_info: "Pokdarwis Biringkassi",
  },
  {
    slug: "bendungan-tabo-tabo",
    name: "Bendungan Tabo-Tabo",
    region: "Bungoro",
    address: "Kecamatan Bungoro, Kabupaten Pangkep, Sulawesi Selatan",
    lat: -4.845,
    lng: 119.522,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("bendungan_tabotabo_1"), IMG("bendungan_tabotabo_2")],
    summary:
      "Lanskap aliran air bendungan bertingkat yang luas berlatar perbukitan hijau sejuk dan hutan asri.",
    description:
      "Lanskap aliran air bendungan bertingkat yang luas berlatar perbukitan hijau sejuk dan hutan asri. Aliran sungai bertingkat yang jernih dan luas berlatar perbukitan hijau subur menciptakan suasana sejuk dan menenangkan, terutama di sore hari yang hangat saat cahaya menyinari permukaan air.",
    opening_hours: "07.00 - 17.30 WITA",
    ticket_info: "Gratis - Rp5.000 (parkir)",
    estimated_cost_idr: 5000,
    visit_duration_min: 90,
    facilities: ["Aliran Air Bertingkat", "Tepian Sungai", "Area Parkir"],
    accessibility: "Akses jalan desa yang mudah; permukaan batu di sekitar aliran air bisa licin.",
    tips: "Sore hari memberi cahaya hangat di perbukitan; gunakan alas kaki anti-selip di bebatuan yang basah.",
    highlights: ["Aliran Air Bertingkat", "Perbukitan Hijau", "Suasana Sejuk di Sore Hari"],
    interests: ["alam", "fotografi"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 187,
    view_count: 0,
    contact_info: "Pengelola setempat (konfirmasi di lokasi)",
  },
  {
    slug: "desa-wisata-balleangin-cambang-cui",
    name: "Desa Wisata Balleangin & Air Terjun Cambang Cui",
    region: "Balocci",
    address: "Desa Balleangin, Kecamatan Balocci, Kabupaten Pangkep",
    lat: -4.875,
    lng: 119.688,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("balleangin_cambangcui_1"), IMG("balleangin_cambangcui_2")],
    summary:
      "Jalur trekking hidden gem menuju air terjun alami di tengah hutan karst dan padang savana luas untuk wisata ATV.",
    description:
      "Jalur trekking hidden gem menuju air terjun alami di tengah hutan karst dan padang savana luas untuk wisata ATV. Air terjun bertingkat mengalir di atas bebatuan kapur berlumut menuju kolam alami hijau zamrud yang tersembunyi di tengah hutan tropis — pengalaman trekking yang masih sangat alami dan jauh dari keramaian.",
    opening_hours: "07.30 - 17.00 WITA",
    ticket_info: "Rp5.000/orang (Sewa ATV mulai Rp150.000)",
    estimated_cost_idr: 15000,
    visit_duration_min: 180,
    facilities: ["Jalur Trekking", "Air Terjun Alami", "Area Savana & ATV", "Area Parkir"],
    accessibility: "Memerlukan trekking menuju air terjun; gunakan sandal gunung anti-selip.",
    tips: "Mulai trekking pagi hari dan siapkan pakaian ganti; sewa ATV untuk menjelajahi padang savana yang luas.",
    highlights: ["Air Terjun Cambang Cui", "Padang Savana", "Wisata ATV"],
    interests: ["alam", "petualangan"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 243,
    view_count: 0,
    contact_info: "Pokdarwis Desa Balleangin",
  },
  {
    slug: "pulau-camba-cambang",
    name: "Pulau Cambang-Cambang",
    region: "Liukang Tupabbiring",
    address: "Kepulauan Spermonde, akses via Dermaga Pangkep, Kabupaten Pangkep",
    lat: -4.8576,
    lng: 119.4525,
    category_slug: "wisata-bahari",
    category_label: "Wisata Bahari",
    images: [IMG("pulau_cambang_1"), IMG("pulau_cambang_2")],
    summary:
      "Pulau wisata terdekat dari dermaga Pangkep dengan pasir putih bersih, air laut jernih, dan dermaga kayu panjang ikonik.",
    description:
      "Pulau wisata terdekat dari dermaga Pangkep dengan pasir putih bersih, air laut jernih, dan dermaga kayu panjang ikonik. Dikelilingi air laut biru toska yang tenang, pulau ini cocok untuk berenang santai, bermalam dengan tenda, maupun menikmati sunset di Kepulauan Spermonde.",
    opening_hours: "07.00 - 17.00 WITA (Bisa bermalam/tenda)",
    ticket_info: "Rp10.000 - Rp15.000/orang (Perahu PP Rp25.000 - Rp50.000/orang)",
    estimated_cost_idr: 50000,
    visit_duration_min: 240,
    facilities: ["Dermaga Kayu Panjang", "Pantai Pasir Putih", "Area Tenda", "Warung Warga"],
    accessibility: "Dapat diakses menggunakan perahu dari Dermaga Pangkep; periksa prakiraan gelombang sebelum menyeberang.",
    tips: "Bawa pelindung matahari dan uang tunai secukupnya; dermaga kayu sangat estetik saat sunset.",
    highlights: ["Pasir Putih Bersih", "Dermaga Kayu Ikonik", "Bisa Bermalam / Tenda"],
    interests: ["bahari", "alam"],
    is_popular: 1,
    is_local_gem: 0,
    initial_like_count: 918,
    view_count: 528,
    contact_info: "Dermaga Wisata Pangkep",
  },
  {
    slug: "pulau-panambungan",
    name: "Pulau Panambungan",
    region: "Liukang Tupabbiring",
    address: "Kecamatan Liukang Tupabbiring, Kabupaten Pangkep (Kepulauan Spermonde)",
    lat: -4.76,
    lng: 119.32,
    category_slug: "wisata-bahari",
    category_label: "Wisata Bahari",
    images: [IMG("panambungan_1"), IMG("panambungan_2")],
    summary:
      "Pulau tak berpenghuni yang sunyi dengan pasir putih halus, pohon pinus laut, dan dermaga kayu klasik.",
    description:
      "Pulau tak berpenghuni yang sunyi dengan pasir putih halus, pohon pinus laut, dan dermaga kayu klasik. Deretan pinus pantai menaungi tepian pulau yang tenang berhadapan dengan laut biru jernih — suasana privat yang langka, cocok untuk piknik santai dan fotografi pagi hari.",
    opening_hours: "07.00 - 16.00 WITA (Akses perahu)",
    ticket_info: "Rp10.000 - Rp20.000/orang (Sewa kapal PP Rp300.000 - Rp500.000/kapal)",
    estimated_cost_idr: 50000,
    visit_duration_min: 240,
    facilities: ["Pantai Pasir Putih", "Pohon Pinus Laut", "Dermaga Kayu"],
    accessibility: "Hanya dapat dijangkau dengan perahu; periksa cuaca dan gelombang laut sebelum menyeberang.",
    tips: "Pulau ini sunyi dan tak berpenghuni — bawa bekal dan air minum sendiri, lalu kembali sebelum sore hari.",
    highlights: ["Pulau Tak Berpenghuni", "Pohon Pinus Laut", "Dermaga Kayu Klasik"],
    interests: ["bahari", "alam", "fotografi"],
    is_popular: 0,
    is_local_gem: 1,
    initial_like_count: 367,
    view_count: 0,
    contact_info: "Penyewaan kapal dari dermaga Pangkep (konfirmasi di lokasi)",
  },
  {
    slug: "pulau-kapoposang",
    name: "Pulau Kapoposang",
    region: "Liukang Tupabbiring",
    address: "Kecamatan Liukang Tupabbiring, Kabupaten Pangkep (Pulau Terluar Pangkep)",
    lat: -4.6989,
    lng: 118.9606,
    category_slug: "wisata-bahari",
    category_label: "Wisata Bahari",
    images: [IMG("kapoposang_1"), IMG("kapoposang_2")],
    summary:
      "Kawasan Taman Wisata Perairan (TWP) dengan gradasi laut biru toska super bening dan terumbu karang terjaga.",
    description:
      "Kawasan Taman Wisata Perairan (TWP) dengan gradasi laut biru toska super bening dan terumbu karang terjaga. Pulau tropis eksotis di ujung barat Spermonde ini dikelilingi terumbu karang warna-warni yang terlihat jelas dari permukaan air sebening kristal, menjadikannya surga snorkeling dan diving kelas nasional.",
    opening_hours: "Penyeberangan pagi pukul 06.30 - 10.00 WITA",
    ticket_info: "Rp10.000 - Rp25.000/orang (Open trip/kapal PP Rp350.000 - Rp700.000/orang)",
    estimated_cost_idr: 350000,
    visit_duration_min: 360,
    facilities: ["Pantai Pasir Putih", "Spot Snorkeling Terumbu Karang", "Dermaga", "Homestay Warga"],
    accessibility: "Memerlukan penyeberangan laut sekitar 2–3 jam dengan perahu bermotor dari Pangkep atau Makassar.",
    tips: "Musim terbaik April–Oktober saat gelombang tenang. Jangan pernah menyentuh terumbu karang.",
    highlights: ["Terumbu Karang Terjaga", "Laut Biru Toska Sebening Kristal", "Kawasan TWP Konservasi"],
    interests: ["bahari", "alam"],
    is_popular: 1,
    is_local_gem: 0,
    initial_like_count: 845,
    view_count: 390,
    contact_info: "Kelompok Wisata Bahari Kapoposang",
  },
  {
    slug: "gunung-bulusaraung",
    name: "Pegunungan Bulusaraung / TN Bantimurung Bulusaraung",
    region: "Balocci",
    address: "Desa Tompo Bulu, Kecamatan Balocci, Kabupaten Pangkep",
    lat: -4.9181,
    lng: 119.7569,
    category_slug: "wisata-alam",
    category_label: "Wisata Alam",
    images: [IMG("bulusaraung_1"), IMG("bulusaraung_2")],
    summary:
      "Jalur pendakian puncak karst dan hutan lumut dengan panorama lautan awan pagi yang megah.",
    description:
      "Jalur pendakian puncak karst dan hutan lumut dengan panorama lautan awan pagi yang megah. Berada dalam bentang alam Taman Nasional Bantimurung-Bulusaraung, puncak tebing karst dramatis menjulang di atas lautan awan keemasan saat matahari terbit, menawarkan panorama 360 derajat Kabupaten Pangkep bagi para pendaki.",
    opening_hours: "24 Jam (Pos registrasi 07.00 - 17.00 WITA)",
    ticket_info: "Rp10.000 - Rp20.000/orang",
    estimated_cost_idr: 20000,
    visit_duration_min: 300,
    facilities: ["Pos Registrasi", "Area Berkemah", "Warung Basecamp", "Pemandu Lokal"],
    accessibility: "Cocok untuk pendaki pemula hingga menengah dengan jalur berbatu dan tangga karst.",
    tips: "Bawa jaket hangat dan senter kepala untuk pendakian dini hari; bawa kembali seluruh sampahmu.",
    highlights: ["Lautan Awan Pagi", "Puncak Karst Dramatis", "Hutan Lumut Taman Nasional"],
    interests: ["alam", "geopark", "petualangan"],
    is_popular: 1,
    is_local_gem: 0,
    initial_like_count: 692,
    view_count: 475,
    contact_info: "Pos Pendakian Tompo Bulu",
  },
];

// One-time initial like counts for culinary & UMKM seed places.
// These are applied only when the row still has 0 likes, so real user likes are never overwritten.
const LIKE_BASELINES: Record<string, number> = {
  "warung-sop-saudara-pangkajene": 1240,
  "pondok-bandeng-bakar-labakkang": 864,
  "kedai-dange-minasatene": 702,
  "seafood-dermaga-maccini-baji": 658,
  "sentra-oleh-oleh-mandalle": 431,
  "galeri-anyaman-bambu-balocci": 389,
  "kopi-gula-aren-tondong-tallasa": 276,
  "tenun-pesisir-liukang": 318,
  "air-terjun-baruttung": 185,
};

export async function refreshDestinationData(db: Client): Promise<void> {
  for (const d of DESTINATIONS) {
    const existing = await db.execute({
      sql: "SELECT id FROM places WHERE slug = ?",
      args: [d.slug],
    });

    if (existing.rows.length > 0) {
      await db.execute({
        sql: `UPDATE places SET
          name = ?, region = ?, address = ?, category_slug = ?, category_label = ?,
          lat = ?, lng = ?, image_url = ?, gallery_json = ?, summary = ?, description = ?,
          opening_hours = ?, hours_verified = 1, ticket_info = ?, ticket_verified = 1,
          estimated_cost_idr = ?, visit_duration_min = ?, facilities_json = ?,
          accessibility = ?, tips = ?, menu_or_products_json = ?, contact_info = ?,
          interests_json = ?, is_popular = ?, is_local_gem = ?
          WHERE slug = ?`,
        args: [
          d.name,
          d.region,
          d.address,
          d.category_slug,
          d.category_label,
          d.lat,
          d.lng,
          d.images[0],
          JSON.stringify(d.images),
          d.summary,
          d.description,
          d.opening_hours,
          d.ticket_info,
          d.estimated_cost_idr,
          d.visit_duration_min,
          JSON.stringify(d.facilities),
          d.accessibility,
          d.tips,
          JSON.stringify(d.highlights),
          d.contact_info,
          JSON.stringify(d.interests),
          d.is_popular,
          d.is_local_gem,
          d.slug,
        ],
      });
      // Migration path: rows created before like_count was seeded still have 0.
      // Give them the initial count once; never overwrite a non-zero count.
      await db.execute({
        sql: "UPDATE places SET like_count = ? WHERE slug = ? AND like_count = 0",
        args: [d.initial_like_count, d.slug],
      });
    } else {
      await db.execute({
        sql: `INSERT INTO places (
          slug, kind, category_slug, category_label, name, region, address,
          lat, lng, image_url, gallery_json, summary, description,
          opening_hours, hours_verified, ticket_info, ticket_verified,
          price_range, estimated_cost_idr, visit_duration_min,
          facilities_json, accessibility, tips, menu_or_products_json,
          contact_info, interests_json, is_popular, is_local_gem, is_demo, status, view_count, like_count
        ) VALUES (?, 'destination', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, 'Hemat', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'approved', ?, ?)`,
        args: [
          d.slug,
          d.category_slug,
          d.category_label,
          d.name,
          d.region,
          d.address,
          d.lat,
          d.lng,
          d.images[0],
          JSON.stringify(d.images),
          d.summary,
          d.description,
          d.opening_hours,
          d.ticket_info,
          d.estimated_cost_idr,
          d.visit_duration_min,
          JSON.stringify(d.facilities),
          d.accessibility,
          d.tips,
          JSON.stringify(d.highlights),
          d.contact_info,
          JSON.stringify(d.interests),
          d.is_popular,
          d.is_local_gem,
          d.view_count,
          d.initial_like_count,
        ],
      });
    }
  }

  for (const [slug, count] of Object.entries(LIKE_BASELINES)) {
    await db.execute({
      sql: "UPDATE places SET like_count = ? WHERE slug = ? AND like_count = 0",
      args: [count, slug],
    });
  }
}
