export type SongLanguage = 'Telugu' | 'Hindi' | 'English';
export type SongGenre = 'Romantic' | 'Item / Party' | 'Action' | 'Drama' | 'Other';

export interface User {
  id: string;
  username: string;
  email: string;
  avatar: string;
  role: 'user' | 'admin';
  totalListeningSeconds: number;
  favourites: string[];
  createdAt?: string;
}

export interface Song {
  _id: string;
  title: string;
  artist: string;
  album: string;
  language: SongLanguage;
  genre: SongGenre;
  duration: number;
  artworkUrl: string;
  audioUrl: string;
  licenseInformation: string;
  sourceType: 'demo' | 'licensed' | 'placeholder' | 'upload';
  isTrending?: boolean;
  playCount?: number;
  uploadedBy?: string;
  status?: 'active' | 'flagged' | 'removed';
}

export interface UploadItem {
  _id: string;
  userId: string;
  songId: Song;
  title: string;
  artist: string;
  album: string;
  language: SongLanguage;
  genre: SongGenre;
  duration: number;
  audioUrl: string;
  artworkUrl: string;
  fileSize: number;
  rightsConfirmed: boolean;
  moderationStatus: 'approved' | 'flagged' | 'removed';
  createdAt: string;
}

export interface RoomParticipant {
  userId: string;
  username: string;
  avatar: string;
  isOnline: boolean;
  isListening: boolean;
  isInVoice: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  joinedAt: string;
}

export interface QueueItem {
  _id: string;
  song: Song;
  addedBy: string;
  addedByName: string;
  addedAt: string;
}

export interface ChatMessage {
  _id: string;
  roomId: string;
  senderId?: string;
  senderName: string;
  senderAvatar: string;
  message: string;
  type: 'chat' | 'system';
  timestamp: string;
}

export interface ActiveVote {
  id: string;
  type: 'skip' | 'next' | 'remove';
  songTitle: string;
  initiatedBy: string;
  initiatedByName: string;
  yesCount: number;
  noCount: number;
  yesVoters: string[];
  noVoters: string[];
  eligibleCount: number;
  threshold: number;
  status: 'active' | 'passed' | 'rejected' | 'expired';
  outcome?: 'passed' | 'rejected';
  message?: string;
}

export interface RoomSnapshot {
  roomId: string;
  name: string;
  description: string;
  hostId: string;
  hostName: string;
  hostAvatar: string;
  visibility: 'public' | 'private';
  requiresPassword: boolean;
  maxParticipants: number;
  isActive: boolean;
  participants: RoomParticipant[];
  currentSong: Song | null;
  playbackPosition: number;
  isPlaying: boolean;
  serverTimestamp: number;
  shuffle: boolean;
  repeat: 'off' | 'one' | 'all';
  queue: QueueItem[];
  messages: ChatMessage[];
  activeVote: ActiveVote | null;
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  userId: string;
  username: string;
  timestamp: number;
  leftPercent?: number;
}

export interface AppNotification {
  id: string;
  type: 'join' | 'leave' | 'chat' | 'vote' | 'queue' | 'invite' | 'info' | 'error';
  message: string;
  timestamp: number;
}

export interface RoomStatsData {
  totalListeningSeconds: number;
  songsPlayedCount: number;
  participantCount: number;
  totalParticipantsJoined: number;
  reactionsCount: number;
  mostPlayedSong: { song: Song; plays: number } | null;
  mostActiveParticipant: { user: { _id: string; username: string; avatar: string }; actions: number } | null;
  listeningHistory: Array<{
    _id: string;
    songId: Song;
    userId: { _id: string; username: string };
    duration: number;
    timestamp: string;
  }>;
}
