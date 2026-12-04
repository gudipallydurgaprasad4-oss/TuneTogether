import { Request, Response } from 'express';
import { Song, LANGUAGES, GENRES } from '../models/Song.js';

export async function listSongs(req: Request, res: Response): Promise<void> {
  const {
    language,
    genre,
    trending,
    playableOnly,
    q,
    page = '1',
    limit = '24',
  } = req.query as Record<string, string | undefined>;

  const filter: Record<string, unknown> = { status: 'active' };

  if (language && language !== 'All') {
    filter.language = language;
  }
  if (genre && genre !== 'All') {
    filter.genre = genre;
  }
  if (trending === 'true') {
    filter.isTrending = true;
  }
  if (playableOnly === 'true') {
    filter.audioUrl = { $ne: '' };
  }

  if (q && q.trim()) {
    const safeRegex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { title: safeRegex },
      { artist: safeRegex },
      { album: safeRegex },
      { language: safeRegex },
      { genre: safeRegex },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 24));
  const skip = (pageNum - 1) * limitNum;

  const [songs, total] = await Promise.all([
    Song.find(filter)
      .sort({ isTrending: -1, audioUrl: -1, playCount: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Song.countDocuments(filter),
  ]);

  res.json({
    songs,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  });
}

export async function getSearchSuggestions(req: Request, res: Response): Promise<void> {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ suggestions: [] });
    return;
  }
  const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const matches = await Song.find({
    status: 'active',
    $or: [{ title: safeRegex }, { artist: safeRegex }, { album: safeRegex }],
  })
    .limit(8)
    .select('title artist language genre audioUrl');

  res.json({ suggestions: matches });
}

export async function getCatalogueMeta(_req: Request, res: Response): Promise<void> {
  const counts = await Song.aggregate([
    { $match: { status: 'active' } },
    {
      $group: {
        _id: { language: '$language', genre: '$genre' },
        total: { $sum: 1 },
        playable: {
          $sum: { $cond: [{ $ne: ['$audioUrl', ''] }, 1, 0] },
        },
      },
    },
  ]);

  res.json({
    languages: LANGUAGES,
    genres: GENRES,
    breakdown: counts.map((c) => ({
      language: c._id.language,
      genre: c._id.genre,
      total: c.total,
      playable: c.playable,
    })),
  });
}

export async function getSongById(req: Request, res: Response): Promise<void> {
  const song = await Song.findOne({ _id: req.params.id, status: 'active' });
  if (!song) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }
  res.json({ song });
}
