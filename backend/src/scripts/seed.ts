import bcrypt from 'bcryptjs';
import { Song, LANGUAGES, GENRES, SongGenre, SongLanguage } from '../models/Song.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { DEMO_THEMES, ensureDemoAudioFiles } from '../utils/audioGenerator.js';
import { generateCoverDataUri } from '../utils/artworkGenerator.js';

const TITLE_PREFIXES: Record<SongLanguage, Record<SongGenre, string[]>> = {
  Telugu: {
    Romantic: ['Vennela', 'Manasu', 'Prema', 'Nuvve', 'Cheliya', 'Ooha', 'Swaram', 'Kallu', 'Chinni', 'Madhuram'],
    'Item / Party': ['Mass', 'Dhoom', 'Jalsa', 'Beat', 'Party', 'Step', 'Rhythm', 'Vibe', 'Night', 'Disco'],
    Action: ['Rana', 'Simham', 'Garjana', 'Veera', 'Rudra', 'Yuddham', 'Thunder', 'Agni', 'Shakti', 'Strike'],
    Drama: ['Jeevitam', 'Aasha', 'Payanam', 'Gamyam', 'Kathalu', 'Memory', 'Sandhya', 'Dooram', 'Deepam', 'Nidra'],
    Other: ['Kala', 'Raagam', 'Udayam', 'Pravaaham', 'Tarangam', 'Sangeeth', 'Echo', 'Laya', 'Chaitram', 'Dhvani'],
  },
  Hindi: {
    Romantic: ['Chaand', 'Ishq', 'Dil', 'Khwaab', 'Baarish', 'Mohabbat', 'Raat', 'Sajna', 'Nazar', 'Pal'],
    'Item / Party': ['Nasha', 'Dhamaka', 'Tadka', 'Bhangra', 'Club', 'Zing', 'Jhoom', 'Shava', 'Groove', 'Spark'],
    Action: ['Toofan', 'Sher', 'Angaar', 'Dhwani', 'Aag', 'Josh', 'Azaad', 'Veer', 'Tez', 'Sankalp'],
    Drama: ['Safar', 'Yaadein', 'Dastan', 'Waqt', 'Aansu', 'Manzil', 'Kahaani', 'Raaste', 'Pehchaan', 'Subah'],
    Other: ['Sur', 'Taal', 'Sargam', 'Lehar', 'Awaaz', 'Dhun', 'Noor', 'Hawa', 'Kiran', 'Goonj'],
  },
  English: {
    Romantic: ['Moonlight', 'Velvet', 'Heartbeat', 'Whisper', 'Golden', 'Forever', 'Starlight', 'Promise', 'Closer', 'Echoes'],
    'Item / Party': ['Neon', 'Midnight', 'Electric', 'Fever', 'Bounce', 'Pulse', 'Flash', 'Glow', 'Rush', 'Afterhours'],
    Action: ['Thunder', 'Apex', 'Titan', 'Ignite', 'Velocity', 'Surge', 'Impact', 'Strike', 'Rogue', 'Voltage'],
    Drama: ['Horizon', 'Solitude', 'Memory', 'Gravity', 'Ashes', 'Reflections', 'Drift', 'Chapter', 'Rain', 'Silhouette'],
    Other: ['Atmosphere', 'Spectrum', 'Driftwood', 'Prism', 'Breeze', 'Mosaic', 'Orbit', 'Cascade', 'Daydream', 'Signal'],
  },
};

const TITLE_SUFFIXES = ['Vibes', 'Sessions', 'Echo', 'Waves', 'Mix', 'Reprise', 'Prelude', 'Theme', 'Loop', 'Edition'];

const ARTISTS: Record<SongLanguage, string[]> = {
  Telugu: ['Karthikeya Sound', 'Ananya Rao', 'Deccan Studio', 'Sravan Collective', 'Vennela Ensemble'],
  Hindi: ['Aarav Sen', 'Meera Kapoor', 'Bombay Synth Lab', 'Kabir & Co.', 'Raga Horizon'],
  English: ['Nova Collective', 'Lumen Audio', 'Aria Vance', 'Metro Soundworks', 'Static Bloom'],
};

function getThemeKey(language: SongLanguage, genre: SongGenre): string {
  const shortGenre = genre === 'Item / Party' ? 'party' : genre.toLowerCase();
  return `${language.toLowerCase()}-${shortGenre}`;
}

export async function seedDatabaseIfEmpty(): Promise<void> {
  // Always ensure demo WAV files exist on disk
  const demoMap = await ensureDemoAudioFiles();

  // Seed default Admin and Demo listener account if missing
  const existingAdmin = await User.findOne({ email: env.adminEmail.toLowerCase() });
  if (!existingAdmin) {
    const adminHash = await bcrypt.hash(env.adminPassword, 10);
    await User.create({
      username: 'TuneAdmin',
      email: env.adminEmail.toLowerCase(),
      passwordHash: adminHash,
      role: 'admin',
      avatar: generateCoverDataUri('TuneAdmin', 'English', 'Other', 1),
    });
  }

  const existingDemoUser = await User.findOne({ email: 'demo@tunetogether.app' });
  if (!existingDemoUser) {
    const demoHash = await bcrypt.hash('Demo@1234', 10);
    await User.create({
      username: 'Aarav',
      email: 'demo@tunetogether.app',
      passwordHash: demoHash,
      role: 'user',
      avatar: generateCoverDataUri('Aarav', 'Hindi', 'Romantic', 2),
    });
  }

  const existingCount = await Song.countDocuments({ sourceType: { $in: ['demo', 'placeholder', 'licensed'] } });
  if (existingCount >= 750) {
    return;
  }

  // Clear partial seed if interrupted earlier
  if (existingCount > 0 && existingCount < 750) {
    await Song.deleteMany({ sourceType: { $in: ['demo', 'placeholder'] } });
  }

  const songsToInsert: Array<Record<string, unknown>> = [];

  for (const language of LANGUAGES) {
    for (const genre of GENRES) {
      const themeKey = getThemeKey(language, genre);
      const audioInfo = demoMap.get(themeKey) || {
        url: `/demo-audio/${DEMO_THEMES[0].key}.wav`,
        duration: 24,
      };
      const prefixes = TITLE_PREFIXES[language][genre];
      const artists = ARTISTS[language];

      // 50 tracks per Language x Genre = 750 catalogue entries
      // First 10 per combo are playable CC0 original synthesized demo tracks;
      // Remaining 40 are structured placeholder catalogue entries awaiting licensed audio via Admin Panel.
      for (let idx = 0; idx < 50; idx++) {
        const prefix = prefixes[idx % prefixes.length];
        const suffix = TITLE_SUFFIXES[Math.floor(idx / prefixes.length) % TITLE_SUFFIXES.length];
        const variantNum = idx + 1;
        const title = `${prefix} ${suffix} ${variantNum}`;
        const artist = artists[idx % artists.length];
        const isPlayableDemo = idx < 10;

        songsToInsert.push({
          title,
          artist,
          album: `${language} ${genre} Anthology`,
          language,
          genre,
          duration: isPlayableDemo ? audioInfo.duration : 180 + (idx % 60),
          artworkUrl: generateCoverDataUri(title, language, genre, idx + 1),
          audioUrl: isPlayableDemo ? audioInfo.url : '',
          licenseInformation: isPlayableDemo
            ? 'Original TuneTogether Demo Audio (CC0 Public Domain)'
            : 'Placeholder catalogue slot — awaiting licensed audio upload via Admin Panel',
          sourceType: isPlayableDemo ? 'demo' : 'placeholder',
          isTrending: idx < 2, // 2 trending per combo = 30 trending playable tracks
          playCount: isPlayableDemo ? 120 - idx * 8 : 0,
          status: 'active',
        });
      }
    }
  }

  await Song.insertMany(songsToInsert);
  console.log(`[Seed] Seeded ${songsToInsert.length} catalogue tracks (150 playable CC0 demos + 600 placeholder slots across 3 languages x 5 genres)`);
}

// Allow running directly via `npm run seed`
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('/scripts/seed.ts');

if (isDirectRun) {
  import('../config/db.js').then(async ({ connectDatabase, disconnectDatabase }) => {
    await connectDatabase();
    await seedDatabaseIfEmpty();
    await disconnectDatabase();
    process.exit(0);
  });
}
